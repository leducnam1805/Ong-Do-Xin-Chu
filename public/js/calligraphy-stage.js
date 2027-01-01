/**
 * Viết chữ Hán và chữ lập trình từng nét trên tờ giấy.
 * Mỗi nét có một đường bao và một đường giữa (public/assets/han, public/assets/latin). Nét mực là
 * đường giữa vẽ thật dày rồi cắt theo đường bao, nên khi vẽ dần nó trông như bút đang chạy.
 */
import { layoutWork } from './calligraphy-layout.js';

const SVG = 'http://www.w3.org/2000/svg';
const BOX = 1024;
const INK_WIDTH = 210;
const LATIN_INK_WIDTH = 116; // chữ Latin nét mảnh, vòng hẹp: bút to quá thì mực lộ sang phần chưa viết
let clipSeq = 0;

function svg(tag, attrs, parent) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  parent?.appendChild(el);
  return el;
}

/** Kéo đường giữa dài thêm ở đầu nét để mực phủ kín chỗ đặt bút. */
function medianPath(points) {
  const [[x0, y0], [x1, y1]] = points;
  const length = Math.hypot(x0 - x1, y0 - y1) || 1;
  const start = [x0 + ((x0 - x1) / length) * 60, y0 + ((y0 - y1) / length) * 60];
  return `M${[start, ...points].map((p) => p.map(Math.round).join(' ')).join('L')}`;
}

/** Dữ liệu nét có trục y hướng lên và đường gốc ở 900. */
function glyphGroup(parent, x, y, size) {
  const scale = size / BOX;
  return svg('g', { transform: `translate(${x} ${y + 900 * scale}) scale(${scale} ${-scale})` }, parent);
}

export function drawStaticWork(parent, work, glyphs, width, height, fill) {
  for (const { data, x, y, size } of layoutWork(work, glyphs, width, height)) drawStaticGlyph(parent, data, x, y, size, fill);
}

export function drawStaticGlyph(parent, data, x, y, size, fill) {
  const group = glyphGroup(parent, x, y, size);
  for (const d of data.strokes) svg('path', { d, fill }, group);
  return group;
}

export class CalligraphyWriter {
  /** @param {{han:object, latin:object}} glyphs dữ liệu nét của hai loại chữ */
  constructor(paper, brush, glyphs) {
    this.paper = paper;
    this.brush = brush;
    this.glyphs = glyphs;
    this.frame = 0;
    this.finish = () => {}; // viết nốt phần còn lại ngay lập tức
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.finish = () => {};
    this.brush.classList.remove('writing');
    this.paper.replaceChildren();
  }

  /**
   * @param {{han:string, kind?:string, name:string}} work bức chữ cần viết
   * @param {{duration:number, maxStroke?:number, onStroke?:Function}} options thời lượng cho cả bức; maxStroke: một nét
   *   chạy lâu nhất chừng này, phần dư là nhấc bút chờ
   * @returns {Promise<void>} xong khi nét cuối khô; không bao giờ xong nếu bị clear()
   */
  write(work, { duration, maxStroke = Infinity, onStroke }) {
    this.clear();
    const { width, height } = this.paper.viewBox.baseVal;
    const ink = work.kind ? LATIN_INK_WIDTH : INK_WIDTH;
    const defs = svg('defs', {}, this.paper);

    const steps = [];
    for (const { data: { strokes, medians }, x, y, size } of layoutWork(work, this.glyphs, width, height)) {
      const group = glyphGroup(this.paper, x, y, size);
      strokes.forEach((outline, i) => {
        const id = `net-${++clipSeq}`;
        svg('path', { d: outline }, svg('clipPath', { id }, defs));
        const line = svg('path', {
          d: medianPath(medians[i]), fill: 'none', 'stroke-width': ink,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ink-stroke',
          'clip-path': `url(#${id})`
        }, group);
        const length = line.getTotalLength();
        // Khoảng hở phải dài hơn đầu nét tròn, nếu không mực lộ ra trước khi bút tới.
        line.setAttribute('stroke-dasharray', `${length} ${length + ink * 2}`);
        line.setAttribute('stroke-dashoffset', length + ink);
        steps.push({ line, length, group });
      });
    }
    if (!steps.length) return Promise.resolve();

    // Nét dài viết lâu hơn; giữa hai nét có một nhịp nhấc bút.
    const weights = steps.map((step) => 320 + step.length);
    const total = weights.reduce((sum, value) => sum + value, 0);
    let cursor = 0;
    steps.forEach((step, i) => {
      const span = (weights[i] / total) * duration;
      step.start = cursor;
      step.draw = Math.min(span * 0.74, maxStroke);
      cursor += span;
    });

    this.brush.classList.add('writing');
    const begun = performance.now();
    let current = -1;
    return new Promise((resolve) => {
      this.finish = () => {
        cancelAnimationFrame(this.frame);
        this.finish = () => {};
        for (const { line } of steps) line.setAttribute('stroke-dashoffset', 0);
        this.brush.classList.remove('writing');
        resolve();
      };
      const tick = (now) => {
        const elapsed = now - begun;
        while (current + 1 < steps.length && elapsed >= steps[current + 1].start) {
          if (current >= 0) steps[current].line.setAttribute('stroke-dashoffset', 0);
          current += 1;
          onStroke?.(steps[current].draw);
        }
        if (current >= 0) {
          const step = steps[current];
          const t = Math.min(1, (elapsed - step.start) / step.draw);
          const eased = t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2;
          step.line.setAttribute('stroke-dashoffset', eased >= 1 ? 0 : (1 - eased) * (step.length + ink));
          this.moveBrush(step, eased, t >= 1);
        }
        if (elapsed >= duration) {
          this.finish();
          return;
        }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  /** Đặt đầu bút lên đúng điểm mực đang chảy, tính theo khung của tờ giấy. */
  moveBrush(step, progress, lifted) {
    const point = step.line.getPointAtLength(step.length * progress);
    const { a, d, e, f } = step.group.transform.baseVal.consolidate().matrix;
    const { width, height } = this.paper.viewBox.baseVal;
    const left = ((a * point.x + e) / width) * this.paper.parentElement.clientWidth;
    const top = ((d * point.y + f) / height) * this.paper.parentElement.clientHeight;
    this.brush.style.transform = `translate(${left}px, ${top - (lifted ? 16 : 0)}px)`;
  }
}
