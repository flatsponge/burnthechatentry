import { askOpenRouter, FREE_MODEL, isFreeModel, isValidKey, RouterError } from "./openrouter.js";
import {
  asksToClearAll, bindingFingerprint, systemFor, validateProgram, PrizeProgramError, type Prize, type Program, type PrizeKey
} from "./program.js";

export type LiveProvenance = Readonly<{ source: "live"; model: string | null }>;
type ProviderOptions = {
  install(program: Program, provenance: LiveProvenance): void | boolean;
  owns(): readonly Prize[];
  current?(): string;
  isBusy(): boolean;
  canAsk?(): boolean;
  /** Optional state revision: if rotated while a request is in flight, it is stale. */
  epoch?(): number;
};

export function mountProvider(options: ProviderOptions) {
  function element<T extends HTMLElement>(id: string): T {
    const found = document.getElementById(id);
    if (!found) throw new Error("Missing Catch control: " + id);
    return found as T;
  }
  const form = element<HTMLFormElement>("request");
  const input = element<HTMLInputElement | HTMLTextAreaElement>("instruction");
  const trigger = element<HTMLButtonElement>("ask");
  const status = element("provider-status");
  const settingsButton = element<HTMLButtonElement>("open-settings");
  const dialog = element<HTMLDialogElement>("provider");
  const settings = element<HTMLFormElement>("settings");
  const keyField = element<HTMLInputElement>("api-key");
  const modelField = element<HTMLInputElement>("model");
  const closeButton = element<HTMLButtonElement>("close-settings");
  const stop = document.getElementById("stop-request") as HTMLButtonElement | null;
  const forget = document.getElementById("forget-key") as HTMLButtonElement | null;
  const setupStatus = document.getElementById("settings-status");

  let key = "", model = FREE_MODEL, active: AbortController | undefined;
  let disposed = false, presented = false;
  const events = new AbortController();
  const use = { signal: events.signal };
  input.maxLength = 220;
  keyField.type = "password";
  keyField.autocomplete = "off";
  keyField.spellcheck = false;
  modelField.autocapitalize = "none";
  status.setAttribute("role", "status");
  function tell(message: string, type: "loading" | "error" | "ready" = "ready") {
    if (disposed) return;
    status.textContent = message;
    status.dataset.state = type;
  }
  function showSetup(message = "") {
    if (dialog.open) return;
    presented = true;
    keyField.value = "";
    modelField.value = model;
    keyField.placeholder = key ? "Keep current key" : "sk-or-…";
    if (forget) forget.hidden = !key;
    if (setupStatus) setupStatus.textContent = message;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    keyField.focus();
  }
  function closeSetup() {
    keyField.value = "";
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    if (presented) settingsButton.focus({ preventScroll: true });
    presented = false;
  }
  function update() {
    if (options.canAsk) {
      const available = options.canAsk();
      input.disabled = !available;
      trigger.disabled = !available || !!active;
    } else trigger.disabled = !!active;
    settingsButton.disabled = !!active;
    trigger.setAttribute("aria-busy", String(!!active));
    if (stop) {
      stop.hidden = !active;
      stop.disabled = !active;
    }
  }

  settingsButton.addEventListener("click", () => showSetup(), use);
  closeButton.addEventListener("click", closeSetup, use);
  dialog.addEventListener("cancel", () => { keyField.value = ""; }, use);
  dialog.addEventListener("close", () => { keyField.value = ""; }, use);
  forget?.addEventListener("click", () => {
    key = "";
    model = FREE_MODEL;
    closeSetup();
    tell("Key removed from this tab.");
  }, use);

  settings.addEventListener("submit", (event) => {
    event.preventDefault();
    const offered = keyField.value.trim();
    const next = modelField.value.trim() || FREE_MODEL;
    const message = !(offered || key) || (offered && !isValidKey(offered))
      ? "Enter a valid OpenRouter key."
      : !isFreeModel(next) ? "Use openrouter/free or a model ID ending in :free." : "";
    if (message) {
      if (setupStatus) setupStatus.textContent = message;
      else (message.includes("key") ? keyField : modelField).setCustomValidity(message);
      (message.includes("key") ? keyField : modelField).reportValidity();
      return;
    }
    key = offered || key;
    model = next;
    closeSetup();
    tell("OpenRouter ready. Send a request when you’re ready.");
    input.focus({ preventScroll: true });
  }, use);
  for (const field of [keyField, modelField]) field.addEventListener("input", () => {
    field.setCustomValidity("");
    if (setupStatus) setupStatus.textContent = "";
  }, use);
  stop?.addEventListener("click", () => active?.abort(), use);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (disposed || active || (options.canAsk && !options.canAsk())) return;
    if (!key) { showSetup("Add a key to ask the model. Offline examples don’t need one."); return; }
    if (options.isBusy()) { tell("Wait until the claw stops.", "error"); return; }
    const direction = input.value.trim();
    const wantsEmpty = asksToClearAll(direction);
    if (direction.length < 3) { tell("Say which prize should do what.", "error"); input.focus(); return; }
    const owners = [...options.owns()];
    if (!owners.length) { tell("There are no prizes on the tray yet.", "error"); return; }
    const source = options.current?.();
    const startEpoch = options.epoch?.();
    let priorKeys: readonly PrizeKey[] = [];
    if (source) {
      try { priorKeys = validateProgram(source, owners, { allowEmpty: true }).keys; } catch { /* No prior approved graph */ }
    }
    const run = new AbortController();
    active = run;
    update();
    tell("Asking OpenRouter…", "loading");
    let receiving = false;
    try {
      const reply = await askOpenRouter({
        key, model, instruction: direction, system: systemFor(owners, priorKeys, wantsEmpty), signal: run.signal,
        onProgress: (n) => {
          if (!receiving && n > 0) { receiving = true; tell("Receiving the wiring…", "loading"); }
        }
      });
      if (run.signal.aborted || disposed) return;
      if (options.isBusy() || options.current?.() !== source || options.epoch?.() !== startEpoch) {
        tell("The cabinet changed while the model answered. Send a fresh request.", "error");
        return;
      }
      const program = validateProgram(reply.source, options.owns(), { allowEmpty: wantsEmpty });
      if (wantsEmpty && program.keys.length) {
        tell("The model didn’t clear the wiring. Use Clear to remove every switch.", "error");
        return;
      }
      if (options.install(program, { source: "live", model: reply.model }) === false) {
        tell("The cabinet wasn’t ready to accept the wiring.", "error");
        return;
      }
      const changed = bindingFingerprint(program.keys) !== bindingFingerprint(priorKeys);
      tell(!program.keys.length ? "Wires removed. Both prizes are inert." :
        changed ? "Rewired. Click the prize you just bound." : "OpenRouter returned the same bindings.");
    } catch (e) {
      tell(e instanceof RouterError || e instanceof PrizeProgramError ? e.message :
        "Couldn’t apply the answer. Your controls are unchanged.", "error");
    } finally {
      if (active === run) active = undefined;
      if (!disposed) update();
    }
  }, use);

  update();
  return {
    refresh: update,
    cancel() { active?.abort(); },
    dispose() {
      disposed = true;
      active?.abort();
      events.abort();
      key = "";
      keyField.value = "";
    }
  };
}
