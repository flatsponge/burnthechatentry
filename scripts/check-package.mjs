import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = process.platform === "win32" ? "npm.cmd" : "npm";
const temp = mkdtempSync(join(tmpdir(),"one-button-consumer-"));
const pkg=JSON.parse(readFileSync(join(repo,"package.json"),"utf8"));
const lock=JSON.parse(readFileSync(join(repo,"package-lock.json"),"utf8"));
const noCredentials = Object.fromEntries(Object.entries(process.env)
  .filter(([name])=>!/token|key|secret|password|credential|npm_config_userconfig/i.test(name)));
const opts={env:{...noCredentials,npm_config_userconfig:join(temp,"npmrc"),
  npm_config_registry:"https://registry.npmjs.org/", ...(process.env.PACKAGE_OFFLINE==="1"?{npm_config_offline:"true"}:{})}};
function npm(cwd,...args){ return execFileSync(bin,args,{cwd,...opts,encoding:"utf8",stdio:["ignore","pipe","inherit"]}); }
try {
  npm(repo,"run","build:lib");
  const pack=JSON.parse(npm(repo,"pack","--ignore-scripts","--json","--pack-destination",temp))[0];
  const files=new Set(pack.files.map(f=>f.path));
  for (const required of ["package.json","README.md","THIRD_PARTY_NOTICES.md","docs/SPEC.md","docs/OPENUI-RECIPES.md","docs/LIVE-MODEL.md","dist/index.js","dist/index.d.ts"]) assert.ok(files.has(required),required);
  for (const f of files) assert.ok(f.startsWith("dist/")||["package.json","README.md","THIRD_PARTY_NOTICES.md","docs/SPEC.md","docs/OPENUI-RECIPES.md","docs/LIVE-MODEL.md"].includes(f),f);
  const versions=Object.fromEntries(["@babylonjs/core","@babylonjs/gui","typescript"].map(name=>[name,lock.packages["node_modules/"+name].version]));
  writeFileSync(join(temp,"package.json"),JSON.stringify({name:"installed-one-button-check",private:true,type:"module",
    dependencies:{[pkg.name]:"file:"+pack.filename,...versions}}));
  npm(temp,"install","--ignore-scripts","--no-audit","--no-fund");
  const smoke=`
import assert from "node:assert/strict";
import { OpenUIMessage, walk, attachDeck, attachFullscreen, attachMesh, openuiBabylonLibrary } from "${pkg.name}";
const message = new OpenUIMessage();
message.set('root = Card([b])\\n$n = 0\\nb = Button("Inc", @Set($n, $n+1))');
const nodes = [];
walk(message.frame.root, n => { if (n.typeName === "Button") nodes.push(n); });
assert.equal(nodes.length,1);
await message.press(nodes[0]);
assert.equal(message.frame.state.$n,1);
for (const project of [attachDeck,attachFullscreen,attachMesh]) assert.equal(typeof project,"function");
message.dispose();
const standard=new OpenUIMessage({library:openuiBabylonLibrary});
standard.set('root = Stack([TextContent("Portable UI", "large-heavy")])');
const labels=[];
walk(standard.frame.root,n=>{if(n.typeName==="TextContent")labels.push(n.props.text);});
assert.deepEqual(labels,["Portable UI"]);
standard.dispose();
`;
  writeFileSync(join(temp,"check.mjs"),smoke);
  execFileSync(process.execPath,["check.mjs"],{cwd:temp,stdio:"inherit"});
  writeFileSync(join(temp,"check.ts"),`import {OpenUIMessage, attachDeck, openuiBabylonLibrary, type Frame} from "${pkg.name}";
export const m = new OpenUIMessage({library:openuiBabylonLibrary});
export const render = attachDeck;
export const f: Frame = m.frame;`);
  npm(temp,"exec","--no","--","tsc","--strict","--skipLibCheck","--module","NodeNext","--moduleResolution","NodeNext","--target","es2022","--noEmit","check.ts");
  console.log("Packed/installable:",pack.filename,pack.size+" bytes; clean consumer import, literal button event, stock recipe and strict TypeScript declarations pass.");
} finally { rmSync(temp,{recursive:true,force:true}); }
