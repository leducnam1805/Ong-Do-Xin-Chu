'use strict';

const { stripMarks, normalizeWords, createMatcher } = require('./comment-text.cjs');
const { CODE_WORKS, BY_LANG, detectLanguage, readCode } = require('./code-words.cjs');
const KEYWORDS = require('./audience-keywords.cjs');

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

  // Chữ dành cho từng đối tượng, hoặc khi người xem gọi đích danh. listed: không bốc chung trong nhóm.
  { id: 'minh', group: 'exam', han: '明', name: 'Minh', blessings: [
    'Minh là sáng, như mặt trời gặp mặt trăng. Chúc con nhìn việc cho tỏ.',
    'Chúc con lòng sáng, trí sáng, gặp chỗ rối cũng tìm ra lối.',
    'Đèn có dầu thì sáng, người có học thì minh. Chúc con vui đường học.'] },
  { id: 'can', group: 'work', han: '勤', name: 'Cần', blessings: [
    'Cần là siêng năng. Chúc con gieo buổi sớm, gặt buổi chiều.',
    'Năng nhặt chặt bị. Chúc con chăm tay hay làm, nhà thêm đủ đầy.',
    'Cần cù bù thông minh. Chúc con bền sức, việc nào cũng tới.'] },
  { id: 'tam', group: 'self', listed: true, han: '心', name: 'Tâm', blessings: [
    'Tâm là gốc của mọi việc. Chúc con giữ lòng trong, làm việc bền.',
    'Tâm yên thì trăm việc sáng. Chúc con đêm ngủ ngon, ngày làm vui.',
    'Chữ tâm kia mới bằng ba chữ tài. Chúc con lòng thơm, nghề vững.'] },
  { id: 'duc', group: 'self', listed: true, han: '德', name: 'Đức', blessings: [
    'Có đức mặc sức mà ăn. Chúc con ăn ở hiền hòa, người người quý mến.',
    'Đức như nước ngầm nuôi cây. Chúc con sống dày, nhà con bền.',
    'Chúc con lấy đức mà dẫn người, việc chung nhờ đó mà êm.'] },
  { id: 'nhan-ai', group: 'self', listed: true, han: '仁', name: 'Nhân', blessings: [
    'Nhân là thương người. Chúc con cho đi điều lành, nhận lại điều lành.',
    'Thương người như thể thương thân. Chúc con lòng ấm, tay vững.',
    'Chúc con giữ được lòng nhân, đi đâu cũng có người thương lại.'] },
  { id: 'thien', group: 'self', listed: true, han: '善', name: 'Thiện', blessings: [
    'Thiện là điều lành. Chúc con mỗi ngày làm được một việc tốt nhỏ.',
    'Ở hiền gặp lành. Chúc con lòng nhẹ, giấc ngủ yên.',
    'Việc thiện dù nhỏ cũng đừng bỏ qua. Chúc con vui khi giúp người.'] },
  { id: 'chinh', group: 'self', listed: true, han: '正', name: 'Chính', blessings: [
    'Chính là ngay thẳng. Chúc con đứng thẳng, bước đường nào cũng vững.',
    'Cây ngay không sợ chết đứng. Chúc con giữ lòng công tâm.',
    'Chúc con nói lời ngay, làm việc thẳng, đêm về ngủ yên.'] },
  { id: 'liem', group: 'work', listed: true, han: '廉', name: 'Liêm', blessings: [
    'Liêm là trong sạch. Chúc con giữ tay sạch, lòng nhẹ, người tin.',
    'Đói cho sạch, rách cho thơm. Chúc con giữ được nếp nhà.',
    'Chúc con làm việc công minh, ngẩng đầu mà bước.'] },
  { id: 'trung', group: 'work', listed: true, han: '忠', name: 'Trung', blessings: [
    'Trung là một lòng một dạ. Chúc con vững bước, nhà yên lòng.',
    'Chúc con giữ trọn lời thề, đi đủ về đủ.',
    'Trước sau như một, ấy là trung. Chúc con chân cứng đá mềm.'] },
  { id: 'dung', group: 'work', listed: true, han: '勇', name: 'Dũng', blessings: [
    'Dũng là biết sợ mà vẫn bước. Chúc con gan bền, đi về bình an.',
    'Chúc con lòng vững như núi, tay nhanh như gió, về nhà đủ mặt.',
    'Dũng đi cùng trí mới bền. Chúc con ra sân bình tĩnh, hết mình.'] },
  { id: 'my', group: 'work', listed: true, han: '美', name: 'Mỹ', blessings: [
    'Mỹ là đẹp. Chúc con khéo tay, khéo mắt, làm ra điều đẹp cho đời.',
    'Đẹp từ nết đẹp ra. Chúc con nghề tinh, lòng thơm.',
    'Chúc con mắt nhìn ra cái đẹp, tay làm nên cái đẹp.'] },
  { id: 'hy', group: 'self', listed: true, han: '囍', name: 'Hỷ', blessings: [
    'Song hỷ là vui nhân đôi. Chúc hai con thương nhau bền lâu.',
    'Hai chữ hỷ đứng sóng đôi. Chúc nhà mới của con đầy tiếng cười.',
    'Chúc hai con trăm năm một lòng, có chuyện gì cũng nói cùng nhau.'] },
  { id: 'to', group: 'peace', listed: true, han: '祖', name: 'Tổ', blessings: [
    'Tổ là cội nguồn. Chúc con đi xa mấy cũng có chốn để về.',
    'Cây có cội, nước có nguồn. Chúc nhà con nhớ nhau, sum vầy.',
    'Chúc con giữ được tiếng nhà, nếp nhà, dù ở phương trời nào.'] },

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
  health: 'Sức khỏe, cha mẹ', self: 'Tình duyên, tu thân', code: 'Chữ lập trình'
});

// Lời xin không có chữ "chữ", hoặc bằng tiếng Anh.
const ASKING = ['xin chữ', 'cho chữ', 'viết chữ', 'tặng chữ', 'xin bức', 'cho em bức', 'cho con bức', 'cho tôi bức',
  'xin số đánh đề', 'xin số đề', 'xin con số', 'xin số may mắn', 'have a calligraphy', 'calligraphy please', 'calligraphy for me'];
// Nghề và hoàn cảnh chỉ được tính khi có lời xin hoặc lời mong; "muốn hỏi bác sĩ" không chiếm lượt.
const HOPING = ['mong', 'cầu', 'chúc', 'nguyện', 'ước', 'hy vọng', 'hi vọng'];

const BY_NAME = new Map(WORKS.map((work) => [work.name, work]));
const AUDIENCES = require('./audiences.json').map((row) => ({
  ...row,
  works: row.words.map((name) => BY_NAME.get(name)),
  lang: row.code ? detectLanguage(row.sample) : null,
  lines: KEYWORDS[row.name]?.lines
}));
const FAVORITE_CODE = new Map(AUDIENCES.filter((row) => row.lang).map((row) =>
  [row.lang, row.code.map((text) => BY_LANG.get(row.lang).find((work) => work.text === text))]));
const CUES = ['when', 'whom', 'who'].map((kind) => [kind, AUDIENCES
  .flatMap((audience) => (KEYWORDS[audience.name]?.[kind] || []).map((phrase) => ({ audience, phrase: normalizeWords(phrase) })))
  .sort((a, b) => b.phrase.length - a.phrase.length)]);

/** Đối tượng của người xin: hoàn cảnh, rồi người được xin hộ, rồi nghề; cùng loại thì cụm dài nhất thắng. */
function findAudience(match) {
  for (const [kind, cues] of CUES) {
    const cue = cues.find(({ phrase }) => match.has(phrase));
    if (cue) return { kind, audience: cue.audience };
  }
  return null;
}

const DISTRESS = 'Người có lời lẽ tuyệt vọng';
/** Lời tuyệt vọng: người trực live cần được báo ngay, không chỉ tặng chữ. */
function isInDistress(comment) {
  const joking = /(?:cười|đẹp|vui|đói|ngon|cuoi|dep|doi) (?:muốn chết|muon chet)/g;
  const match = createMatcher(normalizeWords(comment).replace(joking, ' '));
  return KEYWORDS[DISTRESS].when.some((phrase) => match.has(phrase));
}

const SIGNALS = ['xin', 'cầu', 'mong', 'ước', 'nguyện', 'chúc', 'muốn', 'hy vọng', 'hi vọng'];
// Có chữ "xin" nhưng không phải xin chữ.
const NOT_ASKING = ['xin số điện thoại', 'xin số zalo', 'xin sđt', 'xin chào', 'xin lỗi', 'xin phép', 'xin cảm ơn', 'xin info', 'xin link', 'xin tên', 'xin nhạc'];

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
 * kind: named (gọi đích danh), code (xin chữ lập trình), wish (nói điều mong hoặc cho biết
 * mình là ai), ask (chỉ nói "xin chữ").
 * @param {string} comment
 * @param {string} [raw] bình luận còn nguyên ký hiệu, để đọc được "=>" hay "C++"
 */
function readWish(comment, raw = comment) {
  let text = normalizeWords(comment);
  if (!text) return null;
  for (const phrase of NOT_ASKING) {
    for (const form of [phrase, stripMarks(phrase)]) {
      text = ` ${text} `.replaceAll(` ${form} `, ' ').trim();
    }
  }
  const match = createMatcher(text);

  const asksForWork = ASKING.some((phrase) => match.has(phrase)) ||
    /(?:^| )xin(?: \S+){1,4} chữ(?: |$)/.test(match.words) ||
    (match.plain && /(?:^| )xin(?: \S+){1,4} chu(?: |$)/.test(match.words));
  const person = findAudience(match);
  const forAudience = (works, group = works[0].group) => (
    { kind: 'wish', group, work: null, audience: person.audience, works });

  if (isInDistress(text)) {
    if (!asksForWork) return null;
    const audience = AUDIENCES.find((row) => row.name === DISTRESS);
    return { kind: 'wish', group: 'peace', work: null, audience, works: audience.works, distress: true };
  }

  const code = readCode(raw, match);
  const asksForCode = code?.work &&
    /(?:^| )(?:xin|cho|viết|viet|tặng|tang)(?: \S+){0,4}? (?:chữ|chu|từ khóa|tu khoa)(?: |$)/.test(match.words);
  const named = findNamedWork(match);
  if (named && !(asksForCode && code.stated)) {
    return { kind: 'named', group: named.group, work: named, ...(person?.kind === 'when' && { audience: person.audience }) };
  }

  if (asksForCode) return { kind: 'named', group: 'code', work: code.work };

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
  const hoping = asksForWork || HOPING.some((word) => match.has(word, { singlePlain: true }));
  if (person?.kind === 'when' && (hoping || strong)) return forAudience(person.audience.works);
  if (strong) {
    // Điều mong nói rõ thì được giữ; đối tượng chỉ giúp chọn chữ hợp hơn trong nhóm đó.
    const fitting = person?.audience.works.filter((work) => work.group === strong.group) || [];
    return fitting.length ? forAudience(fitting, strong.group) : { kind: 'wish', group: strong.group, work: null };
  }
  if (code && !code.work && hoping) {
    return {
      kind: 'code', group: 'code', work: null,
      works: code.works.length ? code.works : FAVORITE_CODE.get(code.lang),
      rest: code.works.length ? [] : code.all // đã xin riêng "hàm" thì không cho sang loại khác
    };
  }
  if (person && hoping) return forAudience(person.audience.works);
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
  // Chữ lập trình viết trên mọi khổ giấy, không có bản hai hay bốn chữ.
  if (wish?.work && (wish.work.kind === 'code' || wish.work.size === size)) return wish.work;
  const received = new Set(given);
  const choose = (works) => works[Math.floor(random() * works.length)];
  const unseen = (works) => works.filter((work) => !received.has(work.id));
  if (wish?.kind === 'code') {
    const pool = [wish.works, wish.rest].map(unseen).find((works) => works.length);
    return choose(pool || wish.works);
  }
  const suited = (wish?.works || []).filter((work) => work.size === size);
  if (suited.length) {
    const pool = unseen(suited).length ? unseen(suited) : suited;
    // Chữ hợp nhất đứng đầu danh sách nên có thêm một phần khi bốc.
    return choose(pool[0] === wish.works[0] ? [pool[0], ...pool] : pool);
  }
  const group = wish?.group;
  if (!group) return BY_ID.get(size === 4 ? DEFAULT_GRAND : size === 2 ? DEFAULT_PAIR : DEFAULT_SINGLE);
  const candidates = WORKS.filter((work) => work.size === size && work.group === group && !work.listed);
  if (!candidates.length) return BY_ID.get(size === 4 ? DEFAULT_GRAND : DEFAULT_PAIR);
  const fresh = unseen(candidates);
  return choose(fresh.length ? fresh : candidates);
}

/** Lời riêng của đối tượng thay cho lời chung của chữ, để không chúc vui người đang có tang. */
function pickBlessing(work, wish = null, random = Math.random) {
  const lines = wish?.audience?.lines;
  const pool = lines?.[work.name] || lines?.['*'] || work.blessings;
  return pool[Math.floor(random() * pool.length)];
}

/** Câu đầy đủ để đọc, và câu ngắn cho lượt nhanh khi đông người. */
function composeSpeech(name, work, blessing) {
  const spokenName = String(name || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'bạn';
  const word = work.size === 4 ? 'bốn chữ' : 'chữ';
  // Giọng đọc tiếng Việt cần phiên âm: "const" đọc là "con-xờ".
  const called = work.say || work.name;
  const line = work.say && blessing.startsWith(`${work.name} `) ? called + blessing.slice(work.name.length) : blessing;
  return {
    full: `Lão đồ tặng ${spokenName} ${word} ${called}. ${line}`,
    short: `Lão đồ tặng ${spokenName} ${word} ${called}.`
  };
}

const publicWork = ({ id, group, size, han, name, kind, lang, type, example }) => (
  { id, group, size, han, name, ...(kind === 'code' && { kind, lang, type, example }) });

module.exports = {
  WORKS, CODE_WORKS, AUDIENCES, GROUPS, GROUP_LABELS, BY_ID,
  readWish, isInDistress, paperTier, pickWork, pickBlessing, composeSpeech, publicWork
};
