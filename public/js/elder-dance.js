/**
 * Ông đồ đứng lên bàn nhảy khi hũ lộc vỡ. Trang live và trang quản trị dùng chung.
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
/** Hoạt cảnh trong file hình vẽ theo 120 phách một phút, nhạc nhảy là 140. */
const DANCE_RATE = 140 / 120;

/** Điệu cho lần nổ hũ này, '' là không nhảy. Ngẫu nhiên thì không lặp lại điệu vừa rồi. */
export function pickDance(setting, last = '', random = Math.random) {
  if (setting === NO_DANCE) return '';
  if (DANCES.some(({ id }) => id === setting)) return setting;
  const choices = DANCES.filter(({ id }) => id !== last);
  return choices[Math.floor(random() * choices.length)].id;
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
