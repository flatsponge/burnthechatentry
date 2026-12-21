import assert from "node:assert/strict";
import { test } from "node:test";
import {
  askOpenRouter, FREE_MODEL, OPENROUTER_ENDPOINT, RouterError, type AskOptions
} from "../demo/catch/openrouter.js";

const key = "sk-or-notARealKey012345";
const good: AskOptions = { key, model: FREE_MODEL, instruction: "Make the coin slot control Grab", system: "Only OpenUI, please." };
const encode = new TextEncoder();
const packet = (contents: string, model = "qwen/test:free") => ({
  model, choices: [{ index: 0, delta: { content: contents }, finish_reason: null }],
});
const finish = (finish_reason = "stop") => ({ choices: [{ delta: {}, finish_reason }] });
const event = (obj: unknown) => "data: " + JSON.stringify(obj) + "\r\n\r\n";
const done = "data: [DONE]\r\n\r\n";
const complete = (source = "root = Card([])") => ": heartbeat\r\n\r\n" + event(packet(source)) + event(finish()) + done;
function response(text: string, { step = 5, forever = false } = {}) {
  const arr = encode.encode(text);
  let i = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < arr.length) {
        controller.enqueue(arr.slice(i, Math.min(i + step, arr.length)));
        i += step;
      } else if (!forever) controller.close();
    },
    cancel() { cancelled = true; }
  });
  return { response: new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8" } }),
    cancelled: () => cancelled };
}

test("OpenRouter request is free-only, key confined to the Bearer header, and split UTF-8 SSE stays exact", async () => {
  const source = 'root = Card([a])\na = PartKey("CoinSlot", "Lève", @Run(m))\nm = Mutation("grab", {})';
  const progress: number[] = [];
  const result = await askOpenRouter({
    ...good,
    onProgress: (n) => progress.push(n),
    request: async (url, opts) => {
      assert.equal(url, OPENROUTER_ENDPOINT);
      assert.equal(opts?.redirect, "error");
      assert.equal(opts?.credentials, "omit");
      assert.equal(new Headers(opts?.headers).get("Authorization"), "Bearer " + key);
      const body = JSON.parse(String(opts?.body));
      assert.equal(body.model, "openrouter/free");
      assert.equal(body.stream, true);
      assert.equal(body.max_completion_tokens, 1800);
      assert.deepEqual(body.reasoning, { effort: "low" });
      assert.deepEqual(body.provider.max_price, { prompt: 0, completion: 0, request: 0 });
      assert.equal(body.provider.data_collection, "deny");
      assert.doesNotMatch(String(opts?.body), /notARealKey/);
      return response(complete(source), { step:1 }).response;
    }
  });
  assert.deepEqual(result, { source, model: "qwen/test:free" });
  assert.equal(progress.at(-1), source.length);
});

test("incomplete or erroneous OpenRouter streams never produce a playable program", async () => {
  const outputs: [string, string][] = [
    [event(packet("root = Card([])")) + event(finish()), "invalid"],
    [event(packet("root = Card([])")) + done, "invalid"],
    [event(packet("root = Card([])")) + event(finish("length")) + done, "invalid"],
    [event(packet("partial")) + event({ error: { code: 429, message: key } }) + done, "busy"],
    [event(packet("partial")) + event(packet("more", "other/model:free")) + event(finish()) + done, "invalid"],
    [complete("x".repeat(2001)), "invalid"],
    [complete("returned secret " + key), "invalid"],
    ["data: {not JSON}\r\n\r\n" + done, "invalid"],
    [event(packet("OK")) + event(finish()) + event(packet(" appended text")) + done, "invalid"]
  ];
  for (const [wire, code] of outputs)
    await assert.rejects(askOpenRouter({ ...good, request: async () => response(wire).response }),
      (e: unknown) => e instanceof RouterError && e.code === code && !e.message.includes(key));
});

test("reasoning deltas never appear in OpenUI and cannot masquerade as a complete answer", async () => {
  const hidden = event({model:"recursive/flint-v1.1:free", choices:[{
    index:0,delta:{reasoning:"Thoughts only, never rendered"},finish_reason:null
  }]});
  const visible = "root = Card([])";
  const real = hidden + event(packet(visible,"recursive/flint-v1.1:free")) + event(finish()) + done;
  assert.equal((await askOpenRouter({...good, request:async()=>response(real).response})).source,visible);
  for(const end of ["length","stop"]){
    await assert.rejects(askOpenRouter({...good, request:async()=>response(hidden+event(finish(end))+done).response}),
      (e:unknown)=>e instanceof RouterError&&e.code==="invalid");
  }
});

test("preflight rejects paid routing and secret-in-prompt, provider 429 doesn't leak response, timeout cancels a held stream", async () => {
  const forbidden = async () => { throw new Error("Unwanted network request"); };
  for (const [change, code] of [
    [{ model: "qwen/paid" }, "model"], [{ instruction: "use " + key }, "credential"],
    [{ key: "not-an-api-key" }, "key"]
  ] as const) {
    await assert.rejects(askOpenRouter({ ...good, ...change, request: forbidden }), (e: unknown) =>
      e instanceof RouterError && e.code === code);
  }
  await assert.rejects(askOpenRouter({ ...good, request: async () => new Response(key, { status: 429 }) }),
    (e: unknown) => e instanceof RouterError && e.code === "busy" && !e.message.includes(key));
  const held = response(event(packet("partial setup")), { forever: true });
  await assert.rejects(askOpenRouter({ ...good, request: async () => held.response, deadlineMs: 20 }),
    (e: unknown) => e instanceof RouterError && e.code === "timeout");
  assert.equal(held.cancelled(), true);
});

test("external cancellation leaves no result even if the request wrapper ignores AbortSignal", async () => {
  const controller = new AbortController();
  const held = response(event(packet("partial setup")), { forever: true });
  let cancelled = false;
  await assert.rejects(askOpenRouter({ 
    ...good, request: async () => held.response, signal: controller.signal,
    onProgress: (n) => { if (n > 0) { cancelled = true; controller.abort(); } }
  }), (e: unknown) => e instanceof RouterError && e.code === "stopped");
  assert.equal(cancelled && held.cancelled(), true);
});
