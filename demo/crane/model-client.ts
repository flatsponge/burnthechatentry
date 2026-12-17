import { autoClose, createParser, mergeStatements, parseExpression, split, tokenize, walkAST } from "@openuidev/lang-core";
import { babylonLibrary } from "../../src/library.js";

const parser = createParser(babylonLibrary.toJSONSchema(),babylonLibrary.root);
const encoder=new TextEncoder();
const maxBytes=4800;
const allowedRead=new Set(["inventory"]), allowedWrite=new Set(["lock","lift"]);
const t=(source:string)=>tokenize(source)[0]?.t;
const comma=t(","), opening=[t("("),t("["),t("{")], closing=[t(")"),t("]"),t("}")], closeCall=t(")"), special=t("@Set");
const forbiddenFunctions=new Set(["OpenUrl","ToAssistant"]);
const safeSteps=new Set(["Run","Set","Reset"]);

/** A conservative play boundary, not a second Lang interpreter.
 * Plain prose/partial steps the parser intentionally recovers in editor mode
 * must not become launchable actions in a completion. No source is rewritten.
 */
function checkText(source:string, complete:boolean) {
  if (encoder.encode(source).length>maxBytes) throw Error("Program exceeded 4,800 UTF-8 bytes.");
  if (/[\u0000-\u0008\u000b-\u001f]|^\s*`{3}/m.test(source)) throw Error("Expected raw OpenUI Lang, not prose or a Markdown block.");
  const tokens=tokenize(source);
  if (tokens.some((token,i)=>{
    const value="v" in token ? token.v : undefined;
    // Leave quoted labels containing these strings alone.
    return (token.t===special && typeof value==="string" && forbiddenFunctions.has(value)) ||
      (token.t===comma && tokens[i+1]?.t===closeCall);
  })) throw Error("Unsupported action or missing call argument.");
  if (!complete) return;
  if (!source.trim()) throw Error("The model returned no OpenUI source.");
  if (autoClose(source).wasIncomplete) throw Error("The model left an unfinished statement.");
  const raw=split(tokens);
  if (!raw.length || raw.some(statement=>!statement.tokens.length)) throw Error("Complete each definition.");
  const lines=source.trim().split(/\r?\n/);
  const brackets:number[]=[];
  // Do not silently drop prose after a valid root. A continuation line is
  // permitted only while brackets are open in the preceding statement.
  for (const line of lines) {
    if (!brackets.length && line.trim() && !/^\s*\$?[A-Za-z_]\w*\s*=/.test(line)) throw Error("Every statement needs a name and '='.");
    let hadClose=false;
    for (const token of tokenize(line)) {
      if (hadClose && !brackets.length && token.t===t("word")) throw Error("Extra words after a complete expression.");
      const open=opening.indexOf(token.t), close=closing.indexOf(token.t);
      if (open>=0) brackets.push(open);
      if (close>=0) {
        if (brackets.pop()!==close) throw Error("Unexpected closing bracket.");
        hadClose=true;
      }
    }
  }
  if (brackets.length) throw Error("Incomplete statement.");
}

/** Candidate is parsed before the response's logical EOF is passed to the SDK. */
export function verifyModelSource(raw:string, previous?:string) {
  checkText(raw,true);
  const source=previous==null ? raw : mergeStatements(previous,raw);
  checkText(source,true);
  const statements=split(tokenize(source));
  const parsed=parser.parse(source);
  const issue=parsed.meta.errors.find(e=>e.severity!=="warning");
  if (issue) throw Error(issue.message);
  if (!parsed.root || !statements.some(statement=>statement.id==="root")) throw Error("Define a root component.");
  if (parsed.meta.incomplete || parsed.meta.unresolved.length) throw Error("Missing or incomplete definition: "+parsed.meta.unresolved.join(", "));
  const types=new Set([...parsed.queryStatements.map(s=>s.statementId), ...parsed.mutationStatements.map(s=>s.statementId)]);
  // In the tolerant parser missing Run args can otherwise be dropped from an
  // Action leaving a subsequent Set executable. Inspect positional AST before
  // rendering the settled document, rather than trying to repair a plan.
  const expressions = new Map(statements.map(s=>[s.id,parseExpression(s.tokens)]));
  type Expr = ReturnType<typeof parseExpression>;
  function action(node:Expr, visited = new Set<string>()):boolean {
    if (node.k==="Null") return true; // optional positional action
    if (node.k==="Ternary") return action(node.then,new Set(visited))&&action(node.else,new Set(visited));
    if (node.k==="Ref") {
      const match=expressions.get(node.n);
      if (visited.has(node.n)||!match) return false;
      visited.add(node.n);return action(match,visited);
    }
    return node.k==="Comp" && (safeSteps.has(node.name) ||
      (node.name==="Action" && node.args.length===1 && node.args[0].k==="Arr" &&
        node.args[0].els.length>0 && node.args[0].els.every(step=>action(step,new Set(visited)))));
  }
  for (const expression of expressions.values()) {
    walkAST(expression, node=>{
      if (node.k!=="Comp") return;
      if (node.name==="Button" && node.args[1] && !action(node.args[1])) throw Error("Button needs a complete supported action.");
      if (node.name==="Run") {
        const arg=node.args[0];
        const id=arg?.k==="RuntimeRef" || arg?.k==="Ref" ? arg.n : "";
        if (node.args.length!==1 || !types.has(id)) throw Error("@Run must name a declared Query or Mutation.");
      }
      if (node.name==="Set" || node.name==="Reset") {
        const ref=node.args[0];
        if (node.args.length!==(node.name==="Set"?2:1)||ref?.k!=="StateRef")
          throw Error("@"+node.name+" expects a state variable"+(node.name==="Set"?" and value.":"."));
        if (!Object.hasOwn(parsed.stateDeclarations,ref.n))
          throw Error("Declare "+ref.n+" before using it as mutable state.");
      }
    });
  }
  for (const query of parsed.queryStatements) {
    if (query.toolAST?.k!=="Str" || !allowedRead.has(query.toolAST.v) || query.refreshAST || !query.complete)
      throw Error("Only a complete, non-polling inventory query is allowed.");
  }
  for (const mutation of parsed.mutationStatements) {
    if (mutation.toolAST?.k!=="Str" || !allowedWrite.has(mutation.toolAST.v))
      throw Error("Only the cabinet lock and lift mutations are allowed.");
  }
  if (parsed.queryStatements.length>2 || parsed.mutationStatements.length>3 || statements.length>40)
    throw Error("Too many cabinet operations or definitions.");
  return source;
}

export async function* modelResponse(mode:"new"|"edit", prompt:string, old:string, signal:AbortSignal) {
  const response=await fetch("./api/one-button",{method:"POST",signal,redirect:"error",cache:"no-store",
    headers:{"Content-Type":"application/json","Accept":"text/event-stream"},
    body:JSON.stringify({mode,prompt,...(mode==="edit"?{source:old}:{})})});
  if (!response.ok) {
    const error=await response.json().catch(()=>({}));
    throw Error(typeof error.error==="string"?error.error:"Model connection failed.");
  }
  if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream"))
    throw Error("No live model is configured for this preview.");
  const reader=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let pending="", raw="", wire=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) throw Error("The model stream ended before completion.");
      wire+=value.byteLength;
      if (wire>256000) throw Error("The model stream was too large.");
      pending+=decoder.decode(value,{stream:true});
      let i:number;
      while ((i=pending.indexOf("\n"))>=0) {
        const line=pending.slice(0,i).trimEnd();pending=pending.slice(i+1);
        if (!line.startsWith("data: ")) continue;
        const event=JSON.parse(line.slice(6));
        if (typeof event.error==="string") throw Error(event.error);
        if (event.done===true) return verifyModelSource(raw,mode==="edit"?old:undefined);
        if (typeof event.delta!=="string") throw Error("Invalid model stream event.");
        raw+=event.delta;
        checkText(raw,false);
        yield event.delta;
      }
    }
  } finally { await reader.cancel().catch(()=>{});reader.releaseLock(); }
}
