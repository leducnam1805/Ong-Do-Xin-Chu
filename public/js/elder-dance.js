/**
 * Ông đồ đứng lên bàn nhảy khi có quà và khi hũ lộc vỡ. Trang live và trang quản trị dùng chung.
 * Hình và chuyển động của từng điệu nằm trong public/assets/ong-do/ong-do-nhay.svg.
 */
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
/** Hoạt cảnh trong file hình vẽ theo 120 phách một phút, nhạc nhảy là 140. */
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
    delete this.node.dataset.dance;
    if (!id) return;
    this.last = id;
    this.showGivers(givers);
    void this.node.offsetWidth;
    this.node.dataset.dance = id;
    for (const move of this.node.getAnimations({ subtree: true })) move.playbackRate = DANCE_RATE;
    this.timer = setTimeout(() => { delete this.node.dataset.dance; }, DANCE_MS);
  }
}
