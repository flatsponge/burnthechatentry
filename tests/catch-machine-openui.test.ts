import assert from "node:assert/strict";
import { test } from "node:test";
import type { ElementNode } from "@openuidev/lang-core";
import { OpenUIMessage, walk } from "../src/message.js";
import { CatchMachine, SLOT, STEP, TARGET, X_LIMIT, type Vec } from "../demo/catch/machine.js";
import {
  EMPTY_PROGRAM, OFFLINE_BRAKE, OFFLINE_PEDAL, OFFLINE_RECOVERY, PARTS, type Part, partLibrary, validateProgram
} from "../demo/catch/program.js";

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const close = (a: number, b: number, e = 1e-8) => assert.ok(Math.abs(a - b) <= e, a + " versus " + b);
const advance = (g: CatchMachine, duration: number, step = 1/120) => {
  for (let t = 0; t < duration; t += step) g.tick(Math.min(step, duration - t));
};
function harness(g: CatchMachine) {
  const msg = new OpenUIMessage({ library: partLibrary, tools: g.tools, authorizeTool: g.authorize });
  const targets = () => {
    const keys: ElementNode[] = [];
    walk(msg.frame.root, key => { if (key.typeName === "PartKey") keys.push(key); });
    return keys;
  };
  return {
    msg, targets,
    install(s: string) { return msg.set(validateProgram(s, PARTS, { allowEmpty:true }).source); },
    async press(p: Part) {
      const current = targets().find(x => x.props.partId === p);
      if (current) await msg.press(current);
    }
  };
}

test("actual OpenUI bindings work on either cabinet part with genuinely different world effects", async () => {
  const g = new CatchMachine(), h = harness(g);
  try {
    assert.equal(g.keyState, "seated");
    assert.equal(distance(g.keyPose(), SLOT), 0);
    await assert.rejects(g.tools.grab({}));
    assert.equal(g.start(), true);
    advance(g, .45);
    assert.equal(g.keyState, "falling");
    assert.ok(distance(g.keyPose(), SLOT) > .5);
    assert.ok(distance(g.keyPose(), TARGET) > .5);
    advance(g, .98);
    assert.equal(g.phase, "rewire");
    assert.equal(g.keyState, "in-bin");
    assert.equal(distance(g.keyPose(), TARGET), 0);
    assert.equal(g.start(), false);

    const waiting = g.x;
    advance(g, .25);
    assert.ok(g.x > waiting + .1);
    const oldLedger = g.trace.slice();
    h.install(OFFLINE_PEDAL);
    assert.deepEqual(g.trace, oldLedger, "Rendering a Mutation shouldn't run it.");
    const heldPoint = g.x;
    await h.press("CoinSlot");
    assert.equal(g.braked, true);
    assert.equal(g.crane().descent, 0);
    advance(g, .32);
    close(g.x, heldPoint);

    await h.press("PrizeFlap");
    assert.equal(g.snapshot().stepping, true);
    advance(g, .095);
    assert.ok(g.x > heldPoint && g.x < heldPoint + STEP);
    assert.equal(g.crane().descent, 0);
    assert.equal(g.keyState, "in-bin");
    advance(g, .25);
    close(g.x, heldPoint + STEP);
    assert.equal(g.braked, true);
    assert.ok(g.trace.includes("pedal"));
    await h.press("CoinSlot");
    assert.equal(g.braked, false);
    assert.ok(g.trace.includes("release"));
    const resumed = g.x;
    advance(g, .16);
    assert.ok(g.x > resumed + .1);

    const oldNode = h.targets().find(p => p.props.partId === "PrizeFlap")!;
    h.install(OFFLINE_BRAKE);
    await h.msg.press(oldNode); // The physical part's old pedal action is stale.
    assert.equal(g.trace.filter(x => x === "pedal").length, 1);
    assert.equal(g.braked, false);
    await h.press("PrizeFlap");
    assert.equal(g.braked, true, "The same physical flap is now a brake.");
    await h.press("CoinSlot");
    assert.equal(g.phase, "grab");
    advance(g, .49);
    assert.ok(g.crane().descent > 1, "Grab actually lowers the arm.");
    advance(g, 1);
    assert.ok(g.trace.includes("miss"));
    assert.equal(g.keyState, "in-bin");
    assert.equal(distance(g.keyPose(), TARGET), 0);

    h.install(OFFLINE_RECOVERY);
    const [brake, grab] = h.targets();
    assert.equal(brake.props.partId, "CoinSlot");
    assert.equal(grab.props.partId, "PrizeFlap");
    h.install(EMPTY_PROGRAM);
    await h.msg.press(brake);
    await h.msg.press(grab);
    assert.deepEqual(h.targets(), []);
    assert.equal(g.trace.filter(x => x === "claw").length, 1);
    h.install(OFFLINE_RECOVERY);
    g.aim(TARGET.x + .361, TARGET.z);
    assert.equal(g.targeted, true);
    g.aim(TARGET.x + .379, TARGET.z);
    assert.equal(g.targeted, false);
    g.aim(TARGET.x + .267, TARGET.z + .267);
    assert.equal(g.targeted, false, "Both axes within radius independently is not enough.");
    g.aim(TARGET.x, TARGET.z);
    assert.equal(g.targeted, true);
    await h.press("PrizeFlap");
    advance(g, .72);
    assert.equal(g.keyState, "carried");
    assert.ok(g.trace.includes("catch"));
    advance(g, .55);
    const key = g.keyPose(), claw = g.crane();
    assert.equal(key.x, claw.x);
    assert.equal(key.z, claw.z);
    assert.ok(key.y > TARGET.y + 1);
    advance(g, 1.6);
    assert.equal(g.keyState, "restored");
    assert.equal(distance(g.keyPose(), SLOT), 0);
    assert.equal(g.trace.filter(x => x === "catch").length, 1);
    assert.equal(g.trace.filter(x => x === "win").length, 1);
  } finally { h.msg.dispose(); }
});
test("pedal reverses at the rail edge and doesn't accept duplicate steps", async () => {
  const g = new CatchMachine(), h = harness(g);
  try {
    g.start();
    advance(g, 1.5);
    g.aim(X_LIMIT - .05, TARGET.z);
    await assert.rejects(g.tools.pedal({ direction: 1 }));
    h.install(OFFLINE_PEDAL);
    await h.press("CoinSlot");
    assert.equal(g.braked, true);
    close(g.x, X_LIMIT - .05);
    await h.press("PrizeFlap");
    assert.equal(g.direction, -1);
    await assert.rejects(g.tools.pedal({}));
    await assert.rejects(g.tools.grab({}));
    advance(g, .35);
    close(g.x, X_LIMIT - .05 - STEP);
    assert.equal(g.braked, true);
    g.aim(-X_LIMIT, TARGET.z + .2);
    close(g.x, X_LIMIT - .05 - STEP);
    assert.equal(g.z, TARGET.z + .2);
  } finally { h.msg.dispose(); }
});
