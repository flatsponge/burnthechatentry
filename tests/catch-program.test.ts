import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asksToClearAll, bindingFingerprint, validateProgram, EMPTY_PROGRAM, OFFLINE_CAPY, OFFLINE_FROG, PrizeProgramError,
  prizeLibrary, systemFor
} from "../demo/catch/program.js";
import { OpenUIMessage, walk } from "../src/message.js";
import type { ElementNode } from "@openuidev/lang-core";

const owned = ["Capy", "Frog"] as const;
const both = [
  "root = Card([capy, frog])",
  'frog = PrizeKey("Frog", "Move depth", @Run(aim))',
  'aim = Mutation("align", { "axis" : "depth" })',
  'capy = PrizeKey("Capy", "Catch key", @Run(grab))',
  'grab = Mutation("grab", {})'
].join("\n");
test("literal model graphs retain source and preserve declared root order", () => {
  const validated = validateProgram(both, owned);
  assert.equal(validated.source, both);
  assert.deepEqual(validated.keys, [
    { toyId: "Capy", label: "Catch key", binding: "grab" },
    { toyId: "Frog", label: "Move depth", binding: "align-depth" }
  ]);
  assert.equal(bindingFingerprint(validated.keys), "Capy:grab|Frog:align-depth");
  assert.notEqual(bindingFingerprint(validated.keys), bindingFingerprint(validateProgram(OFFLINE_CAPY, owned).keys));
  assert.equal(validateProgram("\x60\x60\x60openui-lang\n" + both + "\n\x60\x60\x60", owned).source, both);
});
test("no silent acceptance of unavailable, incomplete, unreferenced or dynamic programs", () => {
  const variants = [
    OPEN("root = Card([capy,capy])"), OFFLINE_CAPY.replace('"Capy"', '"Bun"'),
    OFFLINE_CAPY.replace("@Run(pickup)", "@Run(other)"), OFFLINE_CAPY.replace("@Run(pickup)", "@Set($x, 1)"),
    OFFLINE_CAPY.replace('"grab"', '"transport"'), OFFLINE_CAPY.replace('"grab", {}', '"grab", {id:"Key"}'),
    OFFLINE_CAPY.replace("Mutation", "Query"), OFFLINE_CAPY.replace("{}", '{axis:"x"}'),
    OFFLINE_CAPY.replace("{}", '{__proto__:1}'), OFFLINE_CAPY.replace('"grab"', 'getTool($id)'),
    OFFLINE_CAPY.replace('"Grab"', '"<img src=x>"'),
    OFFLINE_CAPY.replace('"Grab"', '"Unnecessarily long prize label"'),
    OFFLINE_CAPY + "\n" + 'invoke = Mutation("grab", {})',
    "Sure.\n" + OFFLINE_CAPY, OFFLINE_CAPY.slice(0, -1), EMPTY_PROGRAM,
    both.replace('PrizeKey("Frog"', 'PrizeKey("Capy"'),
    OFFLINE_CAPY.replaceAll("capy", "constructor"), OFFLINE_CAPY + "\n".repeat(2200)
  ];
  for (const raw of variants) assert.throws(() => validateProgram(raw, owned), PrizeProgramError, raw.slice(0, 100));
  assert.throws(() => validateProgram(OFFLINE_CAPY, ["Frog"]), (err: unknown) =>
    err instanceof PrizeProgramError && err.code === "target");
  assert.deepEqual(validateProgram(EMPTY_PROGRAM, [], { allowEmpty:true }).keys, []);
  assert.doesNotMatch(systemFor(["Frog"]), /Available physical toy IDs \(case-sensitive\):.*Capy/);
  function OPEN(root: string) { return OFFLINE_CAPY.replace(/^root[^\n]+/, root); }
});
test("OpenUI can only clear every switch on an explicit whole-graph request", () => {
  for (const positive of ["Please clear all switches.", "remove all of the prize controls", "Unwire Capy and Frog", "clear the wiring please!"])
    assert.equal(asksToClearAll(positive), true, positive);
  for (const negative of ["Do not clear all switches", "Clear Capy; give Frog Grab", "clear all switches except Capy", "make Frog hold depth"])
    assert.equal(asksToClearAll(negative), false, negative);
  assert.throws(() => validateProgram(EMPTY_PROGRAM, owned, {allowEmpty:asksToClearAll("Give Frog Grab")}), PrizeProgramError);
  const explicit = asksToClearAll("Remove all switches");
  assert.match(systemFor(owned, [], explicit), /root = Card\(\[\]\)/);
  assert.deepEqual(validateProgram(EMPTY_PROGRAM, owned, {allowEmpty:explicit}).keys, []);
});
test("same OpenUI runtime presses distinct prize host verbs; loading or replacing graphs doesn't press anything", async () => {
  const ledger: string[] = [];
  const message = new OpenUIMessage({
    library: prizeLibrary,
    authorizeTool: (kind, name) => kind === "mutation" && ["grab", "align"].includes(name),
    tools: {
      grab: async (props: Record<string, unknown>) => {
        assert.deepEqual(Object.keys(props), []); ledger.push("grab"); return true;
      },
      align: async (props: Record<string, unknown>) => {
        ledger.push("align:" + props.axis); return true;
      }
    }
  });
  const prizes = () => {
    const current: ElementNode[] = [];
    walk(message.frame.root, (key) => { if (key.typeName === "PrizeKey") current.push(key); });
    return current;
  };
  try {
    message.set(validateProgram(OFFLINE_CAPY, owned).source, true);
    let [capy] = prizes();
    assert.ok(capy && !message.canPress(capy));
    await message.press(capy);
    assert.deepEqual(ledger, []);
    message.set(validateProgram(OFFLINE_CAPY, owned).source);
    [capy] = prizes();
    assert.ok(capy && message.canPress(capy));
    await message.press(capy);
    assert.deepEqual(ledger, ["grab"]);
    message.set(validateProgram(OFFLINE_FROG, owned).source);
    const [frog] = prizes();
    assert.equal(frog.props.toyId, "Frog");
    await message.press(capy); // old physical event closure became stale.
    assert.deepEqual(ledger, ["grab"]);
    await message.press(frog);
    assert.deepEqual(ledger, ["grab", "align:x"]);
    message.set(validateProgram(EMPTY_PROGRAM, owned, { allowEmpty: true }).source);
    assert.deepEqual(prizes(), []);
    await message.press(frog);
    assert.deepEqual(ledger, ["grab", "align:x"]);
  } finally { message.dispose(); }
});
