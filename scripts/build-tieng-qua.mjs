/**
 * Dựng tiếng báo tim, quà (public/assets/nhac/qua) và nhạc vinahouse cho các điệu ông đồ nhảy
 * (public/assets/nhac/nhay). Giai điệu do dự án tự soạn; bản thu trong scripts/nguon-tieng là CC0,
 * nguồn ghi ở NGUON.md cạnh đó. Cần ffmpeg:
 *   node scripts/build-tieng-qua.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RATE, reseed, random, noise, frequency, pluck, flute, drum, cymbal, fadeOut } from './nhac-cu.mjs';

const SRC = fileURLToPath(new URL('./nguon-tieng', import.meta.url));
const OUT = fileURLToPath(new URL('../public/assets/nhac', import.meta.url));
let TOTAL, left, right, send;

function mix(samples, time, { gain, pan = 0, reverb = 0.25 }) {
  const start = Math.round(time * RATE);
  const l = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const r = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < samples.length && start + i < TOTAL; i++) {
    left[start + i] += samples[i] * l; right[start + i] += samples[i] * r; send[start + i] += samples[i] * gain * reverb;
  }
}
const bigDrum = (time, gain = 0.5) => mix(drum(165, 82, 0.2, 0.7), time, { gain: gain * 0.6, reverb: 0.2 });
const smallDrum = (time, gain = 0.16) => mix(drum(420, 235, 0.07, 0.9), time, { gain, pan: 0.3 });
const cymbals = (time, gain = 0.09, decay = 0.28) => mix(cymbal(decay), time, { gain, pan: -0.35, reverb: 0.3 });
const zither = (note, time, gain = 0.5, seconds = 1.6) =>
  mix(pluck(frequency(note), seconds, { pick: 0.13, harmonics: 24, ring: 4.5, damping: 0.2, vibrato: 0.004 }), time, { gain, pan: -0.25, reverb: 0.35 });
const lute = (note, time, gain) =>
  mix(pluck(frequency(note), 0.9, { pick: 0.3, harmonics: 7, ring: 1.6, damping: 0.5 }), time, { gain, pan: 0.25, reverb: 0.2 });

const cache = {};
/** Bản thu trong thư mục nguon, đưa về cùng đỉnh rồi trộn. */
function clip(name, time, gain, { pan = 0, reverb = 0.1, rate = 1 } = {}) {
  const key = `${name}@${rate}`;
  if (!cache[key]) {
    const run = spawnSync('ffmpeg', ['-v', 'error', '-i', `${SRC}/${name}`, '-af', `aresample=${RATE},asetrate=${Math.round(RATE * rate)},aresample=${RATE}`, '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1e8 });
    if (run.status) throw new Error(String(run.stderr));
    const raw = new Float32Array(new Uint8Array(run.stdout).buffer);
    const top = raw.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    cache[key] = raw.map((x) => x / top);
  }
  mix(cache[key], time, { gain, pan, reverb });
}
/** Kèn đồng: răng cưa giới hạn bồi âm, sáng dần lúc vào nốt, ba kèn hơi lệch nhau. */
function brass(freq, seconds) {
  const out = new Float32Array(Math.round((seconds + 0.12) * RATE));
  for (const detune of [0.997, 1, 1.004]) for (let n = 1; n * freq < 7000 && n <= 16; n++) for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.03) * Math.min(1, Math.max(0, (seconds + 0.12 - t) / 0.12));
    const bright = Math.exp(-n * (0.16 + 0.35 * Math.exp(-t / 0.05)));
    out[i] += env * bright * Math.sin(2 * Math.PI * n * freq * detune * t) * 0.4;
  }
  return out;
}
const horn = (notes, time, seconds, gain = 0.2) => notes.split(' ').forEach((n, i) => mix(brass(frequency(n), seconds), time, { gain, pan: (i - 1) * 0.3, reverb: 0.4 }));
const run = (notes, time, step, gain = 0.4) => notes.split(' ').forEach((n, i) => zither(n, time + i * step, gain, 1.4));
const sing = (notes, time, step, gain = 0.13) => { let t = time; for (const x of notes.split(' ')) { const [n, k] = x.split(':'); mix(flute(frequency(n), k * step * 0.94), t, { gain, reverb: 0.5 }); zither(n, t, 0.45, 1.6); t += k * step; } };
/** Trống dồn nhanh dần từ `from` tới `to`. */
const roll = (from, to, hits, gain = 0.5) => { for (let i = 0; i < hits; i++) { const p = i / hits; const t = from + (to - from) * p ** 0.7; bigDrum(t, gain * (0.4 + 0.6 * p)); smallDrum(t, 0.1 + 0.12 * p); } };
const coinRain = (from, to, count, gain) => { for (let i = 0; i < count; i++) clip(['money-coin-drop.flac', '104-coin.flac', 'money-coin-stack.flac'][i % 3], from + (to - from) * (i / count) ** 1.3, gain * (0.6 + 0.4 * random()), { pan: random() * 1.6 - 0.8, rate: [0.94, 1, 1.08, 1.16][i % 4] }); };

const SHAKE = 1.9; // hũ rung 1,9 giây rồi vỡ, khớp SHAKE_MS trong luck-jar.js
const GIFT_SOUNDS = {
  'a-50-tim': [1.8, -22, () => { run('G5 A5 C6 D6 E6 G6', 0, 0.07, 0.4); smallDrum(0); smallDrum(0.21); clip('shimmer-short-sparkle.flac', 0.35, 0.3); }],
  'a-1-xu': [1.3, -21, () => { clip('money-coin-drop.flac', 0, 0.6); run('E5 G5 C6', 0.08, 0.1, 0.4); }],
  'a-10-xu': [2.5, -19, () => { bigDrum(0); bigDrum(0.26, 0.35); bigDrum(0.39, 0.5); clip('money-coin-stack.flac', 0.1, 0.5); clip('104-coin.flac', 0.6, 0.5, { pan: 0.4 }); run('C5 E5 G5 A5 C6 E6', 0.39, 0.1, 0.45); clip('180-gong.flac', 0.95, 0.35, { reverb: 0.3 }); }],
  'a-20-xu': [4, -17.5, () => { roll(0, 0.75, 9); clip('179-gong.flac', 0.8, 0.7, { reverb: 0.4 }); bigDrum(0.8, 0.8); cymbals(0.8, 0.14, 0.5); clip('celebration-popper.flac', 0.8, 0.5); clip('money-coins-pour.flac', 0.95, 0.5); coinRain(1, 2.6, 8, 0.3); sing('G5:1 A5:1 C6:2 A5:1 C6:1 D6:1 E6:3', 0.95, 0.19, 0.15); clip('celebration-applause-small.flac', 1.0, 0.35); }],
  'a-no-hu': [8, -15, () => {
    roll(0, SHAKE - 0.3, 18, 0.26); clip('riser-2s-strong.flac', 0, 0.3); coinRain(0.1, SHAKE - 0.3, 8, 0.2);
    clip('033-explosion.flac', SHAKE, 1.3, { reverb: 0.3 }); clip('032-glass-break.flac', SHAKE, 1.2, { reverb: 0.3 }); bigDrum(SHAKE, 1.8); clip('179-gong.flac', SHAKE, 0.8, { reverb: 0.5 }); clip('cinematic-drum-massive.flac', SHAKE, 0.8); cymbals(SHAKE, 0.2, 0.7);
    for (const t of [0.15, 0.9, 1.7]) clip('money-coins-pour.flac', SHAKE + t, 0.55, { pan: t - 0.9 }); coinRain(SHAKE + 0.3, 6.2, 22, 0.32);
    sing('C5:1 D5:1 E5:1 G5:1 A5:2 G5:1 A5:1 C6:2 A5:1 C6:1 D6:1 E6:1 C6:5', SHAKE + 0.45, 0.19, 0.2);
    [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 13, 14].forEach((k) => bigDrum(SHAKE + 0.45 + k * 0.19, 0.5));
    clip('celebration-fireworks.flac', SHAKE + 0.5, 0.5, { reverb: 0.2 }); clip('celebration-applause-big.flac', SHAKE + 0.7, 0.45);
    clip('180-gong.flac', 5.2, 0.6, { reverb: 0.4 }); bigDrum(5.2, 0.8); cymbals(5.2, 0.16, 0.6); }],
  'b-50-tim': [1.7, -22, () => { clip('shimmer-medium-sparkle.flac', 0, 0.6); for (const [n, t] of [['C6', 0], ['E6', 0.12], ['G6', 0.24]]) zither(n, t, 0.35, 1.2); }],
  'b-1-xu': [1.3, -21, () => { clip('104-coin.flac', 0, 0.6); zither('C6', 0.1, 0.35); zither('E6', 0.2, 0.4); }],
  'b-10-xu': [2.4, -19, () => { horn('C4 E4 G4', 0, 0.12); horn('C4 E4 G4', 0.18, 0.12); horn('E4 G4 C5', 0.36, 0.6); bigDrum(0.36, 0.7); clip('money-coin-stack.flac', 0.4, 0.6); clip('104-coin.flac', 0.75, 0.5); clip('celebration-popper.flac', 0.36, 0.4); }],
  'b-20-xu': [4, -17.5, () => { clip('cinematic-drum-big.flac', 0, 0.7); [0, 0.17, 0.34].forEach((t) => horn('C4 E4 G4', t, 0.11)); horn('D4 G4 C5', 0.51, 0.3); horn('E4 G4 C5', 0.85, 1.1, 0.24); clip('cinematic-drum-big.flac', 0.85, 0.8); cymbals(0.85, 0.15, 0.6); clip('money-coins-pour.flac', 0.9, 0.55); coinRain(1, 2.6, 9, 0.3); clip('celebration-applause-small.flac', 0.95, 0.45); clip('shimmer-long-sparkle.flac', 0.9, 0.35); }],
  'b-no-hu': [8, -15, () => {
    clip('riser-2s-strong.flac', 0, 0.4); roll(0.5, SHAKE - 0.3, 14, 0.24); coinRain(0, SHAKE - 0.3, 12, 0.25);
    clip('033-explosion.flac', SHAKE, 1.4, { reverb: 0.3 }); clip('032-glass-break.flac', SHAKE, 1.2); bigDrum(SHAKE, 1.8); clip('cinematic-drum-massive.flac', SHAKE, 0.9); cymbals(SHAKE, 0.2, 0.8);
    const h = SHAKE + 0.4; [[0, 'C4 E4 G4', 0.12], [0.17, 'C4 E4 G4', 0.12], [0.34, 'C4 E4 G4', 0.12], [0.51, 'E4 G4 C5', 0.45], [1.02, 'D4 G4 A4', 0.28], [1.36, 'E4 A4 C5', 0.28], [1.7, 'G4 C5 E5', 0.3], [2.04, 'G4 D5 G5', 0.28], [2.38, 'G4 C5 E5', 1.7]].forEach(([t, n, d]) => horn(n, h + t, d, 0.11));
    for (const t of [0.51, 1.36, 2.38]) bigDrum(h + t, 0.8); clip('cinematic-drum-massive.flac', h + 2.38, 0.7); cymbals(h + 2.38, 0.18, 0.7);
    for (const t of [0.1, 0.8, 1.6, 2.4]) clip('money-coins-pour.flac', SHAKE + t, 0.6, { pan: t / 2 - 0.6 }); coinRain(SHAKE + 0.2, 6.4, 26, 0.34);
    clip('celebration-fireworks.flac', SHAKE + 0.5, 0.6); clip('celebration-applause-big.flac', SHAKE + 0.6, 0.55); clip('shimmer-long-sparkle.flac', h + 2.4, 0.4); }]
};

const BPM = 140;
const B = 60 / BPM;                       // một phách
const at = (beat) => SHAKE + beat * B;    // phách 0 là lúc hũ vỡ
const BEATS = 14;                         // 14 phách ở 140 BPM đúng bằng 6 giây ông đồ nhảy
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
/** Nén theo trống: mọi tiếng nền xẹp xuống ở đầu phách rồi phồng lên. */
const pump = (samples, beat, depth = 0.8) => samples.map((x, i) => { const p = (((beat + i / RATE / B) % 1) + 1) % 1; return x * (1 - depth * Math.exp(-p * 7)); });
function shape(seconds, fn) { const out = new Float32Array(Math.round(seconds * RATE)); for (let i = 0; i < out.length; i++) out[i] = fn(i / RATE, i); return fadeOut(out, Math.min(0.01, seconds / 4)); }
/** Trống cái nện: quét từ cao xuống trầm, hơi vỡ tiếng. */
const kickSound = (() => { let ph = 0; return shape(0.34, (t) => { ph += 2 * Math.PI * (47 + 190 * Math.exp(-t / 0.018) + 40 * Math.exp(-t / 0.08)) / RATE; return Math.tanh(2.6 * Math.sin(ph)) * Math.exp(-((t / 0.2) ** 2)) + 0.5 * noise() * Math.exp(-t / 0.003); }); })();
const kick = (beat, gain = 0.95) => mix(kickSound, at(beat), { gain, reverb: 0 });
const highNoise = (seconds, decay) => { let last = 0, h = 0; return shape(seconds, (t) => { const n = noise(); h = 0.6 * (h + n - last); last = n; return h * Math.exp(-t / decay); }); };
const hat = (beat, gain = 0.2, open = false) => mix(highNoise(open ? 0.2 : 0.06, open ? 0.09 : 0.018), at(beat), { gain, pan: 0.2, reverb: 0.05 });
const clap = (beat, gain = 0.4) => { let low = 0; mix(shape(0.3, (t) => { low += 0.5 * (noise() - low); const burst = t < 0.03 ? Math.exp(-(t % 0.01) / 0.004) : Math.exp(-(t - 0.03) / 0.07); return low * burst * 1.6; }), at(beat), { gain, reverb: 0.35 }); };
/** Răng cưa giới hạn bồi âm; `cut` là số bồi âm còn sáng, tắt dần theo `close`. */
function saw(freq, seconds, { cut = 14, close = 0.2, floor = 3, attack = 0.004, decay = 9, voices = [1] }) {
  const out = new Float32Array(Math.round(seconds * RATE));
  voices.forEach((v, k) => { for (let n = 1; n * freq < 12000 && n <= 34; n++) { const w = 2 * Math.PI * n * freq * v / RATE; const start = k * 1.7 * n;
    for (let i = 0; i < out.length; i++) { const t = i / RATE; const c = floor + (cut - floor) * Math.exp(-t / close); if (n > c * 3) continue; out[i] += Math.sin(w * i + start) / n * Math.exp(-((n / c) ** 2)) * Math.min(1, t / attack) * Math.exp(-t / decay); } } });
  for (let i = 0; i < out.length; i++) out[i] /= Math.sqrt(voices.length);
  return fadeOut(out, Math.min(0.02, seconds / 4));
}
/** Bass nảy giữa phách, đặc trưng vinahouse: sub cộng răng cưa đóng nhanh, hơi vỡ tiếng. */
const bass = (beat, midi, length = 0.42, gain = 0.5) => { const f = hz(midi); const body = saw(f, length * B, { cut: 16, close: 0.05, floor: 3 }); const s = body.map((x, i) => Math.tanh(1.8 * (x + 0.9 * Math.sin(2 * Math.PI * f * i / RATE)))); mix(fadeOut(s, 0.02), at(beat), { gain, reverb: 0.02 }); };
const SUPER = [0.988, 0.994, 1, 1.006, 1.012];
const lead = (beat, midi, length, gain = 0.3) => { mix(pump(saw(hz(midi), length * B * 0.94, { cut: 18, close: 0.5, floor: 9, voices: SUPER }), beat, 0.5), at(beat), { gain, reverb: 0.4 }); };
const stab = (beat, chord, length = 0.35, gain = 0.13) => chord.forEach((m, i) => mix(pump(saw(hz(m), length * B, { cut: 14, close: 0.12, floor: 3, voices: [0.993, 1, 1.007] }), beat, 0.5), at(beat), { gain, pan: (i - 1) * 0.6, reverb: 0.3 }));
const plink = (beat, midi, gain = 0.3) => mix(shape(0.28, (t) => { const f = 2 * Math.PI * hz(midi) * t; return (Math.sin(f + 2.4 * Math.exp(-t / 0.03) * Math.sin(2 * f)) + 0.4 * Math.sin(2 * f)) * Math.exp(-t / 0.09); }), at(beat), { gain, pan: -0.2, reverb: 0.4 });
/** Còi trượt từ `from` tới `to` Hz. */
const glide = (beat, beats, from, to) => { const seconds = beats * B; let ph = 0; mix(shape(seconds, (t) => { const p = t / seconds; ph += 2 * Math.PI * from * (to / from) ** p / RATE; return (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * Math.min(1, t / 0.03) * Math.min(1, (1 - p) * 8); }), at(beat), { gain: 0.34, reverb: 0.3 }); };
const fan = (beat, pan, gain = 0.3) => { let low = 0; mix(shape(0.42, (t) => { const p = t / 0.42; low += (0.08 + 0.4 * Math.sin(Math.PI * p)) * (noise() - low); return low * Math.sin(Math.PI * p) ** 2; }), at(beat) - 0.2, { gain, pan, reverb: 0.2 }); };
/** Đọc giai điệu "cao độ MIDI:độ dài theo phách", '-' là nghỉ. */
const tune = (text, play) => { let beat = 0; for (const token of text.trim().split(/\s+/)) { const [n, d] = token.split(':'); if (n !== '-') play(beat, Number(n), Number(d)); beat += Number(d); } if (Math.abs(beat - BEATS) > 1e-6) throw new Error(`Giai điệu dài ${beat} phách, phải là ${BEATS}`); };
const each = (step, play, from = 0) => { for (let b = from; b < BEATS; b += step) play(b); };

/** Đoạn hũ rung: tiền lắc, trống dồn gấp đôi dần, tiếng quét lên, khựng lại một nhịp rồi nổ. */
function buildUp() {
  clip('riser-2s-strong.flac', 0, 0.8); coinRain(0.05, SHAKE - 0.3, 9, 0.38);
  for (let b = -4.25; b < -0.75; b += b < -2.5 ? 0.5 : 0.25) clap(b, 0.28 + 0.08 * (b + 4.25));
  const seconds = SHAKE - 0.3; let ph = 0;
  mix(shape(seconds, (t) => { ph += 2 * Math.PI * (220 * 4 ** (t / seconds)) / RATE; return (Math.sin(ph) + Math.sin(2 * ph) / 2) * (t / seconds) ** 2; }), 0, { gain: 0.15, reverb: 0.4 });
}
function burst() {
  clip('033-explosion.flac', SHAKE, 0.8, { reverb: 0.2 }); clip('032-glass-break.flac', SHAKE, 0.8); cymbals(SHAKE, 0.22, 0.7);
  clip('money-coins-pour.flac', SHAKE + 0.15, 0.4, { pan: -0.4 }); clip('money-coins-pour.flac', SHAKE + 1, 0.3, { pan: 0.4 }); coinRain(SHAKE + 0.3, SHAKE + 3, 9, 0.16);
}
/** Dứt: một cú đập chốt đúng lúc ông đồ nhảy xong. */
const finish = (root) => { kick(BEATS, 1); clap(BEATS, 0.5); cymbals(at(BEATS), 0.18, 0.4); bass(BEATS, root, 1, 0.5); stab(BEATS, [root + 24, root + 31, root + 36], 0.9, 0.16); };
/** Bốn trống một ô nhịp, chũm chọe mở giữa phách, vỗ tay phách 2 và 4. */
const beatOf = () => { each(1, (b) => kick(b)); each(1, (b) => hat(b + 0.5, 0.26, true)); each(0.25, (b) => hat(b, 0.08)); each(2, (b) => clap(b, 0.4), 1); };

// Hợp âm mỗi 4 phách: La thứ, Pha, Đô, Sol.
const ROOTS = [33, 29, 36, 31];
const rootAt = (b) => ROOTS[Math.floor(b / 4) % 4];
const DANCE_SOUNDS = {
  quat: [9, -14, () => { // đàn tranh và sáo trên nền vinahouse, quạt phẩy hai bên
    buildUp(); burst(); beatOf();
    each(1, (b) => { bass(b + 0.5, rootAt(b), 0.4); bass(b + 0.75, rootAt(b) + 12, 0.2, 0.3); });
    tune(`81:.75 79:.25 76:.5 79:.5 81:1 84:.5 81:.5  81:.5 79:.25 76:.25 74:.5 76:.5 79:1 76:1
          76:.5 79:.5 84:.5 86:.5 88:.75 86:.25 84:.5 81:.5  79:.5 81:.5 86:.5 88:.25 86:.25`, (b, m, d) => {
      mix(pluck(hz(m), Math.max(0.5, d * B + 0.35), { pick: 0.13, harmonics: 24, ring: 3, damping: 0.2, vibrato: 0.004 }), at(b), { gain: 0.75, pan: -0.2, reverb: 0.3 });
      mix(flute(hz(m), d * B * 0.92), at(b), { gain: 0.24, pan: 0.15, reverb: 0.45 }); lead(b, m - 12, d, 0.09); });
    each(2, (b) => { const side = b % 4 ? 0.8 : -0.8; fan(b, side, 0.9); stab(b + 0.5, [57, 64, 69].map((m) => m + [0, -4, 3, -2][Math.floor(b / 4) % 4]), 0.3, 0.09); });
    finish(33); }],
  quay: [9, -13.5, () => { // dồn dập nhất: kèn điện dày, bass móc kép, cuối đoạn dồn trống
    buildUp(); burst(); beatOf();
    each(1, (b) => { [0.25, 0.5, 0.75].forEach((o, i) => bass(b + o, rootAt(b) + (i === 2 ? 12 : 0), 0.22, 0.45)); });
    tune(`81:.25 81:.25 84:.25 81:.25 88:.5 86:.25 84:.25 86:.25 84:.25 81:.25 79:.25 81:.5 84:.5
          81:.25 81:.25 84:.25 81:.25 89:.5 88:.25 84:.25 86:.5 84:.25 86:.25 88:1
          91:.25 91:.25 88:.25 86:.25 88:.5 84:.5 86:.25 88:.25 86:.25 84:.25 86:.5 88:.5
          91:.25 88:.25 91:.25 88:.25 93:1`, (b, m, d) => { lead(b, m, d, 0.27); lead(b, m - 12, d, 0.16); });
    for (let b = 7; b < 8; b += 0.25) clap(b, 0.25); for (let b = 13; b < 14; b += 0.25) { kick(b, 0.7); clap(b, 0.25 + (b - 13) * 0.2); }
    cymbals(at(8), 0.16, 0.5); finish(33); }],
  lac: [9, -14, () => { // lắc lư: bass đảo phách, tiếng gõ và mõ đối đáp, giai điệu thưa
    buildUp(); burst(); beatOf();
    for (let bar = 0; bar < BEATS; bar += 2) [[0.5, 0, 0.3], [0.75, 0, 0.22], [1.25, 12, 0.22], [1.5, 0, 0.35], [1.75, 7, 0.2]].forEach(([o, up, d]) => bass(bar + o, rootAt(bar) + up, d, 0.5));
    tune(`76:.75 76:.25 -:.5 79:.5 81:.75 79:.25 76:.5 74:.5  72:.75 72:.25 -:.5 74:.5 76:1 -:1
          76:.75 79:.25 -:.5 81:.5 84:.75 81:.25 79:.5 76:.5  74:.75 74:.25 76:.5 79:.5`, (b, m, d) => { plink(b, m, 0.42); plink(b, m + 12, 0.16); lead(b, m - 12, Math.min(d, 0.4), 0.13); });
    for (let b = 0; b < BEATS; b += 2) [0.25, 1, 1.75].forEach((o, i) => mix(shape(0.09, (t) => Math.sin(2 * Math.PI * [620, 830, 740][i] * t) * Math.exp(-t / 0.02)), at(b + o), { gain: 0.3, pan: 0.5, reverb: 0.2 }));
    for (const b of [3, 7, 11]) stab(b + 0.5, [64, 69, 72], 0.25, 0.13);
    finish(33); }],
  lon: [9, -14, () => { // tinh nghịch: còi trượt lúc lộn, hai tiếng chụt lúc hôn gió; dùng cho quà nhỏ nên không có tiếng nổ
    buildUp(); cymbals(SHAKE, 0.15, 0.4); beatOf();
    each(1, (b) => bass(b + 0.5, rootAt(b), 0.4));
    const slide = (beat, from, to) => { const seconds = 2 * B; let ph = 0; mix(shape(seconds, (t) => { const p = t / seconds; ph += 2 * Math.PI * from * (to / from) ** Math.sin(Math.PI * p) * (1 + 0.012 * Math.sin(40 * t)) / RATE; return (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * Math.min(1, t / 0.03) * Math.min(1, (1 - p) * 8); }), at(beat), { gain: 0.34, reverb: 0.3 }); };
    const smack = (beat) => { let ph = 0; mix(shape(0.13, (t) => { ph += 2 * Math.PI * (420 + 1500 * (t / 0.13) ** 2) / RATE; return (Math.sin(ph) + 0.5 * noise() * Math.exp(-t / 0.006)) * Math.exp(-t / 0.05); }), at(beat), { gain: 1, reverb: 0.25 }); clip('shimmer-short-sparkle.flac', at(beat) + 0.1, 0.5); };
    slide(1, 420, 1500); bigDrum(at(3), 0.7); slide(11, 420, 1500); bigDrum(at(13), 0.7);
    smack(5.5); smack(8);
    tune(`-:3 76:.5 79:.5 81:.5 84:.5  -:1 88:.5 86:.5 84:.5 81:.5  -:.5 88:.5 86:.25 84:.25 81:.5 79:.5 81:.5 -:3`, (b, m, d) => { plink(b, m, 0.45); plink(b, m + 12, 0.16); lead(b, m - 12, Math.min(d, 0.4), 0.11); });
    for (const b of [3, 7, 9]) stab(b + 0.5, [60, 64, 69], 0.25, 0.12);
    finish(33); }],
  // Chín điệu lấy tên từ Audition. Nhạc tự soạn, không lấy từ game; tiếng động rơi đúng phách của động tác trong ong-do-nhay.svg.
  moonwalk: [9, -14, () => { // funk: bass đi bước, búng tay, tiếng giày miết mặt bàn, xoay người ở phách 6 và 13
    buildUp(); burst(); each(2, (b) => kick(b)); each(2, (b) => { kick(b + 0.75, 0.6); clap(b + 1, 0.45); }); each(0.5, (b) => hat(b, 0.16)); each(1, (b) => hat(b + 0.75, 0.1));
    for (let b = 0; b < BEATS; b += 2) [[0, 0, 0.3], [0.5, 12, 0.2], [0.75, 10, 0.2], [1.25, 7, 0.2], [1.75, 5, 0.2]].forEach(([o, up, d]) => bass(b + o, rootAt(b) + up, d, 0.5));
    each(1, (b) => fan(b + 0.3, b < 7 ? 0.5 - b / 7 : b / 7 - 1.5, 0.45)); for (const b of [6, 13]) { fan(b + 0.5, 0, 1); cymbals(at(b), 0.1, 0.3); }
    tune(`-:.5 72:.25 74:.25 76:.5 79:.5  -:.5 76:.25 74:.25 72:1  -:.5 76:.25 79:.25 81:.5 79:.5  84:.5 81:.5 79:1
          -:.5 79:.25 81:.25 84:.5 81:.5  -:.5 79:.25 76:.25 74:1  76:.5 79:.5 81:1`, (b, m, d) => { plink(b, m, 0.34); lead(b, m - 12, d * 0.7, 0.13); });
    for (const b of [1.5, 5.5, 9.5]) stab(b, [60, 64, 69], 0.2, 0.12); finish(33); }],
  robot: [9, -14, () => { // điện tử: tiếng bíp vuông và tiếng mô tơ, mỗi phách một cú giật
    buildUp(); burst(); beatOf();
    const square = (beat, midi, length, gain) => mix(shape(length * B, (t) => { const w = 2 * Math.PI * hz(midi) * t; return Math.sin(w) + Math.sin(3 * w) / 3 + Math.sin(5 * w) / 5; }), at(beat), { gain, pan: 0.2, reverb: 0.15 });
    each(1, (b) => { let ph = 0; mix(shape(0.1, (t) => { ph += 2 * Math.PI * (b % 2 ? 900 - 5000 * t : 300 + 5000 * t) / RATE; return Math.sign(Math.sin(ph)) * 0.4; }), at(b) - 0.06, { gain: 0.35, pan: b % 2 ? 0.5 : -0.5, reverb: 0.1 }); bass(b + 0.5, rootAt(b), 0.2); bass(b + 0.75, rootAt(b), 0.2, 0.4); });
    tune(`69:.25 -:.25 69:.25 -:.25 76:.25 -:.25 74:.25 72:.25  69:.25 -:.25 69:.25 -:.25 79:.5 76:.5  72:.25 -:.25 72:.25 -:.25 79:.25 -:.25 76:.25 74:.25  72:.25 -:.25 74:.25 -:.25 76:1
          69:.25 -:.25 69:.25 -:.25 81:.25 -:.25 79:.25 76:.25  81:.25 79:.25 76:.25 74:.25 72:.5 74:.5  69:.25 81:.25 69:.25 81:.25 81:1`, (b, m, d) => square(b, m, d * 0.9, 0.26));
    finish(33); }],
  trongchuoi: [9, -14, () => { // còi trượt lúc lộn lên và lúc đứng dậy, ở giữa là điệu tưng tửng
    buildUp(); burst(); beatOf(); each(1, (b) => bass(b + 0.5, rootAt(b), 0.35));
    glide(0, 1.5, 380, 1500); bigDrum(at(1.5), 0.8); glide(12.5, 1.5, 1500, 380);
    tune(`-:2 81:.25 84:.25 81:.5 79:.5 76:.5  79:.25 81:.25 79:.5 76:.5 74:.5  76:.5 79:.5 81:.5 84:.5  86:.25 84:.25 81:.5 84:.5 81:.5  79:.25 81:.25 84:.5 86:.5 -:.5  -:2`, (b, m, d) => { plink(b, m, 0.45); lead(b, m - 12, Math.min(d, 0.4), 0.13); });
    each(0.5, (b) => smallDrum(at(b), b >= 2 && b < 12 ? 0.2 : 0)); finish(33); }],
  quaydau: [9, -13.5, () => { // breakbeat: trống gãy, tiếng miết đĩa, gió xoáy mỗi nửa phách
    buildUp(); burst();
    for (let b = 0; b < BEATS; b += 4) { for (const o of [0, 0.5, 2.5, 3.25]) if (b + o < BEATS) kick(b + o); for (const o of [1, 1.75, 2.25, 3]) if (b + o < BEATS) clap(b + o, o % 1 ? 0.2 : 0.5); } each(0.25, (b) => hat(b, 0.14)); each(2, (b) => hat(b + 1.5, 0.26, true));
    const scratch = (beat) => { let low = 0; mix(shape(0.22, (t) => { const p = t / 0.22; low += (0.1 + 0.5 * Math.abs(Math.sin(3 * Math.PI * p))) * (noise() - low); return low * Math.abs(Math.sin(3 * Math.PI * p)); }), at(beat), { gain: 0.6, pan: 0.3, reverb: 0.1 }); };
    for (const b of [1.5, 5.5, 7.5, 9.5, 12.5]) scratch(b); for (let b = 2; b < 12; b += 0.5) fan(b + 0.25, b % 1 ? 0.7 : -0.7, 0.45);
    for (let b = 0; b < BEATS; b += 2) [[0, 0, 0.4], [0.75, 0, 0.2], [1.25, 3, 0.2], [1.5, 5, 0.3]].forEach(([o, up, d]) => bass(b + o, 33 + up, d, 0.55));
    tune(`-:1.5 81:.25 79:.25  76:.5 -:.5 74:.25 76:.25 79:.5  81:.5 -:.5 84:.25 81:.25 79:.5  76:.5 -:.5 74:.25 76:.25 74:.5  69:.5 -:.5 81:.25 84:.25 86:.5  88:.5 86:.25 84:.25 81:.5 79:.5  81:1 -:1`, (b, m, d) => lead(b, m, d, 0.24)); finish(33); }],
  damboc: [9, -13.5, () => { // võ đài: chuông mở màn, mỗi phách một cú đấm, kèn thúc
    buildUp(); burst(); beatOf();
    const bell = (beat) => mix(shape(0.9, (t) => [1, 2.76, 5.4].reduce((s, k, i) => s + Math.sin(2 * Math.PI * 830 * k * t) / (i + 1), 0) * Math.exp(-t / 0.25)), at(beat), { gain: 0.3, reverb: 0.3 });
    bell(0); bell(0.5); bell(13);
    const punch = (beat, pan) => { let ph = 0, low = 0; mix(shape(0.16, (t) => { ph += 2 * Math.PI * (70 + 160 * Math.exp(-t / 0.02)) / RATE; low += 0.35 * (noise() - low); return Math.sin(ph) * Math.exp(-t / 0.05) + 2 * low * Math.exp(-t / 0.018); }), at(beat), { gain: 0.8, pan, reverb: 0.15 }); };
    each(2, (b) => { punch(b + 0.6, -0.5); punch(b + 1.6, 0.5); }); each(1, (b) => { bass(b + 0.5, 33, 0.22, 0.5); bass(b + 0.75, b % 4 === 3 ? 36 : 33, 0.2, 0.45); });
    for (let b = 1; b < 13; b += 4) { horn('A4 C5 E5', at(b), 0.16, 0.1); horn('A4 C5 E5', at(b + 0.5), 0.16, 0.1); horn('G4 C5 D5', at(b + 1), 0.35, 0.1); if (b < 9) horn('A4 C5 E5', at(b + 2), 0.5, 0.11); }
    finish(33); }],
  thatim: [9, -14, () => { // ngọt: hợp âm trưởng, chuông nhỏ, tim đập hai tiếng, lấp lánh lúc tim hiện
    buildUp(); burst(); each(1, (b) => kick(b, 0.8)); each(2, (b) => clap(b + 1, 0.35)); each(1, (b) => hat(b + 0.5, 0.2, true));
    const chords = [[36, 60, 64, 67], [33, 60, 64, 69], [29, 60, 65, 69], [31, 59, 62, 67]];
    each(2, (b) => { const [root, ...notes] = chords[(b / 2) % 4]; stab(b, notes, 1.6, 0.11); bass(b + 0.5, root, 0.4, 0.45); bass(b + 1.5, root, 0.4, 0.45); });
    for (let b = 2; b < 13; b += 2) { bigDrum(at(b + 0.5), 0.45); bigDrum(at(b + 0.75), 0.3); } for (const b of [2, 7, 12]) clip('shimmer-medium-sparkle.flac', at(b), 0.4);
    tune(`-:1 79:.5 81:.5  84:1 83:.5 84:.5  81:1 79:.5 76:.5  79:1.5 -:.5  -:.5 79:.5 84:.5 86:.5  88:1 86:.5 84:.5  84:2`, (b, m, d) => { plink(b, m, 0.4); mix(flute(hz(m), d * B * 0.92), at(b), { gain: 0.2, pan: 0.15, reverb: 0.5 }); lead(b, m - 12, d, 0.09); });
    finish(36); }],
  dabay: [9, -13.5, () => { // võ thuật: trống cái, cồng, tiếng vút rồi chạm mỗi cú đá
    buildUp(); burst(); beatOf(); clip('179-gong.flac', at(0), 0.6, { reverb: 0.4 });
    for (let b = 0; b < BEATS; b += 2) { fan(b + 0.6, b % 4 ? 0.7 : -0.7, 1.3); bigDrum(at(b + 0.75), 0.9); smallDrum(at(b + 0.75), 0.4); [1.25, 1.5, 1.75].forEach((o) => bigDrum(at(b + o), 0.35)); }
    each(1, (b) => bass(b + 0.5, rootAt(b), 0.35));
    tune(`81:.5 84:.25 81:.25 79:.5 76:.5  81:1 -:1  84:.5 86:.25 84:.25 81:.5 79:.5  76:1 -:1  88:.5 86:.25 84:.25 86:.5 81:.5  84:.5 81:.25 79:.25 76:.5 79:.5  81:1 -:1`, (b, m, d) => {
      mix(pluck(hz(m), Math.max(0.5, d * B + 0.35), { pick: 0.13, harmonics: 24, ring: 3, damping: 0.2, vibrato: 0.004 }), at(b), { gain: 0.6, pan: -0.2, reverb: 0.3 }); lead(b, m - 12, d, 0.15); });
    finish(33); }],
  convit: [9, -14, () => { // ngộ nghĩnh: kèn ục ịch hai nốt, tiếng cạp cạp ở phách lẻ
    buildUp(); burst(); beatOf();
    const quack = (beat, high = 1) => mix(shape(0.16, (t) => { const p = t / 0.16; const w = 2 * Math.PI * high * (330 * t - 420 * t * t); let s = 0; for (let n = 1; n < 14; n++) s += Math.sin(n * w) * Math.exp(-(((n * 330 * high - 1150) / 520) ** 2)); return s * Math.sin(Math.PI * Math.min(1, p * 1.05)) ** 0.6; }), at(beat), { gain: 0.5, pan: 0.3, reverb: 0.12 });
    for (let b = 1; b < BEATS; b += 2) { quack(b + 0.5); quack(b + 0.75, 1.15); } quack(13, 0.85);
    each(1, (b) => bass(b, rootAt(b) + (b % 2 ? 7 : 0), 0.3, 0.5));
    tune(`72:.5 76:.5 79:.5 -:.5  76:.5 72:.5 -:1  74:.5 76:.5 79:.5 -:.5  81:.5 79:.5 -:1  84:.5 81:.5 79:.5 -:.5  76:.5 79:.5 -:1  74:.25 76:.25 74:.5 72:1`, (b, m, d) => { plink(b, m, 0.45); plink(b, m - 12, 0.3); lead(b, m - 24, Math.min(d, 0.3), 0.16); });
    finish(36); }],
  taodang: [9, -14, () => { // sàn diễn: house sang, hai phách một dáng kèm tiếng máy ảnh
    buildUp(); burst(); beatOf();
    const shutter = (beat) => { for (const o of [0, 0.07]) mix(highNoise(0.05, 0.01), at(beat) + o, { gain: 0.9, pan: -0.3, reverb: 0.1 }); clip('shimmer-short-sparkle.flac', at(beat) + 0.05, 0.35); };
    each(2, (b) => { shutter(b + 0.15); stab(b, [57, 60, 64, 67].map((m) => m + [0, -4, 3, -2][Math.floor(b / 4) % 4]), 0.3, 0.13); stab(b + 0.75, [57, 60, 64, 67].map((m) => m + [0, -4, 3, -2][Math.floor(b / 4) % 4]), 0.25, 0.1); });
    each(1, (b) => { bass(b + 0.5, rootAt(b), 0.3); bass(b + 0.75, rootAt(b) + 12, 0.15, 0.3); });
    tune(`-:1 88:.5 86:.5  84:1 -:1  -:1 84:.5 86:.5  81:1 -:1  -:1 88:.5 91:.5  88:.5 86:.5 84:.5 81:.5  84:.5 86:.5 81:1`, (b, m, d) => lead(b, m - 12, d, 0.24));
    finish(33); }]
};
function addReverb(target, delays) {
  for (const delay of delays) {
    const line = new Float32Array(delay); let damped = 0;
    for (let i = 0; i < TOTAL; i++) { const s = i % delay; const echo = line[s]; damped += 0.45 * (echo - damped); line[s] = send[i] + damped * 0.72; target[i] += echo * 0.16; }
  }
}
function build(name, [seconds, lufs, play], { chain, fade }) {
  TOTAL = Math.round(seconds * RATE); left = new Float32Array(TOTAL); right = new Float32Array(TOTAL); send = new Float32Array(TOTAL);
  play();
  addReverb(left, [1557, 1867, 2213, 2659]); addReverb(right, [1613, 1931, 2293, 2731]);
  const tail = Math.min(fade, seconds * 0.35) * RATE; const pcm = new Float32Array(TOTAL * 2); let top = 0;
  for (let i = 0; i < TOTAL; i++) { const f = Math.min(1, (TOTAL - i) / tail); pcm[2 * i] = left[i] * f; pcm[2 * i + 1] = right[i] * f; top = Math.max(top, Math.abs(pcm[2 * i]), Math.abs(pcm[2 * i + 1])); }
  for (let i = 0; i < pcm.length; i++) pcm[i] /= top;
  const input = ['-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', 'pipe:0'].map(String); const buf = Buffer.from(pcm.buffer);
  const comp = `highpass=f=35,${chain}:attack=12:release=120,apad=pad_dur=1`;
  const seen = spawnSync('ffmpeg', ['-hide_banner', ...input, '-af', `${comp},ebur128`, '-f', 'null', '-'], { input: buf, encoding: 'utf8' }).stderr;
  const now = Number(seen.split('Summary:')[1].match(/I:\s+(-?[\d.]+)/)[1]);
  const res = spawnSync('ffmpeg', ['-y', '-v', 'error', ...input, '-af', `${comp.replace(/,apad.*/, '')},volume=${lufs - now}dB,alimiter=limit=0.84:level=false:attack=1:release=60`, '-c:a', 'libmp3lame', '-b:a', '160k', `${OUT}/${name}.mp3`], { input: buf });
  if (res.status) throw new Error(String(res.stderr));
  console.log(name, seconds, 'từ', now, 'đến', lufs);
}

mkdirSync(`${OUT}/qua`, { recursive: true });
mkdirSync(`${OUT}/nhay`, { recursive: true });
for (const [name, sound] of Object.entries(GIFT_SOUNDS)) build(`qua/${name}`, sound, { chain: 'acompressor=threshold=0.35:ratio=2', fade: 0.9 });
reseed();
for (const [name, sound] of Object.entries(DANCE_SOUNDS)) build(`nhay/${name}`, sound, { chain: 'bass=g=-2:f=80,treble=g=5:f=3500,acompressor=threshold=0.35:ratio=1.5', fade: 0.5 });
