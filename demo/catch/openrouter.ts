export const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const FREE_MODEL = "openrouter/free";
const CAP = { source: 2000, bytes: 131_072, prompt: 220, system: 4000, completion: 1800 } as const;

export const isValidKey = (value: string) => /^sk-or-[A-Za-z0-9_-]{12,242}$/.test(value);
export const isFreeModel = (value: string) => value === FREE_MODEL ||
  /^[a-z0-9][a-z0-9._-]{0,62}\/[a-z0-9][a-z0-9._-]{0,120}:free$/.test(value);
const credential = /(?:^|[^A-Za-z0-9_-])(?:sk-or-[A-Za-z0-9_-]{12,}|sk-proj-[A-Za-z0-9_-]{18,}|gh[pousr]_[A-Za-z0-9_]{20,}|fw_[A-Za-z0-9_-]{18,}|AKIA[A-Z0-9]{16})(?![A-Za-z0-9_-])/;
const reported = /^[a-z0-9][a-z0-9._-]{0,69}\/[a-z0-9][a-z0-9._-]{0,120}(?::[a-z0-9_-]{1,14})?$/;
const messages = {
  key: "Add an OpenRouter API key first.",
  model: "Choose openrouter/free or a model ID ending in :free.",
  prompt: "Enter a request between 3 and 220 characters.",
  credential: "Remove the credential from the request before sending.",
  auth: "OpenRouter rejected this key.",
  cost: "The free-only route could not accept this request. No paid fallback was made.",
  busy: "The free route is rate-limited. Try later or choose another free model.",
  stopped: "Stopped. Your controls are unchanged.",
  timeout: "OpenRouter did not finish in time. Your controls are unchanged.",
  network: "Couldn’t reach OpenRouter. Your controls are unchanged.",
  invalid: "OpenRouter did not return a complete answer. Your controls are unchanged.",
  unavailable: "OpenRouter or its provider is unavailable. Your controls are unchanged."
} as const;
type Code = keyof typeof messages;
const statusCodes: Partial<Record<number, Code>> = { 401: "auth", 402: "cost", 403: "auth", 408: "timeout", 429: "busy" };
export class RouterError extends Error {
  constructor(public readonly code: Code) { super(messages[code]); this.name = "RouterError"; }
}
const err = (code: Code) => new RouterError(code);
const status = (value: unknown) => statusCodes[Number(value)] ?? "unavailable";

type Packet = {
  model?: unknown; error?: { code?: unknown };
  choices?: [{ index?: number; delta?: { content?: unknown }; finish_reason?: unknown }];
};
type Reply = { source: string; model: string | null };
export type AskOptions = {
  key: string; model: string; instruction: string; system: string; signal?: AbortSignal;
  onProgress?: (characters: number) => void; request?: typeof fetch; deadlineMs?: number;
};

async function readReply(response: Response, controller: AbortController, onProgress?: (count: number) => void): Promise<Reply> {
  if (!/^text\/event-stream\b/i.test(response.headers.get("content-type") ?? "") || !response.body)
    throw err("invalid");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  controller.signal.addEventListener("abort", cancel, { once: true });
  let pending = "", text = "", bytes = 0, terminal = false, finish: null | string = null;
  let actualModel: string | null = null;
  const consume = (block: string) => {
    const data = block.split(/\r?\n/).flatMap(line => line.startsWith("data:") ? [line.slice(5).replace(/^ /, "")] : []).join("\n");
    if (!data) return;
    if (data === "[DONE]") { terminal = true; return; }
    let packet: Packet;
    try { packet = JSON.parse(data); } catch { throw err("invalid"); }
    if (!packet || typeof packet !== "object" || Array.isArray(packet)) throw err("invalid");
    if (packet.error) throw err(status(packet.error.code));
    if (typeof packet.model === "string" && reported.test(packet.model) && packet.model !== FREE_MODEL) {
      if (actualModel !== null && actualModel !== packet.model) throw err("invalid");
      actualModel = packet.model;
    }
    const choice = packet.choices?.[0];
    if (!choice) return; // Usage/metadata may be sent separately.
    if (choice.index != null && choice.index !== 0) throw err("invalid");
    const content = choice.delta?.content;
    if (content != null && typeof content !== "string") throw err("invalid");
    if (content) {
      if (finish !== null) throw err("invalid");
      text += content;
      if (text.length > CAP.source) throw err("invalid");
    }
    if (choice.finish_reason != null) {
      if (choice.finish_reason !== "stop" || finish !== null) throw err("invalid");
      finish = choice.finish_reason;
    }
  };

  try {
    while (!terminal) {
      const part = await reader.read();
      if (controller.signal.aborted) throw err("stopped");
      if (part.done) {
        pending += decoder.decode();
        break;
      }
      bytes += part.value.byteLength;
      if (bytes > CAP.bytes) throw err("invalid");
      pending += decoder.decode(part.value, { stream: true });
      let sep: RegExpExecArray | null;
      while ((sep = /\r?\n\r?\n/.exec(pending)) && !terminal) {
        consume(pending.slice(0, sep.index));
        pending = pending.slice(sep.index + sep[0].length);
      }
      onProgress?.(text.length);
    }
    // Tolerate an omitted final blank line, not an omitted completion signal.
    if (!terminal && pending.trim()) consume(pending);
    if (!terminal || finish !== "stop" || !text.trim()) throw err("invalid");
    return { source: text, model: actualModel };
  } catch (e) {
    throw e instanceof RouterError ? e : err("invalid");
  } finally {
    controller.signal.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

/** No server, other provider, local runtime, storage or paid fallback. */
export async function askOpenRouter({
  key, model, instruction, system, signal, onProgress, request = globalThis.fetch, deadlineMs = 30_000
}: AskOptions): Promise<Reply> {
  if (!isValidKey(key)) throw err("key");
  if (!isFreeModel(model)) throw err("model");
  const direction = instruction.trim();
  if (direction.length < 3 || direction.length > CAP.prompt) throw err("prompt");
  if (credential.test(direction) || direction.includes(key)) throw err("credential");
  if (!system || system.length > CAP.system || credential.test(system) || system.includes(key)) throw err("invalid");
  if (signal?.aborted) throw err("stopped");

  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; cancel(); }, deadlineMs);
  signal?.addEventListener("abort", cancel, { once: true });

  try {
    const response = await request(OPENROUTER_ENDPOINT, {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store",
      redirect: "error", referrerPolicy: "no-referrer", signal: controller.signal,
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: true,
        // OpenRouter counts reasoning as output. Preserve a small visible
        // reply even on mandatory-reasoning models, without a paid fallback.
        max_completion_tokens: CAP.completion,
        reasoning: { effort: "low" },
        provider: {
          max_price: { prompt: 0, completion: 0, request: 0 },
          data_collection: "deny"
        },
        messages: [{ role: "system", content: system }, { role: "user", content: direction }]
      })
    });
    if (controller.signal.aborted) throw err("stopped");
    if (!response.ok) {
      if (response.body) void response.body.cancel().catch(() => undefined);
      throw err(status(response.status));
    }
    const answer = await readReply(response, controller, onProgress);
    if (controller.signal.aborted) throw err("stopped");
    if (credential.test(answer.source) || answer.source.includes(key)) throw err("invalid");
    return answer;
  } catch (e) {
    if (timedOut) throw err("timeout");
    if (controller.signal.aborted) throw err("stopped");
    throw e instanceof RouterError ? e : err("network");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
