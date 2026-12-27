'use strict';

/**
 * Kho chữ của ông đồ: hiểu điều người xem mong, chọn chữ và soạn lời tặng.
 * Module này không đụng tới mạng, trạng thái hay giao diện nên kiểm thử được riêng.
 */

// Mỗi lời phải đủ ngắn để cả câu đọc (kèm tên dài nhất) dưới 160 ký tự, vì
// tts_worker.py cắt bỏ phần dài hơn. tests/calligraphy.test.js kiểm tra điều này.
const WORKS = [
  // Thi cử, đỗ đạt
  { id: 'dat', group: 'exam', han: '達', name: 'Đạt', blessings: [
    'Đạt là tới nơi mình hằng mong. Chúc con bền chí đèn sách, vững tay bút.',
    'Đường học lắm chông gai, bền bước thì tới. Chúc con thi cử hanh thông.',
    'Chúc con học đâu nhớ đó, vào phòng thi lòng nhẹ, tay vững.'] },
  { id: 'hoc', group: 'exam', han: '學', name: 'Học', blessings: [
    'Học như chèo thuyền ngược nước, không tiến ắt lùi. Chúc con chuyên cần.',
    'Ngọc không mài không sáng. Chúc con vui với sách đèn mỗi ngày.',
    'Chúc con ham học, ham hỏi, gặp được thầy hiền bạn tốt.'] },
  { id: 'tri', group: 'exam', han: '智', name: 'Trí', blessings: [
    'Trí là hiểu mình, hiểu người. Chúc con đầu óc sáng suốt.',
    'Chúc con nghĩ thấu đáo, làm bài điềm tĩnh, chọn đường không vội.',
    'Trí sáng nhờ học, trí bền nhờ hành. Chúc con học đi đôi với làm.'] },
  { id: 'chi', group: 'exam', han: '志', name: 'Chí', blessings: [
    'Có chí thì nên. Chúc con giữ lòng bền, việc khó cũng qua.',
    'Nước chảy đá mòn, chí bền việc thành. Chúc con đừng nản lòng.',
    'Chúc con đặt chí cho cao, bước chân cho chắc.'] },
  { id: 'thanh', group: 'exam', han: '成', name: 'Thành', blessings: [
    'Thành là trọn vẹn trước sau. Chúc con gieo công nào gặt quả nấy.',
    'Chúc con việc học đến nơi, việc làm đến chốn.',
    'Có công mài sắt, có ngày nên kim. Chúc con năm nay thành việc.'] },

  // Bình an, gia đạo
  { id: 'an', group: 'peace', han: '安', name: 'An', blessings: [
    'An là nhà yên cửa ấm. Chúc gia đình con đi về bình an.',
    'Lòng an thì đời an. Chúc con ngủ ngon giấc, sớm mai thảnh thơi.',
    'Chúc cả nhà con năm mới mưa thuận gió hòa, trong ấm ngoài êm.'] },
  { id: 'phuc', group: 'peace', han: '福', name: 'Phúc', blessings: [
    'Phúc do mình vun mà có. Chúc nhà con sum vầy, ấm áp.',
    'Ở hiền thì gặp lành. Chúc con phúc đầy như nước, bền như núi.',
    'Chúc nhà con trên thuận dưới hòa, tiếng cười đầy sân.'] },
  { id: 'hoa', group: 'peace', han: '和', name: 'Hòa', blessings: [
    'Dĩ hòa vi quý. Chúc nhà con nói với nhau lời êm, giữ nhau lâu bền.',
    'Hòa là đất lành cho mọi việc. Chúc con gặp người dễ mến.',
    'Chúc con một năm gió hòa mưa thuận, lòng người cũng thuận.'] },
  { id: 'thuan', group: 'peace', han: '順', name: 'Thuận', blessings: [
    'Thuận buồm xuôi gió. Chúc con việc nhà việc nước đều trôi chảy.',
    'Chúc con năm mới đi đâu cũng thuận đường, gặp ai cũng thuận lòng.',
    'Thuận vợ thuận chồng, tát biển Đông cũng cạn. Chúc nhà con đồng lòng.'] },

  // Công việc, làm ăn
  { id: 'loc', group: 'work', han: '祿', name: 'Lộc', blessings: [
    'Lộc là hoa trái của công sức. Chúc con chăm tay hay làm, nhà đủ đầy.',
    'Lộc đến từ tay siêng năng. Chúc con làm ăn thuận hòa.',
    'Chúc con năm mới cây ra lộc biếc, việc ra quả ngọt.'] },
  { id: 'tin', group: 'work', han: '信', name: 'Tín', blessings: [
    'Buôn bán lấy chữ Tín làm gốc. Chúc con giữ được lòng khách.',
    'Một lần bất tín, vạn lần bất tin. Chúc con giữ lời, người thương.',
    'Chúc con nói một là một, bạn hàng tin cậy, việc làm bền lâu.'] },
  { id: 'tai', group: 'work', han: '才', name: 'Tài', blessings: [
    'Tài là nghề giỏi trong tay. Chúc con càng làm càng tinh.',
    'Có tài mà khiêm thì ai cũng quý. Chúc con gặp nơi trọng dụng.',
    'Chúc con đem tài mình giúp được nhiều người, việc thêm rộng mở.'] },

  // Sức khỏe, cha mẹ
  { id: 'tho', group: 'health', han: '壽', name: 'Thọ', blessings: [
    'Chúc ông bà cha mẹ con mạnh khỏe, sống lâu, vui vầy con cháu.',
    'Thọ như tùng bách bốn mùa xanh. Chúc người nhà con khỏe mạnh.',
    'Chúc người con thương ăn ngon, ngủ yên, đi lại nhẹ nhàng.'] },
  { id: 'hieu', group: 'health', han: '孝', name: 'Hiếu', blessings: [
    'Công cha như núi Thái Sơn. Lão mừng vì con biết nghĩ tới mẹ cha.',
    'Hiếu là siêng về thăm nhà. Chúc cha mẹ con luôn vui khỏe.',
    'Chúc con giữ tròn chữ Hiếu, nhà luôn có tiếng cười cha mẹ.'] },

  // Tình duyên, tu thân
  { id: 'duyen', group: 'self', han: '緣', name: 'Duyên', blessings: [
    'Duyên đến thì quý, duyên ở thì giữ. Chúc con gặp người hiểu mình.',
    'Chúc con gặp được người thương, nói chuyện mãi không hết lời.',
    'Hữu duyên thiên lý năng tương ngộ. Chúc con mở lòng đón người tốt.'] },
  { id: 'nhan', group: 'self', han: '忍', name: 'Nhẫn', blessings: [
    'Một điều nhịn, chín điều lành. Chúc con lòng rộng như sông.',
    'Nhẫn là lưỡi dao trên trái tim. Chúc con giữ được lòng mình.',
    'Chúc con gặp chuyện khó vẫn bình tâm, qua rồi nhìn lại mỉm cười.'] },

  // Bức hai chữ, dành cho quà từ 20 xu
  { id: 'dang-khoa', size: 2, group: 'exam', han: '登科', name: 'Đăng Khoa', blessings: [
    'Đăng Khoa là ghi tên bảng vàng. Chúc con đèn sách bền lòng.',
    'Chúc con vào phòng thi bình tĩnh, viết ra được hết điều đã học.',
    'Xưa sĩ tử xin chữ này trước ngày ứng thí. Chúc con vững bước.'] },
  { id: 'an-khang', size: 2, group: 'peace', han: '安康', name: 'An Khang', blessings: [
    'An Khang là yên ổn và khỏe mạnh. Chúc cả nhà con đủ cả hai.',
    'Chúc nhà con bốn mùa yên vui, già trẻ đều khỏe.',
    'Có sức khỏe, có bình an là có tất cả. Chúc nhà con vui Tết.'] },

  // Bức đại tự bốn chữ, dành cho quà từ 100 xu
  { id: 'kim-bang', size: 4, group: 'exam', han: '金榜題名', name: 'Kim Bảng Đề Danh', blessings: [
    'Bảng vàng đề tên. Chúc con mười năm đèn sách, một ngày nở hoa.',
    'Chúc con công học không phụ người, tên đề bảng vàng.',
    'Lão gửi cả lòng vào bốn chữ này. Chúc con thi cử hanh thông.'] },
  { id: 'phong-dieu', size: 4, group: 'peace', han: '風調雨順', name: 'Phong Điều Vũ Thuận', blessings: [
    'Là mưa thuận gió hòa. Chúc nhà nhà no ấm, người người bình an.',
    'Chúc cả năm trời yên biển lặng, đồng xanh lúa tốt.',
    'Chúc nhà con trên thuận dưới hòa, bốn mùa an vui.'] },
  { id: 'tam-duong', size: 4, group: 'work', han: '三陽開泰', name: 'Tam Dương Khai Thái', blessings: [
    'Ba khí dương mở lối, xuân về hanh thông. Chúc con làm ăn thuận hòa.',
    'Chúc con năm Mùi mở hàng vui vẻ, việc nào cũng có người giúp.',
    'Đông qua xuân tới, việc khó cũng qua. Chúc con khởi sự hanh thông.'] }
].map((work) => ({ size: 1, ...work }));

const BY_ID = new Map(WORKS.map((work) => [work.id, work]));
const DEFAULT_PAIR = 'an-khang';
const DEFAULT_GRAND = 'phong-dieu';
const DEFAULT_SINGLE = 'phuc';

// Người xem gọi đích danh một chữ. Cụm dài đứng trước để "tài lộc" không bị hiểu là "tài".
const NAMED = [
  ['kim bảng đề danh', 'kim-bang'], ['phong điều vũ thuận', 'phong-dieu'],
  ['mưa thuận gió hòa', 'phong-dieu'], ['tam dương khai thái', 'tam-duong'],
  ['đăng khoa', 'dang-khoa'], ['an khang', 'an-khang'],
  ['tài lộc', 'loc'], ['phát tài', 'loc'], ['phát lộc', 'loc'], ['bình an', 'an'],
  ['hạnh phúc', 'phuc'], ['đỗ đạt', 'dat'], ['trường thọ', 'tho'], ['thành công', 'thanh'],
  ['đỗ', 'dat'], ['đậu', 'dat'], ['phát', 'loc'], ['vượng', 'loc'], ['thịnh', 'loc'],
  ...WORKS.filter((work) => work.size === 1).map((work) => [work.name.toLowerCase(), work.id])
];

// strong: đủ rõ để tính là điều mong. weak: chỉ tính khi câu có lời xin, cầu, mong, chúc...
const WISHES = {
  exam: {
    strong: ['thi đỗ', 'thi đậu', 'đỗ đạt', 'đỗ đại học', 'đậu đại học', 'vào đại học', 'thi đại học',
      'thi cử', 'thi tốt', 'học giỏi', 'vào lớp 10', 'vào 10', 'thi vào 10', 'điểm cao', 'thi tốt nghiệp',
      'qua môn', 'đỗ quan', 'công danh', 'bảng vàng', 'đỗ trường', 'đậu trường', 'đỗ nguyện vọng', 'học hành'],
    weak: ['thi', 'đỗ', 'đậu', 'học', 'đại học', 'kỳ thi', 'bằng lái', 'ielts', 'học sinh', 'sinh viên', 'học bổng']
  },
  work: {
    strong: ['tài lộc', 'phát tài', 'phát lộc', 'làm ăn', 'buôn bán', 'mua may bán đắt', 'thăng tiến',
      'thăng chức', 'có việc làm', 'xin việc', 'kinh doanh', 'đắt khách', 'đông khách', 'trả hết nợ',
      'nhiều tiền', 'giàu có', 'tăng lương'],
    weak: ['công việc', 'việc làm', 'tiền', 'giàu', 'khởi nghiệp', 'cửa hàng', 'sự nghiệp', 'lộc', 'tiền tài']
  },
  health: {
    strong: ['sức khỏe', 'khỏe mạnh', 'mạnh khỏe', 'sống lâu', 'hết bệnh', 'khỏi bệnh', 'mau khỏe',
      'chóng khỏe', 'trường thọ', 'khỏi ốm', 'hết ốm'],
    weak: ['bố mẹ', 'ba mẹ', 'cha mẹ', 'ông bà', 'mẹ', 'bố', 'khỏe', 'bệnh', 'ốm', 'bà nội', 'bà ngoại',
      'ông nội', 'ông ngoại']
  },
  self: {
    strong: ['tình duyên', 'người yêu', 'có người yêu', 'thoát ế', 'lấy chồng', 'lấy vợ', 'nhân duyên',
      'bớt nóng tính', 'kiên nhẫn', 'bình tĩnh'],
    weak: ['duyên', 'crush', 'vợ', 'chồng', 'tình yêu', 'nóng tính', 'nhẫn']
  },
  peace: {
    strong: ['bình an', 'bình yên', 'mưa thuận gió hòa', 'gia đạo', 'an lành', 'vạn sự như ý', 'may mắn',
      'hạnh phúc', 'an khang', 'an yên', 'cả nhà khỏe', 'thuận lợi'],
    weak: ['gia đình', 'cả nhà', 'nhà cửa', 'năm mới', 'con cái', 'hòa thuận', 'an toàn']
  }
};
const GROUPS = Object.freeze(Object.keys(WISHES));
const GROUP_LABELS = Object.freeze({
  exam: 'Thi cử, đỗ đạt', peace: 'Bình an, gia đạo', work: 'Công việc, làm ăn',
  health: 'Sức khỏe, cha mẹ', self: 'Tình duyên, tu thân'
});

const SIGNALS = ['xin', 'cầu', 'mong', 'ước', 'nguyện', 'chúc', 'muốn', 'hy vọng', 'hi vọng'];
// Có chữ "xin" nhưng không phải xin chữ.
const NOT_ASKING = ['xin chào', 'xin lỗi', 'xin phép', 'xin cảm ơn', 'xin info', 'xin link', 'xin tên', 'xin nhạc'];

const TONE_PLACEMENT = { 'oà': 'òa', 'oá': 'óa', 'oả': 'ỏa', 'oã': 'õa', 'oạ': 'ọa',
  'oè': 'òe', 'oé': 'óe', 'oẻ': 'ỏe', 'oẽ': 'õe', 'oẹ': 'ọe' };

function stripMarks(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

/** Đưa về chữ thường, một dấu cách, và một kiểu đặt dấu ("khoẻ" thành "khỏe"). */
function normalizeWords(raw) {
  return String(raw || '').normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((word) => word.replace(/o[àáảãạèéẻẽẹ]$/u, (pair) => TONE_PLACEMENT[pair] || pair))
    .join(' ');
}

/**
 * So nguyên từ, không so chuỗi con. Bình luận có dấu chỉ so với từ khóa có dấu, vì bỏ
 * dấu thì "thì" trùng "thi", "ăn" trùng "an". Bình luận gõ không dấu chỉ khớp cụm từ
 * hai chữ trở lên, trừ khi nơi gọi cho phép (sau "xin chu" thì một chữ là đủ rõ).
 */
function createMatcher(raw) {
  const words = normalizeWords(raw);
  const plain = stripMarks(words) === words;
  const haystack = ` ${words} `;
  return {
    words,
    plain,
    has(phrase, { singlePlain = false } = {}) {
      if (!plain) return haystack.includes(` ${phrase} `);
      if (!phrase.includes(' ') && !singlePlain && stripMarks(phrase) !== phrase) return false;
      return haystack.includes(` ${stripMarks(phrase)} `);
    }
  };
}

function findNamedWork(match) {
  const text = match.words;
  const asked = match.plain ? /(?:^| )(?:xin|cho)(?: \S+){0,4}? chu (.+)$/ : /(?:^| )chữ (.+)$/;
  const tail = text.match(asked)?.[1];
  if (!tail) return null;
  for (const [phrase, id] of NAMED) {
    const wanted = match.plain ? stripMarks(phrase) : phrase;
    if (tail === wanted || tail.startsWith(`${wanted} `)) return BY_ID.get(id);
  }
  return null;
}

/**
 * Đọc một bình luận. Trả về null nếu người xem không xin chữ và không nói điều mong.
 * kind: named (gọi đích danh), wish (nói điều mong), ask (chỉ nói "xin chữ").
 */
function readWish(comment) {
  let text = normalizeWords(comment);
  if (!text) return null;
  for (const phrase of NOT_ASKING) {
    for (const form of [phrase, stripMarks(phrase)]) {
      text = ` ${text} `.replaceAll(` ${form} `, ' ').trim();
    }
  }
  const match = createMatcher(text);

  const named = findNamedWork(match);
  if (named) return { kind: 'named', group: named.group, work: named };

  const asksForWork = match.has('xin chữ') || match.has('cho chữ') || match.has('viết chữ') ||
    match.has('tặng chữ') || /(?:^| )xin(?: \S+){1,4} chữ(?: |$)/.test(match.words) ||
    (match.plain && /(?:^| )xin(?: \S+){1,4} chu(?: |$)/.test(match.words));

  // Cụm khớp dài nhất thắng: "xin việc ở trường đại học" nghiêng về việc làm.
  const longest = (kind, options) => {
    let best = null;
    for (const group of GROUPS) {
      for (const phrase of WISHES[group][kind]) {
        if (match.has(phrase, options) && (!best || phrase.length > best.phrase.length)) best = { group, phrase };
      }
    }
    return best;
  };
  const strong = longest('strong');
  if (strong) return { kind: 'wish', group: strong.group, work: null };
  const hasSignal = asksForWork || SIGNALS.some((word) => match.has(word, { singlePlain: true }));
  const weak = hasSignal ? longest('weak') : null;
  if (weak) return { kind: 'wish', group: weak.group, work: null };
  if (asksForWork) return { kind: 'ask', group: 'peace', work: null };
  return null;
}

/** Khổ giấy theo tổng xu. 0 là lượt miễn phí. */
function paperTier(coins) {
  const value = Number(coins) || 0;
  if (value >= 100) return 4;
  if (value >= 20) return 3;
  if (value >= 5) return 2;
  return value >= 1 ? 1 : 0;
}

const sizeForTier = (tier) => (tier >= 4 ? 4 : tier === 3 ? 2 : 1);

/**
 * Chọn chữ cho một lượt.
 * @param {object|null} wish kết quả của readWish
 * @param {number} tier khổ giấy 0-4
 * @param {Iterable<string>} given các chữ người này đã nhận trong buổi
 */
function pickWork(wish, tier = 0, given = [], random = Math.random) {
  const size = sizeForTier(tier);
  if (wish?.work && wish.work.size === size) return wish.work;
  const received = new Set(given);
  const group = wish?.group;
  if (!group) return BY_ID.get(size === 4 ? DEFAULT_GRAND : size === 2 ? DEFAULT_PAIR : DEFAULT_SINGLE);
  const candidates = WORKS.filter((work) => work.size === size && work.group === group);
  if (!candidates.length) return BY_ID.get(size === 4 ? DEFAULT_GRAND : DEFAULT_PAIR);
  const fresh = candidates.filter((work) => !received.has(work.id));
  const pool = fresh.length ? fresh : candidates;
  return pool[Math.floor(random() * pool.length)];
}

function pickBlessing(work, random = Math.random) {
  return work.blessings[Math.floor(random() * work.blessings.length)];
}

/** Câu đầy đủ để đọc, và câu ngắn cho lượt nhanh khi đông người. */
function composeSpeech(name, work, blessing) {
  const spokenName = String(name || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'bạn';
  const word = work.size === 4 ? 'bốn chữ' : 'chữ';
  return {
    full: `Lão đồ tặng ${spokenName} ${word} ${work.name}. ${blessing}`,
    short: `Lão đồ tặng ${spokenName} ${word} ${work.name}.`
  };
}

const publicWork = ({ id, group, size, han, name }) => ({ id, group, size, han, name });

module.exports = {
  WORKS, GROUPS, GROUP_LABELS, BY_ID,
  readWish, paperTier, pickWork, pickBlessing, composeSpeech, publicWork
};
