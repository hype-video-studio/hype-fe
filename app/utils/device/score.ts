import { sampleRate as rate, scores, type ScoreConfig } from './presets';
import { TOTAL_SECONDS } from '#shared/studio';

const period = 8192,
  mask = period - 1;
const sine = Float32Array.from({ length: period }, (_, i) =>
  Math.sin((2 * Math.PI * i) / period)
);
const scale = [0, 2, 4, 5, 7, 9, 11];
const instruments = {
  // Attack, decay, release (s), then second, third and fifth partials.
  pad: [0.38, 6, 0.54, 0.13, 0.07, 0],
  bass: [0.012, 0.75, 0.09, 0.21, 0.11, 0.04],
  harp: [0.004, 0.4, 0.2, 0.48, 0.25, 0.19],
  bell: [0.008, 0.65, 0.32, 0.15, 0.08, 0.14],
  electric: [0.008, 0.75, 0.29, 0.32, 0.12, 0.025],
  piano: [0.005, 0.92, 0.38, 0.43, 0.22, 0.09],
  pluck: [0.005, 0.31, 0.18, 0.41, 0.25, 0.15]
} as const;

export function compose(config: ScoreConfig) {
  const preset = scores[config.index];
  const beat = 60 / preset.bpm;
  const frames = rate * TOTAL_SECONDS;
  const stereo = new Float32Array(frames * 2);
  let state = config.seed | 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
  const pick = (choices: number[]) =>
    choices[Math.floor(random() * choices.length)];
  const origin = 60 + preset.key + (preset.key > 6 ? -12 : 0);
  const pitch = (degree: number) =>
    origin + Math.floor(degree / 7) * 12 + scale[(degree + 70) % 7];

  function note(
    start: number,
    length: number,
    key: number,
    voice: keyof typeof instruments,
    volume: number,
    pan: number
  ) {
    const [attack, decay, release, h2, h3, h5] = instruments[voice];
    const offset = Math.round(start * rate);
    const count = Math.min(
      frames - offset,
      Math.round((length + release) * rate)
    );
    const base = (440 * 2 ** ((key - 69) / 12) * period) / rate;
    const a = 1 / (attack * rate),
      r = 1 / (release * rate);
    const gain = volume * (0.93 + random() * 0.12);
    const left = gain * Math.sqrt((1 - pan) * 0.5);
    const right = gain * Math.sqrt((1 + pan) * 0.5);
    const fall = Math.exp(-1 / (decay * rate));
    const damping = Math.exp(-1 / (0.29 * rate));
    const detune = voice === 'pad' ? 1.003 : voice === 'bass' ? 1 : 1.0009;
    let amp = 1,
      color = 1,
      phase = 0,
      wide = 0;
    for (let i = 0; i < count; i++) {
      const j = 2 * (offset + i);
      const envelope = Math.min(1, i * a, (count - i) * r) * amp;
      const over =
        sine[(2 * phase) & mask] * h2 +
        sine[(3 * phase) & mask] * h3 +
        sine[(5 * phase) & mask] * h5;
      const body = sine[phase & mask] + over * (0.32 + 0.68 * color);
      const side = 0.23 * (sine[wide & mask] - sine[phase & mask]);
      stereo[j] += envelope * (body + side) * left;
      stereo[j + 1] += envelope * (body + 0.4 * side) * right;
      phase += base;
      wide += base * detune;
      amp *= fall;
      color *= damping;
    }
  }

  function drum(start: number, kind: 'kick' | 'rim' | 'hat', volume: number) {
    const offset = Math.round(start * rate);
    const count = Math.min(
      frames - offset,
      Math.round(rate * (kind === 'kick' ? 0.3 : 0.16))
    );
    let phase = 0,
      previous = 0;
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const noise = random() * 2 - 1;
      const tick = noise - previous;
      let v: number;
      if (kind === 'kick') {
        phase += (period * (51 + 114 * Math.exp(-t * 44))) / rate;
        v =
          (sine[phase & mask] + 0.11 * tick * Math.exp(-t * 260)) *
          Math.exp(-t * 18);
      } else if (kind === 'rim') {
        v =
          (0.24 * sine[(period * t * 196) & mask] +
            0.52 * noise +
            0.17 * tick) *
          Math.exp(-t * 29);
      } else {
        v = tick * Math.exp(-t * 70);
      }
      const j = (offset + i) * 2;
      const sample = volume * v * Math.min(1, i / 55, (count - i) / 128);
      stereo[j] += sample;
      stereo[j + 1] += sample * (kind === 'hat' ? 0.72 : 1);
      previous = noise;
    }
  }

  const bars = Math.round(TOTAL_SECONDS / (beat * 4));
  const motif = Array.from({ length: 4 }, () => pick([0, 2, 2, 4, 7]));
  const variation = pick([0, 1, 2]);
  const soft = preset.beat === 'quiet';
  for (let bar = 0; bar < bars; bar++) {
    const final = bar === bars - 1;
    const at = bar * 4 * beat;
    const root = final ? 0 : preset.chords[bar % 4];
    const rich = !final && bar > 0 && bar < bars - 2;
    const accent = bar % 4 === 3;
    const chord = [root, root + 2, root + 4, root + (root === 0 ? 8 : 6)];
    const voicing = chord.map((d) => (d > 8 ? d - 7 : d)).sort((a, b) => a - b);
    for (const [i, degree] of voicing.entries()) {
      note(
        at + i * 0.017,
        beat * 3.72,
        pitch(degree) - 12,
        'pad',
        0.086,
        (i - 1.5) * 0.44
      );
      if (final || i < 3)
        note(
          at + i * 0.032,
          beat * (final ? 3.45 : 1.4),
          pitch(degree),
          'electric',
          final ? 0.115 : 0.073,
          (i - 1.5) * 0.32
        );
    }
    const low = pitch(root) - 24;
    note(at, beat * (final ? 3 : 1.48), low, 'bass', 0.214, 0);
    if (final) {
      note(at + beat * 0.48, beat * 2.9, origin + 12, preset.lead, 0.16, 0.05);
      break;
    }
    note(at + beat * 2, beat * 1.18, low + (accent ? 7 : 0), 'bass', 0.169, 0);
    if (rich && !soft && bar % 2 === 1)
      note(at + beat * 3.5, beat * 0.39, low + 12, 'bass', 0.126, 0);
    if (rich || soft) {
      const pattern =
        preset.beat === 'swing'
          ? [0.64, 1.64, 2.64, 3.64]
          : [0.5, 1.5, 2.5, 3.5];
      for (const [i, t] of pattern.entries()) {
        if (!rich && i % 2) continue;
        note(
          at + t * beat,
          beat * 0.55,
          pitch(voicing[(i + variation) % 4]),
          'harp',
          0.066,
          i % 2 ? 0.51 : -0.54
        );
      }
    }
    const rhythm = accent
      ? [0, 1.5, 2]
      : bar % 2 === 0
        ? [0, 0.75, 1.5, 2.5]
        : [0.5, 1.5, 2, 3.5];
    for (const [i, pos] of rhythm.entries()) {
      if ((soft || !rich) && i === 1) continue;
      const interval = motif[(i + (bar % 2 === 1 ? 1 : 0)) % 4];
      let degree = root + interval;
      if (accent && i === 2) degree = root;
      let key = pitch(degree);
      if (key < 65) key += 12;
      if (key > 81) key -= 12;
      const time = at + pos * beat + random() * 0.011;
      const length = beat * (accent && i === 2 ? 1.7 : i === 0 ? 0.74 : 0.58);
      note(
        time,
        length,
        key,
        preset.lead,
        i === 0 ? 0.2 : 0.157,
        0.08 + random() * 0.16
      );
    }
    if (config.percussion && rich) {
      const drive = preset.beat === 'drive';
      const level = soft ? 0.37 : preset.beat === 'light' ? 0.7 : 1;
      for (const k of drive ? [0, 1, 2, 3] : [0, 2])
        drum(at + k * beat, 'kick', 0.32 * level);
      if (preset.beat === 'hop') drum(at + 2.76 * beat, 'kick', 0.14);
      for (const k of [1, 3]) drum(at + k * beat + 0.009, 'rim', 0.14 * level);
      for (let k = 0; k < 8; k++) {
        const off = k % 2 === 1;
        const swing = preset.beat === 'swing' && off ? 0.133 : 0;
        drum(at + (k / 2 + swing) * beat, 'hat', (off ? 0.057 : 0.028) * level);
      }
    }
  }
  // Damped stereo reflections. The feedback network has no external samples.
  const delay = Math.round(rate * beat * 0.75) * 2;
  const room = Math.round(rate * 0.071) * 2;
  let left = 0,
    right = 0,
    peak = 0,
    energy = 0;
  for (let frame = 0; frame < frames; frame++) {
    const i = 2 * frame;
    if (i >= delay) {
      left += 0.28 * (stereo[i + 1 - delay] - left);
      right += 0.28 * (stereo[i - delay] - right);
      stereo[i] += left * 0.135;
      stereo[i + 1] += right * 0.135;
    }
    if (i >= room) {
      stereo[i] += stereo[i - room + 1] * 0.116;
      stereo[i + 1] += stereo[i - room] * 0.129;
    }
    const fade = Math.min(
      1,
      frame / (rate * 0.044),
      (frames - frame - 1) / (rate * 1.32)
    );
    for (let c = i; c <= i + 1; c++) {
      const x = stereo[c] * fade;
      stereo[c] = x / (1 + 0.42 * Math.abs(x));
      peak = Math.max(peak, Math.abs(stereo[c]));
      energy += stereo[c] * stereo[c];
    }
  }
  const gain = Math.min(0.88 / peak, 0.145 / Math.sqrt(energy / stereo.length));
  for (let i = 0; i < stereo.length; i++) stereo[i] *= gain;
  return stereo;
}
