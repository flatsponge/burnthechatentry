import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asksToClearAll, bindingFingerprint, validateProgram, EMPTY_PROGRAM, OFFLINE_BRAKE, OFFLINE_PEDAL,
  OFFLINE_RECOVERY, HardwareProgramError, PARTS, partLibrary, systemFor
} from "../demo/catch/program.js";
import { OpenUIMessage, walk } from "../src/message.js";
import type { ElementNode } from "@openuidev/lang-core";

const short = [
  "root = Card([flap])",
  'flap = PartKey("PrizeFlap", "Advance", @Run(step))',
  'step = Mutation("pedal", {})'
].join("\n");
test("literal model graphs retain source, root order and exactly three possible host verbs", () => {
  const validated = validateProgram(OFFLINE_PEDAL, PARTS);
  assert.equal(validated.source, OFFLINE_PEDAL);
  assert.deepEqual(validated.keys, [
    { partId: "CoinSlot", label: "Brake", binding: "brake" },
    { partId: "PrizeFlap", label: "Pedal", binding: "pedal" }
  ]);
  assert.equal(bindingFingerprint(validated.keys), "CoinSlot:brake|PrizeFlap:pedal");
  assert.notEqual(bindingFingerprint(validated.keys), bindingFingerprint(validateProgram(OFFLINE_BRAKE, PARTS).keys));
  assert.equal(validateProgram("\x60\x60\x60openui-lang\n" + short + "\n\x60\x60\x60", PARTS).source, short);
  assert.equal(bindingFingerprint(validateProgram(OFFLINE_RECOVERY, PARTS).keys), "CoinSlot:brake|PrizeFlap:grab");
  assert.equal(bindingFingerprint(validateProgram(OFFLINE_BRAKE, PARTS).keys), "CoinSlot:grab|PrizeFlap:brake");
});
test("no silent acceptance of unavailable parts, old mascot graphs, malformed or dynamic actions", () => {
  const variants = [
    short.replace("[flap]", "[flap,flap]"),
    short.replace('"PrizeFlap"', '"Capy"'),
    short.replace("PartKey", "PrizeKey"),
    short.replace("@Run(step)", "@Run(other)"),
    short.replace("@Run(step)", "@Set($x, 1)"),
    short.replace("@Run(step)", "Action([@Run(step), @Run(step)])"),
    short.replace('"pedal"', '"transport"'),
    short.replace('"pedal", {}', '"pedal", {direction:1}'),
    short.replace("Mutation", "Query"), short.replace("{}", '{axis:"x"}'),
    short.replace("{}", '{__proto__:1}'), short.replace('"pedal"', 'getTool($id)'),
    short.replace('"Advance"', '"<img src=x>"'),
    short.replace('"Advance"', '"Unnecessarily long part label"'),
    short + "\n" + 'invoke = Mutation("grab", {})',
    "Sure.\n" + short, short.slice(0, -1), EMPTY_PROGRAM,
    OFFLINE_PEDAL.replace('PartKey("PrizeFlap"', 'PartKey("CoinSlot"'),
    OFFLINE_PEDAL.replace('Mutation("pedal"', 'Mutation("brake"'),
    OFFLINE_PEDAL.replace('@Run(step)', '@Run(stop)'),
    short.replaceAll("flap", "constructor"), short + "\n".repeat(2200)
  ];
  for (const raw of variants) assert.throws(() => validateProgram(raw, PARTS), HardwareProgramError, raw.slice(0, 100));
  assert.throws(() => validateProgram(short, ["CoinSlot"]), (err: unknown) =>
    err instanceof HardwareProgramError && err.code === "target");
  assert.deepEqual(validateProgram(EMPTY_PROGRAM, [], { allowEmpty:true }).keys, []);
  assert.doesNotMatch(systemFor(["PrizeFlap"]), /Available physical part IDs \(case-sensitive\):.*CoinSlot/);
});
test("OpenUI can only clear every switch on an explicit whole-graph request", () => {
  for (const positive of ["Please clear all switches.", "remove all of the cabinet controls", "Unwire the coin slot and the prize flap", "clear the wiring please!"])
    assert.equal(asksToClearAll(positive), true, positive);
  for (const negative of ["Do not clear all switches", "Clear the slot; give the flap Grab", "clear all switches except the coin slot", "make the flap brake"])
    assert.equal(asksToClearAll(negative), false, negative);
  assert.throws(() => validateProgram(EMPTY_PROGRAM, PARTS, {allowEmpty:asksToClearAll("Give the flap Grab")}), HardwareProgramError);
  const explicit = asksToClearAll("Remove all switches");
  assert.match(systemFor(PARTS, [], explicit), /root = Card\(\[\]\)/);
  assert.deepEqual(validateProgram(EMPTY_PROGRAM, PARTS, {allowEmpty:explicit}).keys, []);
});
test("one OpenUI runtime invokes three semantic host operations and rejects stale or streaming nodes", async () => {
  const ledger: string[] = [];
  const calls = ["brake", "pedal", "grab"].map(name => [name, async (props: Record<string, unknown>) => {
    assert.deepEqual(Object.keys(props), []); ledger.push(name); return true;
  }] as const);
  const message = new OpenUIMessage({
    library: partLibrary,
    authorizeTool: (kind, name) => kind === "mutation" && ["grab", "brake", "pedal"].includes(name),
    tools: Object.fromEntries(calls)
  });
  const targets = () => {
    const current: ElementNode[] = [];
    walk(message.frame.root, (key) => { if (key.typeName === "PartKey") current.push(key); });
    return current;
  };
  try {
    message.set(validateProgram(OFFLINE_BRAKE, PARTS).source, true);
    let [coin, flap] = targets();
    assert.ok(coin && !message.canPress(coin));
    await message.press(coin);
    assert.deepEqual(ledger, []);
    message.set(validateProgram(OFFLINE_BRAKE, PARTS).source);
    [coin, flap] = targets();
    assert.ok(coin && message.canPress(coin));
    await message.press(flap);
    [coin, flap] = targets(); // Runtime node membership refreshes after a mutation.
    await message.press(coin);
    [coin, flap] = targets();
    assert.deepEqual(ledger, ["brake", "grab"]);
    message.set(validateProgram(OFFLINE_PEDAL, PARTS).source);
    let [brakeCoin, pedalFlap] = targets();
    assert.equal(pedalFlap.props.partId, "PrizeFlap");
    await message.press(flap); // old physical event closure became stale.
    assert.deepEqual(ledger, ["brake", "grab"]);
    await message.press(pedalFlap);
    [brakeCoin, pedalFlap] = targets();
    await message.press(brakeCoin);
    assert.deepEqual(ledger, ["brake", "grab", "pedal", "brake"]);
    message.set(validateProgram(EMPTY_PROGRAM, PARTS, { allowEmpty: true }).source);
    assert.deepEqual(targets(), []);
    await message.press(brakeCoin);
    assert.deepEqual(ledger, ["brake", "grab", "pedal", "brake"]);
  } finally { message.dispose(); }
});
