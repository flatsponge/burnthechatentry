import {
  autoClose, dataSources, split, tokenize, isElementNode, isReactiveAssign, jsonToOpenUI, mergeStatements, parseRules, parseStructuredRules,
  resolveStateField, validate, type ActionEvent, type ActionPlan, type ElementNode,
  type OpenUIError, type ParseResult, type StateField
} from "@openuidev/lang-core";
import {
  createRendererRuntime, type RendererCallbacks, type RendererRuntime,
  type RendererTree, type RendererView, type ToolProviderInput
} from "@openuidev/lang-core/runtime";
import { babylonLibrary, type BabylonLibrary } from "./library.js";
import { openuiCompatibilityId } from "./react-lang/schema.js";

export interface MessageOptions extends RendererCallbacks {
  library?: BabylonLibrary;
  initialState?: Record<string, unknown>;
  tools?: ToolProviderInput;
  /** Optional fail-closed read/write boundary. Computed tool names are rejected when set. */
  authorizeTool?: (kind: "query" | "mutation", literal: string) => boolean;
  /** Treat absent components as an observable diagnostic, never executable code. */
  onUnknownComponent?: (error: OpenUIError) => void;
}

export interface Frame extends RendererTree {
  readonly source: string;
  readonly policyError?: string;
  readonly streaming: boolean;
  readonly state: Record<string, unknown>;
  readonly errors: readonly OpenUIError[];
  readonly parse: ParseResult | null;
  readonly revision: number;
}

export type Listener = (frame: Frame) => void;
type Field = { node: ElementNode; form?: string };
const fieldKey = (node: ElementNode, form?: string) => JSON.stringify([form, node.props.name]);
const fieldTypes = new Set(["input", "slider", "radio", "checkbox", "select"]);

/** Visit only evaluated components. A string that looks like a component is just a string. */
export function walk(value: unknown, visit: (node: ElementNode) => void): void {
  if (Array.isArray(value)) {
    for (const child of value) walk(child, visit);
  } else if (isElementNode(value)) {
    visit(value);
    for (const child of Object.values(value.props)) walk(child, visit);
  }
}

export function validateField(value: unknown, rules: unknown): string | undefined {
  const parsed = Array.isArray(rules) ? parseRules(rules) : parseStructuredRules(rules);
  return validate(value, parsed.filter(rule =>
    ["required", "email", "url", "numeric", "min", "max", "minLength", "maxLength", "pattern"].includes(rule.type)
  ), {
    url: candidate => {
      if (candidate == null || candidate === "" ||
        (typeof candidate === "object" && !Object.keys(candidate).length)) return;
      try {
        if (new URL(String(candidate)).hostname) return;
      } catch { /* absolute URLs only */ }
      return "Please enter a URL with a host";
    }
  });
}

/**
 * One OpenUI message owns one runtime. Surfaces only project evaluated frames.
 * They never create stores, run queries, or call commit().
 */
export class OpenUIMessage {
  readonly library: BabylonLibrary;
  private runtime!: RendererRuntime;
  private view!: RendererView;
  private release!: () => void;
  private text = "";
  private active = true;
  private mounted = false;
  private busy = false;
  private dirty = false;
  private queued = false;
  private disposed = false;
  private rev = 0;
  private generation = 0;
  private current!: Frame;
  private members = new WeakSet<ElementNode>();
  private partialId?: string;
  private origins?: ReturnType<typeof dataSources>;
  private inputErrors = new Map<string, string>();
  private uiValues = new Map<string, unknown>();
  private scopes = new Map<string, Field>();
  private sinks = new Set<Listener>();
  private errors: OpenUIError[] = [];
  private lastSaved?: Record<string, unknown>;

  constructor(private readonly options: MessageOptions = {}) {
    this.library = options.library ?? babylonLibrary;
    this.initialize();
  }

  private initialize(initialState = this.options.initialState) {
    const tools = this.options.tools;
    // A generated name must never dispatch an inherited JS method on a tool map.
    const provider: ToolProviderInput = tools && typeof tools.callTool === "function"
      ? tools : Object.assign(Object.create(null), tools);
    let first = true;
    const callbacks: RendererCallbacks = {
      onAction: event => this.options.onAction?.(this.withScope(event)),
      onStateUpdate: value => {
        if (value === this.lastSaved) return;
        this.lastSaved = value;
        this.options.onStateUpdate?.(value);
      },
      onError: errors => {
        this.errors = errors;
        for (const error of errors) if (error.code === "unknown-component") this.options.onUnknownComponent?.(error);
        this.options.onError?.(errors);
        if (!this.busy) this.invalidate();
      },
      onParseResult: result => this.options.onParseResult?.(result)
    };
    this.runtime = createRendererRuntime({
      library: this.library,
      // Restore only once; later streaming defaults cannot overwrite a user's edit.
      initialState: () => first ? initialState : undefined,
      toolProvider: () => provider,
      callbacks: () => callbacks
    });
    this.release = this.runtime.subscribe(() => this.invalidate());
    this.refresh();
    first = false;
  }

  get frame() { return this.current; }
  get source() { return this.text; }

  subscribe(listener: Listener): () => void {
    this.sinks.add(listener);
    listener(this.frame);
    return () => { this.sinks.delete(listener); };
  }

  /** Replace the current response, not the message. Keeps edits and native control identities. */
  set(source: string, streaming = false) {
    this.generation++;
    return this.apply(source, streaming);
  }

  private apply(source: string, streaming: boolean) {
    if (this.disposed) throw new Error("Message disposed");
    this.text = source;
    this.active = streaming;
    this.refresh();
    return this.frame;
  }

  /** Start another independent message, retaining attached surfaces, not state or tools in flight. */
  reset(initialState?: Record<string, unknown>) {
    this.generation++;
    if (this.disposed) throw new Error("Message disposed");
    this.release();
    this.runtime.unmount();
    this.mounted = false;
    this.text = "";
    this.active = true;
    this.inputErrors.clear();
    this.uiValues.clear();
    this.errors = [];
    this.initialize(initialState);
  }

  push(chunk: string) {
    if (!this.active) this.reset();
    return this.set(this.text + chunk, true);
  }

  finish() { return this.set(this.text, false); }

  patch(source: string) {
    if (this.active) throw new Error("Finish streaming before merging a patch");
    if (autoClose(source).wasIncomplete || /=\s*$/.test(source)) throw new Error("Complete the statement before applying a patch");
    return this.set(mergeStatements(this.text, source));
  }

  /** The language's tree serializer. Use .source, not this snapshot, to keep Query/Mutation. */
  serialize() {
    const parsed = this.frame.parse;
    return parsed?.root ? jsonToOpenUI(parsed.root, this.library, { stateDeclarations: parsed.stateDeclarations }) : "";
  }

  /** Raw OpenUI text or UTF-8 chunks. Extract provider-specific SSE envelopes upstream. */
  async consume(source: AsyncIterable<string | Uint8Array>, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (this.text || !this.active) this.reset();
    const generation = ++this.generation;
    const decoder = new TextDecoder();
    for await (const chunk of source) {
      signal?.throwIfAborted();
      if (generation !== this.generation) return this.frame;
      const delta = typeof chunk === "string" ? decoder.decode() + chunk : decoder.decode(chunk, { stream: true });
      this.apply(this.text + delta, true);
    }
    signal?.throwIfAborted();
    if (generation !== this.generation) return this.frame;
    return this.apply(this.text + decoder.decode(), false);
  }

  /** Retry failed, settled queries only. */
  retry() { if (!this.active) this.runtime.retry(); }

  private invalidate() {
    if (this.disposed) return;
    this.dirty = true;
    if (this.busy || this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      if (this.dirty && !this.disposed) this.refresh();
    });
  }

  private refresh() {
    if (this.busy) { this.dirty = true; return; }
    this.busy = true;
    try {
      do {
        this.dirty = false;
        let { view, tree } = this.runtime.render(this.text, this.active);
        const parse = this.runtime.getParseResult();
        let policyError: string | undefined;
        // The core provider receives names and arguments, not a read/write bit.
        // onParseResult is too late: commit() may already have fired a Query.
        const policy = this.options.authorizeTool;
        if (policy && parse && !this.active) {
          if (parse.meta.incomplete) policyError = "Incomplete program: tool execution blocked.";
          for (const kind of ["query", "mutation"] as const) {
            const statements = kind === "query" ? parse.queryStatements : parse.mutationStatements;
            for (const { toolAST } of statements ?? []) {
              if (toolAST?.k !== "Str" || !policy(kind, toolAST.v)) {
                policyError = "Blocked " + kind + ": " + (toolAST?.k === "Str" ? toolAST.v : "computed tool name");
                break;
              }
            }
          }
          if (policyError) ({ view, tree } = this.runtime.render("", false));
        }
        this.view = view;
        // mount() performs the first commit. Changes in store/query snapshots schedule another
        // read before we expose the frame, so a newly declared default never flashes as null.
        if (!this.mounted) { this.mounted = true; this.runtime.mount(); }
        else this.runtime.commit();
        if (this.dirty) continue;
        this.members = new WeakSet();
        this.partialId = undefined;
        this.origins = undefined;
        if (parse && this.active) {
          const closed = autoClose(this.text);
          if (closed.wasIncomplete) this.partialId = split(tokenize(closed.text)).at(-1)?.id;
          if (parse.meta.unresolved.length || this.partialId) this.origins = dataSources(parse);
        }
        this.scopes.clear();
        this.collect(tree.root);
        this.current = {
          ...tree, source: this.text, streaming: view.isStreaming, parse, policyError,
          errors: this.errors, state: view.store.getSnapshot(), revision: ++this.rev
        };
        for (const listen of this.sinks) listen(this.current);
      } while (this.dirty);
    } finally { this.busy = false; }
  }

  private collect(value: unknown, form?: string) {
    if (Array.isArray(value)) { for (const item of value) this.collect(item, form); return; }
    if (!isElementNode(value)) return;
    this.members.add(value);
    const adapter = this.library.components[value.typeName]?.component;
    if (adapter === "form") form = String(value.props.name);
    if (fieldTypes.has(adapter)) this.scopes.set(fieldKey(value, form), { node: value, form });
    for (const item of Object.values(value.props)) this.collect(item, form);
  }

  field(node: ElementNode, form?: string): StateField {
    const { view } = this;
    const kind = this.library.components[node.typeName]?.component;
    return resolveStateField(
      kind === "modal" ? "open" : String(node.props.name), kind === "modal" ? node.props.open : node.props.value,
      view.store, view.evaluationContext,
      name => view.getFieldValue(form, name),
      (name, next) => view.setFieldValue(form, kind, name, next)
    );
  }

  change(node: ElementNode, value: unknown, form?: string) {
    if (this.disposed || !this.members.has(node)) return;
    this.inputErrors.delete(fieldKey(node, form));
    this.field(node, form).setValue(value);
    this.invalidate();
  }

  /** Presentation state, shared across surfaces; never serialized or sent to policy tools. */
  uiState(key: string) { return this.uiValues.get(key); }

  setUiState(key: string, value: unknown) {
    if (this.disposed || value === this.uiValues.get(key)) return;
    if (key.startsWith("select:") && value === true) {
      for (const previous of this.uiValues.keys()) if (previous.startsWith("select:")) this.uiValues.delete(previous);
    }
    if (value === undefined) this.uiValues.delete(key);
    else {
      this.uiValues.set(key, value);
      if (this.uiValues.size > 256) this.uiValues.delete(this.uiValues.keys().next().value!);
    }
    this.invalidate();
  }

  private withScope(event: ActionEvent): ActionEvent {
    const name = event.formName;
    const snapshot = this.view.store.getSnapshot();
    const payload = Object.create(null) as Record<string, unknown>;
    if (!name) for (const [key, value] of Object.entries(snapshot)) {
      if (key.startsWith("$")) payload[key] = value;
    }
    for (const { node, form } of this.scopes.values()) {
      if (form !== name) continue;
      const field = this.field(node, form);
      // Page bindings already have their plain $key; named forms also need the local field.
      if (!name && isReactiveAssign(node.props.value)) continue;
      if (field.value !== undefined) payload[field.name] = {
        value: field.value, componentType: this.library.components[node.typeName].component
      };
    }
    return { ...event, formState: name ? { [name]: { ...payload } } : { ...payload } };
  }

  fieldError(node: ElementNode, form?: string) { return this.inputErrors.get(fieldKey(node, form)); }

  canPress(node: ElementNode) {
    if (this.disposed || !this.members.has(node) || node.props.disabled || Array.isArray(node.props.action)) return false;
    if (!this.view.isStreaming) return true;
    const id = node.componentId ?? node.statementId ?? "";
    if (id.split(".")[0] === this.partialId) return false;
    // Unresolved @Run steps may be elided from the partial action plan.
    // Never execute the remaining @Set by itself in that case.
    const origin = this.origins?.components[id];
    if (origin && this.origins) {
      for (const prop of [origin.props.action, origin.props.disabled]) {
        if (!prop) continue;
        const refs = prop.via ?? [];
        if (refs.some(ref => ref === this.partialId || this.current.parse?.meta.unresolved.includes(ref))) return false;
        for (const expr of [prop.expr, ...refs.map(ref => this.origins?.formulas[ref])]) {
          if (!expr) continue;
          const nameToken = tokenize("name")[0].t;
          if (expr.includes("@Run") || tokenize(expr).some(token => token.t === nameToken &&
            "v" in token && this.current.parse?.meta.unresolved.includes(String(token.v)))) return false;
        }
      }
    }
    const steps = (node.props.action as ActionPlan | undefined)?.steps;
    return !!steps?.length && steps.every(step => step.type === "set" || step.type === "reset");
  }

  async press(node: ElementNode, form?: string) {
    if (!this.canPress(node)) return;
    const standard = this.library.id === openuiCompatibilityId;
    const steps = (node.props.action as ActionPlan | undefined)?.steps;
    const validating = !standard || ((node.props.variant == null || node.props.variant === "primary")
      && (!steps || steps.some(s => s.type === "continue_conversation" || s.type === "custom_action"
        || (s.type === "run" && s.refType === "mutation"))));
    if (form && validating) {
      let valid = true;
      for (const [key, field] of this.scopes) {
        if (field.form !== form) continue;
        const error = validateField(this.field(field.node, form).value, field.node.props.rules);
        if (error) { valid = false; this.inputErrors.set(key, error); }
        else this.inputErrors.delete(key);
      }
      if (!valid) { this.invalidate(); return; }
    }
    const action = node.props.action;
    if (action != null && typeof action !== "object") return;
    await this.view.triggerAction(String(node.props.label ?? ""), form, action as ActionPlan | undefined);
  }

  reportRenderError(owner: object, error: unknown, component = "BabylonGUI") {
    this.runtime.setRenderError(owner, error == null ? null : { error, component });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    this.release();
    this.runtime.unmount();
    this.sinks.clear();
  }
}
