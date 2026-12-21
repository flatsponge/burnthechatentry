import assert from "node:assert/strict";
import { test } from "node:test";
import type { ElementNode } from "@openuidev/lang-core";
import { OpenUIMessage, walk } from "../src/message.js";
import { CatchMachine, SLOT, TARGET, type Vec } from "../demo/catch/machine.js";
import { EMPTY_PROGRAM, OFFLINE_CAPY, OFFLINE_FROG, prizeLibrary, validateProgram } from "../demo/catch/program.js";

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const advance = (g: CatchMachine, duration: number, step = 1/120) => {
  for (let t = 0; t < duration; t += step) g.tick(Math.min(step, duration - t));
};
test("key physically falls, misses at wrong XZ, follows real claw and lands back in the slot", async () => {
  const g = new CatchMachine();
  const msg = new OpenUIMessage({ library: prizeLibrary, tools: g.tools, authorizeTool: g.authorize });
  const prizes = () => {
    const keys: ElementNode[] = [];
    walk(msg.frame.root, key => { if (key.typeName === "PrizeKey") keys.push(key); });
    return keys;
  };
  const proposal = (s: string) => msg.set(validateProgram(s, g.owns(), { allowEmpty: true }).source);
  try {
    assert.equal(g.keyState, "seated");
    assert.equal(distance(g.keyPose(), SLOT), 0);
    assert.deepEqual(g.owns(), ["Frog"]);
    assert.equal(g.start(), true);
    advance(g, 2.66);
    assert.equal(g.keyState, "falling");
    assert.ok(distance(g.keyPose(), SLOT) > .5);
    assert.ok(distance(g.keyPose(), TARGET) > .5);
    advance(g, 1.2);
    assert.equal(g.phase, "rewire");
    assert.equal(g.keyState, "in-bin");
    assert.equal(distance(g.keyPose(), TARGET), 0);
    assert.deepEqual(g.owns(), ["Capy", "Frog"]);
    assert.equal(g.start(), false);

    proposal(OFFLINE_CAPY);
    let [capy] = prizes();
    assert.equal(capy.props.toyId, "Capy");
    const startTrace = g.trace.length;
    advance(g, .2);
    assert.equal(g.trace.length, startTrace, "Rendering a mutation shouldn't run it.");
    await msg.press(capy);
    assert.equal(g.phase, "grab");
    advance(g, 1.5);
    assert.equal(g.trace.filter(x => x === "miss").length, 1);
    assert.equal(g.keyState, "in-bin");
    assert.equal(distance(g.keyPose(), TARGET), 0);

    proposal(OFFLINE_FROG);
    const [frog] = prizes();
    await msg.press(capy);
    assert.equal(g.trace.filter(x => x === "claw").length, 1);
    await msg.press(frog);
    assert.equal(g.locked.x, true);
    assert.equal(g.locked.depth, false);
    const parked = g.x;
    g.aim(TARGET.x, TARGET.z);
    assert.equal(g.x, parked);
    assert.equal(g.z, TARGET.z);
    proposal(EMPTY_PROGRAM);
    await msg.press(frog);
    assert.equal(g.trace.filter(x => x === "lock").length, 1);
    assert.deepEqual(prizes(), []);
    g.unlock();
    g.aim(TARGET.x + .361, TARGET.z);
    assert.equal(g.targeted, true);
    g.aim(TARGET.x + .379, TARGET.z);
    assert.equal(g.targeted, false);
    g.aim(TARGET.x + .267, TARGET.z + .267);
    assert.equal(g.targeted, false, "Both axes within radius independently is not enough.");
    g.aim(TARGET.x, TARGET.z);

    proposal(OFFLINE_CAPY);
    [capy] = prizes();
    await msg.press(capy);
    advance(g, .72);
    assert.equal(g.keyState, "carried");
    assert.ok(g.trace.includes("catch"));
    advance(g, .55);
    const key = g.keyPose(), claw = g.crane();
    assert.equal(key.x, claw.x);
    assert.equal(key.z, claw.z);
    assert.ok(key.y > TARGET.y + 1);
    assert.ok(distance(key, TARGET) > 1);
    advance(g, .7);
    assert.ok(g.keyPose().z < -1);
    advance(g, .8);
    assert.equal(g.phase, "restored");
    assert.equal(g.keyState, "restored");
    assert.equal(distance(g.keyPose(), SLOT), 0);
    assert.equal(g.trace.filter(x => x === "catch").length, 1);
    assert.equal(g.trace.filter(x => x === "win").length, 1);
  } finally { msg.dispose(); }
});
