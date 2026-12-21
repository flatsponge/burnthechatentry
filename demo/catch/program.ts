import { action, createLibrary, createParser, defineComponent, type defineAction } from "@openuidev/lang-core";
import { z } from "zod";
import type { Adapter, BabylonLibrary } from "../../src/library.js";

export const PARTS = ["CoinSlot", "PrizeFlap"] as const;
export type Part = typeof PARTS[number];
export type Binding = "brake" | "pedal" | "grab";
export type PartKey = Readonly<{ partId: Part; label: string; binding: Binding }>;
export type Program = Readonly<{ source: string; keys: readonly PartKey[] }>;

const part = defineComponent({
  name: "PartKey",
  description: "Wire an existing physical cabinet part to one claw-machine action.",
  component: "button" as const,
  props: z.object({ partId: z.enum(PARTS), label: z.string(), action: action() })
});
const card = defineComponent({
  name: "Card",
  description: "The complete set of currently wired parts.",
  component: "card" as const,
  props: z.object({ children: z.array(part.ref) })
});
export const partLibrary: BabylonLibrary = createLibrary<Adapter, ReturnType<typeof defineAction>>({
  root: "Card", id: "catch-hardware-controls", components: [card, part]
});
export const adjustableLibrary = partLibrary;
const parser = createParser(partLibrary.toJSONSchema(), "Card");

export const EMPTY_PROGRAM = "root = Card([])";
const KEY_ID = /^[a-z][A-Za-z0-9_]{0,17}$/;
const LABEL = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\u2019+\u2212.\-]{0,19}$/u;
const caps = { source: 2000, lines: 5 } as const;
const shape = "That answer wasn’t a complete cabinet wiring. Your controls are unchanged.";
const target = "That answer tried to wire a part you can’t use. Your controls are unchanged.";
const unsafe = new Set(["constructor", "prototype", "root", "toString", "valueOf", "hasOwnProperty"]);
export class HardwareProgramError extends Error {
  constructor(public readonly code: "shape" | "target" = "shape") {
    super(code === "target" ? target : shape);
    this.name = "HardwareProgramError";
  }
}
function fail(code: "shape" | "target" = "shape"): never { throw new HardwareProgramError(code); }
function identifier(s: string) { return KEY_ID.test(s) && !unsafe.has(s); }

export function bindingFingerprint(keys: readonly PartKey[]): string {
  return keys.map(k => k.partId + ":" + k.binding).sort().join("|");
}

/**
 * The model emits real OpenUI Lang. Accept only literal assignments in the
 * cabinet vocabulary, then require the independent official parser to agree.
 * Apart from one complete optional fence and outer whitespace, the exact
 * source is retained. The transport does not turn prose into action handlers.
 */
export function validateProgram(raw: string, available: readonly Part[], { allowEmpty = false } = {}): Program {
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

  const labels = new Map<string, { partId: Part; label: string; ref: string }>();
  const mutations = new Map<string, Binding>();
  const occupied = new Set<string>();
  for (const line of lines.slice(1)) {
    const assignment = /^([a-z][A-Za-z0-9_]{0,17})\s*=\s*(.+)$/.exec(line);
    if (!assignment || !identifier(assignment[1]) || occupied.has(assignment[1])) fail();
    const [, id, expr] = assignment;
    occupied.add(id);
    const key = /^PartKey\s*\(\s*"(CoinSlot|PrizeFlap)"\s*,\s*"([^"\\]*)"\s*,\s*@Run\s*\(\s*([a-z][A-Za-z0-9_]{0,17})\s*\)\s*\)$/.exec(expr);
    if (key) {
      const [, partId, label, ref] = key as RegExpExecArray & [string, Part, string, string];
      if (!LABEL.test(label) || label !== label.trim() || !identifier(ref)) fail();
      if (!available.includes(partId)) fail("target");
      labels.set(id, { partId, label, ref });
    } else {
      const action = /^Mutation\s*\(\s*"(brake|pedal|grab)"\s*,\s*\{\s*\}\s*\)$/.exec(expr);
      if (!action) fail();
      mutations.set(id, action[1] as Binding);
    }
  }

  if (labels.size !== order.length || new Set([...labels.values()].map(item => item.partId)).size !== labels.size ||
      new Set([...labels.values()].map(item => item.ref)).size !== mutations.size ||
      new Set(mutations.values()).size !== mutations.size) fail();
  const keys = order.map(id => {
    const key = labels.get(id);
    if (!key) fail();
    const binding = mutations.get(key.ref);
    if (!binding) fail();
    return Object.freeze({ partId: key.partId, label: key.label, binding });
  });

  // Check that the exact source consumed by the real runtime defines the same
  // limited nodes and tool AST (including empty argument objects). Wrapping
  // the parser also keeps syntax failures recoverable with the current wiring.
  let parsed;
  try { parsed = parser.parse(source); } catch { fail(); }
  const children: unknown = parsed.root?.props.children;
  if (parsed.root?.typeName !== "Card" || parsed.meta.incomplete || parsed.meta.errors.length ||
      parsed.meta.unresolved.length || parsed.meta.orphaned.length || parsed.meta.statementCount !== lines.length ||
      parsed.queryStatements?.length || parsed.mutationStatements?.length !== mutations.size ||
      !Array.isArray(children) || children.length !== keys.length) fail();
  for (const tool of parsed.mutationStatements ?? []) {
    if (tool.toolAST?.k !== "Str" || mutations.get(tool.statementId) !== tool.toolAST.v ||
        tool.argsAST?.k !== "Obj" || tool.argsAST.entries.length !== 0) fail();
  }
  for (let i = 0; i < keys.length; i++) {
    const props = children[i]?.props;
    if (children[i]?.typeName !== "PartKey" || props?.partId !== keys[i].partId || props?.label !== keys[i].label ||
        props?.action?.k !== "Comp" || props?.action?.name !== "Run" ||
        props?.action?.args?.length !== 1 || props?.action?.args[0]?.k !== "RuntimeRef" ||
        props?.action?.args[0]?.refType !== "mutation" || props?.action?.args[0]?.n !== labels.get(order[i])?.ref) fail();
  }
  return Object.freeze({ source, keys: Object.freeze(keys) });
}

export const OFFLINE_BRAKE = [
  "root = Card([coin, flap])",
  'coin = PartKey("CoinSlot", "Grab", @Run(drop))',
  'flap = PartKey("PrizeFlap", "Brake", @Run(stop))',
  'drop = Mutation("grab", {})',
  'stop = Mutation("brake", {})'
].join("\n");
export const OFFLINE_RECOVERY = [
  "root = Card([coin, flap])",
  'coin = PartKey("CoinSlot", "Brake", @Run(stop))',
  'flap = PartKey("PrizeFlap", "Grab", @Run(drop))',
  'stop = Mutation("brake", {})',
  'drop = Mutation("grab", {})'
].join("\n");
export const OFFLINE_PEDAL = [
  "root = Card([coin, flap])",
  'coin = PartKey("CoinSlot", "Brake", @Run(stop))',
  'flap = PartKey("PrizeFlap", "Pedal", @Run(step))',
  'stop = Mutation("brake", {})',
  'step = Mutation("pedal", {})'
].join("\n");

export function asksToClearAll(instruction: string): boolean {
  const cmd = instruction.normalize("NFKC").trim().toLowerCase()
    .replace(/[.!?]+$/, "").replace(/\s+/g, " ")
    .replace(/^please /, "").replace(/ please$/, "");
  return /^(?:(?:clear|remove|delete|disconnect|erase|unwire) (?:all (?:of the )?|both |every |the )(?:cabinet )?(?:switch(?:es)?|binding(?:s)?|control(?:s)?|part(?:s)?|wire(?:s)?|wiring)|(?:clear|reset) (?:wiring|the wiring)|unwire (?:the )?(?:coin slot and (?:the )?prize flap|prize flap and (?:the )?coin slot))$/.test(cmd);
}

export function systemFor(available: readonly Part[], current: readonly PartKey[] = [], clearAll = false): string {
  if (clearAll) return [
    "The user explicitly requested to remove all hardware switch bindings.",
    "Reply with only this complete, valid OpenUI graph:",
    EMPTY_PROGRAM
  ].join("\n");
  const parts = PARTS.filter(id => available.includes(id));
  return [
    "You are wiring the real 3D cabinet controls in Catch Your Controls.",
    'The original Grab key fell into its bin. The coin slot or the prize flap can become a real switch. The graph you emit replaces all previous bindings; an omitted part will stop acting as a switch.',
    "Reply only in valid OpenUI Lang. No explanation, Markdown, inline calls, comments, variables, extra statements or tool invocation not listed here. Put root first and one complete statement on every line.",
    "Available physical part IDs (case-sensitive): " + parts.join(", ") + ".",
    "Existing bindings: " + (current.map(k => k.partId + "=" + k.binding).join(", ") || "none") + ".",
    "The actions: brake toggles whether the gantry scans; pedal moves the gantry one horizontal notch without dropping the claw; grab lowers the claw where it is. All have empty arguments {}.",
    "One distinct action for each requested part, at most two parts. If the user asks for an edit, keep a nonconflicting prior binding unless the request removes it. Make no extra binding when the user asks for only one. Use the actual part they named and a short plain label.",
    'For a coin slot that works as a brake, output these three lines:',
    'root = Card([coin])',
    'coin = PartKey("CoinSlot", "Brake", @Run(stop))',
    'stop = Mutation("brake", {})',
    'If both parts are requested, use root = Card([coin, flap]), two PartKey lines and two distinct Mutation definitions. Use "pedal" or "grab" when requested. A part cannot be made up.'
  ].join("\n");
}
