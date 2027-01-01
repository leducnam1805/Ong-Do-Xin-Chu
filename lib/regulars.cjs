'use strict';

const { moderate } = require('./moderation.cjs');

/**
 * Lời ông đồ nói với khách quen: người đã được cho chữ ở một buổi live trước.
 * Câu đọc thành tiếng không có tên, để tạo giọng sẵn được; tên khách nằm trên thẻ.
 */

// Lúc khách vừa vào phòng.
const DOOR_LINES = [
  'Con lại tới thăm lão à, lão mừng lắm. Muốn chữ gì cứ gõ ra, lão viết cho.',
  'Khách quen lại ghé rồi. Lão mài mực sẵn đây, con muốn xin chữ gì nào?'
];
// Lúc tới lượt viết chữ cho khách.
const TURN_LINES = [
  'Con lại tới xin chữ à, lão mừng lắm.',
  'Khách quen của lão đây rồi, quý hóa quá.'
];
const TURN_THANKS = 'Lão cảm ơn con. Gặp lại con, lão mừng lắm.'; // khách quen chúc ông đồ

const REGULAR_LINES = [...TURN_LINES, TURN_THANKS, ...DOOR_LINES];

const readable = (name) => name.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Chỉ dùng lúc vắng. name rỗng khi tên không nên đọc lên. */
const composeDoorName = (name) => (name ? `${readable(name)} lại tới thăm lão à, lão mừng lắm.` : '');

/** Chữ trên thẻ. Chữ cũ dài quá, hoặc nay đã bị cấm, thì không nhắc. */
function composeDoorCard(work) {
  const known = work && work.length <= 24 && !moderate(work);
  return `Con lại tới thăm lão à!${known ? ` Lần trước lão tặng con chữ ${work}.` : ' Muốn xin chữ gì, con cứ gõ ra.'}`;
}

module.exports = { DOOR_LINES, TURN_LINES, TURN_THANKS, REGULAR_LINES, composeDoorName, composeDoorCard };
