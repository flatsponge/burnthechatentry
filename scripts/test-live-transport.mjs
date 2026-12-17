import {execFileSync} from "node:child_process";
const npm = process.platform==="win32"?"npm.cmd":"npm";
const env={...process.env,ONE_BUTTON_LIVE:"1", ONE_BUTTON_MODEL:"local-transport-test",
  ONE_BUTTON_MODEL_URL:"http://127.0.0.1:8894/v1/chat/completions", ONE_BUTTON_PROVIDER_KEY:""};
execFileSync(npm,["run","build:demo"],{env,stdio:"inherit"});
execFileSync(process.execPath,["tests/live-transport-browser.mjs"],{env,stdio:"inherit"});
