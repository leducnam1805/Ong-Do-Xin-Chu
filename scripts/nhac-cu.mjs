/** Nhạc cụ tổng hợp dùng chung cho build-nhac-tet.mjs và build-tieng-qua.mjs. */
export const RATE = 44100;

// Số ngẫu nhiên có hạt giống, để lần nào chạy cũng ra cùng một bản nhạc.
let seed = 1802;
export const reseed = () => { seed = 1802; };
export const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
export const noise = () => random() * 2 - 1;

const SEMITONE = { C: 0, D: 2, E: 4, G: 7, A: 9 };
export const frequency = (note) => 440 * 2 ** ((SEMITONE[note[0]] + (Number(note[1]) + 1) * 12 - 69) / 12);

/** Dây gảy (Karplus-Strong), có rung và nhấn nhá nhẹ như đàn tranh. */
export function pluck(freq, seconds, { pick, harmonics, ring, damping, vibrato = 0 }) {
  const out = new Float32Array(Math.round(seconds * RATE));
  const size = Math.ceil(RATE / freq) + 8;
  const line = new Float32Array(size);
  // Dạng dây khi vừa gảy ở vị trí `pick`, thêm chút tạp âm của móng gảy.
  for (let i = 0; i < size; i++) {
    let value = 0;
    for (let n = 1; n <= harmonics && n * freq < 9000; n++) {
      value += (Math.sin(n * Math.PI * pick) / n) * Math.sin((2 * Math.PI * n * freq * i) / RATE);
    }
    line[i] = value + 0.05 * noise();
  }
  const level = Math.sqrt(line.reduce((sum, x) => sum + x * x, 0) / size);
  for (let i = 0; i < size; i++) line[i] *= 0.3 / level;
  const sustain = 0.001 ** (1 / (freq * ring)); // dây ngân `ring` giây thì tắt
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const bend = vibrato * Math.min(1, Math.max(0, (t - 0.12) * 5)) * Math.sin(2 * Math.PI * 5.6 * t);
    const delay = RATE / (freq * (1 + bend)) - damping;
    const whole = Math.floor(delay);
    const part = delay - whole;
    const read = (back) => line[(((i - back) % size) + size) % size];
    const value = read(whole) * (1 - part) + read(whole + 1) * part;
    const next = sustain * ((1 - damping) * value + damping * last);
    last = value;
    out[i] = value;
    line[i % size] = next;
  }
  return fadeOut(out, 0.03);
}

/** Sáo trúc: vài bồi âm, hơi thở, láy từ nốt dưới lên và rung về cuối nốt. */
export function flute(freq, seconds) {
  const out = new Float32Array(Math.round((seconds + 0.08) * RATE));
  let phase = 0;
  let breath = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const scoop = -0.035 * Math.exp(-t / 0.03);
    const vibrato = 0.006 * Math.min(1, Math.max(0, (t - 0.2) * 4)) * Math.sin(2 * Math.PI * 5.2 * t);
    phase += (2 * Math.PI * freq * (1 + scoop + vibrato)) / RATE;
    breath += 0.35 * (noise() - breath);
    const envelope = Math.min(1, t / 0.045) * Math.min(1, Math.max(0, (seconds + 0.08 - t) / 0.08));
    const tone = Math.sin(phase) + 0.28 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase) + 0.04 * Math.sin(4 * phase);
    out[i] = envelope * (tone * (0.9 + 20 * vibrato) + breath * (0.07 + 0.25 * Math.exp(-t / 0.03)));
  }
  return out;
}

export function drum(from, to, decay, skin) {
  const out = new Float32Array(Math.round(decay * 4 * RATE));
  let phase = 0;
  let hit = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / 0.035))) / RATE;
    hit += 0.3 * (noise() - hit);
    out[i] = Math.sin(phase) * Math.exp(-t / decay) + skin * hit * Math.exp(-t / 0.018);
  }
  return fadeOut(out, 0.02);
}

/** Chũm chọe: các sóng vuông lệch nhau, lọc bỏ phần trầm. */
export function cymbal(decay) {
  const partials = [2051, 2743, 3391, 4177, 5323, 6067];
  const out = new Float32Array(Math.round(decay * 4 * RATE));
  let previous = 0;
  let high = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const metal = partials.reduce((sum, f) => sum + Math.sign(Math.sin(2 * Math.PI * f * t)), 0) / partials.length;
    const input = metal * 0.6 + noise() * 0.5;
    high = 0.72 * (high + input - previous);
    previous = input;
    out[i] = high * Math.exp(-t / decay);
  }
  return fadeOut(out, 0.02);
}

export function fadeOut(samples, seconds) {
  const length = Math.min(samples.length, Math.round(seconds * RATE));
  for (let i = 0; i < length; i++) samples[samples.length - 1 - i] *= i / length;
  return samples;
}
