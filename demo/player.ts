import type { OpenUIMessage } from "../src/index.js";

/** A reproducible clock for local fixtures. It supplies text, never controls or state. */
export class Player {
  text = "";
  name = "";
  duration = 0;
  time = 0;
  rate = 1;
  running = false;
  private last = 0;
  private task = 0;

  constructor(private message: OpenUIMessage, private update: () => void) {}

  load(text: string, name: string, play = true) {
    this.stop();
    this.text = text;
    this.name = name;
    this.duration = Math.min(26, Math.max(6, Math.ceil(text.length / 92)));
    this.time = 0;
    this.message.reset();
    if (play) { this.advance(0); this.start(); } else this.finish();
  }

  merge(patch: string) {
    this.stop();
    if (this.message.frame.streaming) this.message.finish();
    this.message.patch(patch);
    this.text = this.message.source;
    this.name = "edited.oui";
    this.time = this.duration;
    this.update();
  }

  start() {
    if (this.running) return;
    if (this.time >= this.duration) {
      this.load(this.text, this.name);
      return;
    }
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.advance(this.time + this.rate * Math.max(0, now - this.last) / 1000);
      this.last = now;
      if (this.running) this.task = requestAnimationFrame(tick);
    };
    this.task = requestAnimationFrame(tick);
    this.update();
  }

  stop() {
    cancelAnimationFrame(this.task);
    this.running = false;
    this.update();
  }

  advance(time: number) {
    if (time >= this.duration) { this.finish(); return; }
    this.time = time;
    // Start with the entry statement and heading. Subsequent chunks deliberately split tokens.
    const lead = Math.min(119, Math.floor(this.text.length * .19));
    const end = Math.floor(lead + (this.text.length - lead) * time / this.duration);
    if (end > this.message.source.length) this.message.push(this.text.slice(this.message.source.length, end));
    this.update();
  }

  finish() {
    this.stop();
    this.time = this.duration;
    this.message.set(this.text, false);
    this.update();
  }
}
