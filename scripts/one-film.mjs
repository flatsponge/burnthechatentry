/**
 * Render only locally captured, verified frames. Requires ffmpeg with drawtext + libx264.
 * Use SANS_FONT and MONO_FONT to override the system fonts, with absolute paths.
 */
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, readFile, writeFile, rm, copyFile } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { score } from "./score.mjs";

const dir = resolve(process.env.CAPTURE_DIR || ".test-results/one-frames");
const out = resolve(process.env.OUTPUT_MP4 || ".test-results/One-Button.mp4");
const manifest = JSON.parse(await readFile(join(dir, "capture.json"), "utf8"));
const duration = manifest.duration ?? 45;
assert.deepEqual(manifest.errors, []);
assert.equal(manifest.checks.length, 16);
assert.equal((await readdir(dir)).filter(s => /^\d{5}\.jpg$/.test(s)).length, duration * manifest.fps,
  "Expected a complete recording. Do not pass a rehearsal folder.");

// The chapter rail sits *below*, never over, the app. It doubles as open captions.
const chapters = manifest.marks;
// The motor can sweep before EOF; it is the actuator *command* that waits.
chapters[1][2] = "Paused mid-stream. Start works. Lock waits.";
chapters[3][2] = "Too fast? Stream a panel with no timer.";
chapters[4][2] = "Three toys. One physical key per toy.";
chapters[7][2] = "Same key. Patch +1 to +7. One tap takes 1 to 8.";
chapters[8][2] = "Remove the key. Space does nothing.";

const work = await mkdtemp(join(tmpdir(), "one-button-film-"));
try {
  await mkdir(dirname(out), { recursive: true });
  const fonts = { sans: "font='DejaVu Sans'", mono: "font='DejaVu Sans Mono'" };
  for (const id of ["sans", "mono"]) {
    const path = process.env[id.toUpperCase() + "_FONT"];
    if (path) {
      await copyFile(path, join(work, id + ".ttf"));
      fonts[id] = "fontfile=" + id + ".ttf";
    }
  }
  const filters = [
    "pad=1280:720:0:0:color=0x3D2029",
    "drawbox=x=37:y=677:w=5:h=26:color=0xFF8441:t=fill"
  ];
  for (const [i, [start, label, text]] of chapters.entries()) {
    const end = chapters[i + 1]?.[0] ?? duration;
    const enable = ":enable='gte(t," + start + ")*lt(t," + end + ")'";
    await writeFile(join(work, i + ".txt"), text);
    filters.push(
      "drawtext=" + fonts.mono + ":text='" + label + "':fontsize=18:x=58:y=690-ascent/2:fontcolor=0xFFBF7F" + enable,
      "drawtext=" + fonts.sans + ":textfile=" + i + ".txt:expansion=none:fontsize=27:x=241:y=690-ascent/2:fontcolor=0xFFF9E5" + enable
    );
  }
  await writeFile(join(work, "score.f32"), new Uint8Array(score(duration).buffer));
  const split = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-framerate", String(manifest.fps),
    "-i", join(dir, "%05d.jpg"), "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "score.f32",
    "-vf", filters.join(","), "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-t", String(duration),
    "-metadata", "title=One Button | OpenUI Lang for Babylon.js", out
  ], { cwd: work, stdio: "inherit" });
  if (split.error) throw split.error;
  assert.equal(split.status, 0);
  console.log(out);
} finally {
  // Only the temporary files this invocation created.
  await rm(work, { recursive: true, force: true });
}
