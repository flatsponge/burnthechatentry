import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OpenUIMessage, walk } from "../src/index.js";
import { modelConfig, completionText } from "../demo/crane/model-server.js";
import { verifyModelSource } from "../demo/crane/model-client.js";

const counter = 'root = Card([go])\n$n = 0\ngo = Button("Tap", @Set($n, $n+1))';
const patch = 'go = Button("Tap", @Set($n, $n+7))';
const seq = (d:unknown)=>"data: "+JSON.stringify(d)+"\r\n\r\n";
const choice = (delta:Record<string,string>,finish_reason: string|null=null)=>seq({choices:[{delta,finish_reason}]});
const end = 'data: [DONE]\r\n\r\n';
async function* bytes(text:string,size=4) {
 const b=new TextEncoder().encode(text);
 for(let i=0;i<b.length;i+=size) yield b.subarray(i,i+size);
}
async function raw(text:string, chunk=4) {
 let s="";for await(const part of completionText(bytes(text,chunk))) s+=part;
 return s;
}
test("live route is explicit and never puts remote keys in a URL",()=>{
 assert.equal(modelConfig({}),undefined);
 assert.equal(modelConfig({ONE_BUTTON_LIVE:"1"})?.endpoint.hostname,"127.0.0.1");
 for(const bad of ["file:///tmp/x","http://api.example.com/chat","https://api.example.com/chat","https://user:pass@localhost/chat","http://localhost/chat?key=1"])
  assert.throws(()=>modelConfig({ONE_BUTTON_LIVE:"1",ONE_BUTTON_MODEL_URL:bad}));
 assert.ok(modelConfig({ONE_BUTTON_LIVE:"1",ONE_BUTTON_MODEL_URL:"https://api.example.com/chat",ONE_BUTTON_PROVIDER_KEY:"example"}));
});
test("provider envelope split by bytes preserves only literal OpenUI",async()=>{
 const parts=['root = Card([Button("🍊")])', "\n"];
 const source=choice({role:"assistant"})+choice({reasoning_content:"Private reasoning"})+parts.map(content=>choice({content})).join("")+
     choice({},"stop")+seq({usage:{total_tokens:12},choices:[]})+end;
 for(const chunk of [1,2,7,31,128]) assert.equal(await raw(source,chunk),parts.join(""));
});
test("provider terminator and stop are required, length/filter/error/truncation fail closed",async()=>{
 const d=choice({content:counter});
 for(const s of [d,d+end,d+choice({},"length")+end,d+choice({},"tool_calls")+end,d+choice({},"content_filter")+end,
   seq({error:{message:"secret upstream"}})+end,choice({},"stop")+end,choice({content:"a".repeat(4801)})+choice({},"stop")+end]) {
   await assert.rejects(raw(s,111));
 }
});
test("generated mode accepts verbatim valid fixtures and empty removal",()=>{
 for(const file of ["single","select","ship"]) {
   const text=readFileSync("demo/crane/"+file+".oui","utf8");
   assert.equal(verifyModelSource(text),text);
 }
 assert.equal(verifyModelSource("root = Card([])"),"root = Card([])");
});
test("garbage, unsafe roles, incomplete/unsupported actions and reserved tools cannot settle",()=>{
 for(const s of [
   '', 'Here is a panel.\nroot = Card([])', 'root = Card([]) trailing words', 'root = missing',
   'root=Card([k])\nk=Button("Cut",@Set($n,))', 'root=Card([k])\nk=Button("Cut",@Set($n', 
   'root=Card([Button("Open",@OpenUrl("https://example.test"))])',
   'root=Card([Button("Broken",@Filter(["ok"], "name", "equals", "z"))])',
   'root=Card([Button("Broken",Action([@Run(m),@Set($n,7)]))])\nm=42',
   'root=Card([Button("Broken",@Run(m))])\nm=Mutation("inventory",{})',
   'root=Card([Button("Broken")])\nm=Query("lift",{id:"Frog"},null)',
   'root=Card([Button("Broken")])\nm=Query("inventory",{},null,0.01)',
 ]) assert.throws(()=>verifyModelSource(s),s);
});
test("an edit resolves against existing declarations, retains state, and removal leaves no target",async()=>{
 const message=new OpenUIMessage();
 const get=()=>{ let node;walk(message.frame.root,n=>{if(n.typeName==="Button")node=n;});return node; };
 message.set(counter);
 await message.press(get()!);
 assert.equal(message.frame.state.$n,1);
 assert.match(verifyModelSource(patch,counter),/\$n\+7/);
 message.patch(patch);
 await message.press(get()!);
 assert.equal(message.frame.state.$n,8);
 assert.throws(()=>verifyModelSource('go = Button("Tap", @Set($n,))',message.source));
 assert.equal(message.frame.state.$n,8);
 message.patch("root = Card([])");
 assert.equal(get(),undefined);
 assert.equal(message.frame.state.$n,8);
 message.dispose();
});
test("rollback rehydrates the previous state independently of an interrupted model generation",async()=>{
 const message=new OpenUIMessage();
 message.set(counter);
 let node;walk(message.frame.root,n=>{if(n.typeName==="Button")node=n;});
 await message.press(node!);
 const saved=message.frame.state;
 assert.equal(saved.$n,1);
 async function* failing(){yield 'root=Card([Button("Go",@Set($n,12))])';throw Error("broken stream");}
 await assert.rejects(message.consume(failing()),/broken stream/);
 message.reset(saved);message.set(counter);
 assert.equal(message.frame.state.$n,1);
 message.dispose();
});
