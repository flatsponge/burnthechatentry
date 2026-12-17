export const toys = [
  { id: "Capy", label: "Capy", x: 0, z: -.39, radius: .54, height: 1.93 },
  { id: "Frog", label: "Frog", x: -1.58, z: .40, radius: .49, height: 1.42 },
  { id: "Bun", label: "Bun", x: 1.55, z: .34, radius: .46, height: 1.855 }
] as const;
export type Toy = typeof toys[number];
type Pass = {
  fromX: number; fromZ: number; x: number; z: number;
  toy?: Toy; clock: number;
  end: (result: { won: string | null }) => void;
};
export const chute = { x: -1.85, z: -.96 };
const ease = (n: number) => n * n * (3 - 2 * n);
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const part = (n: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (n - a) / (b - a))));

/** The machine knows nothing about labels, keys, source IDs, variables, or GUI controls.
 * X and depth move like motors; a grab runs a fixed mechanical sequence. No chance rolls. */
export class Machine {
  x = -.76;
  z = 0;
  axis: 1 | 2 | 3 = 1;
  scanning = false;
  grip = 0;
  descent = 0;
  clock = 0;
  phase = -.35;
  pass?: Pass;
  won = new Set<string>();
  delivery?: Toy;
  outcome = "";
  log: string[] = [];
  onEvent?: (event: string) => void;

  get target() {
    return toys.find(t => !this.won.has(t.id) && Math.hypot(t.x - this.x, t.z - this.z) <= t.radius);
  }
  get available() { return toys.filter(t => !this.won.has(t.id)); }

  private note(event: string) {
    this.log.push(event);
    if (this.log.length > 100) this.log.shift();
    this.onEvent?.(event);
  }

  /** Reset an unfinished aim only. Swapping programs never replenishes prizes. */
  release() {
    if (this.pass) return;
    this.axis = 1;
    this.phase = -.35;
    this.x = -.76;
    this.z = 0;
  }

  /** Literal names, exact argument shapes. A Query cannot invoke an actuator. */
  readonly authorizeTool = (kind: "query" | "mutation", name: string) =>
    kind === "query" ? name === "inventory" : name === "lift" || name === "lock";

  readonly tools = {
    inventory: async (args: Record<string, unknown>) => {
      if (!args || Array.isArray(args) || Object.keys(args).length) throw Error("inventory expects {}");
      this.note("inventory()");
      return this.available.sort((a,b) => a.x - b.x).map(({ id, label }) => ({ id, label }));
    },
    lock: async (args: Record<string, unknown>) => {
      if (this.pass || this.axis === 3 || !args || Object.keys(args).join() !== "axis" || args.axis !== this.axis)
        throw Error("Lock X, then depth, before lifting.");
      this.note("lock(" + this.axis + ")");
      this.outcome = "";
      if (this.axis === 1) {
        this.axis = 2;
        this.phase = 0;
      } else {
        this.axis = 3;
      }
      return { x: this.x, z: this.z };
    },
    lift: async (args: Record<string, unknown>) => {
      if (this.pass || !args || Array.isArray(args) || typeof args !== "object") throw Error("Crane busy or invalid request");
      let toy: Toy | undefined;
      if (Object.keys(args).length) {
        if (Object.keys(args).join() !== "id") throw Error("lift expects {} or {id}");
        toy = this.available.find(t => t.id === args.id);
        if (!toy) throw Error("Toy unavailable");
      } else {
        if (this.axis !== 3) throw Error("Lock both axes first");
        toy = this.target;
      }
      this.note(args.id ? "lift(" + String(args.id) + ")" : "lift()");
      this.outcome = "";
      this.delivery = undefined;
      return new Promise<{ won: string | null }>(end => {
        this.pass = {
          fromX: this.x, fromZ: this.z,
          x: toy?.x ?? this.x, z: toy?.z ?? this.z, toy, clock: 0, end
        };
      });
    }
  };

  tick(dt: number) {
    this.clock += dt;
    const pass = this.pass;
    if (!pass) {
      if (!this.scanning) return;
      this.phase += dt * (this.axis === 1 ? 1.04 : 1.55);
      if (this.axis === 1) this.x = Math.sin(this.phase) * 2.12;
      if (this.axis === 2) this.z = Math.sin(this.phase) * 1.04;
      return;
    }
    const t = pass.clock += dt;
    const { toy, fromX, fromZ, x, z, end } = pass;
    const ontoToy = part(t, 0, .54);
    const carry = toy ? part(t, 1.91, 2.83) : 0;
    this.x = mix(mix(fromX, x, ontoToy), chute.x, carry);
    this.z = mix(mix(fromZ, z, ontoToy), chute.z, carry);
    this.descent = (part(t, .5, 1.02) - part(t, 1.28, 1.91)) * (toy ? 2.425 - toy.height : 1.62);
    this.grip = part(t, .96, 1.26) - part(t, toy ? 2.83 : 1.64, toy ? 3.12 : 1.94);
    if (toy && t >= 3.44 && !this.won.has(toy.id)) {
      this.delivery = toy;
      this.won.add(toy.id);
      this.outcome = toy.label + " won!";
      this.note(this.outcome);
    }
    const back = toy ? 3.56 : 2;
    this.x = mix(this.x, -.76, part(t, back, back + .5));
    this.z = mix(this.z, 0, part(t, back, back + .5));
    if (t >= back + .5) {
      this.pass = undefined;
      this.release();
      if (!toy) { this.outcome = "Miss!"; this.note(this.outcome); }
      end({ won: toy?.id ?? null });
    }
  }

  /** Position relative to the prize bed, including the drop down the chute. */
  pose(toy: Toy) {
    const p = this.pass;
    if (p?.toy !== toy || p.clock < 1.21) return { x: toy.x, z: toy.z, y: 0, roll: 0 };
    const t = p.clock;
    const fall = Math.max(0, t - 3.04);
    return {
      x: this.x, z: this.z,
      y: (2.425 - toy.height) * part(t, 1.28, 1.91) - 18 * fall * fall,
      roll: .12 * Math.sin((t - 1.91) * 6) * part(t, 1.87, 2.2)
    };
  }
}
