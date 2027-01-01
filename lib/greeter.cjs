'use strict';

/**
 * Trợ lý chào người mới vào phòng live.
 * Khách vào dồn dập nên gộp vài giây một lần. Tên hiện trên màn hình; giọng đọc là câu cố định đã tạo sẵn,
 * vì máy chỉ tạo giọng từng câu một, chen câu có tên khách vào lúc đông thì cả lời ông đồ cũng trễ.
 */
const GREETER_VOICE = 'maichi'; // nữ, trẻ, thân thiện (voices/index.json của ZeroTTS)

// Lời hứa ở đây phải đúng với live: đổi luật xin chữ thì sửa cả ở đây.
const GREETING_LINES = [
  'Em chào cả nhà mới vào! Gõ tên mình, ông đồ viết tặng một chữ nhé.',
  'Em chào cả nhà! Xin chữ miễn phí, cứ gõ tên mình vào bình luận ạ.',
  'Chào cả nhà vừa ghé! Ở lại xem ông đồ viết chữ với em nhé.',
  'Em chào cả nhà! Sắp thi hay mong điều gì, cứ gõ ra, ông đồ tặng chữ.',
  'Chào cả nhà! Thả tim giúp ông đồ mài mực, rồi gõ tên để nhận chữ ạ.'
];

const GATHER_MS = 2500;             // gom những người vào gần nhau
const CARD_GAP_MS = 7000;           // thẻ chào trước còn đang hiện
const GREET_AGAIN_MS = 10 * 60000;  // ra vào liên tục thì không chào lại
const MAX_REMEMBERED = 5000;
const SHOWN_NAMES = 2; // bong bóng hẹp, để không che chữ đang viết

const readable = (name) => name.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();

/** "Em chào Lan, Tuấn và 3 bạn nữa!" Người không có tên hiện được thì chỉ tính vào số bạn. */
function composeWelcome(names, total) {
  const shown = names.slice(0, SHOWN_NAMES).map(readable);
  const others = total - shown.length;
  if (!shown.length) return total > 1 ? `Em chào ${total} bạn mới vào!` : 'Em chào bạn mới vào!';
  return `Em chào ${shown.join(', ')}${others > 0 ? ` và ${others} bạn nữa` : ''}!`;
}

/** Câu có gọi tên, chỉ dùng lúc vắng. Hai tên là đủ dài. */
const composeNamedLine = (names) => (names.length
  ? `Em chào ${names.slice(0, 2).map(readable).join(', ')}! Gõ tên mình, ông đồ viết tặng nhé.`
  : '');

class Greeter {
  /** @param {{greet:(group:{names:string[], total:number, line:string}) => void, now?:() => number}} options */
  constructor({ greet, now = Date.now }) {
    this.greet = greet;
    this.now = now;
    this.turn = 0;
    this.clear();
  }

  clear() {
    clearTimeout(this.timer);
    this.timer = null;
    this.guests = [];
    this.greeted = new Map(); // người xem -> lúc chào gần nhất
    this.lastAt = -Infinity;
  }

  /** @param {{key:string, name:string}} guest name rỗng khi tên không nên đưa lên màn hình */
  arrive({ key, name }) {
    const now = this.now();
    if (key) {
      if (now - (this.greeted.get(key) ?? -Infinity) < GREET_AGAIN_MS) return false;
      this.greeted.delete(key);
      this.greeted.set(key, now);
      if (this.greeted.size > MAX_REMEMBERED) this.greeted.delete(this.greeted.keys().next().value);
    }
    this.guests.push(name);
    this.timer ??= setTimeout(() => this.flush(), Math.max(GATHER_MS, this.lastAt + CARD_GAP_MS - now));
    return true;
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.guests.length) return;
    const total = this.guests.length;
    const names = [...new Set(this.guests.filter(Boolean))].reverse(); // người vừa vào còn đang xem, nên gọi trước
    this.guests = [];
    this.lastAt = this.now();
    this.greet({ names, total, line: GREETING_LINES[this.turn++ % GREETING_LINES.length] });
  }
}

module.exports = { GREETER_VOICE, GREETING_LINES, Greeter, composeWelcome, composeNamedLine };
