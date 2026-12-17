// Level 1 comparator adapted from Thesys' MIT-licensed reference runner.
// Copyright (c) 2011–2024 Thesys Inc. See ./upstream/LICENSE and ./upstream/README.md.
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import {
  createLibrary, createParser, createStore, createStreamingParser, defineComponent, defineFunction,
  defineAction, evaluate, evaluateRoot, jsonToOpenUI, markReactive, mergeStatements, type ActionEvent,
  type ElementNode, type EvaluationContext, type LibraryJSONSchema, type OpenUIError, type ParseResult
} from "@openuidev/lang-core";
import { Button } from "@babylonjs/gui/2D/controls/button.js";
import { InputText } from "@babylonjs/gui/2D/controls/inputText.js";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { OpenUIMessage, validateField, signalTheme, type BabylonLibrary, type Adapter } from "../src/index.js";
import { layout } from "../src/layout.js";
import { ControlTree } from "../src/controls.js";

type Dict = Record<string, unknown>;
type Call = { description?: string; params: { properties?: Dict } };
type Spec = {
  root: string;
  schema: { $defs: Record<string, { properties?: Dict }>; functions?: Record<string, Call> };
  components: Record<string, { signature: string; description: string }>;
};
const { library: spec, cases } = JSON.parse(fs.readFileSync(new URL("./upstream/cases.json", import.meta.url), "utf8")) as {
  library: Spec; cases: Record<string, Record<string, string>>;
};
const schema = spec.schema as unknown as LibraryJSONSchema;
const adapters: Record<string, Adapter> = {
  Stack: "stack", Card: "card", Text: "text", Tag: "badge", Metric: "metric", Button: "button",
  Form: "form", Input: "input", Select: "radio", SelectItem: "option", Table: "table", Col: "column"
};


/** Implementations of library.json's functions, which a client supplies. */
const FUNCTIONS: Record<string, (args: Dict) => unknown> = {
  Upper: ({ text }) => String(text ?? "").toUpperCase(),
};

// Parsing uses library.json's schema as it is (`toJSONSchema`). Evaluation only needs each
// component's prop keys, with the reactive mark on bindable props (signature `$binding<`).
const library: BabylonLibrary = {
  ...createLibrary({
    functions: [defineFunction({ name: "Upper", description: "Uppercase", params: z.object({ text:z.string() }),
      returns: z.string(), fn: ({ text }) => text.toUpperCase() })],
    actions: [defineAction({ name: "CopyToClipboard", description: "Test event only", params: z.object({ text:z.string() }) })],
    components: Object.entries(spec.components).map(([name, { signature, description }]) => {
      const bindable = new Set([...signature.matchAll(/(\w+)\??: \$binding</g)].map((m) => m[1]));
      const props = Object.keys(spec.schema.$defs[name].properties ?? {}).map((key) => {
        const s = z.any();
        if (bindable.has(key)) markReactive(s);
        return [key, s];
      });
      return defineComponent({
        name,
        description,
        props: z.object(Object.fromEntries(props)),
        component: adapters[name],
      });
    }),
    root: spec.root,
  }),
  toJSONSchema: () => schema,
};
const functions = Object.fromEntries(
  Object.entries(spec.schema.functions ?? {}).map(([name, f]) => [
    name,
    { ...f, fn: FUNCTIONS[name] },
  ]),
);
const actionParams = Object.fromEntries(
  Object.entries(schema.actions ?? {}).map(([name, a]) => [
    name,
    Object.keys((a as Call).params.properties ?? {}),
  ]),
);
const json = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a: unknown, b: unknown) => isDeepStrictEqual(json(a), json(b));

// ─── Summary (README, "How the tree is summarized") ───

type Ev = (ast: unknown) => unknown;

function summarizeAction(s: Dict, ev: Ev): Dict {
  switch (s.type) {
    case "continue_conversation":
      return {
        action: "ToAssistant",
        args: s.context == null ? [s.message] : [s.message, s.context],
      };
    case "open_url":
      return { action: "OpenUrl", args: [s.url] };
    case "set":
      return { action: "Set", args: [s.target, ev(s.valueAST) ?? null] };
    case "reset":
      return { action: "Reset", args: s.targets };
    case "run":
      return { action: "Run", args: [s.statementId] };
    default: {
      const params = (s.params as Dict) ?? {};
      const keys = actionParams[s.name as string] ?? Object.keys(params);
      return { action: s.name, args: keys.map((k) => summarize(params[k], ev)) };
    }
  }
}

function summarize(v: unknown, ev: Ev): unknown {
  if (v == null || typeof v !== "object") return v ?? null;
  if (Array.isArray(v)) return v.map((x) => summarize(x, ev));
  const o = v as Dict;
  if (o.type === "element") {
    const props = Object.entries(o.props as Dict)
      .map(([k, pv]) => [k, summarize(pv, ev)])
      .filter(([, s]) => s !== null);
    return { type: o.typeName, props: Object.fromEntries(props) };
  }
  if (Array.isArray(o.steps))
    return { actions: (o.steps as Dict[]).map((s) => summarizeAction(s, ev)) };
  if (o.__reactive === "assign") return { $binding: o.target };
  return Object.fromEntries(Object.entries(o).map(([k, pv]) => [k, summarize(pv, ev)]));
}

/** The canonical result at stream end, plus the evaluated tree for the roundtrip check. */
function evaluateResult(result: ParseResult) {
  const store = createStore();
  store.initialize(result.stateDeclarations ?? {}, {});
  // At stream end no fetch has returned: a query reads its defaults, a mutation is idle.
  const ctx: EvaluationContext = {
    getState: (name) => store.get(name) ?? null,
    resolveRef: (name) => {
      const q = result.queryStatements.find((s) => s.statementId === name);
      if (q) return q.defaultsAST ? evaluate(q.defaultsAST, ctx) : null;
      const m = result.mutationStatements.some((s) => s.statementId === name);
      return m ? { status: "idle", data: null, error: null } : null;
    },
    functions,
    actions: schema.actions,
  };
  const runtimeErrors: OpenUIError[] = [];
  const tree = evaluateRoot(result, { ctx, library, store, errors: runtimeErrors });
  // The error objects of language.md, section 8.3.
  const errorObjects = [
    ...result.meta.errors.map((e) => ({ source: "parser", ...e, path: e.path || undefined })),
    ...runtimeErrors,
  ];
  return {
    tree,
    root: summarize(tree, (ast) => evaluate(ast as never, ctx)),
    errors: errorObjects.map(({ code, statementId }) => ({ code, statementId })),
    errorObjects,
    unresolved: result.meta.unresolved,
    orphans: result.meta.orphaned,
    incomplete: result.meta.incomplete,
    state: json(result.stateDeclarations ?? {}),
  };
}

// ─── Comparison (README, "Comparison") ───

/**
 * Each expected entry claims its own actual entry that agrees on the keys it lists, so an
 * `errors` entry without `statementId` matches any statement. Entries listing more keys go first.
 */
function claims(expected: Dict[], actual: object[]): boolean {
  const pool = [...actual] as Dict[];
  return [...expected]
    .sort((a, b) => Object.keys(b).length - Object.keys(a).length)
    .every((e) => {
      const i = pool.findIndex((a) => Object.entries(e).every(([k, v]) => same(v, a[k] ?? null)));
      return i !== -1 && pool.splice(i, 1).length === 1;
    });
}

const asSet = (xs: unknown) => (Array.isArray(xs) ? [...new Set(xs)].sort() : xs);
const COMPARE: Record<string, (want: unknown, got: unknown) => boolean> = {
  root: same,
  errors: (w, g) =>
    (w as Dict[]).length === (g as Dict[]).length && claims(w as Dict[], g as Dict[]),
  unresolved: (w, g) => same(asSet(w), asSet(g)),
  orphans: (w, g) => same(asSet(w), asSet(g)),
  incomplete: same,
  state: same,
  statements: same,
  errorObjects: (w, g) => claims(w as Dict[], g as Dict[]),
};
const OPTIONAL = ["state", "statements", "errorObjects"];

function check(id: string, expected: Dict, result: ParseResult, statements?: string[]): string[] {
  const actual: Dict = { ...evaluateResult(result), statements };
  const diffs = Object.entries(COMPARE)
    .filter(([k, ok]) => (k in expected || !OPTIONAL.includes(k)) && !ok(expected[k], actual[k]))
    .map(
      ([k]) => `${k}: expected ${JSON.stringify(expected[k])}, got ${JSON.stringify(actual[k])}`,
    );

  if (id.includes("-roundtrip-") && actual.tree) {
    const text = jsonToOpenUI(actual.tree as ElementNode, library);
    const again = evaluateResult(parse(text)).root;
    if (!same(again, expected.root))
      diffs.push(`roundtrip: ${JSON.stringify(text)} parses to ${JSON.stringify(again)}`);
  }
  return diffs;
}

// ─── Running a case ───

const parse = (text: string) => createParser(schema, spec.root).parse(text);

function runProgram(id: string, files: Record<string, string>): string[] {
  const expected = JSON.parse(files["expected.json"]) as Dict;

  if (files["chunks.json"]) {
    const chunks = JSON.parse(files["chunks.json"]) as string[];
    const parser = createStreamingParser(schema, spec.root);
    chunks.forEach((chunk, i) => parser.push(chunk, i === chunks.length - 1));
    return [
      ...check(id, expected, parser.getResult(true)).map((d) => `streamed ${d}`),
      ...check(id, expected, parse(chunks.join(""))).map((d) => `batch ${d}`),
    ];
  }

  const patch = files["patch.oui"];
  if (patch === undefined) return check(id, expected, parse(files["input.oui"]));
  const merged = mergeStatements(files["input.oui"], patch);
  const statements = merged.split("\n").flatMap((l) => /^(\$?\w+)\s*=(?!=)/.exec(l)?.[1] ?? []);
  return check(id, expected, parse(merged), statements);
}

function runValidation(files: Record<string, string>): string[] {
  const { cases } = JSON.parse(files["validation.json"]) as {
    cases: { rules: unknown; value: unknown; valid: boolean }[];
  };
  return cases.flatMap(({ rules, value, valid }, i) => {
    const error = validateField(value, rules);
    if ((error === undefined) === valid) return [];
    return [
      `case ${i} ${JSON.stringify(rules)} ${JSON.stringify(value)}: got ${JSON.stringify(error)}`,
    ];
  });
}

// Level 2: use retained Babylon controls and the same event handlers as the demo.
// No deduplication of tool calls: extra work across the two projections is a failure.
type Steps = {
  interactions: ({ tool: string; result: unknown } | { click: string } | { type: [string, string] })[];
  expected: { events?: Dict[]; state?: Dict; toolCalls?: unknown[] };
};
async function interact(program: string, { interactions, expected }: Steps) {
  const events: ActionEvent[] = [], calls: unknown[] = [];
  const results = new Map<string, unknown>();
  const tools: Record<string, (args: Dict) => Promise<unknown>> = {};
  for (const s of interactions) if ("tool" in s) {
    if (!results.has(s.tool)) results.set(s.tool, s.result);
    tools[s.tool] = async args => { calls.push({ tool: s.tool, args }); return results.get(s.tool); };
  }
  const msg = new OpenUIMessage({ library, tools, onAction: event => events.push(event) });
  const trees = [0, 1].map(() => new ControlTree(new Container(), msg, signalTheme));
  msg.subscribe(() => trees.forEach(tree => tree.render(layout(msg, 375))));
  try {
    msg.set(program);
    await wait(0);
    for (const [i, s] of interactions.entries()) {
      if ("tool" in s) { results.set(s.tool, s.result); continue; }
      const id = "type" in s ? s.type[0] : s.click;
      const target = trees[i % 2].records.find(record =>
        record.box.node?.statementId === id && (record.control instanceof InputText || record.control instanceof Button));
      assert.ok(target, "Mounted native control " + id);
      if ("type" in s) {
        assert.ok(target.control instanceof InputText);
        target.control.text = s.type[1];
      } else {
        assert.ok(target.control instanceof Button);
        target.control.onPointerClickObservable.notifyObservers({} as never);
      }
      await wait(0);
    }
    assert.equal(events.length, (expected.events ?? []).length);
    for (const [i, event] of (expected.events ?? []).entries()) for (const [key, value] of Object.entries(event)) {
      assert.deepEqual(json(events[i][key as keyof ActionEvent] ?? null), value, key);
    }
    for (const [key, value] of Object.entries(expected.state ?? {})) assert.deepEqual(msg.frame.state[key], value);
    if (expected.toolCalls) assert.deepEqual(json(calls), expected.toolCalls);
  } finally {
    trees.forEach(t => t.dispose()); msg.dispose();
  }
}
for (const [id, files] of Object.entries(cases)) {
  test("OpenUI L1 " + id, () => {
    const diffs = files["validation.json"] ? runValidation(files) : runProgram(id, files);
    assert.deepEqual(diffs, []);
  });
  if (files["interactions.json"]) test("OpenUI L2 native " + id, () =>
    interact(files["input.oui"], JSON.parse(files["interactions.json"])));
}
