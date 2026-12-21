import type { Prize } from "./program.js";

export type Phase = "ready" | "reward" | "rewire" | "grab" | "restored";
export type Axis = "x" | "depth";
export type Vec = Readonly<{ x: number; y: number; z: number }>;
export type Pose = Vec & Readonly<{ roll?: number; yaw?: number; size?: number }>;
export type Signal = "coin" | "capy" | "spring" | "clank" | "lock" | "claw" | "miss" | "catch" | "win";
type Attempt = Readonly<{ x: number; z: number; hit: boolean }>;

export const BED = 2.57;
export const TARGET = { x: 1.16, y: BED + .24, z: .40 };
export const SLOT = { x: .20, y: 1.64, z: -2.57 };
export const TRAY: Record<Prize, Pose> = {
  Capy: { x: -1.43, y: 1.395, z: -2.79, yaw: .15, size: .635 },
  Frog: { x: 1.58, y: 1.430, z: -2.79, yaw: -.12, size: .66 }
};
export const REWARD_END = 3.73;
const READY_CLAW = { x: 0, z: -.39 };
const PARK = { x: -.34, z: .20 };
const CHUTE = { x: -1.85, y: BED + .10, z: -.96 };
const AX = 2.13;
const AZ = 1.30;
const RANGE = .37;
const TAU = Math.PI * 2;
const mix = (a: number,b: number,n: number) => a+(b-a)*n;
const clamp = (n: number,min: number,max: number) => Math.min(max,Math.max(min,n));
const progress = (t: number,a: number,b: number) => clamp((t-a)/(b-a),0,1);
const smooth = (n: number) => n*n*(3-2*n);
const s = (t: number,a: number,b: number) => smooth(progress(t,a,b));
function blend(a: Vec,b: Vec,n: number) {
  return {x:mix(a.x,b.x,n),y:mix(a.y,b.y,n),z:mix(a.z,b.z,n)};
}

/** Clock, finite host mutations and physical recovery are independent of OpenUI labels. */
export class CatchMachine {
  phase: Phase = "ready";
  time = 0;
  epoch = 0;
  receipt = "";
  x = READY_CLAW.x;
  z = READY_CLAW.z;
  locked = { x: false, depth: false };
  trace: string[] = [];
  attempt?: Attempt;
  onSignal?: (signal: Signal) => void;

  owns(): readonly Prize[] { return this.hasCapy ? ["Capy","Frog"] : ["Frog"]; }
  get hasCapy() { return this.phase !== "ready" && (this.phase !== "reward" || this.time >= 2.39); }
  get canWire() { return this.phase === "rewire"; }
  get busy() { return this.phase === "reward" || this.phase === "grab"; }
  get targeted() { return Math.hypot(this.x-TARGET.x,this.z-TARGET.z) <= RANGE; }
  get keyState() {
    if (this.phase === "restored") return "restored";
    if (this.phase === "ready" || (this.phase === "reward" && this.time < 2.47)) return "seated";
    if (this.phase === "reward" && this.time < 3.62) return "falling";
    if (this.phase === "grab" && this.attempt?.hit && this.time >= .67) return "carried";
    return "in-bin";
  }

  private signal(signal: Signal) {
    this.trace.push(signal);
    if(this.trace.length > 40) this.trace.shift();
    this.onSignal?.(signal);
  }

  reset() {
    this.epoch++;
    this.phase = "ready"; this.time = 0;
    this.x = READY_CLAW.x; this.z = READY_CLAW.z;
    this.locked = {x:false,depth:false};
    this.attempt = undefined; this.trace = []; this.receipt = "";
  }

  start() {
    if (this.phase !== "ready") return false;
    this.phase = "reward"; this.time = 0;
    this.epoch++;
    this.signal("coin");
    return true;
  }

  aim(x: number,z: number) {
    if (!this.canWire || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const nx = this.locked.x ? this.x : clamp(x,-AX,AX);
    const nz = this.locked.depth ? this.z : clamp(z,-AZ,AZ);
    if (nx === this.x && nz === this.z) return false;
    this.x = nx; this.z = nz; this.receipt = "";
    return true;
  }

  unlock() {
    if (!this.canWire || !(this.locked.x || this.locked.depth)) return;
    this.locked.x = false; this.locked.depth = false;
    this.receipt = "Aim unlocked.";
  }

  authorize = (kind: "query" | "mutation", name: string) =>
    kind === "mutation" && (name === "grab" || name === "align");

  readonly tools = {
    grab: async (args: Record<string,unknown>) => {
      if (!args || Array.isArray(args) || Object.keys(args).length || !this.canWire)
        throw new Error("Grab is not available.");
      this.attempt = { x: this.x, z: this.z, hit: this.targeted };
      this.phase = "grab"; this.time = 0; this.epoch++;
      this.receipt = "";
      this.signal("claw");
      return { accepted: true };
    },
    align: async (args: Record<string,unknown>) => {
      if (!args || Array.isArray(args) || Object.keys(args).join() !== "axis" ||
          (args.axis !== "x" && args.axis !== "depth") || !this.canWire)
        throw new Error("That axis cannot be locked.");
      this.locked[args.axis] = true;
      this.epoch++;
      this.receipt = args.axis === "x" ? "Side-to-side locked." : "Front-to-back locked.";
      this.signal("lock");
      return { locked: args.axis };
    }
  };

  tick(dt: number) {
    if(!this.busy || !Number.isFinite(dt) || dt<=0) return false;
    const prev = this.time;
    const next = this.time + dt;
    this.time = next;
    const crossed = (at: number) => prev < at && next >= at;
    if (this.phase === "reward") {
      if (crossed(2.39)) this.signal("capy");
      if (crossed(2.47)) this.signal("spring");
      if (crossed(3.28)) this.signal("clank");
      if (next >= REWARD_END) {
        this.x=PARK.x; this.z=PARK.z;
        this.phase="rewire"; this.time=0; this.epoch++;
      }
    } else {
      const hit = this.attempt?.hit;
      if (crossed(.67) && hit) this.signal("catch");
      if (next >= (hit ? 2.54 : 1.35)) {
        this.attempt=undefined;
        this.phase=hit?"restored":"rewire";
        this.time=0; this.epoch++;
        this.locked.x = false; this.locked.depth = false;
        this.receipt=hit ? "The original Grab key is back in its slot." : "Miss. Center the ring on the gold key.";
        this.signal(hit?"win":"miss");
      }
    }
    return true;
  }

  crane() {
    const t=this.time;
    if (this.phase === "reward") {
      const travel=s(t,1.06,1.70), returnHome=s(t,1.86,2.4);
      return {
        x: mix(mix(READY_CLAW.x,CHUTE.x,travel),PARK.x,returnHome),
        z: mix(mix(READY_CLAW.z,CHUTE.z,travel),PARK.z,returnHome),
        descent: .56*(s(t,.05,.48)-s(t,.67,1.05)),
        grip:s(t,.43,.65)-s(t,1.66,1.86)
      };
    }
    if (this.phase === "grab" && this.attempt) {
      const a=this.attempt;
      return {
        x: mix(mix(a.x,a.hit?TARGET.x:a.x,s(t,.08,.51)),a.hit?CHUTE.x:a.x,s(t,1.08,1.63)),
        z: mix(mix(a.z,a.hit?TARGET.z:a.z,s(t,.08,.51)),a.hit?CHUTE.z:a.z,s(t,1.08,1.63)),
        descent: 1.62*(s(t,.03,.57)-s(t,.70,1.13)),
        grip:s(t,.54,.73)-s(t,a.hit?1.64:1.04,a.hit?1.81:1.2)
      };
    }
    return { x:this.phase==="restored"?CHUTE.x:this.x,z:this.phase==="restored"?CHUTE.z:this.z,descent:0,grip:0 };
  }

  capyPose(): Pose {
    const t=this.time,p0={x:READY_CLAW.x,y:BED+.064,z:READY_CLAW.z}, end=TRAY.Capy, k=this.crane();
    if(this.phase === "ready") return {...p0,size:1};
    if(this.phase !== "reward") return end;
    if(t < .65) return {...p0,size:1};
    if(t < 1.73) return { x:k.x,y:p0.y+.79*s(t,.64,1.06),z:k.z,roll:-.08*Math.sin(t*9),size:1 };
    const f=s(t,1.73,2.43);
    return { ...blend({x:CHUTE.x,y:p0.y+.79,z:CHUTE.z},end,f),
      size:mix(1,.635,f),yaw:mix(-.13,.15,f),roll:-.72*Math.sin(Math.PI*f) };
  }

  keyPose(): Pose {
    const t=this.time;
    if(this.keyState==="seated"||this.keyState==="restored") return {...SLOT,yaw:0,roll:0,size:1};
    if(this.phase==="reward"){
      if(t>=3.29){
        const f=clamp((t-3.29)/.33,0,1);
        return {...TARGET,y:TARGET.y+.145*Math.sin(Math.PI*f)*(1-f),roll:.19*(1-f),yaw:-.6,size:1};
      }
      const f=progress(t,2.47,3.29);
      return {...blend(SLOT,TARGET,smooth(f)),y:mix(SLOT.y,TARGET.y,f)+2.58*Math.sin(Math.PI*f),roll:TAU*f,yaw:-.60*f,size:1};
    }
    if(this.phase==="grab"&&this.attempt?.hit&&t>=.67) {
      if(t<1.73){
        const k=this.crane();
        return {x:k.x,y:TARGET.y+1.63*s(t,.68,1.10),z:k.z,roll:.13*Math.sin(t*8),yaw:-.6,size:1};
      }
      const f=s(t,1.73,2.54);
      return {...blend({x:CHUTE.x,y:TARGET.y+1.63,z:CHUTE.z},SLOT,f),
        y:mix(TARGET.y+1.63,SLOT.y,f)+.32*Math.sin(Math.PI*f),yaw:mix(-.6,0,f),roll:-.18*Math.sin(Math.PI*f),size:1};
    }
    return {...TARGET,yaw:-.6,roll:0,size:1};
  }

  snapshot() {
    return { phase:this.phase, keyState:this.keyState, time:this.time, x:this.x, z:this.z,
      locked:{...this.locked}, owned:[...this.owns()], trace:[...this.trace], targeted:this.targeted, epoch:this.epoch };
  }
}
