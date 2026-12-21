import { action, createLibrary, createParser, defineComponent, type defineAction } from "@openuidev/lang-core";
import { z } from "zod";
import type { Adapter, BabylonLibrary } from "../../src/library.js";

export const PRIZES = ["Capy", "Frog"] as const;
export type Prize = typeof PRIZES[number];
export type Binding = "grab" | "align-x" | "align-depth";
export type PrizeKey = Readonly<{ toyId: Prize; label: string; binding: Binding }>;
export type Program = Readonly<{ source: string; keys: readonly PrizeKey[] }>;

const prize = defineComponent({
  name: "PrizeKey",
  description: "Bind a won physical prize to one crane action.",
  component: "button" as const,
  props: z.object({ toyId: z.enum(PRIZES), label: z.string(), action: action() })
});
const card = defineComponent({
  name: "Card",
  description: "The complete set of prize bindings.",
  component: "card" as const,
  props: z.object({ children: z.array(prize.ref) })
});
export const prizeLibrary: BabylonLibrary = createLibrary<Adapter, ReturnType<typeof defineAction>>({
  root: "Card", id: "catch-prize-controls", components: [card, prize]
});
const parser = createParser(prizeLibrary.toJSONSchema(), "Card");

export const EMPTY_PROGRAM = "root = Card([])";
const KEY_ID = /^[a-z][A-Za-z0-9_]{0,17}$/;
const LABEL = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\u2019+\u2212.\-]{0,19}$/u;
const caps = {
  source: 2000,
  lines: 5
} as const;
const shape = "That answer wasn’t a complete prize wiring. Your controls are unchanged.";
const target = "That answer tried to wire a prize not in your tray. Your controls are unchanged.";
const unsafe = new Set(["constructor", "prototype", "root", "toString", "valueOf", "hasOwnProperty"]);
export class PrizeProgramError extends Error {
  constructor(public readonly code: "shape" | "target" = "shape") {
    super(code === "target" ? target : shape);
    this.name = "PrizeProgramError";
  }
}
function fail(code: "shape" | "target" = "shape"): never { throw new PrizeProgramError(code); }
function identifier(s: string) { return KEY_ID.test(s) && !unsafe.has(s); }

export function bindingFingerprint(keys: readonly PrizeKey[]): string {
  return keys.map(k => k.toyId + ":" + k.binding).sort().join("|");
}

/**
 * The model emits real OpenUI Lang. Accept a small, deliberately auditable
 * vocabulary first, then independently parse with the official OpenUI parser.
 * Outside a complete optional code fence and surrounding whitespace, the exact
 * provider source is retained. Nothing is hand-wired based on model prose.
 */
export function validateProgram(raw: string, owns: readonly Prize[], { allowEmpty = false } = {}): Program {
  if (typeof raw !== "string" || raw.length > caps.source) fail();
  let source = raw.trim();
  const fenced = /^(\x60{3})(?:openui(?:-lang)?|oui|text)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}$/i.exec(source);
  if (fenced) source = fenced[2].trim();

  const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length || lines.length > caps.lines) fail();
  const root = /^root\s*=\s*Card\s*\(\s*\[([^\[\]]*)\]\s*\)$/.exec(lines[0]);
  if (!root) fail();
  const order = root[1].trim() ? root[1].split(",").map(key => key.trim()) : [];
  if (order.length > 2 || new Set(order).size !== order.length || order.some(id => !identifier(id)) ||
      (!order.length && (!allowEmpty || lines.length !== 1))) fail();

  const labels = new Map<string, { toyId: Prize; label: string; ref: string }>();
  const mutations = new Map<string, Binding>();
  const occupied = new Set<string>();
  for (const line of lines.slice(1)) {
    const assignment = /^([a-z][A-Za-z0-9_]{0,17})\s*=\s*(.+)$/.exec(line);
    if (!assignment || !identifier(assignment[1]) || occupied.has(assignment[1])) fail();
    const [, id, expr] = assignment;
    occupied.add(id);
    const key = /^PrizeKey\s*\(\s*"(Capy|Frog)"\s*,\s*"([^"\\]*)"\s*,\s*@Run\s*\(\s*([a-z][A-Za-z0-9_]{0,17})\s*\)\s*\)$/.exec(expr);
    if (key) {
      const [, toyId, label, ref] = key as RegExpExecArray & [string, Prize, string, string];
      if (!LABEL.test(label) || label !== label.trim() || !identifier(ref)) fail();
      if (!owns.includes(toyId)) fail("target");
      labels.set(id, { toyId, label, ref });
    } else if (/^Mutation\s*\(\s*"grab"\s*,\s*\{\s*\}\s*\)$/.test(expr)) {
      mutations.set(id, "grab");
    } else {
      const aim = /^Mutation\s*\(\s*"align"\s*,\s*\{\s*(?:axis|"axis")\s*:\s*"(x|depth)"\s*\}\s*\)$/.exec(expr);
      if (!aim) fail();
      mutations.set(id, aim[1] === "x" ? "align-x" : "align-depth");
    }
  }

  if (labels.size !== order.length || new Set([...labels.values()].map(item => item.toyId)).size !== labels.size ||
      new Set([...labels.values()].map(item => item.ref)).size !== mutations.size) fail();
  const keys = order.map(id => {
    const key = labels.get(id);
    if (!key) fail();
    const binding = mutations.get(key.ref);
    if (!binding) fail();
    return Object.freeze({ toyId: key.toyId, label: key.label, binding });
  });

  const parsed = parser.parse(source);
  const children: unknown = parsed.root?.props.children;
  if (parsed.root?.typeName !== "Card" || parsed.meta.incomplete || parsed.meta.errors.length ||
      parsed.meta.unresolved.length || parsed.meta.orphaned.length || parsed.meta.statementCount !== lines.length ||
      parsed.queryStatements?.length || parsed.mutationStatements?.length !== mutations.size ||
      !Array.isArray(children) || children.length !== keys.length) fail();
  for (let i = 0; i < keys.length; i++) {
    const props = children[i]?.props;
    if (children[i]?.typeName !== "PrizeKey" || props?.toyId !== keys[i].toyId || props?.label !== keys[i].label ||
        props?.action?.k !== "Comp" || props?.action?.name !== "Run") fail();
  }
  return Object.freeze({ source, keys: Object.freeze(keys) });
}

export const OFFLINE_CAPY = [
  "root = Card([capy])",
  'capy = PrizeKey("Capy", "Grab", @Run(pickup))',
  'pickup = Mutation("grab", {})'
].join("\n");
export const OFFLINE_FROG = [
  "root = Card([frog])",
  'frog = PrizeKey("Frog", "Lock X", @Run(lock))',
  'lock = Mutation("align", {axis:"x"})'
].join("\n");

/**
 * A model can only remove every switch if the user made that intent explicit.
 * Other wording remains available through the clearly labeled Clear button.
 */
export function asksToClearAll(instruction: string): boolean {
  const cmd = instruction.normalize("NFKC").trim().toLowerCase()
    .replace(/[.!?]+$/, "").replace(/\s+/g, " ")
    .replace(/^please /, "").replace(/ please$/, "");
  return /^(?:(?:clear|remove|delete|disconnect|erase|unwire) (?:all (?:of the )?|both |every |the )(?:prize )?(?:switch(?:es)?|binding(?:s)?|control(?:s)?|wire(?:s)?|wiring)|(?:clear|reset) (?:wiring|the wiring)|unwire (?:capy and frog|frog and capy))$/.test(cmd);
}

export function systemFor(owns: readonly Prize[], current: readonly PrizeKey[] = [], clearAll = false): string {
  const available = PRIZES.filter(id => owns.includes(id));
  if (clearAll) return [
    "The user explicitly requested to remove all prize switches.",
    "Reply with just the following complete, valid OpenUI graph. No extra lines or explanation:",
    EMPTY_PROGRAM
  ].join("\n");
  return [
    "You are wiring the real crane controls in Catch Your Controls.",
    'The machine’s original Grab key fell into its bin. A won plush on the prize tray can become a real switch. The graph you emit replaces all previous bindings; an omitted toy will stop being a switch.',
    "Reply only in valid OpenUI Lang. No explanation, Markdown, inline calls, comments, variables, extra statements or tool invocation not listed here. Put root first and one complete statement on every line.",
    "Available physical toy IDs (case-sensitive): " + available.join(", ") + ".",
    "Existing bindings: " + (current.map(k => k.toyId + "=" + k.binding).join(", ") || "none") + ".",
    "The only roles are grab, align X, and align depth. Grab drops the claw at its current position; align locks the named axis. Labels must be short plain text. A toy can bind one action; there are at most two toys. Follow the requested toy and role; do not default to the example.",
    'For a single Capy Grab switch: root = Card([capy])',
    'capy = PrizeKey("Capy", "Grab", @Run(pickup))',
    'pickup = Mutation("grab", {})',
    'For align use m = Mutation("align", {axis:"x"}) or m = Mutation("align", {axis:"depth"}).',
    "For both use root = Card([capy, frog]) and give each toy its own PrizeKey line and a declared Mutation to reference. Never use an unavailable toy ID."
  ].join("\n");
}
