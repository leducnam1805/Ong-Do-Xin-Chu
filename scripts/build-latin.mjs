/**
 * Tạo public/assets/latin/strokes.json: nét bút lông cho chữ Latin, số và ký hiệu lập trình.
 * Đường giữa lấy từ bộ chữ Hershey (hersheytext.json, phạm vi công cộng); thân nét được
 * dựng quanh đường giữa, dày ở nét sổ và mảnh ở nét ngang, cùng định dạng với strokes.json
 * của chữ Hán nên màn hình vẽ hai loại chữ bằng một cách.
 *   bun install --no-save hersheytext@2.0.0 && node scripts/build-latin.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const font = JSON.parse(readFileSync(require.resolve('hersheytext/hersheytext.json'), 'utf8')).futural;
const UNIT = 31;       // một đơn vị Hershey trong khung chữ 1024
const TOP = 803;       // y của đỉnh chữ hoa; trục y hướng lên
const CORNER = 0.62;   // góc gãy gắt hơn mức này (radian) thì nhấc bút, viết nét mới
const round = Math.round;

const parse = (d) => d.split('M').filter((part) => part.trim())
  .map((part) => part.replace(/L/g, ' ').trim().split(/\s+/).map((pair) => pair.split(',').map(Number)));

/** Tách ở góc nhọn để thân nét không tự cắt chính nó. */
function splitCorners(points) {
  const parts = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    parts.at(-1).push(points[i]);
    if (i === points.length - 1) break;
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    let turn = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    const shortest = Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]));
    if (turn > (shortest < 3 ? 1.2 : CORNER)) parts.push([points[i]]);
  }
  return parts;
}

/** Đường cong mượt đi qua mọi điểm (Catmull-Rom). */
function smooth(points) {
  if (points.length < 3) {
    const [[x0, y0], [x1, y1]] = points;
    return [0, 0.25, 0.5, 0.75, 1].map((t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  }
  const closed = points[0].join() === points.at(-1).join();
  const at = (i) => {
    if (i < 0) return closed ? points.at(-2) : points[0];
    if (i >= points.length) return closed ? points[1] : points.at(-1);
    return points[i];
  };
  const out = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (const t of [1 / 3, 2 / 3, 1]) {
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
    }
  }
  return out;
}

/** Thân nét: đặt bút đậm, thu bút thon lại, nét sổ dày hơn nét ngang. */
function outline(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const total = lengths.at(-1);
  const left = [];
  const right = [];
  points.forEach((point, i) => {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(points.length - 1, i + 1)];
    const angle = Math.atan2(after[1] - before[1], after[0] - before[0]);
    const taper = total < 120 ? 1 : 1.08 - 0.42 * (lengths[i] / total) ** 2;
    const half = (37 + 17 * Math.abs(Math.sin(angle))) * taper;
    const [dx, dy] = [-Math.sin(angle) * half, Math.cos(angle) * half];
    left.push([point[0] + dx, point[1] + dy, half]);
    right.unshift([point[0] - dx, point[1] - dy, half]);
  });
  const xy = ([x, y]) => `${round(x)} ${round(y)}`;
  const cap = (half, to) => `A${round(half)} ${round(half)} 0 0 0 ${xy(to)}`;
  return `M${left.map(xy).join('L')}${cap(left.at(-1)[2], right[0])}L${right.slice(1).map(xy).join('L')}${cap(right.at(-1)[2], left[0])}Z`;
}

function glyph(lines, width) {
  const strokes = [];
  const medians = [];
  for (const line of lines) {
    const points = line.map(([x, y]) => [x * UNIT, TOP - (y - 1) * UNIT]);
    for (const part of splitCorners(points)) {
      const curve = smooth(part);
      strokes.push(outline(curve));
      medians.push(curve.map((point) => point.map(round)));
    }
  }
  return { width: round(width * UNIT), strokes, medians };
}

const out = {};
font.chars.forEach(({ d, o }, i) => { out[String.fromCharCode(33 + i)] = glyph(parse(d || ''), o * 2); });
out[' '] = { width: 12 * UNIT, strokes: [], medians: [] };

/** Chữ quốc ngữ: chữ cái Hershey thêm dấu mũ, móc, trăng, gạch và năm dấu thanh. Trục y hướng xuống. */
const VOWELS = ['a', 'ă', 'â', 'e', 'ê', 'i', 'o', 'ô', 'ơ', 'u', 'ư', 'y'];
const TONES = { '': '', '\u0301': 'sac', '\u0300': 'huyen', '\u0309': 'hoi', '\u0303': 'nga', '\u0323': 'nang' };
function vietnamese(char) {
  const [base, ...marks] = [...char.normalize('NFD')];
  const { d, o } = font.chars[base.charCodeAt(0) - 33];
  let lines = parse(d);
  if (base === 'i') lines = lines.slice(1); // dấu thanh thay chấm trên chữ i
  const all = lines.flat();
  const xs = all.map(([x]) => x);
  const right = Math.max(...xs);
  const top = Math.min(...all.map(([, y]) => y));
  const c = 'Yy'.includes(base) ? 9 * (base === 'Y') + 8 * (base === 'y') : (Math.min(...xs) + right) / 2;
  let width = o * 2;
  let t = top; // mép trên của phần đã viết
  const has = (mark) => marks.includes(mark);
  if (has('\u0302')) { lines.push([[c - 5, t - 2], [c, t - 6], [c + 5, t - 2]]); t -= 6; }
  if (has('\u0306')) { lines.push([[c - 4, t - 6], [c - 3, t - 3.5], [c, t - 2.5], [c + 3, t - 3.5], [c + 4, t - 6]]); t -= 5; }
  if (has('\u031b')) {
    const from = 'Uu'.includes(base) ? [right, top + 2] : [right - 2, top + 2];
    lines.push([from, [right + 2.5, top + 1], [right + 3.5, top - 2]]);
    width += 3;
  }
  const hat = has('\u0302');
  const tone = Object.keys(TONES).find((mark) => mark && marks.includes(mark));
  if (tone === '\u0301') lines.push(hat ? [[c + 4, t + 0.5], [c + 8, t - 4]] : [[c - 1, t - 2.5], [c + 3.5, t - 7]]);
  if (tone === '\u0300') lines.push(hat ? [[c - 8, t - 4], [c - 4, t + 0.5]] : [[c - 3.5, t - 7], [c + 1, t - 2.5]]);
  if (tone === '\u0309') {
    const [x, y] = hat ? [c + 6, t + 1.5] : [c, t];
    lines.push([[x - 2, y - 7], [x + 0.5, y - 8], [x + 2.2, y - 6.5], [x + 1.5, y - 4.8], [x, y - 4], [x, y - 2.5]]);
  }
  if (tone === '\u0303') lines.push([[c - 5, t - 2.5], [c - 3, t - 5], [c - 0.5, t - 4.5], [c + 1.5, t - 3], [c + 3.5, t - 3], [c + 5, t - 5.5]]);
  if (tone === '\u0323') lines.push([[c + (base === 'y' ? 4 : 0) - 0.4, 26], [c + (base === 'y' ? 4 : 0) + 0.4, 26.6]]);
  return glyph(lines, width);
}
for (const vowel of VOWELS) {
  for (const tone of Object.keys(TONES)) {
    for (const char of [vowel + tone, (vowel + tone).toUpperCase()].map((text) => text.normalize('NFC'))) {
      if (char.length === 1 && char.normalize('NFD').length > 1) out[char] = vietnamese(char);
    }
  }
}
const letter = (char) => font.chars[char.charCodeAt(0) - 33];
out['đ'] = glyph([...parse(letter('d').d), [[10, 4.5], [19, 4.5]]], letter('d').o * 2);
out['Đ'] = glyph([...parse(letter('D').d), [[0.5, 11.5], [10, 11.5]]], letter('D').o * 2);

mkdirSync(new URL('../public/assets/latin/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/assets/latin/strokes.json', import.meta.url), JSON.stringify(out));
console.log(`Đã ghi ${Object.keys(out).length} ký tự.`);
