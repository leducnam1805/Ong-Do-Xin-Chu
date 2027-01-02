/**
 * Ông đồ đứng lên bàn nhảy khi có quà và khi hũ lộc vỡ. Trang live và trang quản trị dùng chung.
 * Hình và chuyển động của từng điệu nằm trong public/assets/ong-do/ong-do-nhay.svg.
 */
export const DANCES = [
  { id: 'quat', name: 'Múa quạt' },
  { id: 'quay', name: 'Quẩy tưng bừng' },
  { id: 'lac', name: 'Lắc hông' }
];
export const RANDOM_DANCE = 'random';
export const NO_DANCE = 'off';
export const DANCE_MS = 6000;
/** Điệu nhảy của quà chưa tới mức nổ hũ. `level` là số thứ tự mốc trong gift-sounds.js, `key` là tên cài đặt. */
export const GIFT_DANCES = [
  { key: 'dance1', level: 1, name: 'Từ 1 bông (1 xu)', dance: 'quat' },
  { key: 'dance10', level: 2, name: 'Từ 10 bông (10 xu)', dance: 'lac' },
  { key: 'dance20', level: 3, name: 'Từ 20 bông (20 xu)', dance: 'quay' }
];
const TURN_MS = DANCE_MS + 600; // nhảy xong, nhạc dứt hẳn rồi mới tới điệu kế tiếp
/** Hoạt cảnh trong file hình vẽ theo 120 phách một phút, nhạc nhảy là 140. */
const DANCE_RATE = 140 / 120;

/** Điệu cho lần này, '' là không nhảy. Ngẫu nhiên thì không lặp lại điệu vừa rồi. */
export function pickDance(setting, last = '', random = Math.random) {
  if (setting === NO_DANCE) return '';
  if (DANCES.some(({ id }) => id === setting)) return setting;
  const choices = DANCES.filter(({ id }) => id !== last);
  return choices[Math.floor(random() * choices.length)].id;
}

/**
 * Lượt nhảy cho quà nhỏ. Mốc cao hơn thì nhảy ngay. Mốc bằng hoặc thấp hơn thì đợi điệu đang nhảy xong;
 * bao nhiêu người tặng trong lúc đó cũng gộp thành một lượt của mốc cao nhất, để không nhảy dồn mãi.
 */
export class DanceTurns {
  /** `start(level)` bắt đầu nhảy, `busy()` là hũ lộc đang diễn. */
  constructor({ start, busy }) {
    Object.assign(this, { start, busy });
    this.current = 0;
    this.pending = 0;
    this.timer = 0;
  }

  /** Trả về true nếu nhảy ngay. */
  add(level) {
    if (this.busy() || level <= this.current) {
      this.pending = Math.max(this.pending, level);
      return false;
    }
    this.stop();
    this.current = level;
    this.timer = setTimeout(() => this.next(), TURN_MS);
    this.start(level);
    return true;
  }

  /** Hũ lộc giành sân khấu. */
  stop() {
    clearTimeout(this.timer);
    this.current = 0;
    this.pending = 0;
  }

  next() {
    const level = this.pending;
    this.current = 0;
    this.pending = 0;
    if (level) this.add(level);
  }
}

export class ElderDancer {
  /** `node` nhận data-dance khi đang nhảy; hình được thêm vào trong nó. */
  constructor(node) {
    this.node = node;
    this.last = '';
    this.timer = 0;
    this.ready = fetch('/assets/ong-do/ong-do-nhay.svg')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((svg) => {
        const figure = document.createElement('div');
        figure.className = 'dancer';
        figure.innerHTML = svg;
        node.append(figure);
        return true;
      })
      .catch((err) => {
        console.warn('[Ông đồ nhảy] Không tải được hình:', err.message);
        return false;
      });
  }

  /** Đang nhảy mà gọi nữa thì nhảy lại từ đầu. */
  async dance(setting) {
    const id = pickDance(setting, this.last);
    if (!(await this.ready)) return;
    clearTimeout(this.timer);
    delete this.node.dataset.dance;
    if (!id) return;
    this.last = id;
    void this.node.offsetWidth;
    this.node.dataset.dance = id;
    for (const move of this.node.getAnimations({ subtree: true })) move.playbackRate = DANCE_RATE;
    this.timer = setTimeout(() => { delete this.node.dataset.dance; }, DANCE_MS);
  }
}
