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

const dir = resolve(process.env.CAPTURE_DIR || ".test-results/frames");
const out = resolve(process.env.OUTPUT_MP4 || ".test-results/Switchyard.mp4");
const manifest = JSON.parse(await readFile(join(dir, "capture.json"), "utf8"));
const duration = 59;
assert.deepEqual(manifest.errors, []);
assert.equal(manifest.checks.length, 12);
assert.equal((await readdir(dir)).filter(s => /^\d{5}\.jpg$/.test(s)).length, duration * manifest.fps,
  "Expected a complete recording. Do not pass a rehearsal folder.");

// The chapter rail sits *below*, never over, the app. It doubles as open captions.
const chapters = [
  [0, "01 / STREAM", "One OpenUI stream builds two native Babylon.js GUI panels."],
  [3.95, "02 / TAKE OVER", "The train switched to Ridge. Drag the throttle while more controls arrive."],
  [7.15, "03 / KEEP FOCUS", "Watch the call sign. The chart arrives between CDAR and CEDAR."],
  [12.9, "04 / QUERY", "Only now does the platform query run. Both panels get the same result."],
  [17.3, "05 / MESH", "Pull the station board forward. Pick River directly on the mesh."],
  [21.75, "06 / DISPATCH", "One press. One local mutation, even with two sets of controls."],
  [25.0, "07 / RETURN", "Back on the HUD: River, 71 km/h, CEDAR."],
  [27.6, "08 / INSPECT", "Read the program, its live state and every local tool call."],
  [32.35, "09 / REUSE", "Different program, same renderer. Empty fields block submission."],
  [36.65, "10 / VALIDATE", "Enter valid details. Only this form goes to the local event log."],
  [42.55, "11 / PASTE", "Replace the entire program with five lines of OpenUI Lang."],
  [47.25, "12 / REACT", "Each press runs @Set and updates the meter on both surfaces."],
  [51, "13 / REPLAY", "The examples are replayable .oui files. The SDK also accepts live text."],
  [55.1, "14 / TRY IT", "npm ci && npm run dev     •     No API key required."]
];

const work = await mkdtemp(join(tmpdir(), "switchyard-film-"));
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
    "pad=1536:864:0:0:color=0x142E32",
    "drawbox=x=62:y=814:w=5:h=28:color=0xFF784E:t=fill"
  ];
  for (const [i, [start, label, text]] of chapters.entries()) {
    const end = chapters[i + 1]?.[0] ?? duration;
    const enable = ":enable='gte(t," + start + ")*lt(t," + end + ")'";
    await writeFile(join(work, i + ".txt"), text);
    filters.push(
      "drawtext=" + fonts.mono + ":text='" + label + "':fontsize=18:x=87:y=828-ascent/2:fontcolor=0xFF9469" + enable,
      "drawtext=" + fonts.sans + ":textfile=" + i + ".txt:expansion=none:fontsize=26:x=287:y=827-ascent/2:fontcolor=0xFFFDF2" + enable
    );
  }
  await writeFile(join(work, "score.f32"), new Uint8Array(score(duration).buffer));
  const split = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-framerate", String(manifest.fps),
    "-i", join(dir, "%05d.jpg"), "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "score.f32",
    "-vf", filters.join(","), "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-t", String(duration),
    "-metadata", "title=Switchyard | OpenUI Lang for Babylon.js GUI", out
  ], { cwd: work, stdio: "inherit" });
  if (split.error) throw split.error;
  assert.equal(split.status, 0);
  console.log(out);
} finally {
  // Only the temporary files this invocation created.
  await rm(work, { recursive: true, force: true });
}
