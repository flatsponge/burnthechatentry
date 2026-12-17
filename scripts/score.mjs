/**
 * "Branch line" — original, deterministic demo score. No samples or network.
 * Sine partials for short mallet notes and bass; soft, high-passed track noise.
 */
export function score(duration, rate = 48000) {
  const output = new Float32Array(rate * duration * 2);
  const tau = 2 * Math.PI, beat = duration < 50 ? .452 : .6;
  function play(at, length, gain, pan, sample) {
    const start = Math.round(at * rate), count = Math.round(length * rate);
    const l = Math.sqrt(1 - pan), r = Math.sqrt(1 + pan);
    for (let i = 0; i < count && (start + i) * 2 < output.length; i++) {
      const v = gain * sample(i / rate) * Math.min(1, (count - i) / (rate * .07));
      output[(start + i) * 2] += v * l;
      output[(start + i) * 2 + 1] += v * r;
    }
  }
  function note(at, pitch, gain, pan, decay = .48, bass = false) {
    const w = tau * 440 * Math.pow(2, (pitch - 69) / 12);
    play(at, decay * 6, gain, pan, t => {
      const phase = w * t;
      const attack = Math.min(1, t * (bass ? 55 : 180));
      const tone = Math.sin(phase) + .32 * Math.sin(2 * phase) * Math.exp(-6 * t)
        + (bass ? 0 : .12 * Math.sin(4.01 * phase) * Math.exp(-14 * t));
      return attack * Math.exp(-t / decay) * tone;
    });
  }
  let seed = 71219;
  function brush(at, gain, pan) {
    let last = 0;
    play(at, .09, gain, pan, t => {
      seed = (seed * 16807) % 2147483647;
      const noise = seed / 2147483647 - .5;
      const v = noise - last;
      last = noise;
      return v * Math.exp(-42 * t);
    });
  }
  // A small four-note signal appears over each change of harmony. Let the shorter
  // contact and source chapters breathe; the last phrase resolves back to D.
  const voicings = [
    [38, 54, 57, 61, 64], [42, 54, 57, 59, 64],
    [43, 54, 57, 59, 62], [45, 55, 59, 61, 64],
    [35, 54, 57, 61, 62], [40, 55, 59, 62, 66]
  ];
  const changes = [0, 1, 2, 3, 4, 1, 2, 3, 2, 1, 5, 3, 4, 1, 2, 3, 5, 2, 1, 4, 2, 3, 0, 0];
  const melody = [
    [69, 73, 76, 74], [73, 71, 69], [66, 69, 71, 74], [76, 73, 71],
    [74, 78, 76, 73], [69, 66], [67, 71, 74, 78], [76, 73],
    [71, 74, 78], [76, 73, 69, 66], [67, 71, 74], [73, 71],
    [66, 69], [], [71, 69, 66], [64, 69], [71, 74], [],
    [69, 73, 76], [78, 76, 73, 71], [67, 71, 74, 78], [76, 73, 71, 69],
    [66, 69, 76], [74]
  ];
  changes.forEach((index, bar) => {
    const [base, ...harmony] = voicings[index];
    const at = .14 + bar * 4 * beat;
    const quiet = bar >= 12 && bar < 18;
    note(at, base, .138, 0, bar === 23 ? .85 : .51, true);
    if (bar < 22) note(at + beat * 2.52, base + 7, .068, 0, .29, true);
    harmony.forEach((pitch, i) => {
      note(at + i * .026, pitch, .037, (i - 1.5) * .24, .77);
      if (bar < 22 && !quiet) note(at + beat * (1.5 + .50 * i), pitch, .024, (1.5 - i) * .34, .23);
    });
    melody[bar].forEach((pitch, i) => {
      const onset = at + [0, .55, 1.48, 2.5][i] * beat;
      note(onset, pitch, i === 0 ? .084 : .065, -.08, bar === 23 ? .9 : .43);
      note(onset + beat * .76, pitch, .012, .46, .54);
    });
    if (bar < 2 || bar > 21) return;
    for (let k = 0; k < 8; k++) {
      const onset = at + beat * (.5 * k + (k % 2 ? .025 : 0));
      if (!quiet || k % 2 === 0) brush(onset, k % 4 === 2 ? .046 : .021, k % 2 ? .3 : -.3);
      if (k % 4 === 0) play(onset, .24, .055, 0, t => Math.sin(tau * (54 * t + 1 - Math.exp(-37 * t))) * Math.exp(-19 * t));
    }
  });
  for (let i = 0; i < output.length; i++) {
    const fade = Math.min(1, (output.length - i) / (2 * rate * 1.2));
    output[i] = Math.tanh(output[i] * 1.35) * fade;
  }
  return output;
}
