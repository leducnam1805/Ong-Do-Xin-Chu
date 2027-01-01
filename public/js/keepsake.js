/**
 * Vẽ một bức chữ thành ảnh để khách giữ: giấy đỏ, chữ, tên người xin, lời chúc, ngày và tên kênh.
 * Vẽ ngay trong trình duyệt bằng đúng dữ liệu nét của live, không gửi đi đâu.
 */
import { layoutWork } from './calligraphy-layout.js';

export const WIDTH = 1080;
export const HEIGHT = 1440; // 3:4, đăng bài ảnh TikTok hay gửi tin nhắn đều không bị cắt
const BOX = 1024;
const INK = '#1c0f0b';
const GOLD = '#e9b54c';
const GOLD_LIGHT = '#ffe3a1';
const CREAM = '#fdf0d8';
const HAND = "'Charm', cursive";
const PLAIN = "'Be Vietnam Pro', system-ui, sans-serif";

let glyphs = null;
/** Dữ liệu nét và phông chữ. Không có mạng thì phông rơi về phông của máy, ảnh vẫn vẽ được. */
function prepare() {
  glyphs ??= Promise.all([
    ...['han', 'latin'].map((kind) => fetch(`/assets/${kind}/strokes.json`).then((res) => {
      if (!res.ok) throw new Error(`không tải được nét chữ (${res.status})`);
      return res.json();
    })),
    Promise.all([`700 90px ${HAND}`, `600 40px ${PLAIN}`].map((font) => document.fonts.load(font, 'Chữ ông đồ'))).catch(() => {})
  ]).then(([han, latin]) => ({ han, latin })).catch((err) => {
    glyphs = null; // lần sau thử lại
    throw err;
  });
  return glyphs;
}

function drawGlyph(ctx, { data, x, y, size }, fill) {
  const scale = size / BOX;
  ctx.save();
  // Dữ liệu nét có trục y hướng lên và đường gốc ở 900, như calligraphy-stage.js.
  ctx.translate(x, y + 900 * scale);
  ctx.scale(scale, -scale);
  ctx.fillStyle = fill;
  for (const d of data.strokes) ctx.fill(new Path2D(d));
  ctx.restore();
}

/** Ngắt dòng theo bề rộng; một từ dài quá thì cắt giữa từ, để tên lạ không tràn khỏi giấy. */
export function wrapText(text, width, measure) {
  const lines = [];
  let line = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    if (line && measure(`${line} ${word}`) <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (measure(word) > width && word.length > 1) {
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut)) > width) cut -= 1;
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}

/** Viết chữ vào giữa, thu cỡ cho tới khi vừa số dòng. Trả về mép dưới. */
function writeCentered(ctx, text, { top, width, size, rows, weight, family, color, leading = 1.35 }) {
  let lines = [];
  for (let px = size; ; px -= 2) {
    ctx.font = `${weight} ${px}px ${family}`;
    lines = wrapText(text, width, (part) => ctx.measureText(part).width);
    if (lines.length <= rows || px <= 24) {
      size = px;
      break;
    }
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, at) => ctx.fillText(line, WIDTH / 2, top + size * leading * (at + 0.5)));
  return top + size * leading * lines.length;
}

function drawPaper(ctx, tier) {
  ctx.fillStyle = '#4a2213';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#7a3f22';
  ctx.fillRect(10, 10, WIDTH - 20, HEIGHT - 20);
  const red = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT * 0.3);
  red.addColorStop(0, '#b52117');
  red.addColorStop(0.5, '#cf3227');
  red.addColorStop(1, '#bd251b');
  ctx.fillStyle = red;
  ctx.fillRect(40, 40, WIDTH - 80, HEIGHT - 80);
  if (tier >= 2) {
    // Giấy rắc vàng. Vị trí tính cố định, nên vẽ lại vẫn ra đúng tờ giấy đó.
    ctx.globalAlpha = 0.75;
    for (let i = 1; i <= 220; i++) {
      const x = 60 + ((i * 0.7548777) % 1) * (WIDTH - 120);
      const y = 60 + ((i * 0.5698403) % 1) * (HEIGHT - 120);
      if (x > 110 && x < WIDTH - 110 && y > 870) continue; // chừa chỗ có lời chúc cho dễ đọc
      ctx.fillStyle = i % 2 ? GOLD : GOLD_LIGHT;
      ctx.beginPath();
      ctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = tier >= 1 ? GOLD : '#8f1710';
  ctx.lineWidth = 8;
  ctx.strokeRect(44, 44, WIDTH - 88, HEIGHT - 88);
  if (tier >= 3) {
    ctx.lineWidth = 3;
    ctx.strokeRect(62, 62, WIDTH - 124, HEIGHT - 124);
  }
}

function drawSeal(ctx, han, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.1);
  ctx.fillStyle = GOLD_LIGHT;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, 10);
  ctx.fill();
  ctx.strokeStyle = '#8f1710';
  ctx.lineWidth = 4;
  ctx.strokeRect(-size * 0.39, -size * 0.39, size * 0.78, size * 0.78);
  drawGlyph(ctx, { data: han['吉'], x: -size * 0.34, y: -size * 0.34, size: size * 0.68 }, '#8f1710');
  ctx.restore();
}

/**
 * @param {{work:object, user:string, tier:number, blessing:string, at:number, channel?:string}} item
 * @param {{scale?:number, named?:boolean}} options scale: 1 là ảnh thật, nhỏ hơn là ảnh xem trước; named: có ghi tên người xin
 */
export async function drawKeepsake(item, { scale = 1, named = true } = {}) {
  const data = await prepare();
  const { work } = item;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(HEIGHT * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  drawPaper(ctx, item.tier);

  // Một, hai chữ Hán thì to và dọc như trên live; ba, bốn chữ và chữ quốc ngữ thì nằm ngang.
  const upright = !work.kind && [...work.han].length <= 2;
  const area = upright ? { x: 150, y: 90, w: 780, h: 780 } : { x: 90, y: 250, w: 900, h: 460 };
  ctx.save();
  ctx.translate(area.x, area.y);
  for (const glyph of layoutWork(work, data, area.w, area.h)) drawGlyph(ctx, glyph, INK);
  ctx.restore();

  const title = { code: work.lang, latin: '' }[work.kind] ?? work.name; // chữ quốc ngữ tự đọc được rồi
  let top = 890;
  if (title) top = writeCentered(ctx, title, { top, width: 860, size: 92, rows: 1, weight: 700, family: HAND, color: GOLD_LIGHT, leading: 1.25 });
  if (named && item.user) top = writeCentered(ctx, `Tặng ${item.user}`, { top: top + 6, width: 860, size: 46, rows: 2, weight: 600, family: PLAIN, color: CREAM });
  if (item.blessing) writeCentered(ctx, item.blessing, { top: top + 16, width: 820, size: 36, rows: 3, weight: 600, family: PLAIN, color: GOLD_LIGHT, leading: 1.4 });

  const day = new Date(item.at).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
  writeCentered(ctx, ['Xin chữ ông đồ', item.channel && `@${item.channel}`, day].filter(Boolean).join(' · '), {
    top: 1316, width: 740, size: 28, rows: 1, weight: 600, family: PLAIN, color: CREAM
  });
  drawSeal(ctx, data.han, 958, 1318, 96);
  return canvas;
}

/** Tên file không dấu, chỉ có chữ, số và gạch ngang, nên máy nào cũng lưu được. */
export function fileNameOf({ work, user, id }, named = true) {
  const slug = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return [`chu-${slug(work.name) || 'ong-do'}`, named && slug(user) && `tang-${slug(user)}`, id].filter(Boolean).join('-') + '.png';
}
