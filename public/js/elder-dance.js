/**
 * Ông đồ đứng lên bàn nhảy khi có quà và khi hũ lộc vỡ. Trang live và trang quản trị dùng chung.
 * Động tác của từng điệu nằm trong elder-moves.js, cách vẽ thân người trong elder-body.js,
 * màu sắc và hiệu ứng tim, sao, quạt trong public/assets/ong-do/ong-do-nhay.svg.
 */
import { ElderBody } from './elder-body.js';
import { MOVES } from './elder-moves.js';

export const DANCES = [
  { id: 'quat', name: 'Múa quạt' },
  { id: 'quay', name: 'Quẩy tưng bừng' },
  { id: 'lac', name: 'Lắc hông' },
  // Lấy tên từ các điệu trong game Audition.
  { id: 'moonwalk', name: 'Moonwalk' },
  { id: 'robot', name: 'Người máy' },
  { id: 'trongchuoi', name: 'Trồng chuối' },
  { id: 'quaydau', name: 'Quay đầu' },
  { id: 'damboc', name: 'Đấm bốc' },
  { id: 'thatim', name: 'Thả tim' },
  { id: 'dabay', name: 'Đá bay' },
  { id: 'convit', name: 'Con vịt' },
  { id: 'taodang', name: 'Tạo dáng người mẫu' },
  // Điệu dành riêng cho người tặng nên không nằm trong phần ngẫu nhiên.
  { id: 'lon', name: 'Lộn nhào, hôn gió người tặng', personal: true }
];
export const RANDOM_DANCE = 'random';
export const NO_DANCE = 'off';
export const DANCE_MS = 6000;
/** Điệu nhảy của quà chưa tới mức nổ hũ. `level` là số thứ tự mốc trong gift-sounds.js, `key` là tên cài đặt. */
export const GIFT_DANCES = [
  { key: 'roseDance', level: 1, name: 'Từ 1 bông (1 xu)', dance: 'lon' },
  { key: 'dance10', level: 2, name: 'Từ 10 bông (10 xu)', dance: 'lac' },
  { key: 'dance20', level: 3, name: 'Từ 20 bông (20 xu)', dance: 'quay' }
];
const TURN_MS = DANCE_MS + 600; // nhảy xong, nhạc dứt hẳn rồi mới tới điệu kế tiếp
/** Hiệu ứng trong file hình vẽ theo 120 phách một phút, nhạc nhảy là 140. */
const DANCE_RATE = 140 / 120;

/** Điệu cho lần này, '' là không nhảy. Ngẫu nhiên thì không lặp lại điệu vừa rồi. */
export function pickDance(setting, last = '', random = Math.random) {
  if (setting === NO_DANCE) return '';
  if (DANCES.some(({ id }) => id === setting)) return setting;
  const choices = DANCES.filter(({ id, personal }) => !personal && id !== last);
  return choices[Math.floor(random() * choices.length)].id;
}

/**
 * Lượt nhảy cho quà nhỏ. Mốc cao hơn thì nhảy ngay. Mốc bằng hoặc thấp hơn thì đợi điệu đang nhảy xong;
 * bao nhiêu người tặng trong lúc đó cũng gộp thành một lượt của mốc cao nhất, để không nhảy dồn mãi.
 */
export class DanceTurns {
  /** `start(level, givers)` bắt đầu nhảy tặng những người này, `busy()` là hũ lộc đang diễn. */
  constructor({ start, busy }) {
    Object.assign(this, { start, busy });
    this.current = 0;
    this.pending = 0;
    this.givers = []; // những người đợi lượt nhảy sau
    this.timer = 0;
  }

  /** Trả về true nếu nhảy ngay. */
  add(level, givers = []) {
    if (this.busy() || level <= this.current) {
      this.pending = Math.max(this.pending, level);
      for (const giver of givers) if (!this.givers.some(({ user }) => user === giver.user)) this.givers.push(giver);
      return false;
    }
    this.stop();
    this.current = level;
    this.timer = setTimeout(() => this.next(), TURN_MS);
    this.start(level, givers);
    return true;
  }

  /** Hũ lộc giành sân khấu. */
  stop() {
    clearTimeout(this.timer);
    this.current = 0;
    this.pending = 0;
    this.givers = [];
  }

  next() {
    const { pending: level, givers } = this;
    this.current = 0;
    this.pending = 0;
    this.givers = [];
    if (level) this.add(level, givers);
  }
}

/** Đưa các đường vẽ của ElderBody vào file hình. */
export class ElderFigure {
  constructor(svg) {
    const one = (name) => svg.querySelector(`.${name}`);
    const all = (name) => [...svg.querySelectorAll(`.${name}`)];
    const arm = (side) => { const node = svg.querySelector(`.tay.${side}`); return { node, layer: 'giua', sleeve: node.querySelector('.ao-tay'), cuff: node.querySelector('.vien'), hand: node.querySelector('.ban-tay'), fist: node.querySelector('.nam-dam'), fan: node.querySelector('.quat') }; };
    Object.assign(this, {
      whole: one('nguoi'), shadow: one('bong'), inside: one('long-ao'), under: one('long-duoi'), body: one('ao'), folds: one('nep'), lapel: one('vat'), collar: one('co-ao'),
      buttons: all('nut'), legs: all('chan').map((node) => ({ trouser: node.querySelector('.quan'), shoe: node.querySelector('.giay'), sole: node.querySelector('.de-giay'), node })),
      left: arm('trai'), right: arm('phai'), head: one('dau'), face: one('mat-mui'), ears: all('tai'), nape: one('toc-gay'), beard: one('rau'), flat: one('dau-thuong'),
      ball: { node: one('dau-tron'), skin: one('da-tron'), cap: one('chom'), brim: one('vanh'), rings: one('vong-khan'), face: one('mat-tron') },
      layers: { sau: one('lop-sau'), chanSau: one('chan-sau'), chanTruoc: one('chan-truoc'), giua: one('lop-giua'), truoc: one('lop-truoc') }
    });
  }

  show(shape) {
    const set = (node, name, value) => node.setAttribute(name, value);
    const toggle = (node, on) => { node.style.display = on ? '' : 'none'; };
    for (const name of ['inside', 'under', 'body', 'folds', 'lapel', 'collar', 'beard']) set(this[name], 'd', shape[name]);
    for (const name of ['whole', 'shadow', 'head']) set(this[name], 'transform', shape[name]);
    shape.buttons.forEach((at, i) => { toggle(this.buttons[i], at); if (at) { set(this.buttons[i], 'cx', at[0]); set(this.buttons[i], 'cy', at[1]); } });
    const order = [...shape.legs].sort((a, b) => a.depth - b.depth); // chân xa vẽ trước
    order.forEach((leg, i) => { set(this.legs[i].trouser, 'd', leg.trouser); set(this.legs[i].shoe, 'd', leg.shoe); set(this.legs[i].sole, 'd', leg.sole); this.place(this.legs[i].node, leg.front ? 'chanTruoc' : 'chanSau'); });
    for (const side of ['left', 'right']) {
      const arm = this[side], now = shape[side];
      set(arm.sleeve, 'd', now.sleeve); set(arm.cuff, 'd', now.cuff); set(arm.hand, 'transform', now.hand); set(arm.fist, 'transform', now.hand); toggle(arm.hand, !now.fist); toggle(arm.fist, now.fist); set(arm.fan, 'transform', now.fan);
      this.place(arm.node, now.layer);
    }
    if (shape.headBehind !== this.headBehind) {
      this.headBehind = shape.headBehind;
      (shape.headBehind ? this.layers.chanSau : this.layers.truoc).before(this.head);
    }
    this.showBall(shape.ball);
    toggle(this.face, shape.face); toggle(this.nape, !shape.face);
    if (shape.face) set(this.face, 'transform', shape.face);
    this.ears.forEach((ear, i) => { const { x, near } = shape.ears[i % 2]; set(ear, 'cx', x); toggle(ear, i < 2 || near); });
  }

  place(node, layer) {
    if (node.parentNode !== this.layers[layer]) this.layers[layer].append(node);
  }

  /** Lúc đang lộn thì đầu vẽ bằng khối tròn, xong thì trả lại hình thường. */
  showBall(ball) {
    const { node, skin, cap, brim, rings, face } = this.ball;
    node.style.display = ball ? '' : 'none';
    this.flat.style.display = ball ? 'none' : '';
    if (!ball) return;
    this.head.setAttribute('transform', ball.at);
    skin.setAttribute('fill', ball.hair ? '#d9d2c4' : '#ecbd92');
    cap.setAttribute('d', ball.cap); brim.setAttribute('d', ball.brim); rings.setAttribute('d', ball.rings);
    brim.setAttribute('fill', ball.top ? '#17151d' : ball.hair ? '#d9d2c4' : '#ecbd92');
    // Nhìn từ trên thì khăn che mặt, nhìn từ dưới thì mặt che khăn.
    if (ball.top) { if (face.nextSibling !== cap) cap.before(face); } else if (face.nextSibling) node.append(face);
    face.style.display = ball.face ? '' : 'none';
    if (ball.face) face.setAttribute('transform', ball.face);
  }
}

export class ElderDancer {
  /** `node` nhận data-dance khi đang nhảy; hình được thêm vào trong nó. */
  constructor(node) {
    this.node = node;
    this.last = '';
    this.timer = 0;
    this.frame = 0;
    this.ready = fetch('/assets/ong-do/ong-do-nhay.svg')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((svg) => {
        const figure = document.createElement('div');
        figure.className = 'dancer';
        figure.innerHTML = svg;
        node.append(figure);
        this.figure = new ElderFigure(figure.querySelector('svg'));
        return true;
      })
      .catch((err) => {
        console.warn('[Ông đồ nhảy] Không tải được hình:', err.message);
        return false;
      });
  }

  /** Mặt và tên người được hôn gió. Tên là lời người lạ gõ nên chỉ đưa vào bằng textContent. */
  showGivers([giver, ...others]) {
    const box = this.node.querySelector('.nguoi-tang');
    box.classList.toggle('co-ten', Boolean(giver));
    if (!giver) return;
    const letters = [...giver.user];
    box.querySelector('.chu-dau').textContent = (letters[0] ?? '').toUpperCase();
    box.querySelector('.ten').textContent = (letters.length > 12 ? `${letters.slice(0, 11).join('')}…` : giver.user) + (others.length ? ` +${others.length}` : '');
    const face = box.querySelector('.mat');
    face.onerror = () => face.removeAttribute('href');
    if (/^https:\/\//.test(giver.avatar || '')) face.setAttribute('href', giver.avatar);
    else face.removeAttribute('href');
  }

  /** Đang nhảy mà gọi nữa thì nhảy lại từ đầu. `givers` là [{ user, avatar }]. */
  async dance(setting, givers = []) {
    const id = pickDance(setting, this.last);
    if (!(await this.ready)) return;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    delete this.node.dataset.dance;
    if (!id) return;
    this.last = id;
    this.showGivers(givers);
    void this.node.offsetWidth;
    this.node.dataset.dance = id;
    for (const move of this.node.getAnimations({ subtree: true })) move.playbackRate = DANCE_RATE;
    const body = new ElderBody(MOVES[id]);
    const start = performance.now();
    const draw = (now) => {
      this.figure.show(body.advance(Math.max(0, now - start) / 1000).draw());
      this.frame = requestAnimationFrame(draw);
    };
    draw(start);
    this.timer = setTimeout(() => {
      cancelAnimationFrame(this.frame);
      delete this.node.dataset.dance;
    }, DANCE_MS);
  }
}
