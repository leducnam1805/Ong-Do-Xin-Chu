/**
 * Hàng chờ xin chữ và nhịp của từng lượt.
 * Chỉ là tính toán thuần, không đụng tới DOM, nên kiểm thử được riêng.
 */

export const QUICK_FROM = 2;      // từ hai người chờ thì viết nhanh: khách chỉ ở lại khoảng một phút
export const CROWDED_ABOVE = 5;  // đông hơn thế thì bỏ lời cảm ơn tim
const RAISED = 8; // dưới lời với cả phòng (9), trên mọi khổ giấy của quà

/** Mốc thời gian (ms) trong một lượt: viết từ `write` đến `give`, treo chữ ở `hang`. */
const PLANS = Object.freeze({
  full: { prepare: 3000, write: 5000, give: 12000, hang: 17000, end: 18000 },
  quick: { prepare: 700, write: 1200, give: 5200, hang: 10200, end: 10900 },
  pair: { prepare: 3000, write: 5000, give: 14500, hang: 20500, end: 21500 },
  grand: { prepare: 3000, write: 5000, give: 21000, hang: 28500, end: 30000 },
  spoken: { prepare: 400, write: 400, give: 800, hang: 8000, end: 9000 },
  thanks: { prepare: 100, write: 100, give: 200, hang: 4500, end: 5000 }
});

/** Lượt miễn phí viết nhanh hơn ngay khi có từ hai người chờ, nhưng vẫn đọc đủ ý nghĩa của chữ; quà luôn được viết đủ nhịp. */
export function planTurn(event, freeWaiting = 0) {
  let mode = 'full';
  if (event.type === 'thanks') mode = 'thanks';
  else if (!event.work) mode = 'spoken';
  else if (event.work.kind === 'code' && event.tier >= 3) mode = 'pair';
  else if (event.tier === 0 && freeWaiting >= QUICK_FROM) mode = 'quick';
  else if (event.tier === 0) mode = event.work.size > 1 ? 'pair' : 'full';
  else if (event.work.size === 4) mode = 'grand';
  else if (event.work.size === 2) mode = event.tier === 4 ? 'grand' : 'pair';
  return { mode, ...PLANS[mode] };
}

/** Các câu sẽ đọc trong một lượt, theo đúng thứ tự đọc. `kind` khớp SPOKEN_KINDS ở server. */
export function linesOf(event) {
  if (event.type === 'quiz') return [{ kind: 'quiz', text: event.ttsIntro }, { kind: 'quizAnswer', text: event.ttsText }];
  const personal = event.type === 'calligraphy';
  return [
    { kind: personal ? 'intro' : 'room', text: event.ttsIntro },
    { kind: 'ask', text: event.ttsAsk },
    { kind: 'reply', text: event.ttsReply },
    { kind: event.practice ? 'practice' : event.type === 'thanks' ? 'room' : 'gift', text: event.ttsText }
  ].filter(({ text }) => text);
}

export class TurnQueue {
  constructor({ maxFree = 40 } = {}) {
    this.maxFree = maxFree;
    this.clear();
  }

  /**
   * Lời với cả phòng đi trước, rồi quà theo khổ giấy lớn, cùng khổ thì ai trước được trước.
   * Lời cảm ơn tim chen trước lượt miễn phí, nhưng bỏ qua khi đông người chờ.
   */
  add(event) {
    if (event.type === 'quiz') {
      this.quiz = event; // câu mới thay câu cũ chưa kịp đố
      return true;
    }
    if (event.type === 'thanks' && (this.free.length > CROWDED_ABOVE || this.priority.some((item) => item.event.type === 'thanks'))) return false;
    const rank = event.type === 'announce' ? 9 : event.type === 'thanks' ? 0.5 : event.tier || 0;
    if (rank === 0) {
      if (this.free.length >= this.maxFree) return false;
      this.free.push(event);
      return true;
    }
    const at = this.priority.findIndex((item) => item.rank < rank);
    this.priority.splice(at < 0 ? this.priority.length : at, 0, { rank, event });
    return true;
  }

  /** Đổi chữ của một lượt miễn phí đang chờ, giữ nguyên chỗ. Trả về false nếu lượt đó không còn trong hàng. */
  change(id, event) {
    const change = (old) => ({ ...event, id, type: 'calligraphy', points: old.points });
    const at = this.free.findIndex((item) => item.id === id);
    if (at >= 0) {
      this.free[at] = change(this.free[at]);
      return true;
    }
    // Lượt miễn phí đã được người trực đưa lên trước.
    const raised = this.priority.find((item) => item.event.id === id && item.event.tier === 0);
    if (raised) raised.event = change(raised.event);
    return Boolean(raised);
  }

  /** Bỏ một lượt đang chờ. */
  remove(id) {
    const before = this.length;
    this.priority = this.priority.filter((item) => item.event.id !== id);
    this.free = this.free.filter((event) => event.id !== id);
    return this.length < before;
  }

  /** Người trực đưa một lượt lên trước cả quà, chỉ sau lời với cả phòng. Màn hình vừa tải lại mà mất lượt đó thì thêm lại. */
  promote(id, event) {
    const waiting = this.upcoming(Infinity).find((item) => item.id === id) ?? event;
    if (!waiting) return false;
    this.remove(id);
    const at = this.priority.findIndex((item) => item.rank < RAISED);
    this.priority.splice(at < 0 ? this.priority.length : at, 0, { rank: RAISED, event: waiting });
    return true;
  }

  /** Số người sẽ được viết trước lượt này, không tính lượt đang viết; -1 nếu không có trong hàng. */
  ahead(id) {
    return this.upcoming(Infinity).findIndex((event) => event.id === id);
  }

  next() {
    return this.priority.shift()?.event ?? this.free.shift() ?? this.takeQuiz();
  }

  /** Câu đố nhường mọi lượt khác, và không tính là một lượt đang chờ. */
  takeQuiz() {
    const { quiz } = this;
    this.quiz = null;
    return quiz;
  }

  clear() {
    this.priority = [];
    this.free = [];
    this.quiz = null;
  }

  get freeWaiting() { return this.free.length; }
  get length() { return this.priority.length + this.free.length; }

  /** Mọi lượt đang chờ theo thứ tự sẽ diễn, kể cả lời với cả phòng. */
  all() {
    return [...this.priority.map((item) => item.event), ...this.free];
  }

  /** Những người sắp tới lượt, dùng để gắn tên cho sĩ tử đứng chờ. */
  upcoming(limit) {
    return this.all()
      .filter((event) => event.type !== 'announce' && event.type !== 'thanks')
      .slice(0, limit);
  }
}
