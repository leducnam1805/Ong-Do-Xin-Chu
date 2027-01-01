/**
 * Lúc nào trợ lý được cất tiếng chào. Chỉ là tính toán thuần, kiểm thử được riêng.
 * Có lượt đang viết thì đợi tới khe giữa hai lượt, và thưa hơn lúc vắng.
 */
export const QUIET_GAP_MS = 20000;
export const BUSY_GAP_MS = 45000;
const STALE_MS = 30000; // lời chào để lâu hơn thế thì người mới vào đã nghe thấy chuyện khác rồi

export class GreetingSlot {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.held = null;
    this.lastAt = -Infinity;
  }

  /** @param {{text:string, url:string, named?:boolean, regular?:boolean}} line giọng đã tạo xong */
  hold(line) {
    // Khách quen thì ít, nên lời chào chung không được đẩy lời chào họ ra.
    if (this.held?.line.regular && !line.regular && this.now() - this.held.at <= STALE_MS) return;
    this.held = { line, at: this.now() };
  }

  /** Câu được đọc ngay bây giờ, hoặc null. Câu có tên chỉ đọc lúc vắng, vì để muộn là gọi nhầm người đã đi. */
  take({ busy }) {
    const { held } = this;
    if (!held) return null;
    const now = this.now();
    if (now - held.at > STALE_MS || (busy && held.line.named)) {
      this.held = null;
      return null;
    }
    if (now - this.lastAt < (busy ? BUSY_GAP_MS : QUIET_GAP_MS)) return null;
    this.held = null;
    this.lastAt = now;
    return held.line;
  }
}
