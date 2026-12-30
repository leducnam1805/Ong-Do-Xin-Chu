/**
 * Tạo public/assets/nhac/nhac-tet.mp3: bản nhạc Tết do dự án tự soạn, tự tổng hợp tiếng
 * đàn tranh, sáo trúc, đàn nguyệt, trống và chũm chọe, không lấy từ bài hát hay bản thu nào.
 * Sửa giai điệu trong SECTIONS rồi chạy lại (cần ffmpeg):
 *   node scripts/build-nhac-tet.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const BEAT = 60 / 116; // giây mỗi phách
const BAR = 4 * BEAT;
const LEVEL_DB = -6;
const OUT = fileURLToPath(new URL('../public/assets/nhac/nhac-tet.mp3', import.meta.url));

// Mỗi nốt là "tên nốt:độ dài" tính theo nửa phách, mỗi ô nhịp đủ 8 nửa phách, "-" là nghỉ.
// Cả bài dùng thang ngũ cung Đô Rê Mi Sol La.
const SECTIONS = {
  A: [
    'G4:1 A4:1 C5:2 D5:1 E5:1 D5:2',
    'E5:1 G5:1 E5:1 D5:1 C5:2 A4:2',
    'C5:1 D5:1 E5:2 G5:1 E5:1 D5:1 C5:1',
    'D5:6 -:2',
    'E5:1 G5:1 A5:2 G5:1 E5:1 D5:2',
    'C5:1 D5:1 E5:1 C5:1 A4:2 G4:2',
    'A4:1 C5:1 D5:2 E5:1 D5:1 A4:1 D5:1',
    'C5:6 -:2'
  ],
  B: [
    'A5:3 G5:1 E5:2 G5:2',
    'A5:1 C6:1 A5:1 G5:1 E5:4',
    'G5:3 E5:1 D5:2 E5:2',
    'G5:1 E5:1 D5:1 C5:1 D5:4',
    'A5:3 G5:1 E5:2 G5:2',
    'C6:2 A5:1 G5:1 A5:4',
    'G5:1 A5:1 G5:1 E5:1 D5:1 E5:1 D5:1 C5:1',
    'A4:1 C5:1 D5:1 E5:1 C5:4'
  ],
  C: [
    'C5:.5 D5:.5 E5:.5 G5:.5 A5:2 G5:2 E5:2',
    'D5:.5 E5:.5 G5:.5 A5:.5 C6:2 A5:4',
    'A5:1 G5:1 E5:1 G5:1 D5:2 E5:2',
    'C5:1 D5:1 E5:1 D5:1 G4:4',
    'C5:.5 D5:.5 E5:.5 G5:.5 A5:2 G5:2 E5:2',
    'D5:.5 E5:.5 G5:.5 A5:.5 C6:2 A5:4',
    'G5:1 E5:1 D5:1 C5:1 A4:1 C5:1 D5:2',
    'C5:6 -:2'
  ]
};
// Nốt trầm của đàn nguyệt cho từng ô nhịp: [phách 1, phách 3].
const BASS = {
  A: ['C3 G3', 'C3 A2', 'C3 E3', 'G2 D3', 'A2 E3', 'C3 G2', 'D3 G2', 'C3 G2'],
  B: ['A2 E3', 'A2 E3', 'G2 D3', 'G2 D3', 'A2 E3', 'A2 E3', 'G2 D3', 'C3 G2'],
  C: ['C3 A2', 'D3 A2', 'A2 D3', 'C3 G2', 'C3 A2', 'D3 A2', 'G2 D3', 'C3 G2']
};
const FORM = [
  { section: 'A', zither: true },
  { section: 'A', zither: true, flute: true },
  { section: 'B', flute: true },
  { section: 'A', zither: true, flute: true },
  { section: 'C', zither: true },
  { section: 'B', zither: true, flute: true },
  { section: 'A', zither: true, flute: true }
];
const INTRO_BARS = 4;
const OUTRO_BARS = 2;

const TOTAL = Math.round((INTRO_BARS + FORM.length * 8 + OUTRO_BARS) * BAR * RATE);
const left = new Float32Array(TOTAL);
const right = new Float32Array(TOTAL);
const send = new Float32Array(TOTAL); // phần gửi sang vang

// Số ngẫu nhiên có hạt giống, để lần nào chạy cũng ra cùng một bản nhạc.
let seed = 1802;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const noise = () => random() * 2 - 1;

const SEMITONE = { C: 0, D: 2, E: 4, G: 7, A: 9 };
const frequency = (note) => 440 * 2 ** ((SEMITONE[note[0]] + (Number(note[1]) + 1) * 12 - 69) / 12);

/** Trộn một âm vào bài. Phần đuôi vượt cuối bài vòng về đầu để lặp không bị hụt. */
function mix(samples, time, { gain, pan = 0, reverb = 0.25 }) {
  const start = Math.round(time * RATE);
  const l = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const r = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < samples.length; i++) {
    const at = (((start + i) % TOTAL) + TOTAL) % TOTAL;
    left[at] += samples[i] * l;
    right[at] += samples[i] * r;
    send[at] += samples[i] * gain * reverb;
  }
}

/** Dây gảy (Karplus-Strong), có rung và nhấn nhá nhẹ như đàn tranh. */
function pluck(freq, seconds, { pick, harmonics, ring, damping, vibrato = 0 }) {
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
function flute(freq, seconds) {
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

function drum(from, to, decay, skin) {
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
function cymbal(decay) {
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

function fadeOut(samples, seconds) {
  const length = Math.min(samples.length, Math.round(seconds * RATE));
  for (let i = 0; i < length; i++) samples[samples.length - 1 - i] *= i / length;
  return samples;
}

const bigDrum = (time, gain = 0.5) => mix(drum(165, 82, 0.2, 0.7), time, { gain: gain * 0.6, reverb: 0.2 });
const smallDrum = (time, gain = 0.16) => mix(drum(420, 235, 0.07, 0.9), time, { gain, pan: 0.3 });
const cymbals = (time, gain = 0.09, decay = 0.28) => mix(cymbal(decay), time, { gain, pan: -0.35, reverb: 0.3 });
const zither = (note, time, gain = 0.5, seconds = 1.6) =>
  mix(pluck(frequency(note), seconds, { pick: 0.13, harmonics: 24, ring: 4.5, damping: 0.2, vibrato: 0.004 }), time, { gain, pan: -0.25, reverb: 0.35 });
const lute = (note, time, gain) =>
  mix(pluck(frequency(note), 0.9, { pick: 0.3, harmonics: 7, ring: 1.6, damping: 0.5 }), time, { gain, pan: 0.25, reverb: 0.2 });

/** Vuốt dây đàn tranh từ trầm lên cao. */
function glissando(time) {
  ['G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6'].forEach((note, i) =>
    zither(note, time + i * 0.05, 0.16 + i * 0.015, 1.4));
}

/** Nhịp trống hội cho một ô nhịp; ô cuối câu thì dồn trống. */
function festivalBar(time, { last, full }) {
  const at = (half) => time + (half * BEAT) / 2;
  bigDrum(at(0));
  bigDrum(at(3), 0.3);
  bigDrum(at(4), 0.42);
  for (const half of [2, 6]) smallDrum(at(half));
  if (last) for (const half of [5, 5.5, 6.5, 7, 7.5]) smallDrum(at(half), 0.13);
  if (full) for (const half of [2, 6]) cymbals(at(half), 0.05, 0.09);
}

function parse(bar, name) {
  let position = 0;
  const notes = bar.split(' ').map((token) => {
    const [note, length] = token.split(':');
    const parsed = { note, at: position, length: Number(length) };
    position += parsed.length;
    return parsed;
  });
  if (position !== 8) throw new Error(`Ô nhịp ${name} dài ${position} nửa phách, phải là 8: ${bar}`);
  return notes.filter((n) => n.note !== '-');
}

// Mở đầu: trống dồn nhanh dần, chũm chọe và tiếng vuốt đàn.
for (const beat of [0, 2, 4, 5, 6, 7, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5]) bigDrum(beat * BEAT, 0.28 + beat * 0.017);
for (const beat of [0, 4, 8]) cymbals(beat * BEAT, 0.11, 0.5);
for (let i = 0; i < 8; i++) smallDrum((12 + i / 4) * BEAT, 0.08 + i * 0.012);
bigDrum(12 * BEAT);
bigDrum(14 * BEAT);
glissando(14.6 * BEAT);

FORM.forEach(({ section, zither: hasZither, flute: hasFlute }, part) => {
  SECTIONS[section].forEach((bar, index) => {
    const time = (INTRO_BARS + part * 8 + index) * BAR;
    for (const { note, at, length } of parse(bar, `${section}${index + 1}`)) {
      const when = time + (at * BEAT) / 2;
      const played = when + (random() - 0.5) * 0.012; // tay đàn không đều như máy
      const seconds = (length * BEAT) / 2;
      if (hasZither) {
        zither(note, played, 0.5, Math.min(2.2, seconds + 1));
        if (length >= 2) zither(`${note[0]}${note[1] - 1}`, played, 0.2); // chập quãng tám
      }
      if (hasFlute) mix(flute(frequency(note), seconds * 0.94), when, { gain: hasZither ? 0.085 : 0.13, pan: 0.12, reverb: 0.5 });
    }
    const [first, second] = BASS[section][index].split(' ');
    lute(first, time, 0.4);
    lute(second, time + 2 * BEAT, 0.36);
    for (const beat of [1, 3]) lute(`${(beat === 1 ? first : second)[0]}4`, time + beat * BEAT, 0.24);
    festivalBar(time, { last: index % 4 === 3, full: part > 0 });
  });
  const start = (INTRO_BARS + part * 8) * BAR;
  cymbals(start, 0.11, 0.5);
  if (part) glissando(start - 0.6);
});

// Kết: ba tiếng trống và một tiếng vuốt đàn, rồi ngân ra để nối về đầu bài.
const ending = (INTRO_BARS + FORM.length * 8) * BAR;
for (const beat of [0, 1, 2]) bigDrum(ending + beat * BEAT, 0.45);
cymbals(ending + 2 * BEAT, 0.12, 0.6);
for (const note of ['C4', 'G4', 'C5', 'E5']) zither(note, ending + 2 * BEAT, 0.35, 2.5);

/** Vang của sân đình: bốn mạch trễ song song mỗi bên. Chạy hai vòng để đuôi vang cũng khớp chỗ lặp. */
function addReverb(target, delays) {
  for (const delay of delays) {
    const line = new Float32Array(delay);
    let damped = 0;
    for (let i = 0; i < TOTAL * 2; i++) {
      const slot = i % delay;
      const echo = line[slot];
      damped += 0.45 * (echo - damped);
      line[slot] = send[i % TOTAL] + damped * 0.78;
      if (i >= TOTAL) target[i - TOTAL] += echo * 0.16;
    }
  }
}
addReverb(left, [1557, 1867, 2213, 2659]);
addReverb(right, [1613, 1931, 2293, 2731]);

let peak = 0;
for (let i = 0; i < TOTAL; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
const pcm = new Float32Array(TOTAL * 2);
for (let i = 0; i < TOTAL; i++) {
  pcm[i * 2] = left[i] / peak;
  pcm[i * 2 + 1] = right[i] / peak;
}

mkdirSync(dirname(OUT), { recursive: true });
const encoded = spawnSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', 'pipe:0',
  // Ép bớt đỉnh trống, rồi đưa về ngang độ to của giọng ông đồ (khoảng -18 LUFS).
  '-af', `highpass=f=40,volume=6dB,alimiter=limit=0.9:level=false:attack=3:release=80,volume=${LEVEL_DB}dB`,
  '-metadata', 'title=Nhạc Tết sân chữ ông đồ', '-c:a', 'libmp3lame', '-b:a', '160k', OUT
], { input: Buffer.from(pcm.buffer), stdio: ['pipe', 'inherit', 'inherit'] });
if (encoded.status !== 0) throw encoded.error || new Error('ffmpeg không tạo được mp3');
console.log(`${OUT}: ${(TOTAL / RATE).toFixed(1)} giây`);
