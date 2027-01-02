/**
 * Các điệu nhảy: mỗi điệu là một hàm từ phách (0 tới 14, nhịp 140) ra tư thế, số đo ghi ở elder-body.js.
 * Hông đi trước, ngực rồi tới đầu và tay theo sau vài phần phách, nên động tác chảy liền nhau.
 */
const { sin, cos, PI, abs, max } = Math;
/** Dao động hình sin: chu kỳ tính bằng phách, `late` là trễ mấy phách. */
const sway = (beat, period, late = 0) => sin((2 * PI * (beat - late)) / period);
/** Nhún gối đúng đầu phách. */
const dip = (beat, size) => size * cos(PI * beat) ** 2;
const mirror = (pose) => Object.fromEntries(Object.entries(pose).map(([key, value]) => {
  if (/^[lr]./.test(key) && key !== 'rot') return [(key[0] === 'l' ? 'r' : 'l') + key.slice(1), value];
  return [key, ['X', 'rot', 'yaw', 'tw', 'px', 'ap', 'ac', 'hr', 'hs', 'hy'].includes(key) ? -value : value];
}));
/** Đi qua các mốc [phách, giá trị] bằng đường cong không vọt quá mốc. */
export function through(beat, points) {
  if (beat <= points[0][0]) return points[0][1];
  const last = points.length - 1;
  if (beat >= points[last][0]) return points[last][1];
  let i = 0;
  while (beat > points[i + 1][0]) i++;
  const slope = (k) => (points[k + 1][1] - points[k][1]) / (points[k + 1][0] - points[k][0]);
  const tangent = (k) => { if (k === 0 || k === last) return 0; const a = slope(k - 1), b = slope(k); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const [x0, y0] = points[i], [x1, y1] = points[i + 1], h = x1 - x0, t = (beat - x0) / h;
  return y0 * (1 + 2 * t) * (1 - t) ** 2 + tangent(i) * h * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + tangent(i + 1) * h * t * t * (t - 1);
}
/** Nhiều tư thế nối nhau: [[phách, tư thế], ...]; `travel` phách để chuyển, còn lại thì giữ. */
function poses(beat, list, travel) {
  const keys = new Set(list.flatMap(([, pose]) => Object.keys(pose)));
  const rest = { py: 4, la: 14, ra: 14, le: 12, re: 12, lg: 10, rg: 10, lk: 0.5, rk: 0.5, sc: 1 };
  return Object.fromEntries([...keys].map((key) => {
    const points = [];
    for (const [start, pose] of list) {
      const value = pose[key] ?? rest[key] ?? 0;
      if (points.length) points.push([start, points.at(-1)[1]]);
      points.push([start + travel, value]);
    }
    return [key, through(beat, points)];
  }));
}
const add = (pose, more) => { for (const [key, value] of Object.entries(more)) pose[key] = (pose[key] ?? 0) + value; return pose; };
/** Lộn một vòng: cuộn người giữa chừng. `p` từ 0 tới 1. */
const tuck = (p) => max(0, sin(PI * Math.min(1, max(0, p)))) ** 0.8;
const HAND_TO_MOUTH = { a: 150, f: 50, e: -102, g: 15 };
const GUARD = { la: 34, lf: 20, le: 150, lg: 38, ra: 34, rf: 20, re: 150, rg: 38 };

export const MOVES = {
  /** Múa quạt: trọng tâm đổ từ chân này sang chân kia, hai quạt lượn theo sau. */
  quat(b) {
    const s = sway(b, 4, 1), chest = sway(b, 4, 1.25), arms = sway(b, 4, 1.45), fore = sway(b, 4, 1.8);
    return { px: 30 * s, py: 9 + 7 * sway(b, 2, 0.5), ap: 5 * s, ac: -9 * chest, tw: 16 * chest, yaw: 10 * s, hr: 9 * sway(b, 4, 1.6), hy: 14 * arms,
      la: 104 - 38 * arms, ra: 104 + 38 * arms, le: 18 + 26 * fore, re: 18 - 26 * fore, lf: 12, rf: 12, lg: 16, rg: 16,
      ly: -24 * max(0, s) ** 1.5, lp: 0.6 * max(0, s), lx: -6 * max(0, s), ry: -24 * max(0, -s) ** 1.5, rp: 0.6 * max(0, -s), rx: -6 * max(0, -s) };
  },
  /** Quẩy: mỗi phách bật một cái, tiếp đất thì khuỵu gối, tay thay nhau đấm lên trời. */
  quay(b) {
    const air = abs(sin(PI * b)), side = sway(b, 2, 0), up = sway(b, 2, 0.15), kick = max(0, side) * air, back = max(0, -side) * air;
    return { Y: -50 * air, py: 24 * (1 - air) ** 2, px: -8 * side, ap: 5 * side, ac: -7 * sway(b, 2, 0.2), tw: 14 * up, hr: 7 * sway(b, 2, 0.35), hn: 5 * (1 - air),
      la: 140 + 26 * up, ra: 140 - 26 * up, le: 30 - 28 * sway(b, 2, 0.3), re: 30 + 28 * sway(b, 2, 0.3), lg: 14, rg: 14,
      lx: 52 * kick, ly: -46 * kick - 12 * back, lp: kick + 0.4 * back, rx: 52 * back, ry: -46 * back - 12 * kick, rp: back + 0.4 * kick };
  },
  /** Lắc hông: chống nạnh, hông vẽ số tám, vai giữ ngược lại, bước ngang dọc mặt bàn. */
  lac(b) {
    const s = sway(b, 2), chest = sway(b, 2, 0.18), walk = -cos((2 * PI * b) / 14);
    return { X: 62 * walk, px: 33 * s, py: 12 + 7 * sway(b, 1, 0.1), ap: -13 * s, ac: 8 * chest, tw: -10 * chest, yaw: 12 * sway(b, 4), hr: -8 * sway(b, 2, 0.35), hy: 10 * sway(b, 4, 0.5),
      la: 50 + 5 * chest, le: 112, lf: -8, lg: 22, ra: 50 - 5 * chest, re: 112, rf: -8, rg: 22,
      ly: -15 * max(0, s) ** 2, lp: 0.5 * max(0, s), ry: -15 * max(0, -s) ** 2, rp: 0.5 * max(0, -s), lk: 0.8, rk: 0.8 };
  },
  /** Lộn nhào ra trước, hôn gió hai lần cho người tặng, lộn ngược về bàn. Khớp giờ với tim và ảnh người tặng trong file hình. */
  lon(b) {
    const go = through(b, [[1, 0], [2.9, 1]]), home = through(b, [[11, 0], [12.9, 1]]), place = go - home;
    const p = (b - 1) / 1.9, r = (b - 11) / 1.9, roll = tuck(p) + tuck(r);
    const kiss = max(through(b, [[3.2, 0], [4.5, 1], [5, 1], [5.8, 0]]), through(b, [[6.2, 0], [7, 1], [7.3, 1], [8.1, 0]]));
    const give = max(through(b, [[5, 0], [5.8, 1], [6.1, 1], [7, 0]]), through(b, [[7.3, 0], [8.1, 1], [8.5, 1], [9.3, 0]]));
    const wave = through(b, [[8.8, 0], [9.4, 1], [10.4, 1], [10.9, 0]]), here = through(b, [[2.9, 0], [3.5, 1], [10.5, 1], [11, 0]]);
    const crouch = through(b, [[0, 0], [0.8, 1], [1.2, 0], [2.6, 0], [3, 1], [3.7, 0], [10.3, 0], [10.8, 1], [11.2, 0], [12.6, 0], [13, 1], [13.8, 0]]);
    const mix = (key, rest, thrown, hi) => { const w = (1 - give) * (1 - wave); return rest * (1 - kiss) * w + HAND_TO_MOUTH[key] * kiss * w + thrown * give + hi * wave * (1 - give); };
    return { X: -111 * place, Y: 101 * place - 140 * (tuck(p) ** 1.25 + tuck(r) ** 1.25), sc: 1 + 0.25 * place + 0.12 * (tuck(p) + tuck(r)), pit: 360 * through(p, [[0, 0], [1, 1]]) - 360 * through(r, [[0, 0], [1, 1]]),
      py: 4 + 42 * crouch - 6 * roll, yaw: 24 * here + 10 * give, px: here * (9 * sway(b, 2.4) + 12 * give), ap: 3 * here * sway(b, 2.4), ac: 9 * give - 5 * kiss + 4 * wave * sway(b, 1),
      hr: -8 * kiss + 10 * give + 7 * wave * sway(b, 1, 0.2), hn: 3 * give, tw: 12 * give,
      la: 14 + 60 * crouch * (1 - here) + 36 * here + 18 * roll, le: 12 + 98 * here + 90 * roll, lf: 30 * roll, lg: 10 + 12 * here,
      ra: mix('a', 14 + 60 * crouch + 18 * roll, 82, 136 + 16 * sway(b, 1)), rf: mix('f', 30 * roll, 26, 6), re: mix('e', 12 + 90 * roll, 12, 26 + 26 * sway(b, 1, 0.15)), rg: mix('g', 10, 22, 12),
      ly: -72 * roll, lz: 34 * roll, lp: 0.9 * roll, ry: -72 * roll - 20 * give, rz: 34 * roll, rp: 0.9 * roll + 0.7 * give, rx: 14 * give };
  },

  /** Moonwalk: đứng nghiêng, một bàn chân trượt phẳng ra sau trong lúc chân kia kiễng, rồi đổi chân. */
  moonwalk(b) {
    const first = through(b, [[0, 88], [0.4, 88], [5.8, -92], [7.4, -92], [13, 88], [14, 88]]);
    const turn = through(b, [[0, 30], [0.6, 62], [5.9, 62], [7.3, -62], [13, -62], [14, -20]]), side = turn / 62;
    const step = cos(PI * b), rate = -sin(PI * b); // đạo hàm của step: dương là đang đưa ra trước
    const gliding = through(b, [[0.2, 0], [0.7, 1], [5.5, 1], [6.1, 0], [7, 0], [7.5, 1], [13, 1], [13.6, 0]]);
    const lf = max(0, rate) * gliding, rf = max(0, -rate) * gliding;
    return { X: first, yaw: turn, py: 13 + 4 * sway(b, 1, 0.1), px: 5 * side, ap: 4 * side, ac: 11 * side, hr: -3 * side + 3 * sway(b, 2, 0.3), hn: 4 * max(0, sway(b, 1, 0.2)), hs: 5 * sway(b, 1, 0.15),
      lz: 30 * step * gliding, rz: -30 * step * gliding, ly: -17 * lf ** 1.2, lp: 0.75 * lf, ry: -17 * rf ** 1.2, rp: 0.75 * rf, lk: 0.1, rk: 0.1, lx: -12, rx: -12,
      la: 20, lf: 40 * sway(b, 2, 0.35), le: 14, lg: 34 + 42 * sway(b, 2, 0.55), ra: 20, rf: -40 * sway(b, 2, 0.35), re: 14, rg: 34 - 42 * sway(b, 2, 0.55) };
  },
  /** Người máy: mỗi phách một tư thế, tới nơi thì nảy nhẹ rồi trôi chậm; hông và gối vẫn mềm. */
  robot(b) {
    const list = [
      { px: -20, ap: 4, ac: -5, tw: -18, hr: -7, hs: -9, la: 90, le: -84, ra: 86, re: 84 },
      { px: -6, ap: 0, ac: 0, tw: 14, hr: 6, hs: 9, la: 86, le: 84, ra: 90, re: -84 },
      { px: 20, ap: -4, ac: 5, tw: 18, hr: 9, la: 90, le: -84, ra: 90, re: -84 },
      { px: 0, tw: -14, hr: -9, la: 30, le: 88, lg: 60, ra: 30, re: 88, rg: 60 }];
    const pose = poses(b, Array.from({ length: 15 }, (_, i) => [i - 0.25, { lg: 8, rg: 8, ...list[i % 4] }]), 0.5);
    return add(pose, { py: 12 + dip(b, 7), la: 3 * sway(b, 1, 0.5), ra: -3 * sway(b, 1, 0.5), lx: 6, rx: 6,
      ly: -16 * max(0, sway(b, 4, 3.1)) ** 3, ry: -16 * max(0, sway(b, 4, 1.1)) ** 3 });
  },
  /** Trồng chuối: khuỵu lấy đà, chúi ra trước chống tay, xoay mặt lại người xem, hai chân đạp xe trên không, rồi đứng dậy. */
  trongchuoi(b) {
    const rot = through(b, [[0.6, 0], [2.7, 180], [11.4, 180], [13.5, 0]]), up = through(b, [[0.9, 0], [2.5, 1], [11.6, 1], [13.1, 0]]);
    const ready = through(b, [[0, 0], [0.55, 1], [1.1, 0], [12.9, 0], [13.4, 1], [14, 0]]), s = sway(b, 4), air = tuck((b - 0.6) / 2.1) + tuck((b - 11.4) / 2.1);
    const turn = 2 * PI * b / 2;
    return { pit: rot, yaw: through(b, [[1.9, 0], [3.6, 180], [10.6, 180], [12.2, 0]]), rot: 5 * up * s, X: -8 * up * s, Y: -34 * air * (1 - 0.3 * up), py: 4 + 34 * ready - 8 * up, ap: up * -9 * sway(b, 4, 0.3), ac: up * 5 * s, px: up * 8 * sway(b, 4, 0.3), sh: 30 * up,
      la: 14 + 30 * ready + 138 * up, ra: 14 + 30 * ready + 138 * up, le: 12 - 24 * up, re: 12 - 24 * up, lg: 10, rg: 10,
      lx: up * (16 + 20 * sin(turn)), ly: up * (-34 - 32 * cos(turn)), lz: up * 30 * sin(turn), lp: 0.8 * up, rx: up * (16 - 20 * sin(turn)), ry: up * (-34 + 32 * cos(turn)), rz: up * -30 * sin(turn), rp: 0.8 * up, lk: 0.7, rk: 0.7 };
  },
  /** Quay đầu: lộn lên chống đầu, xoè chân lấy đà quay tít, chậm dần rồi lộn xuống. */
  quaydau(b) {
    const rot = through(b, [[0.5, 0], [1.9, 180], [12.2, 180], [13.6, 0]]), up = through(b, [[0.8, 0], [1.9, 1], [12.2, 1], [13.2, 0]]);
    const ready = through(b, [[0, 0], [0.5, 1], [1, 0], [13, 0], [13.5, 1], [14, 0]]), air = tuck((b - 0.5) / 1.4) + tuck((b - 12.2) / 1.4);
    const open = through(b, [[1.5, 0], [2.4, 1], [6, 0.9], [7, 0.45], [8, 0.95], [11.4, 1], [12.3, 0]]), s = sway(b, 2);
    return { pit: rot, rot: 2.5 * up * sway(b, 1), Y: -30 * air, yaw: through(b, [[1.8, 0], [3.5, 360], [7, 2160], [9, 3240], [11.2, 3960], [13.6, 3960]]), py: 4 + 34 * ready - 6 * up, sh: 16 * up,
      la: 14 + 30 * ready + 100 * up, ra: 14 + 30 * ready + 100 * up, le: 12 - 14 * up, re: 12 - 14 * up,
      lx: 92 * open, rx: 92 * open, ly: -64 * open + 12 * open * s, ry: -64 * open - 12 * open * s, lp: up, rp: up, lk: 1.4, rk: 1.4 };
  },
  /** Đấm bốc: nhún chân, xoay vai đấm thẳng về phía người xem, tay kia giữ cằm. */
  damboc(b) {
    const hit = (start) => through((b - start + 200) % 2, [[0, 0], [0.22, -0.12], [0.45, 1], [0.8, 1], [1.3, 0], [2, 0]]);
    const l = hit(0.02), r = hit(1.02), s = r - l, hop = abs(sin(PI * b));
    return { ...GUARD, Y: -9 * hop, py: 15 + 7 * (1 - hop), pit: 5 * (l + r), sc: 1 + 0.07 * (l + r), px: 12 * s, ap: -3 * s, ac: 5 * s, tw: -24 * s, yaw: -6 * s, hr: -4 * s, hy: 22 * s, hs: 4 * sway(b, 2, 0.4),
      la: 34 - 84 * l, le: 150 - 140 * l, lf: 20 + 54 * l, lg: 38 + 42 * l, ra: 34 - 84 * r, re: 150 - 140 * r, rf: 20 + 54 * r, rg: 38 + 42 * r,
      lx: 20, rx: 20, ly: -10 * max(0, s) * hop, lp: 0.5 * max(0, s), ry: -10 * max(0, -s) * hop, rp: 0.5 * max(0, -s), lk: 0.9, rk: 0.9 };
  },
  /** Thả tim: tay ôm ngực rồi vòng lên đầu, cả người lắc lư, cuối bài gửi tim ra phía trước. */
  thatim(b) {
    const up = through(b, [[0.5, 0], [1.9, 1], [11.9, 1], [13, 0]]), s = sway(b, 4, 0.5), rise = through(b, [[0.5, 0], [1.2, 1], [2, 0]]);
    return { px: 24 * s, py: 8 + dip(b, 6) + 12 * rise, ap: 5 * s, ac: -9 * sway(b, 4, 0.75), yaw: 8 * s, hr: 11 * sway(b, 4, 1), hs: 4 * sway(b, 4, 0.9),
      la: 30 + 118 * up + 4 * s, ra: 30 + 118 * up - 4 * s, le: 128 - 194 * up, re: 128 - 194 * up, lf: 14 - 10 * up, rf: 14 - 10 * up, lg: 34 - 24 * up, rg: 34 - 24 * up,
      ly: -14 * max(0, s) ** 2, lp: 0.5 * max(0, s), ry: -14 * max(0, -s) ** 2, rp: 0.5 * max(0, -s) };
  },
  /** Đá bay: khuỵu lấy đà, bật lên, co gối rồi duỗi chân đá về phía người xem, tiếp đất lún gối. */
  dabay(b) {
    const t = ((b % 4) + 4) % 4, right = t >= 2, u = right ? t - 2 : t;
    const air = max(0, sin(PI * (u - 0.35) / 1.15)) * (u < 1.5 ? 1 : 0), load = through(u, [[0, 0.5], [0.25, 1], [0.5, 0], [1.4, 0], [1.6, 1], [2, 0.5]]);
    const chamber = through(u, [[0.35, 0], [0.62, 1], [0.85, 0]]), kick = through(u, [[0.55, 0], [0.85, 1], [1.05, 1], [1.45, 0]]);
    const pose = { Y: -104 * air, py: 6 + 30 * load, px: 10 * kick, ap: 4 * kick, ac: 7 * kick + 3 * chamber, pit: -5 * kick, tw: -12 * kick, hr: -5 * kick,
      la: 30 + 76 * kick + 24 * load, le: 30 - 20 * kick, ra: 30 + 100 * kick + 24 * load, re: 34 - 14 * kick,
      lx: 10 * chamber - 6 * kick, ly: -80 * chamber - 128 * kick, lz: 50 * chamber + 168 * kick, lp: max(chamber, kick), rx: -16 * air, ry: -50 * air, rz: 16 * air, rp: 0.8 * air, lk: 1.2, rk: 0.8 };
    return right ? mirror(pose) : pose;
  },
  /** Con vịt: ngồi xổm, lạch bạch dồn người từng bên, cánh vẫy gấp đôi nhịp. */
  convit(b) {
    const s = sway(b, 2), flap = sway(b, 1, 0.1), low = through(b, [[0, 0], [0.9, 1], [13.2, 1], [14, 0.4]]);
    return { X: 46 * sway(b, 8), py: 4 + low * (56 + 5 * sway(b, 1)), px: 24 * s * low, ap: -9 * s * low, ac: 11 * sway(b, 2, 0.12), yaw: 14 * sway(b, 8, 1.6), hr: -9 * sway(b, 2, 0.3), hn: 6 * sway(b, 1, 0.25), hs: 5 * sway(b, 1, 0.4),
      la: 52 + 20 * flap, ra: 52 + 20 * flap, le: -38 - 18 * sway(b, 1, 0.3), re: -38 - 18 * sway(b, 1, 0.3), lg: 6, rg: 6,
      lx: 14, rx: 14, ly: -17 * max(0, s) ** 1.5, ry: -17 * max(0, -s) ** 1.5, lk: 3, rk: 3 };
  },
  /** Tạo dáng: hai phách một dáng, dồn hông vào chân trụ rồi mới tới vai và tay. */
  taodang(b) {
    const hip = { px: -22, ap: 9, ac: -7, hr: 8, yaw: 16, la: 50, le: 112, lf: -6, lg: 22, ra: 140, re: -84, rf: -4, rg: 4, rx: 24, rz: 12, rp: 0.25 };
    const fold = { px: 0, yaw: 0, ac: 0, hr: 0, hn: 4, la: 26, le: 104, lf: 16, lg: 40, ra: 26, re: 104, rf: 16, rg: 40, lx: 16, rx: 16, py: 10 };
    const sky = { px: -18, ap: 8, ac: -10, hr: 10, yaw: -14, la: 50, le: 112, lf: -6, lg: 22, ra: 146, re: 4, rf: 6, rg: 8, rx: 30, rp: 0.3 };
    const list = [hip, mirror(hip), fold, sky, mirror(sky), hip, fold];
    const hips = poses(b, list.map((pose, i) => [i * 2 - 0.3, pose]), 0.8), rest = poses(b - 0.18, list.map((pose, i) => [i * 2 - 0.3, pose]), 0.95);
    for (const key of ['ac', 'hr', 'la', 'le', 'lf', 'lg', 'ra', 're', 'rf', 'rg']) hips[key] = rest[key];
    return add(hips, { py: dip(b / 2, 9) + 2, px: 4 * sway(b, 2), ac: 2 * sway(b, 2, 0.3), hr: 2.5 * sway(b, 2, 0.5) });
  }
};
