/**
 * Viết chữ Hán từng nét trên tờ giấy.
 * Mỗi nét có một đường bao và một đường giữa (public/assets/han/strokes.json). Nét mực là
 * đường giữa vẽ thật dày rồi cắt theo đường bao, nên khi vẽ dần nó trông như bút đang chạy.
 */
const SVG = 'http://www.w3.org/2000/svg';
const BOX = 1024;
const INK_WIDTH = 210;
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

export function drawStaticGlyph(parent, data, x, y, size, fill) {
  const group = glyphGroup(parent, x, y, size);
  for (const d of data.strokes) svg('path', { d, fill }, group);
  return group;
}

export class CalligraphyWriter {
  constructor(paper, brush, strokes) {
    this.paper = paper;
    this.brush = brush;
    this.strokes = strokes;
    this.frame = 0;
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.brush.classList.remove('writing');
    this.paper.replaceChildren();
  }

  /**
   * @param {string} han các chữ cần viết
   * @param {{duration:number, onStroke?:Function}} options thời lượng cho cả bức
   * @returns {Promise<void>} xong khi nét cuối khô; không bao giờ xong nếu bị clear()
   */
  write(han, { duration, onStroke }) {
    this.clear();
    const chars = [...han].filter((char) => this.strokes[char]);
    const { width, height } = this.paper.viewBox.baseVal;
    const horizontal = chars.length === 4;
    const cell = horizontal ? Math.min(width / 4, height) : Math.min(width, height / chars.length);
    const offsetX = (width - (horizontal ? cell * chars.length : cell)) / 2;
    const offsetY = (height - (horizontal ? cell : cell * chars.length)) / 2;
    const defs = svg('defs', {}, this.paper);

    const steps = [];
    chars.forEach((char, index) => {
      const x = offsetX + (horizontal ? index * cell : 0);
      const y = offsetY + (horizontal ? 0 : index * cell);
      const group = glyphGroup(this.paper, x, y, cell);
      const { strokes, medians } = this.strokes[char];
      strokes.forEach((outline, i) => {
        const id = `net-${++clipSeq}`;
        svg('path', { d: outline }, svg('clipPath', { id }, defs));
        const line = svg('path', {
          d: medianPath(medians[i]), fill: 'none', 'stroke-width': INK_WIDTH,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ink-stroke',
          'clip-path': `url(#${id})`
        }, group);
        const length = line.getTotalLength();
        // Khoảng hở phải dài hơn đầu nét tròn, nếu không mực lộ ra trước khi bút tới.
        line.setAttribute('stroke-dasharray', `${length} ${length + INK_WIDTH * 2}`);
        line.setAttribute('stroke-dashoffset', length + INK_WIDTH);
        steps.push({ line, length, group });
      });
    });
    if (!steps.length) return Promise.resolve();

    // Nét dài viết lâu hơn; giữa hai nét có một nhịp nhấc bút.
    const weights = steps.map((step) => 320 + step.length);
    const total = weights.reduce((sum, value) => sum + value, 0);
    let cursor = 0;
    steps.forEach((step, i) => {
      const span = (weights[i] / total) * duration;
      step.start = cursor;
      step.draw = span * 0.74;
      cursor += span;
    });

    this.brush.classList.add('writing');
    const begun = performance.now();
    let current = -1;
    return new Promise((resolve) => {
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
          step.line.setAttribute('stroke-dashoffset', eased >= 1 ? 0 : (1 - eased) * (step.length + INK_WIDTH));
          this.moveBrush(step, eased, t >= 1);
        }
        if (elapsed >= duration) {
          this.brush.classList.remove('writing');
          resolve();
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
