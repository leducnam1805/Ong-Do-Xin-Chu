'use strict';

const { ANNOUNCEMENTS, composeAnnouncement } = require('./announcements.cjs');
const { ROOM_GIFT_LINES } = require('./room-gift.cjs');
const { QUIZ_LINES } = require('./quiz.cjs');
const { REGULAR_LINES } = require('./regulars.cjs');
const { GREETING_REPLIES, LIKE_THANKS } = require('./thanks.cjs');

/**
 * Giọng của những câu cố định, tạo sẵn lúc máy rảnh. Máy tạo giọng chậm hơn tốc độ đọc và làm từng
 * câu một, nên câu nào đợi tới lúc cần mới tạo thì thường không kịp.
 */
const TURNS = 6; // chữ và thơ của một lời với cả phòng lặp lại sau bấy nhiêu lượt

/** Mọi câu cố định, câu cần sớm đứng trước. Câu có tên người xem không nằm ở đây. */
function stockLines() {
  const room = Object.keys(ANNOUNCEMENTS).flatMap((kind) => Array.from({ length: TURNS }, (_, turn) => {
    const { text, giftText } = composeAnnouncement(kind, [], turn);
    return [text, giftText];
  }).flat());
  const opening = composeAnnouncement('opening').text;
  return [...new Set([opening, ...ROOM_GIFT_LINES, ...LIKE_THANKS, ...GREETING_REPLIES, ...REGULAR_LINES, ...room, ...QUIZ_LINES])];
}

/**
 * Tạo từng câu một, chỉ khi máy rảnh. Đổi giọng hay nhịp đọc thì làm lại từ đầu.
 * @param {object} deps
 * @param {() => boolean} deps.isIdle máy đang rảnh, làm thêm một câu cũng không ai phải chờ
 * @param {() => string} deps.voiceKey giọng và nhịp đang dùng
 * @param {(text: string, voice?: string, pace?: number) => Promise<{ok: boolean}>} deps.prepare
 * @param {(string|{text: string, voice?: string, pace?: number})[]|(() => string[])} [deps.lines] chuỗi trơn là giọng ông đồ; hàm thì hỏi lại mỗi khi voiceKey đổi
 */
function createStockVoices({ isIdle, voiceKey, prepare, lines = stockLines() }) {
  let key = null;
  let waiting = [];
  let busy = false;
  return {
    get left() { return waiting.length; },
    async tick() {
      if (busy || !isIdle()) return;
      if (voiceKey() !== key) {
        key = voiceKey();
        waiting = (typeof lines === 'function' ? lines() : lines).map((line) => ({ ...(typeof line === 'string' ? { text: line } : line), tries: 0 }));
      }
      const line = waiting.shift();
      if (!line) return;
      busy = true;
      const started = key;
      const { ok } = await prepare(line.text, line.voice, line.pace).catch(() => ({ ok: false }));
      busy = false;
      if (!ok && started === key && ++line.tries < 3) waiting.push(line);
    }
  };
}

module.exports = { stockLines, createStockVoices };
