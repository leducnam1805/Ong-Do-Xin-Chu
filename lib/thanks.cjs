'use strict';

/** Lời ông đồ cảm ơn người tặng quà và người thả tim. */

// Tên quà TikTok thường là tiếng Anh, giọng tiếng Việt đọc không ra. Quà lạ thì gọi chung là "món quà".
const GIFTS = {
  rose: 'bông hồng', 'finger heart': 'trái tim nhỏ', heart: 'trái tim', 'heart me': 'trái tim', 'team heart': 'trái tim', perfume: 'lọ nước hoa',
  doughnut: 'chiếc bánh vòng', donut: 'chiếc bánh vòng', 'ice cream cone': 'cây kem', cap: 'chiếc mũ', 'hand hearts': 'đôi tay trái tim',
  'paper crane': 'con hạc giấy', 'little crown': 'chiếc vương miện nhỏ', crown: 'chiếc vương miện', sunglasses: 'chiếc kính râm',
  confetti: 'chùm pháo giấy', coffee: 'tách cà phê', 'money gun': 'khẩu súng tiền', swan: 'con thiên nga', galaxy: 'dải ngân hà',
  fireworks: 'màn pháo hoa', lion: 'con sư tử', whale: 'con cá voi', train: 'đoàn tàu'
};
const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

/** "5x Rose" thành "5 bông hồng". */
function giftLabel(giftName) {
  const [, count, raw] = String(giftName || '').normalize('NFC').trim().match(/^(?:(\d+)x )?(.*)$/s);
  const name = raw.trim();
  const known = GIFTS[name.toLowerCase()] || (VIETNAMESE.test(name) ? name.toLowerCase().slice(0, 30) : 'món quà');
  return Number(count) > 1 ? `${count} ${known}` : known;
}

const spoken = (name) => String(name || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'bạn';

// Đáp lời người xem chúc ông đồ. Câu ngắn và cố định để máy tạo giọng một lần rồi dùng lại.
const GREETING_REPLIES = ['Lão cảm ơn con.', 'Lão cảm ơn con, nghe mà ấm lòng.', 'Quý hóa quá, lão cảm ơn con.'];
const replyToGreeting = (random = Math.random) => GREETING_REPLIES[Math.floor(random() * GREETING_REPLIES.length)];

/** Quà càng lớn, lời cảm ơn càng trọng. */
function composeGiftThanks(name, giftName, tier) {
  const gift = giftLabel(giftName);
  const who = spoken(name);
  if (tier >= 4) return `Nổ hũ lộc rồi! Lão xin vái tạ ${who} đã tặng ${gift}. Chúc ${who} quanh năm lộc đầy nhà.`;
  if (tier === 3) return `Quý hóa quá, lão cảm ơn ${who} đã tặng ${gift}. Lão rắc vàng lên giấy cho đẹp.`;
  if (tier === 2) return `Lão cảm ơn ${who} đã tặng ${gift}. Lão chọn tờ giấy viền vàng.`;
  return `Lão cảm ơn ${who} đã tặng ${gift}.`;
}

/** @param {Map<string, number>} likes tên người thả tim -> số tim, từ lần cảm ơn trước */
function composeLikeThanks(likes) {
  const names = [...likes].sort((a, b) => b[1] - a[1]).map(([name]) => spoken(name));
  const total = [...likes.values()].reduce((sum, count) => sum + count, 0);
  const who = names.length <= 2 ? names.join(' và ') : `${names.slice(0, 2).join(', ')} và ${names.length - 2} người nữa`;
  return `Lão cảm ơn ${who} đã thả ${total} tim, mực thêm đậm rồi.`;
}

// Câu đọc thành tiếng không có tên để tạo giọng sẵn được; tên người thả tim hiện bằng chữ.
const LIKE_THANKS = [
  'Lão cảm ơn cả nhà thả tim, mực thêm đậm rồi.',
  'Tim của cả nhà làm mực thơm hơn. Lão cảm ơn.',
  'Cả nhà thả tim, lão ấm lòng lắm. Lão cảm ơn.',
  'Nghiên thêm mực rồi, lão cảm ơn cả nhà.'
];

module.exports = { GREETING_REPLIES, LIKE_THANKS, giftLabel, replyToGreeting, composeGiftThanks, composeLikeThanks };
