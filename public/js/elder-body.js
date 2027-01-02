/**
 * Thân ông đồ lúc nhảy. Mỗi khung hình, tư thế (số đo các khớp) được tính thành đường vẽ cong liền nhau:
 * lưng uốn, khuỷu và gối gập tròn, bàn chân bám mặt bàn, còn tà áo, tay áo, râu và đầu chạy theo sau bằng lò xo.
 * Khớp nằm trong không gian ba chiều nên người xoay được. Không đụng tới trang web, để chạy test được.
 *
 * Số đo của tư thế (góc tính bằng độ, dài tính theo hình vẽ, mặt bàn ở y = 408):
 *   X Y rot sc   cả người: dời, xoay quanh bụng, phóng to quanh bàn chân
 *   pit          lộn tới trước, về phía người xem: 90 là chúc đỉnh đầu ra màn hình, 180 là lộn ngược, thấy lưng
 *   yaw tw       xoay người (dương là quay mặt sang phải màn hình), vai vặn so với hông
 *   px py        hông dời so với bàn chân; py dương là khuỵu gối
 *   ap ac        hông nghiêng, ngực nghiêng
 *   hr hs hn hy  đầu nghiêng, trượt ngang, gật, xoay
 *   la lf le lg  tay trái màn hình: nâng (0 xuôi, 180 thẳng lên), đưa ra trước, gập khuỷu vào trong, cẳng tay ra trước
 *   lx ly lz lp  bàn chân trái: dời ngang, dời dọc, ra trước, duỗi mũi chân (0 tới 1)
 *   lk           gối chĩa ra ngoài; sh là nhún vai. Bên phải là ra rf re rg rx ry rz rp rk, số giống nhau thì đối xứng
 */
export const STAND = {
  X: 0, Y: 0, rot: 0, pit: 0, sc: 1, yaw: 0, tw: 0, px: 0, py: 4, ap: 0, ac: 0, hr: 0, hs: 0, hn: 0, hy: 0, sh: 0,
  la: 14, lf: 0, le: 12, lg: 10, ra: 14, rf: 0, re: 12, rg: 10,
  lx: 0, ly: 0, lz: 0, lp: 0, lk: 0.5, rx: 0, ry: 0, rz: 0, rp: 0, rk: 0.5
};
const KEYS = Object.keys(STAND);
const STEP = 1 / 120;
const RAD = Math.PI / 180;
const { sin, cos, hypot, max, min, abs, atan2, sqrt } = Math;
const clamp = (x, lo, hi) => max(lo, min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { const p = clamp(t, 0, 1); return p * p * (3 - 2 * p); };

/** Độ nhanh và độ tắt của lò xo: gốc người đi sát, càng ra ngọn càng trễ và đung đưa. */
const SPRING = { X: [9, 1], Y: [14, 1], rot: [12, 1], pit: [12, 1], sc: [9, 1], yaw: [9, 0.9] };
for (const key of ['px', 'py', 'ap', 'tw', 'sh', 'lx', 'ly', 'lz', 'lp', 'lk', 'rx', 'ry', 'rz', 'rp', 'rk']) SPRING[key] = [8, 0.9];
for (const key of ['ac', 'hs', 'la', 'lf', 'ra', 'rf']) SPRING[key] = [5.5, 0.75];
for (const key of ['le', 'lg', 're', 'rg', 'hr', 'hn', 'hy']) SPRING[key] = [4.6, 0.62];

const WAIST = 200; // thân uốn từ đây lên cổ và từ đây xuống gấu áo
const HEM = 312;
/** Nửa bề rộng áo theo độ cao. */
const WIDTH = [[-4, 14], [8, 54], [24, 84], [48, 99], [80, 104], [140, 110], [200, 117], [256, 126], [HEM, 135]];
const widthAt = (y) => {
  let i = 1;
  while (i < WIDTH.length - 1 && y > WIDTH[i][0]) i++;
  const [[y0, w0], [y1, w1]] = [WIDTH[i - 1], WIDTH[i]];
  return lerp(w0, w1, clamp((y - y0) / (y1 - y0), 0, 1));
};
const UPPER = 84, FORE = 82, THIGH = 68, SHIN = 68;

const MIDDLE = 119; // giữa người, tâm của cú lộn
const DEEP = 0.66; // thân dày bằng chừng này bề ngang
const HEAD = 65;

const n = (x) => Math.round(x * 10) / 10;
/** Đường cong mềm đi qua mọi điểm (Catmull-Rom). */
export function smooth(points, closed = false) {
  const at = (i) => (closed ? points[(i + points.length) % points.length] : points[clamp(i, 0, points.length - 1)]);
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}
/** Ống tay, ống quần: đi từ gốc qua khớp giữa tới ngọn, khớp gập tròn chứ không gãy. */
function tube(a, joint, b, widths, droop = 0, bulge = 0.55) {
  const mid = [0, 1].map((k) => joint[k] + bulge * (joint[k] - (a[k] + b[k]) / 2));
  const left = [], right = [], center = [];
  const N = 8;
  let last = [0, 1];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const p = [0, 1].map((k) => u * u * a[k] + 2 * u * t * mid[k] + t * t * b[k]);
    const v = [0, 1].map((k) => 2 * u * (mid[k] - a[k]) + 2 * t * (b[k] - mid[k]));
    const len = hypot(...v);
    if (len > 4) last = [v[0] / len, v[1] / len];
    const w = t < 0.5 ? lerp(widths[0], widths[1], t * 2) : lerp(widths[1], widths[2], t * 2 - 1);
    const sag = droop * t * t * t;
    center.push(p);
    left.push([p[0] - last[1] * w, p[1] + last[0] * w + (last[0] > 0 ? sag * last[0] : 0)]);
    right.push([p[0] + last[1] * w, p[1] - last[0] * w + (last[0] < 0 ? -sag * last[0] : 0)]);
  }
  const end = [left[N], [b[0] + last[0] * 6, b[1] + last[1] * 6], right[N]];
  // Mép ống giữ góc, hai bên thì cong.
  const back = smooth([...right].reverse()).replace(/^M/, 'L');
  return { d: `${smooth(left)}Q${n(end[1][0])} ${n(end[1][1])} ${n(right[N][0])} ${n(right[N][1])}${back}Z`, cuff: `M${n(left[N][0])} ${n(left[N][1])}Q${n(end[1][0])} ${n(end[1][1])} ${n(right[N][0])} ${n(right[N][1])}`, dir: last };
}

/** Đường bao lồi của một đám điểm. */
function hull(points) {
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (source) => {
    const out = [];
    for (const p of source) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2), out.at(-1)];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(list), ...half(list.reverse())];
}
const ring = ([x, y], rx, ry = rx, count = 14) => Array.from({ length: count }, (_, i) => [x + rx * cos((2 * Math.PI * i) / count), y + ry * sin((2 * Math.PI * i) / count)]);
const outline = (points) => `M${points.map((p) => `${n(p[0])} ${n(p[1])}`).join('L')}Z`;
/** Tay hay chân chĩa về phía người xem: các khúc tròn to dần nối nhau. */
const pointing = (joints, radii) => [0, 1].map((i) => outline(hull([...ring(joints[i], radii[i]), ...ring(joints[i + 1], radii[i + 1])]))).join('');
const oval = ([x, y], rx, ry) => `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;
/** Khoảng cách từ `from` ra tới mép đa giác theo nhiều hướng, để trộn hai đường bao. */
const rays = (from, polygon, count = 32) => Array.from({ length: count }, (_, k) => {
  const dx = cos((2 * Math.PI * k) / count), dy = sin((2 * Math.PI * k) / count);
  let far = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], across = dx * ey - dy * ex;
    if (abs(across) < 1e-9) continue;
    const ax = a[0] - from[0], ay = a[1] - from[1];
    const t = (ax * ey - ay * ex) / across, u = (ax * dy - ay * dx) / across;
    if (t > far && u >= 0 && u <= 1) far = t;
  }
  return far;
});

export class ElderBody {
  /** `move(beat)` trả về phần tư thế khác với STAND. */
  constructor(move, { beatsPerSecond = 140 / 60, lead = 0.12 } = {}) {
    Object.assign(this, { move, beatsPerSecond, lead });
    this.time = 0;
    this.at = { ...STAND, X: this.pose(0).X };
    this.speed = Object.fromEntries(KEYS.map((key) => [key, 0]));
    // Phần chạy theo đà: [giá trị, tốc độ]
    this.loose = { skirt: [0, 0], skirtTip: [0, 0], flare: [0, 0], lift: [0, 0], beard: [0, 0], beardTip: [0, 0], lw: [0, 0], rw: [0, 0] };
  }

  pose(beat) {
    return { ...STAND, ...this.move(beat) };
  }

  /** Chạy tới giây `time`, bước đều nên máy nhanh hay chậm đều ra cùng chuyển động. */
  advance(time) {
    while (this.time + STEP <= time + 1e-9) {
      this.time += STEP;
      const goal = this.pose(this.time * this.beatsPerSecond + this.lead);
      const into = ease(this.time / 0.45); // từ dáng đứng thả lỏng đi dần vào điệu
      const { at, speed } = this;
      for (const key of KEYS) {
        const [hertz, damping] = SPRING[key];
        const w = 2 * Math.PI * hertz;
        speed[key] += (w * w * ((key === 'X' ? goal.X : lerp(STAND[key], goal[key], into)) - at[key]) - 2 * damping * w * speed[key]) * STEP;
        at[key] += speed[key] * STEP;
      }
      this.follow();
    }
    return this;
  }

  /** Áo, râu, cổ tay bị kéo ngược chiều chuyển động rồi đung đưa về. */
  follow() {
    const { at, speed: v, loose } = this;
    const turn = at.rot * RAD, spin = v.rot * RAD;
    const vx = v.X * cos(turn) + v.Y * sin(turn), vy = -v.X * sin(turn) + v.Y * cos(turn);
    const pull = (name, goal, hertz, damping) => {
      const s = loose[name], w = 2 * Math.PI * hertz;
      s[1] += (w * w * (goal - s[0]) - 2 * damping * w * s[1]) * STEP;
      s[0] += s[1] * STEP;
    };
    const hipSpeed = vx + v.px - spin * 170;
    pull('skirt', clamp(hipSpeed * 0.036 - v.ap * 0.02, -17, 17) + at.ap * 0.3, 2.6, 0.42);
    pull('skirtTip', loose.skirt[0] * 1.2 + clamp(hipSpeed * 0.016, -7, 7), 2.1, 0.4);
    pull('flare', clamp(abs(v.yaw) * 0.045 + max(0, vy + v.py) * 0.05, 0, 30), 2.6, 0.5);
    pull('lift', clamp((vy + v.py) * 0.07, -12, 26) + 20 * (1 - cos(turn)), 3, 0.45);
    const headSpeed = vx + v.px + v.ac * 3.2 + v.hs + spin * 190;
    pull('beard', clamp(headSpeed * 0.05, -24, 24) - 38 * sin((at.rot + at.ac * 0.5 + at.hr) * RAD), 2.5, 0.34);
    pull('beardTip', loose.beard[0] * 1.25 + clamp(headSpeed * 0.025, -10, 10), 2.1, 0.38);
    pull('lw', clamp((v.la - v.le) * 0.07, -38, 38), 3.2, 0.45);
    pull('rw', clamp((v.ra - v.re) * 0.07, -38, 38), 3.2, 0.45);
  }

  /** Mọi đường vẽ của khung hình hiện tại. */
  draw() {
    const { at: q, loose } = this;
    const skirt = loose.skirt[0], skirtTip = loose.skirtTip[0];
    const flare = loose.flare[0], lift = loose.lift[0];
    const pitch = q.pit * RAD, roll = sin(pitch), upright = cos(pitch);
    const rolling = abs(roll) > 0.12; // đang lộn: thân là một khối tròn nhìn từ trên đầu hay từ dưới chân
    /** Điểm [x, y, z] sau cú lộn, gần người xem thì to ra; phần tử thứ tư là độ phóng. */
    const see = ([x, y, z = 0]) => {
      const dy = y - MIDDLE, near = z * upright - dy * roll;
      const size = 1 / (1 - clamp(near, -300, 320) / 1000);
      return [320 + (x - 320) * size, MIDDLE + (dy * upright + z * roll) * size, near, size];
    };

    // Trục thân: từ eo lên cổ uốn dần sang góc ngực, từ eo xuống gấu uốn theo đà áo.
    const levels = [-4, 8, 24, 48, 80, 140, WAIST, 256, HEM];
    const axis = new Map();
    const eo = WAIST;
    const base = [320 + q.px, eo + q.py];
    const upAngle = (y) => lerp(q.ap, q.ac, ease((eo - y) / 170));
    const downAngle = (y) => { const t = (y - eo) / (HEM - eo); return q.ap * (1 - t) + lerp(skirt, skirtTip, t) * ease(t * 1.2); };
    const walk = (to) => {
      const p = [...base];
      const dir = to < eo ? -1 : 1, steps = Math.ceil(abs(to - eo) / 14), size = abs(to - eo) / (steps || 1);
      for (let i = 0; i < steps; i++) {
        const y = eo + dir * size * (i + 0.5);
        const angle = (dir < 0 ? upAngle(y) : downAngle(y)) * RAD;
        p[0] += -dir * sin(angle) * size; p[1] += dir * cos(angle) * size;
      }
      return { p, angle: (to < eo ? upAngle(to) : downAngle(to)) * RAD };
    };
    const frame = (y) => { if (!axis.has(y)) axis.set(y, walk(y)); return axis.get(y); };
    const yawAt = (y) => (q.yaw + lerp(0, q.tw, ease((eo + 30 - y) / 190))) * RAD;
    const span = (y) => {
      const yaw = yawAt(y), skirted = clamp((y - 180) / (HEM - 180), 0, 1);
      return (widthAt(y) + flare * skirted) * sqrt(cos(yaw) ** 2 + 0.5 * sin(yaw) ** 2);
    };
    /** Điểm trên mặt áo ở độ cao y, quanh thân một góc `around` (0 là chính giữa phía trước). */
    const cloth = (y, around) => {
      const turned = around + yawAt(y) + (upright < 0 ? Math.PI : 0);
      const side = clamp(atan2(sin(turned), cos(turned)), -Math.PI / 2, Math.PI / 2);
      const at = rim(y, side);
      if (upright < 0) at[0] = 2 * frame(y).p[0] - at[0]; // lộn ngược thì thấy mặt sau, trái phải vẫn giữ
      return at;
    };
    const rim = (y, side) => {
      const { p, angle } = frame(y);
      const x = sin(side) * span(y), down = y > 250 ? cos(side) * 15 * (y - 250) / 62 : 0;
      return [p[0] + x * cos(angle) - down * sin(angle), p[1] + x * sin(angle) + down * cos(angle), cos(side) * span(y) * DEEP * (upright < 0 ? -1 : 1)];
    };
    const facing = (y, around) => cos(around + yawAt(y)) * (upright < 0 ? -1 : 1) * (abs(upright) > 0.2 ? 1 : 0);
    /** Điểm gắn vào thân: lệch `x`, `z` so với trục ở độ cao y. */
    const mount = (y, x, z = 0) => {
      const { p, angle } = frame(y), yaw = yawAt(y);
      const sx = x * cos(yaw) + z * sin(yaw);
      return [p[0] + sx * cos(angle), p[1] + sx * sin(angle), -x * sin(yaw) + z * cos(yaw)];
    };

    // Chân: bàn chân ở chỗ đã định, gối tự gập theo khoảng cách tới hông.
    const leg = (side, fx, fy, fz, point, out) => {
      const yaw = q.yaw * RAD;
      const turn = (x, z) => [x * cos(yaw) + z * sin(yaw), -x * sin(yaw) + z * cos(yaw)];
      const hip = mount(266, side * 34);
      const [ax, az] = turn(side * 36 + side * fx, fz);
      const ankle = [320 + ax, 396 + fy, az];
      let reach = ankle.map((a, i) => a - hip[i]);
      let far = hypot(...reach);
      const grow = 1 + 0.3 * clamp(-fy / 110, 0, 1); // chân đá ra thì vươn dài hơn một chút, như nét vẽ hoạt hình
      const thigh = THIGH * grow, shinLength = SHIN * grow, longest = thigh + shinLength - 2;
      if (far > longest) { reach = reach.map((x) => (x * longest) / far); far = longest; }
      const foot = reach.map((x, i) => hip[i] + x);
      const along = reach.map((x) => x / (far || 1));
      const [ox, oz] = turn(side * out, 1);
      const lean = ox * along[0] + oz * along[2];
      let pole = [ox - lean * along[0], -lean * along[1], oz - lean * along[2]];
      const size = hypot(...pole) || 1;
      pole = pole.map((x) => x / size);
      const a = far / 2, h = sqrt(max(0, thigh ** 2 - a * a));
      const knee = hip.map((x, i) => x + along[i] * a + pole[i] * h);
      const shin = foot.map((x, i) => (x - knee[i]) / shinLength);
      const [tx, tz] = turn(side * 0.62, 0.78);
      const toe = [lerp(tx, shin[0], point), lerp(0.16, shin[1], point), lerp(tz, shin[2], point)];
      return { hip, knee, foot, toe, depth: az, ahead: fz, high: clamp(-fy - 30, 0, 100) * clamp(abs(fx) / 60, 0, 1) };
    };
    const legs = [leg(-1, q.lx, q.ly, q.lz, q.lp, q.lk), leg(1, q.rx, q.ry, q.rz, q.rp, q.rk)];

    // Áo: hai mép thân nối với gấu áo lượn sóng. Gối đưa ra ngoài thì đội tà áo lên.
    const edge = (side) => levels.map((y) => {
      const p = rim(y, side * Math.PI / 2);
      if (y < 250) return p;
      const { knee, foot, high } = legs[side < 0 ? 0 : 1];
      const t = (y - 200) / 112, reach = Math.max((knee[0] - p[0]) * side + 20, ((knee[0] + foot[0]) / 2 - p[0]) * side + 4);
      const push = clamp(reach, 0, 46) * t;
      return [p[0] + side * push, p[1] - push * 0.45 - lift * t * 0.8 - high * 0.42 * t];
    });
    const leftEdge = edge(-1), rightEdge = edge(1);
    const hem = [];
    const wave = this.time * 9;
    const [hl, hr] = [leftEdge.at(-1), rightEdge.at(-1)];
    for (let i = 1; i < 7; i++) {
      const t = i / 7, s = sin(Math.PI * t);
      hem.push([lerp(hl[0], hr[0], t) - s * skirtTip * 0.25, lerp(hl[1], hr[1], t) + s * (18 - lift * 0.3) + sin(wave + i * 1.9) * (1 + flare * 0.16 + abs(skirtTip) * 0.1)]);
    }
    const body = [...leftEdge.slice(1), ...hem, ...rightEdge.slice(1).reverse(), frame(-4).p];
    const seen = body.map(see);
    const bulk = clamp((abs(roll) - 0.12) / 0.25, 0, 1);
    let shell = smooth(seen, true);
    if (bulk > 0.02) {
      const round = hull([8, 48, 104, 160, 220, HEM].flatMap((y) => {
        const { p } = frame(y), w = span(y);
        return Array.from({ length: 14 }, (_, i) => see([p[0] + w * cos(i * Math.PI / 7), p[1], DEEP * w * sin(i * Math.PI / 7)]));
      }));
      const core = see([...frame(170).p, 0]);
      const [a, b] = [rays(core, seen), rays(core, round)];
      shell = smooth(a.map((far, k) => { const reach = lerp(far || b[k], b[k], ease(bulk)), turn = (2 * Math.PI * k) / a.length; return [core[0] + cos(turn) * reach, core[1] + sin(turn) * reach]; }), true);
    }
    const under = see([...frame(HEM).p, 0]), hemWide = span(HEM) * under[3];
    const inside = [hl, ...hem, hr, [lerp(hl[0], hr[0], 0.75), lerp(hl[1], hr[1], 0.75) - 12], [lerp(hl[0], hr[0], 0.25), lerp(hl[1], hr[1], 0.25) - 12]];
    /** Nếp áo đi theo tà khi tà bị hất lên. */
    const drape = (y, around) => {
      const p = cloth(y, around), t = clamp((y - WAIST) / 112, 0, 1), side = sin(around + yawAt(y));
      return see([p[0], p[1] - t * (lift * 0.8 + 0.42 * (side < 0 ? -side * legs[0].high : side * legs[1].high)), p[2]]);
    };
    const seam = (list) => smooth(list.map(([y, around]) => drape(y, around * RAD)));
    const shown = (y, around) => facing(y, around * RAD) > 0.05;
    const pleats = [[-52, -40], [-20, -14], [38, 47], [68, 60]];
    const folds = [...pleats, ...pleats.map((pleat) => pleat.map((a) => a + 180))].map(([top, bottom]) => (shown(110, top) && shown(250, bottom) ? seam([[96, top], [150, lerp(top, bottom, 0.3)], [210, lerp(top, bottom, 0.7)], [262, bottom], [HEM - 12, bottom + skirtTip * 0.3]]) : '')).join('');
    const buttons = [[60, 10], [84, 28], [118, 42]].map(([y, a]) => (shown(y, a) ? see(cloth(y, a * RAD)) : null));
    const collarShown = shown(20, 0);

    // Tay
    const arm = (side, raise, forward, bend, foreForward, wrist) => {
      const root = mount(40, side * 82);
      root[1] -= q.sh;
      const { angle } = frame(40), yaw = yawAt(40);
      const aim = (deg, out, size) => {
        const a = deg * RAD, f = out * RAD;
        const x = side * sin(a) * cos(f), y = cos(a) * cos(f), z = sin(f);
        const sx = x * cos(yaw) + z * sin(yaw);
        return [(sx * cos(angle) - y * sin(angle)) * size, (sx * sin(angle) + y * cos(angle)) * size, (-x * sin(yaw) + z * cos(yaw)) * size];
      };
      const elbow = aim(raise, forward, UPPER).map((x, i) => root[i] + x);
      const hand = aim(raise - bend - wrist * 0.25, foreForward, FORE).map((x, i) => elbow[i] + x);
      const [r0, r1, r2] = [root, elbow, hand].map(see);
      const reach = (r2[2] - r0[2]) / (UPPER + FORE); // 1 là đấm thẳng vào màn hình
      const big = 1 / (1 - clamp(r2[2], -60, 190) / 290);
      const ahead = forward > 56 && reach > 0.45;
      const sleeve = tube(r0, r1, r2, [25 * r0[3], 24 * r1[3], 31 * r2[3]], 13 * upright);
      const tip = (atan2(sleeve.dir[1], sleeve.dir[0]) / RAD - 90 - side * wrist * 0.6);
      const palm = ahead ? r2 : [r2[0] + sleeve.dir[0] * 11, r2[1] + sleeve.dir[1] * 11];
      const neck = see([...frame(0).p, 0]);
      const size = ahead ? big : 1 + clamp(r2[2], -60, 120) * 0.0016;
      const nearHead = upright > 0 ? r2[1] < neck[1] + 20 : r2[1] > neck[1] - 20;
      return {
        sleeve: ahead ? pointing([r0, r1, r2], [25, 27 * r1[3], 25 * big]) : sleeve.d,
        cuff: ahead ? oval(r2, 24 * big, 23 * big) : sleeve.cuff,
        hand: `translate(${n(palm[0])} ${n(palm[1])}) rotate(${n(ahead ? 0 : tip)}) scale(${(size * side * -1).toFixed(3)} ${size.toFixed(3)})`,
        fist: ahead,
        fan: `translate(${n(palm[0])} ${n(palm[1])}) rotate(${n(tip - side * wrist * 0.5)})`,
        layer: ahead ? 'truoc' : (rolling ? r2[2] < 0 : r0[2] < -44) ? 'sau' : r2[2] > 34 && nearHead ? 'truoc' : 'giua',
        at: palm.slice(0, 2)
      };
    };
    const left = arm(-1, q.la, q.lf, q.le, q.lg, loose.lw[0]);
    const right = arm(1, q.ra, q.rf, q.re, q.rg, loose.rw[0]);

    // Đầu gắn trên cổ, xoay thì mặt trượt quanh đầu.
    const neck = frame(-4);
    const headYaw = (q.yaw + q.tw + q.hy) * RAD;
    const tilt = neck.angle / RAD * 0.75 + q.hr;
    const look = sin(headYaw), front = cos(headYaw) * upright;
    const chin = look * 30;
    const bx = (len, a) => [320 + chin + sin(-a * RAD) * len, 158 + cos(a * RAD) * len];
    const b1 = loose.beard[0], b2 = loose.beardTip[0];
    const along = [[0, 21], [26, 19], [54, 14], [80, 7.5]].map(([len, w]) => { const a = lerp(b1 * 0.4, b2, len / 104); const p = bx(len, a); return [p, w, a * RAD]; });
    const beard = [...along.map(([p, w, a]) => [p[0] - cos(a) * w, p[1] - sin(a) * w]), bx(104, b2), ...along.map(([p, w, a]) => [p[0] + cos(a) * w, p[1] + sin(a) * w]).reverse()];

    const high = clamp(-(q.Y + 0) / 160, 0, 0.55);
    const throat = see([neck.p[0] + q.hs, neck.p[1] + q.hn, 0]);
    const up = [sin(tilt * RAD), -cos(tilt * RAD)];
    const ball = see([neck.p[0] + q.hs + up[0] * 66, neck.p[1] + q.hn + up[1] * 66, 0]);
    const step = ({ hip, knee, foot, toe, depth, ahead }) => {
      const [h, k, f] = [hip, knee, foot].map(see);
      const t = see([foot[0] + toe[0] * 27, foot[1] + 1 + toe[1] * 20, foot[2] + toe[2] * 20]), heel = see([foot[0] - toe[0] * 7, foot[1] + 1, foot[2]]);
      const reach = (f[2] - h[2]) / (THIGH + SHIN), sole = reach > 0.6 && upright > 0.5, big = 1 / (1 - clamp(f[2], -60, 190) / 420);
      return {
        trouser: sole ? pointing([h, k, f], [27, 27 * k[3], 24 * big]) : tube(h, k, f, [27 * h[3], 25 * k[3], 24 * f[3]], 0, 0.3).d,
        shoe: sole ? '' : `M${n(heel[0])} ${n(heel[1])}L${n(t[0])} ${n(t[1])}`,
        sole: sole ? oval([f[0], f[1] - 6 * big], 17 * big, 27 * big) : '',
        depth, front: sole || (rolling && roll < 0) || ahead > 60, foot: f.slice(0, 2)
      };
    };
    return {
      whole: `translate(${n(q.X)} ${n(q.Y)}) rotate(${n(q.rot)} 320 119) translate(320 408) scale(${q.sc.toFixed(3)}) translate(-320 -408)`,
      shadow: `translate(${n(320 + q.X + q.px * 0.4)} ${n(409 + max(0, q.Y))}) scale(${((1 - high) * q.sc).toFixed(3)})`,
      inside: rolling ? '' : smooth(inside.map(see), true), under: roll < -0.12 ? oval(under, hemWide, hemWide * DEEP * -roll) : '', body: shell, folds,
      collar: collarShown ? `M${[[-4, -50], [14, -22], [46, 0], [14, 22], [-4, 50]].map(([y, a]) => see(cloth(y, a * RAD)).slice(0, 2).map(n).join(' ')).join('L')}Z` : '',
      lapel: collarShown ? seam([[46, 0], [76, 22], [104, 38], [150, 52]]) : '',
      buttons, left, right,
      legs: legs.map(step),
      head: `translate(${n(throat[0])} ${n(throat[1])}) scale(${throat[3].toFixed(3)} ${(throat[3] * (upright < 0 ? -1 : 1)).toFixed(3)}) rotate(${n(tilt)}) translate(-320 -172)`,
      headBehind: rolling && roll < 0,
      // Đầu tròn lúc đang lộn: khăn là chỏm cầu, nhìn từ đỉnh thì thấy trọn, nhìn từ dưới thì bị cằm che.
      ball: rolling ? {
        at: `translate(${n(ball[0])} ${n(ball[1])}) scale(${ball[3].toFixed(3)})`, hair: front < 0,
        cap: `M${-HEAD - 5} 0A${HEAD + 5} ${HEAD + 5} 0 0 ${upright >= 0 ? 1 : 0} ${HEAD + 5} 0Z`,
        brim: oval([0, -12 * upright], HEAD + 4, (HEAD + 4) * abs(roll)), top: roll > 0,
        rings: roll > 0 ? [24, 46, 64].map((a) => oval([0, -cos(a * RAD) * HEAD * upright], sin(a * RAD) * HEAD, sin(a * RAD) * HEAD * roll)).join('') : '',
        face: front > 0.15 ? `translate(0 ${n(roll * 44)}) scale(1 ${n(upright)}) translate(-320 -104)` : ''
      } : null,
      face: front > 0 ? `translate(${n(320 + look * 44)} 0) scale(${max(0.25, min(1, front) ** 0.7).toFixed(3)} 1) translate(-320 0)` : '',
      ears: [-1, 1].map((side) => ({ x: n(320 + side * 64 * cos(headYaw)), near: -side * look > 0.25 })),
      beard: front > -0.2 ? smooth(beard, true) : ''
    };
  }
}
