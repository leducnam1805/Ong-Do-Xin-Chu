'use strict';

const { BY_ID, composeSpeech } = require('./calligraphy.cjs');

/**
 * Cứ vài phút ông đồ tặng cả phòng một chữ, màn hình đếm ngược tới lúc đó.
 * Hơn 80% người xem không bình luận; đây là thứ để họ chờ. Chữ một ô nên viết nhanh, không bắt người đang xin chờ lâu.
 */
const ROOM_GIFT_MINUTES = [0, 1, 2, 3, 5]; // 0 là tắt

// Lời cố định, không tên, để giọng được tạo sẵn (stock-voices.cjs).
const INTRO = 'Tới giờ rồi! Lão viết tặng cả nhà một chữ.';
const GIFTS = [
  { work: 'an', hope: 'bình an', blessing: 'An là nhà yên cửa ấm. Chúc cả nhà đi về bình an.' },
  { work: 'loc', hope: 'tài lộc', blessing: 'Lộc là hoa trái của công sức. Chúc cả nhà làm ăn đủ đầy.' },
  { work: 'dat', hope: 'thi đỗ', blessing: 'Đạt là tới nơi mình hằng mong. Chúc ai sắp thi vững tay bút.' },
  { work: 'tho', hope: 'sức khỏe', blessing: 'Thọ là khỏe mạnh, sống lâu. Chúc ông bà cha mẹ luôn mạnh khỏe.' },
  { work: 'duyen', hope: 'tình duyên', blessing: 'Duyên là gặp được người hiểu mình. Chúc cả nhà duyên lành.' },
  { work: 'phuc', hope: 'may mắn', blessing: 'Phúc là điều lành. Chúc cả nhà gặp may, trong ngoài sum vầy.' }
].map(({ work, ...gift }) => ({ ...gift, work: BY_ID.get(work) }));

const speechOf = ({ work, blessing }) => composeSpeech('cả nhà', work, blessing);
const ROOM_GIFT_LINES = [INTRO, ...GIFTS.map(speechOf)];

class RoomGiftClock {
  /** @param {{give:(gift:object) => void, gifts?:() => object[], now?:() => number}} options gifts: các chữ tặng lần lượt, ngày Tết thì khác */
  constructor({ give, gifts = () => GIFTS, now = Date.now }) {
    this.give = give;
    this.gifts = gifts;
    this.now = now;
    this.turn = 0;
    this.everyMs = 0;
    this.at = null;
  }

  /** Gọi đều mỗi giây. minutes bằng 0 hoặc không có màn hình nào mở thì đồng hồ nghỉ. */
  tick({ minutes, watched }) {
    const everyMs = ROOM_GIFT_MINUTES.includes(minutes) && watched ? minutes * 60000 : 0;
    const now = this.now();
    if (everyMs !== this.everyMs) {
      this.everyMs = everyMs;
      this.at = everyMs ? now + everyMs : null;
    }
    if (!this.at || now < this.at) return;
    const gift = this.next;
    this.turn += 1;
    this.at = now + everyMs;
    this.give(gift);
  }

  get next() {
    const gifts = this.gifts();
    return gifts[this.turn % gifts.length];
  }

  /** Thời gian còn lại và điều sẽ cầu, cho màn hình live. Gửi số còn lại thay vì giờ, phòng khi hai máy lệch giờ. */
  view() {
    return this.at ? { leftMs: Math.max(0, this.at - this.now()), hope: this.next.hope } : null;
  }
}

module.exports = { ROOM_GIFT_MINUTES, ROOM_GIFT_LINES, GIFTS, INTRO, RoomGiftClock, speechOf };
