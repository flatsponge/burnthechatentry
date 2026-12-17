import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { systemPrompt } from "./model-prompt.js";

const route = "/api/one-button";
const maxRequest = 10000;
const maxProgram = 4800;
const maxWire = 750000;
const computeTimeout=60_000;
type Env = Record<string, string | undefined>;
type RequestBody = { mode: "new" | "edit"; prompt: string; source?: string };
type Config = { endpoint: URL; model: string; key?: string };
class PublicError extends Error { constructor(readonly status: number, message: string) { super(message); } }

export function modelConfig(env: Env): Config | undefined {
  if (env.ONE_BUTTON_LIVE !== "1") return;
  const endpoint = new URL(env.ONE_BUTTON_MODEL_URL || "http://127.0.0.1:8894/v1/chat/completions");
  const model = env.ONE_BUTTON_MODEL || "local";
  if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash)
    throw Error("Set ONE_BUTTON_MODEL_URL to an explicit HTTP(S) chat completions endpoint without credentials or URL parameters.");
  const loopback = ["127.0.0.1","localhost","[::1]"].includes(endpoint.hostname);
  const key = env.ONE_BUTTON_PROVIDER_KEY;
  if (!loopback && (!key || endpoint.protocol !== "https:"))
    throw Error("Remote inference requires an explicit server-side ONE_BUTTON_PROVIDER_KEY and HTTPS.");
  if (!/^[\w.:\-\/]{1,140}$/.test(model)) throw Error("Invalid ONE_BUTTON_MODEL identifier.");
  return {endpoint, model, key};
}

export async function* completionText(body: AsyncIterable<Uint8Array>) {
  const decoder = new TextDecoder("utf-8",{fatal:true});
  let pending = "", wire = 0, bytes = 0, done = false;
  let outcome: string | null = null;
  const encoder = new TextEncoder();
  for await (const chunk of body) {
    wire += chunk.byteLength;
    if (wire > maxWire) throw Error("Provider stream was too large.");
    pending += decoder.decode(chunk,{stream:true});
    let newline: number;
    while ((newline=pending.indexOf("\n"))>=0) {
      const line=pending.slice(0,newline).trimEnd();
      pending=pending.slice(newline+1);
      if (!line.startsWith("data:")) continue;
      const data=line.slice(5).trimStart();
      if (data==="[DONE]") { done=true; break; }
      const parsed = JSON.parse(data);
      if (parsed.error) throw Error("Provider declined the completion.");
      const choice=parsed.choices?.[0];
      if (!choice) continue; // optional usage-only SSE event
      if (choice.finish_reason != null) outcome=String(choice.finish_reason);
      const delta=choice.delta?.content;
      if (delta==null || delta==="") continue; // role or internal reasoning is not program text
      if (typeof delta !== "string") throw Error("Invalid provider content chunk.");
      bytes+=encoder.encode(delta).byteLength;
      if (bytes>maxProgram) throw Error("Generated program exceeded the byte limit.");
      yield delta;
    }
    if (done) break;
  }
  if (!done || outcome !== "stop" || bytes===0)
    throw Error("Provider did not finish a complete program.");
}

function parseBody(value: unknown): RequestBody {
  if (typeof value !== "object" || value==null || Array.isArray(value)) throw new PublicError(400,"Expected a JSON request.");
  const { mode, prompt, source } = value as Partial<RequestBody>;
  if ((mode!=="new"&&mode!=="edit") || typeof prompt!=="string" || !prompt.trim() || prompt.length>460)
    throw new PublicError(400,"Enter a request of 1–460 characters.");
  if (mode==="edit" && (typeof source!=="string" || !source.trim() || new TextEncoder().encode(source).length>maxProgram))
    throw new PublicError(400,"Edit needs an existing program under 4,800 UTF-8 bytes.");
  return { mode, prompt:prompt.trim(), ...(mode==="edit"?{source}:{}) };
}

async function requestJson(req: IncomingMessage) {
  let total=0;
  let data="";
  // Bound requests, including chunked ones; do not destroy the socket before
  // responding to a rejected size.
  const decoder=new TextDecoder("utf-8",{fatal:true});
  try {
    for await (const chunk of req.iterator({destroyOnReturn:false})) {
      total+=chunk.byteLength;
      if (total>maxRequest) throw new PublicError(413,"Request too large.");
      data+=decoder.decode(chunk,{stream:true});
    }
    return JSON.parse(data+decoder.decode());
  } catch (error) {
    if (error instanceof PublicError) throw error;
    throw new PublicError(400,"Invalid JSON.");
  }
}

function json(res: ServerResponse,status: number,value: unknown) {
  res.statusCode=status;
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.end(JSON.stringify(value));
}

function originOK(req: IncomingMessage) {
  if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") return false;
  const origin=req.headers.origin;
  const host=req.headers.host;
  if (!host||!origin) return false;
  try { return new URL(origin).origin===("http://"+host) && ["127.0.0.1","localhost","[::1]"].includes(new URL(origin).hostname); }
  catch { return false; }
}

export function oneButtonModel(env: Env): Plugin {
  const config=modelConfig(env);
  if (!config) return {name:"one-button-model-disabled"};
  let active=false;
  async function handle(req:IncomingMessage,res:ServerResponse) {
    if (!originOK(req)) { json(res,403,{error:"Use the localhost browser origin."}); return; }
    if (req.method!=="POST") { json(res,405,{error:"Use POST for generation."}); return; }
    if (req.headers["content-type"]?.split(";")[0]!=="application/json") { json(res,415,{error:"Expected JSON."}); return; }
    if (active) { json(res,429,{error:"One completion at a time."}); return; }
    active=true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),computeTimeout);
    req.setTimeout(8000,()=>req.destroy());
    const close=()=>controller.abort();
    res.once("close",close);
    try {
      const {mode,prompt,source}=parseBody(await requestJson(req));
      req.setTimeout(0);
      const messages=[{role:"system",content:systemPrompt},
        {role:"user",content:mode==="new"
          ? "NEW PANEL. "+prompt
          : "EDIT. Change only what the request asks for.\nCurrent program:\n"+source+"\nRequest:\n"+prompt}];
      const result=await fetch(config!.endpoint,{method:"POST",redirect:"error",signal:controller.signal,
        headers:{"Content-Type":"application/json","Accept":"text/event-stream",...(config!.key?{Authorization:"Bearer "+config!.key}:{})},
        // No provider tool calls. The host consumes only model-generated OpenUI text.
        body:JSON.stringify({model:config!.model,messages,stream:true,temperature:0,max_tokens:380,chat_template_kwargs:{enable_thinking:false}})});
      if (result.status===503) throw new PublicError(503,"The model is still loading or unavailable. Try again when it is ready.");
      if (!result.ok || !result.body || !result.headers.get("content-type")?.includes("text/event-stream"))
        throw new PublicError(502,"The configured model did not send a streaming completion.");
      req.setTimeout(0);
      res.setHeader("Content-Type","text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control","no-store, no-transform");
      res.setHeader("X-Content-Type-Options","nosniff");
      for await (const delta of completionText(result.body as unknown as AsyncIterable<Uint8Array>)) {
        // JSON escaping is transport only; the client recovers verbatim text.
        if (!res.write("data: "+JSON.stringify({delta})+"\n\n")) {
          await new Promise<void>((resolve,reject)=>{
            const finish=()=>{ controller.signal.removeEventListener("abort",abort);resolve(); };
            const abort=()=>{ res.removeListener("drain",finish); reject(Error("Stopped.")); };
            if (controller.signal.aborted) { abort();return; }
            res.once("drain",finish); controller.signal.addEventListener("abort",abort,{once:true});
          });
        }
      }
      res.end("data: {\"done\":true}\n\n");
    } catch (error) {
      if (res.destroyed) return;
      const status=error instanceof PublicError ? error.status : 502;
      const message=error instanceof PublicError ? error.message :
        controller.signal.aborted ? "Model timed out or was stopped." : "Model connection or output failed. No incomplete program was applied.";
      if (res.headersSent) res.end("data: "+JSON.stringify({error:message})+"\n\n");
      else json(res,status,{error:message});
    } finally {
      clearTimeout(timeout);res.removeListener("close",close);active=false;
    }
  }
  const install=(server: ViteDevServer|PreviewServer)=>{
    server.middlewares.use((req,res,next)=>{
      if (req.url!==route) {next();return;}
      void handle(req,res);
    });
  };
  return {name:"one-button-model",configureServer:install,configurePreviewServer:install};
}
