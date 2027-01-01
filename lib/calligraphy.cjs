'use strict';

const { stripMarks, normalizeWords, createMatcher } = require('./comment-text.cjs');
const { CODE_WORKS, BY_LANG, detectLanguage, readCode, codeMeaning } = require('./code-words.cjs');
const { NAME_WORDS, COMPOUND_WORDS, GIVEN, NAME_PARTS, NOT_NAMES } = require('./name-words.cjs');
const { isSpeakable } = require('./read-aloud.cjs');
const { CHEERS, readExamTalk } = require('./exam-talk.cjs');
const KEYWORDS = require('./audience-keywords.cjs');

/**
 * Kho chữ của ông đồ: hiểu điều người xem mong, chọn chữ và soạn lời tặng.
 * Module này không đụng tới mạng, trạng thái hay giao diện nên kiểm thử được riêng.
 */

// Lời chỉ hợp một hoàn cảnh: chuyện đèn sách không nói với người thi bằng lái, "thuận vợ
// thuận chồng" không nói với người độc thân. Lời không ghi hoàn cảnh thì nói với ai cũng được.
const CONTEXT_OF = new Map();
const only = (context, line) => { CONTEXT_OF.set(line, context); return line; };

// Mỗi lời phải đủ ngắn để cả câu đọc (kèm tên dài nhất) không quá MAX_SPEECH ký tự, vì
// tts_worker.py cắt bỏ phần dài hơn. tests/calligraphy.test.js kiểm tra điều này.
const MAX_SPEECH = 160;
const WORKS = [
  // Thi cử, đỗ đạt
  { id: 'dat', group: 'exam', han: '達', name: 'Đạt', meaning: 'đỗ đạt, tới đích', blessings: [
    'Đạt là tới nơi mình hằng mong. Chúc con bền bước, vững tay.',
    only('study', 'Đường học lắm chông gai, bền bước thì tới. Chúc con thi cử hanh thông.'),
    only('study', 'Chúc con học đâu nhớ đó, vào phòng thi lòng nhẹ, tay vững.'),
    'Đường xa đi mãi cũng tới. Chúc con điều mong thành điều được.'] },
  { id: 'hoc', group: 'exam', han: '學', name: 'Học', meaning: 'học hành', blessings: [
    'Học như chèo thuyền ngược nước, không tiến ắt lùi. Chúc con chuyên cần.',
    'Ngọc không mài không sáng. Chúc con vui với sách đèn mỗi ngày.',
    'Chúc con ham học, ham hỏi, gặp được thầy hiền bạn tốt.'] },
  { id: 'tri', group: 'exam', han: '智', name: 'Trí', meaning: 'trí tuệ, sáng suốt', blessings: [
    'Trí là hiểu mình, hiểu người. Chúc con đầu óc sáng suốt.',
    only('study', 'Chúc con nghĩ thấu đáo, làm bài điềm tĩnh, chọn đường không vội.'),
    'Trí sáng nhờ học, trí bền nhờ hành. Chúc con học đi đôi với làm.'] },
  { id: 'chi', group: 'exam', han: '志', name: 'Chí', meaning: 'ý chí bền bỉ', blessings: [
    'Có chí thì nên. Chúc con giữ lòng bền, việc khó cũng qua.',
    'Nước chảy đá mòn, chí bền việc thành. Chúc con đừng nản lòng.',
    'Chúc con đặt chí cho cao, bước chân cho chắc.'] },
  { id: 'thanh', group: 'exam', han: '成', name: 'Thành', meaning: 'thành công, trọn vẹn', blessings: [
    'Thành là trọn vẹn trước sau. Chúc con gieo công nào gặt quả nấy.',
    'Chúc con việc học đến nơi, việc làm đến chốn.',
    'Có công mài sắt, có ngày nên kim. Chúc con năm nay thành việc.'] },

  // Bình an, gia đạo
  { id: 'an', group: 'peace', han: '安', name: 'An', meaning: 'bình yên', blessings: [
    'An là nhà yên cửa ấm. Chúc gia đình con đi về bình an.',
    'Lòng an thì đời an. Chúc con ngủ ngon giấc, sớm mai thảnh thơi.',
    'Chúc cả nhà con năm mới mưa thuận gió hòa, trong ấm ngoài êm.'] },
  { id: 'phuc', group: 'peace', han: '福', name: 'Phúc', meaning: 'điều lành, hạnh phúc', blessings: [
    'Phúc do mình vun mà có. Chúc nhà con sum vầy, ấm áp.',
    'Ở hiền thì gặp lành. Chúc con phúc đầy như nước, bền như núi.',
    'Chúc nhà con trên thuận dưới hòa, tiếng cười đầy sân.'] },
  { id: 'hoa', group: 'peace', han: '和', name: 'Hòa', meaning: 'hòa thuận, êm ấm', blessings: [
    'Dĩ hòa vi quý. Chúc nhà con nói với nhau lời êm, giữ nhau lâu bền.',
    'Hòa là đất lành cho mọi việc. Chúc con gặp người dễ mến.',
    'Chúc con một năm gió hòa mưa thuận, lòng người cũng thuận.'] },
  { id: 'thuan', group: 'peace', han: '順', name: 'Thuận', meaning: 'thuận hòa, suôn sẻ', blessings: [
    'Thuận buồm xuôi gió. Chúc con việc nhà việc nước đều trôi chảy.',
    'Chúc con năm mới đi đâu cũng thuận đường, gặp ai cũng thuận lòng.',
    only('couple', 'Thuận vợ thuận chồng, tát biển Đông cũng cạn. Chúc nhà con đồng lòng.'),
    'Nước chảy xuôi dòng, việc đi xuôi lối. Chúc con gặp khúc quanh cũng qua.'] },

  // Công việc, làm ăn
  { id: 'loc', group: 'work', han: '祿', name: 'Lộc', meaning: 'tài lộc, no đủ', blessings: [
    'Lộc là hoa trái của công sức. Chúc con chăm tay hay làm, nhà đủ đầy.',
    'Lộc đến từ tay siêng năng. Chúc con làm ăn thuận hòa.',
    'Chúc con năm mới cây ra lộc biếc, việc ra quả ngọt.'] },
  { id: 'tin', group: 'work', han: '信', name: 'Tín', meaning: 'giữ lời, đáng tin', blessings: [
    only('trade', 'Buôn bán lấy chữ Tín làm gốc. Chúc con giữ được lòng khách.'),
    'Một lần bất tín, vạn lần bất tin. Chúc con giữ lời, người thương.',
    only('trade', 'Chúc con nói một là một, bạn hàng tin cậy, việc làm bền lâu.')] },
  { id: 'tai', group: 'work', han: '才', name: 'Tài', meaning: 'tài năng, nghề giỏi', blessings: [
    'Tài là nghề giỏi trong tay. Chúc con càng làm càng tinh.',
    'Có tài mà khiêm thì ai cũng quý. Chúc con gặp nơi trọng dụng.',
    'Chúc con đem tài mình giúp được nhiều người, việc thêm rộng mở.'] },

  // Sức khỏe, cha mẹ
  { id: 'tho', group: 'health', han: '壽', name: 'Thọ', meaning: 'khỏe mạnh, sống lâu', blessings: [
    only('elders', 'Chúc ông bà cha mẹ con mạnh khỏe, sống lâu, vui vầy con cháu.'),
    only('elders', 'Thọ như tùng bách bốn mùa xanh. Chúc người nhà con khỏe mạnh.'),
    only('elders', 'Chúc người con thương ăn ngon, ngủ yên, đi lại nhẹ nhàng.'),
    'Thọ là sống khỏe, sống lâu. Chúc con ăn ngon, ngủ yên, chân tay dẻo dai.',
    'Có sức khỏe là có vốn quý. Chúc con nhớ giữ mình, mỗi ngày một khỏe.'] },
  { id: 'hieu', group: 'health', han: '孝', name: 'Hiếu', meaning: 'thảo với cha mẹ', blessings: [
    'Công cha như núi Thái Sơn. Lão mừng vì con biết nghĩ tới mẹ cha.',
    'Hiếu là siêng về thăm nhà. Chúc cha mẹ con luôn vui khỏe.',
    'Chúc con giữ tròn chữ Hiếu, nhà luôn có tiếng cười cha mẹ.'] },

  // Tình duyên, tu thân
  { id: 'duyen', group: 'self', han: '緣', name: 'Duyên', meaning: 'duyên lành gặp gỡ', blessings: [
    'Duyên đến thì quý, duyên ở thì giữ. Chúc con gặp người hiểu mình.',
    'Chúc con gặp được người thương, nói chuyện mãi không hết lời.',
    'Hữu duyên thiên lý năng tương ngộ. Chúc con mở lòng đón người tốt.'] },
  { id: 'nhan', group: 'self', han: '忍', name: 'Nhẫn', meaning: 'nhẫn nại, bình tĩnh', blessings: [
    'Một điều nhịn, chín điều lành. Chúc con lòng rộng như sông.',
    'Lưỡi dao đặt trên trái tim, ấy là nhẫn. Chúc con giữ được lòng mình.',
    'Chúc con gặp chuyện khó vẫn bình tâm, qua rồi nhìn lại mỉm cười.'] },

  // Chữ dành cho từng đối tượng, hoặc khi người xem gọi đích danh. listed: không bốc chung trong nhóm.
  { id: 'minh', group: 'exam', han: '明', name: 'Minh', meaning: 'sáng suốt', blessings: [
    'Minh là sáng, như mặt trời gặp mặt trăng. Chúc con nhìn việc cho tỏ.',
    'Chúc con lòng sáng, trí sáng, gặp chỗ rối cũng tìm ra lối.',
    only('study', 'Đèn có dầu thì sáng, người có học thì minh. Chúc con vui đường học.')] },
  { id: 'can', group: 'work', han: '勤', name: 'Cần', meaning: 'siêng năng', blessings: [
    'Cần là siêng năng. Chúc con gieo buổi sớm, gặt buổi chiều.',
    'Năng nhặt chặt bị. Chúc con chăm tay hay làm, nhà thêm đủ đầy.',
    'Cần cù bù thông minh. Chúc con bền sức, việc nào cũng tới.'] },
  { id: 'tam', group: 'self', listed: true, han: '心', name: 'Tâm', meaning: 'tấm lòng', blessings: [
    'Tâm là gốc của mọi việc. Chúc con giữ lòng trong, làm việc bền.',
    'Tâm yên thì trăm việc sáng. Chúc con đêm ngủ ngon, ngày làm vui.',
    'Chữ tâm kia mới bằng ba chữ tài. Chúc con lòng thơm, nghề vững.'] },
  { id: 'duc', group: 'self', listed: true, han: '德', name: 'Đức', meaning: 'đức độ, ăn ở tốt', blessings: [
    'Có đức mặc sức mà ăn. Chúc con ăn ở hiền hòa, người người quý mến.',
    'Đức như nước ngầm nuôi cây. Chúc con sống dày, nhà con bền.',
    'Chúc con lấy đức mà dẫn người, việc chung nhờ đó mà êm.'] },
  { id: 'nhan-ai', group: 'self', listed: true, han: '仁', name: 'Nhân', meaning: 'thương người', blessings: [
    'Nhân là thương người. Chúc con cho đi điều lành, nhận lại điều lành.',
    'Thương người như thể thương thân. Chúc con lòng ấm, tay vững.',
    'Chúc con giữ được lòng nhân, đi đâu cũng có người thương lại.'] },
  { id: 'thien', group: 'self', listed: true, han: '善', name: 'Thiện', meaning: 'điều lành', blessings: [
    'Thiện là điều lành. Chúc con mỗi ngày làm được một việc tốt nhỏ.',
    'Ở hiền gặp lành. Chúc con lòng nhẹ, giấc ngủ yên.',
    'Việc thiện dù nhỏ cũng đừng bỏ qua. Chúc con vui khi giúp người.'] },
  { id: 'chinh', group: 'self', listed: true, han: '正', name: 'Chính', meaning: 'ngay thẳng', blessings: [
    'Chính là ngay thẳng. Chúc con đứng thẳng, bước đường nào cũng vững.',
    'Cây ngay không sợ chết đứng. Chúc con giữ lòng công tâm.',
    'Chúc con nói lời ngay, làm việc thẳng, đêm về ngủ yên.'] },
  { id: 'liem', group: 'work', listed: true, han: '廉', name: 'Liêm', meaning: 'trong sạch', blessings: [
    'Liêm là trong sạch. Chúc con giữ tay sạch, lòng nhẹ, người tin.',
    'Đói cho sạch, rách cho thơm. Chúc con giữ được nếp nhà.',
    'Chúc con làm việc công minh, ngẩng đầu mà bước.'] },
  { id: 'trung', group: 'work', listed: true, han: '忠', name: 'Trung', meaning: 'trung thành', blessings: [
    'Trung là một lòng một dạ. Chúc con vững bước, nhà yên lòng.',
    'Chúc con giữ trọn lời thề, đi đủ về đủ.',
    'Trước sau như một, ấy là trung. Chúc con chân cứng đá mềm.'] },
  { id: 'dung', group: 'work', listed: true, han: '勇', name: 'Dũng', meaning: 'gan dạ, vững vàng', blessings: [
    'Dũng là biết sợ mà vẫn bước. Chúc con gan bền, đi về bình an.',
    'Chúc con lòng vững như núi, tay nhanh như gió, về nhà đủ mặt.',
    only('sport', 'Dũng đi cùng trí mới bền. Chúc con ra sân bình tĩnh, hết mình.')] },
  { id: 'my', group: 'work', listed: true, han: '美', name: 'Mỹ', meaning: 'cái đẹp', blessings: [
    'Mỹ là đẹp. Chúc con khéo tay, khéo mắt, làm ra điều đẹp cho đời.',
    'Đẹp từ nết đẹp ra. Chúc con nghề tinh, lòng thơm.',
    'Chúc con mắt nhìn ra cái đẹp, tay làm nên cái đẹp.'] },
  { id: 'hy', group: 'self', listed: true, han: '囍', name: 'Hỷ', meaning: 'niềm vui nhân đôi', blessings: [
    'Song hỷ là vui nhân đôi. Chúc hai con thương nhau bền lâu.',
    'Hai chữ hỷ đứng sóng đôi. Chúc nhà mới của con đầy tiếng cười.',
    'Chúc hai con trăm năm một lòng, có chuyện gì cũng nói cùng nhau.'] },
  { id: 'to', group: 'peace', listed: true, han: '祖', name: 'Tổ', meaning: 'tổ tiên, cội nguồn', blessings: [
    'Tổ là cội nguồn. Chúc con đi xa mấy cũng có chốn để về.',
    'Cây có cội, nước có nguồn. Chúc nhà con nhớ nhau, sum vầy.',
    'Chúc con giữ được tiếng nhà, nếp nhà, dù ở phương trời nào.'] },

  // Bức hai chữ, dành cho quà từ 20 xu
  { id: 'dang-khoa', size: 2, group: 'exam', han: '登科', name: 'Đăng Khoa', meaning: 'thi đỗ, ghi tên bảng vàng', blessings: [
    'Đăng Khoa là ghi tên bảng vàng. Chúc con đèn sách bền lòng.',
    'Chúc con vào phòng thi bình tĩnh, viết ra được hết điều đã học.',
    'Đăng Khoa là thi đậu thời khoa cử. Chúc con vững bước vào phòng thi.'] },
  { id: 'an-khang', size: 2, group: 'peace', han: '安康', name: 'An Khang', meaning: 'bình yên và khỏe mạnh', blessings: [
    'An Khang là yên ổn và khỏe mạnh. Chúc cả nhà con đủ cả hai.',
    'Chúc nhà con bốn mùa yên vui, già trẻ đều khỏe.',
    'Có sức khỏe, có bình an là có tất cả. Chúc nhà con vui Tết.'] },

  // Bức đại tự bốn chữ, dành cho quà từ 100 xu
  { id: 'kim-bang', size: 4, group: 'exam', han: '金榜題名', name: 'Kim Bảng Đề Danh', meaning: 'bảng vàng đề tên', blessings: [
    'Bảng vàng đề tên. Chúc con mười năm đèn sách, một ngày nở hoa.',
    'Chúc con công học không phụ người, tên đề bảng vàng.',
    'Lão gửi cả lòng vào bốn chữ này. Chúc con thi cử hanh thông.'] },
  { id: 'phong-dieu', size: 4, group: 'peace', han: '風調雨順', name: 'Phong Điều Vũ Thuận', meaning: 'mưa thuận gió hòa', blessings: [
    'Là mưa thuận gió hòa. Chúc nhà nhà no ấm, người người bình an.',
    'Chúc cả năm trời yên biển lặng, đồng xanh lúa tốt.',
    'Chúc nhà con trên thuận dưới hòa, bốn mùa an vui.'] },
  { id: 'tam-duong', size: 4, group: 'work', han: '三陽開泰', name: 'Tam Dương Khai Thái', meaning: 'xuân về, mọi việc hanh thông', blessings: [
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
  ['đỗ', 'dat'], ['đậu', 'dat'],
  ...WORKS.filter((work) => work.size === 1).map((work) => [work.name.toLowerCase(), work.id])
];

// strong: đủ rõ để tính là điều mong. weak: chỉ tính khi câu có lời xin, cầu, mong, chúc...
const WISHES = {
  exam: {
    strong: ['thi đỗ', 'thi đậu', 'đỗ đạt', 'đỗ đại học', 'đậu đại học', 'vào đại học', 'thi đại học',
      'thi cử', 'thi tốt', 'học giỏi', 'vào lớp 10', 'vào 10', 'thi vào 10', 'điểm cao', 'thi tốt nghiệp',
      'thì đỗ', 'thì đậu', 'thi giỏi', 'điểm 10', // "thì đỗ" là "thi đỗ" bị máy tự sửa dấu
      'qua môn', 'đỗ quan', 'công danh', 'bảng vàng', 'đỗ trường', 'đậu trường', 'đỗ nguyện vọng', 'học hành'],
    weak: ['thi', 'đỗ', 'đậu', 'học', 'đại học', 'kỳ thi', 'bằng lái', 'ielts', 'học sinh', 'sinh viên', 'học bổng']
  },
  work: {
    strong: ['tài lộc', 'phát tài', 'phát lộc', 'làm ăn', 'buôn bán', 'mua may bán đắt', 'thăng tiến',
      'thăng chức', 'có việc làm', 'xin việc', 'kinh doanh', 'đắt khách', 'đông khách', 'trả hết nợ',
      'nhiều tiền', 'giàu có', 'giàu sang', 'tiền vào như nước', 'tăng lương'],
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
  health: 'Sức khỏe, cha mẹ', self: 'Tình duyên, tu thân', word: 'Xin đích danh', code: 'Chữ lập trình'
});

// Điều mong có chữ đúng nghĩa thì cho đúng chữ đó, không bốc chung cả nhóm: xin "bình tĩnh"
// là chữ Nhẫn, chữ Tâm, không phải chữ Duyên. Chỉ tính khi câu có lời xin hoặc lời mong.
const HOPES = [
  ['chi', 'nhan'], ['kiên trì', 'bền bỉ', 'cố gắng', 'quyết tâm', 'nghị lực', 'ý chí', 'không bỏ cuộc', 'không nản', 'giảm cân', 'vượt khó'],
  ['nhan', 'tam'], ['bình tĩnh', 'điềm tĩnh', 'nóng tính', 'bớt nóng tính', 'kiên nhẫn', 'nhẫn nại'],
  ['tam', 'an'], ['thanh thản', 'nhẹ lòng', 'an nhiên', 'thảnh thơi', 'tĩnh tâm'],
  ['phuc', 'thuan'], ['may mắn', 'vạn sự như ý', 'như ý'],
  ['phuc', 'hoa'], ['vui vẻ', 'niềm vui', 'hạnh phúc', 'sum vầy', 'ấm áp'],
  ['an'], ['bình an', 'bình yên', 'an lành', 'an yên', 'an toàn'],
  ['hoa', 'thuan'], ['hòa thuận', 'gia đạo'],
  ['thuan'], ['thuận lợi', 'suôn sẻ', 'hanh thông', 'trôi chảy'],
  ['loc'], ['giàu', 'giàu có', 'nhiều tiền', 'tiền', 'tiền tài', 'phát tài', 'phát lộc', 'tài lộc', 'no đủ'],
  ['dat', 'tai'], ['thăng chức', 'thăng tiến', 'lên chức'],
  ['thanh', 'dat'], ['thành công', 'thành đạt'],
  ['tho'], ['sức khỏe', 'khỏe mạnh', 'mạnh khỏe', 'khỏe', 'sống lâu', 'trường thọ'],
  ['duyen'], ['tình duyên', 'nhân duyên', 'tình yêu', 'chữ yêu', 'được yêu', 'người yêu', 'crush', 'lấy chồng', 'lấy vợ'],
  ['my'], ['xinh đẹp', 'xinh', 'đẹp', 'đẹp trai', 'đẹp gái'],
  ['tri', 'minh'], ['thông minh', 'sáng suốt', 'trí tuệ', 'sáng dạ'],
  ['can'], ['chăm chỉ', 'siêng năng', 'chăm làm', 'cần cù'],
  ['dung'], ['dũng cảm', 'tự tin', 'can đảm', 'mạnh mẽ'],
  ['tin'], ['uy tín', 'giữ lời'],
  ['hieu'], ['hiếu thảo', 'báo hiếu']
].reduce((rows, item, index, all) => (index % 2 ? [...rows, { works: all[index - 1].map((id) => BY_ID.get(id)), phrases: item }] : rows), []);
const ELDERS = ['bố mẹ', 'ba mẹ', 'cha mẹ', 'ông bà', 'mẹ', 'bố', 'bà nội', 'bà ngoại', 'ông nội', 'ông ngoại'];

// Lời xin không có chữ "chữ", hoặc bằng tiếng Anh.
const ASKING = ['xin chữ', 'cho chữ', 'viết chữ', 'tặng chữ', 'xin bức', 'cho em bức', 'cho con bức', 'cho tôi bức',
  'xin số đánh đề', 'xin số đề', 'xin con số', 'xin số may mắn', 'have a calligraphy', 'calligraphy please', 'calligraphy for me'];
// Nghề và hoàn cảnh chỉ được tính khi có lời xin hoặc lời mong; "muốn hỏi bác sĩ" không chiếm lượt.
// "cho con chữ như ý", "tặng em một chữ". Chỉ nhận khi "chữ" đứng ngay sau người được cho,
// để "cho em hỏi chữ này là gì" không thành lời xin.
const GIVE_ME_WORDS = '(?:^| )(?:cho|tặng) (?:con|cháu|em|mình|tôi|tui|tớ|anh|chị|cô|chú|bác|bạn|nhà con|nhà em)(?: (?:một|1|vài|mấy))? chữ(?! (?:này|đó|kia|gì)(?: |$))(?: |$)';
const GIVE_ME = new RegExp(GIVE_ME_WORDS);
const GIVE_ME_PLAIN = new RegExp(stripMarks(GIVE_ME_WORDS));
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

function withoutSmallTalk(comment) {
  let text = normalizeWords(comment);
  for (const phrase of NOT_ASKING) {
    for (const form of [phrase, stripMarks(phrase)]) {
      text = ` ${text} `.replaceAll(` ${form} `, ' ').trim();
    }
  }
  return text;
}

/** Có lời xin hay lời mong, dù readWish chưa hiểu là xin gì. Dùng khi xem lại buổi live. */
function soundsLikeAsking(comment) {
  const match = createMatcher(withoutSmallTalk(comment));
  return SIGNALS.some((word) => match.has(word, { singlePlain: true }));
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

// Lời tặng cho chữ người xem tự chọn: hợp với mọi chữ, vì không biết trước họ xin chữ gì.
const WORD_LINES = [
  'Chữ hay nhờ người giữ. Chúc con năm mới thêm nhiều niềm vui.',
  'Lão gửi vào đây chút mực đầu xuân. Chúc con một năm vui khỏe.',
  'Chúc con giữ chữ này trong lòng, bước đường nào cũng vững.',
  'Chữ này con chọn, lão viết. Chúc con đi đâu cũng gặp điều lành.',
  'Nét mực đã khô, lòng lão còn ấm. Chúc con năm mới bình an.',
  'Chúc con như cây gặp mưa xuân, mỗi ngày một xanh tốt.',
  'Đường dài có bạn thì vui. Chúc con đi đâu cũng có người thương.',
  'Chúc con sáng ra thấy vui, tối về thấy ấm.',
  'Treo chữ trong nhà, giữ nết trong tâm. Chúc con sống thảnh thơi.',
  'Tết này lão mừng con một chữ. Chúc nhà con đông đủ, sum vầy.',
  'Chúc con chân cứng đá mềm, việc khó mấy cũng có lối ra.',
  'Giấy đỏ mực đen, lòng son một tấm. Chúc con gặp nhiều người tốt.',
  'Chúc con ăn ngon, ngủ yên, làm gì cũng có niềm vui.',
  'Người vui thì cảnh cũng vui. Chúc con cả năm rạng rỡ nét cười.',
  'Chúc con giữ lòng ngay, nói lời hiền, nhận về điều đẹp.',
  'Hoa đào nở, khách tới nhà. Chúc con đầu năm nhiều tin vui.',
  'Chúc con gieo điều lành, gặt điều lành, nhà cửa êm ấm.',
  'Mỗi nét một lời chúc. Mong con vững lòng, bền chí.',
  'Chúc con năm mới đi xa thì khỏe, về nhà thì vui.',
  'Có duyên mới gặp nhau đầu xuân. Chúc con một năm nhẹ nhõm.'
];
const wordWork = (name, han, meaning) => ({
  id: `chu:${name}`, group: 'word', name, han, meaning, blessings: WORD_LINES, size: han ? [...han].length : 1, ...(!han && { kind: 'latin' })
});
// Bức có hai tên: lời chúc dành cho cả hai người, không đoán họ là vợ chồng, anh em hay bạn bè.
const PAIR_LINES = [
  'Hai tên chung một tờ giấy đỏ. Chúc cả hai một năm bình an.',
  'Chúc cả hai năm mới mạnh khỏe, gặp nhau là cười.',
  'Đường dài có bạn thì vui. Chúc cả hai luôn có nhau.',
  'Mực một nghiên, giấy một tờ. Chúc cả hai quý nhau bền lâu.',
  'Chúc cả hai việc nào cũng thuận, ngày nào cũng vui.',
  'Lão viết hai tên cho ấm tờ giấy. Chúc cả hai đầu năm nhiều tin vui.'
];
/** Hai tên trên một bức: chữ Hán nếu cả hai tên đều có, không thì quốc ngữ. */
function pairWork(first, second) {
  const works = [first, second];
  const names = works.map((work) => work.name);
  const short = works.every((work) => !work.name.includes(' '));
  const han = works.every((work) => work.han && work.size === work.name.split(' ').length) ? first.han + second.han : '';
  const meaning = works.every((work) => work.meaning) ? works.map((work) => work.meaning.split(',')[0]).join(' và ') : '';
  return {
    ...wordWork(names.join(', '), han.length <= 4 ? han : '', meaning),
    id: `chu:${[...names].sort().join(', ')}`, // "Nhi và Thuận" cũng là "Thuận và Nhi"
    names, say: names.join(' và '), counted: short ? 'hai chữ' : 'hai tên',
    // "Phúc, Lộc" là hai điều mong của một người, không phải tên hai người.
    blessings: works.every((work) => BY_NAME.get(work.name)?.size === 1) ? WORD_LINES.filter((line) => !/chữ này|một chữ/i.test(line)) : PAIR_LINES
  };
}
const EXACT = new Map();
for (const { name, han, meaning } of [...COMPOUND_WORDS, ...NAME_WORDS]) EXACT.set(name.toLowerCase(), wordWork(name, han, meaning));
// Chữ đã có trong kho thì dùng chữ của kho, vì có lời tặng riêng. Bức bốn chữ cũng gọi được đích danh.
for (const work of WORKS) EXACT.set(work.name.toLowerCase(), work);
const EXACT_PLAIN = new Map();
for (const [name, work] of EXACT) if (!EXACT_PLAIN.has(stripMarks(name))) EXACT_PLAIN.set(stripMarks(name), work);
for (const work of WORKS) EXACT_PLAIN.set(stripMarks(work.name.toLowerCase()), work);

// Người xem gõ thẳng chữ Hán, phồn thể hay giản thể. Chỉ nhận khi biết đọc đủ cả cụm.
const SIMPLIFIED = new Map(`爱愛阳陽宝寶鹏鵬锦錦战戰强強艳艷叶葉维維游遊东東鹤鶴怀懷欢歡黄黃红紅勋勳辉輝兴興凯凱庆慶谦謙坚堅杰傑娇嬌蓝藍兰蘭丽麗莲蓮鸾鸞龙龍伦倫绵綿梦夢银銀仪儀义義严嚴愿願绒絨宁寧莺鶯发發飞飛风風凤鳳国國贵貴鹃鵑权權决決琼瓊晋晉胜勝诗詩书書进進净淨庄莊贞貞长長云雲伟偉圆圓远遠荣榮达達学學顺順禄祿寿壽缘緣团團万萬财財钱錢马馬聪聰静靜开開题題调調儿兒显顯侠俠贤賢轩軒渊淵恒恆`
  .match(/../gu).map((pair) => [...pair]));
const BY_HAN = new Map();
for (const work of [...WORKS, ...EXACT.values()]) if (work.han && !BY_HAN.has(work.han)) BY_HAN.set(work.han, work);
function findHanWork(raw) {
  const han = (String(raw).match(/\p{Script=Han}/gu) || []).map((char) => SIMPLIFIED.get(char) ?? char);
  if (!han.length || han.length > 4 || /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(raw)) return null;
  const known = BY_HAN.get(han.join(''));
  if (known) return known;
  const parts = han.map((char) => BY_HAN.get(char));
  return parts.every(Boolean) ? wordWork(parts.map((work) => work.name).join(' '), han.join(''), '') : null;
}

// Lời đệm sau chữ được xin: "xin chữ Tú đi ạ", "xin chữ Tú cho con gái".
const ENDING = /(?: (?:ạ+|a+|à+|ah|ak|nha+|nhá+|nhé+|nhe|nè|đi+|di|ddi|ik|với|voi|vs|ông|ong|ông đồ|ong do|ô|thầy|thay|cụ|lão|ơi+|oi|luôn|nữa|cảm ơn.*|cám ơn.*|cam on.*|(?:cho|tặng|để|vì|treo) .+))+$/;
const OPENING = /^(?:(?:theo )?tên(?: là)? |là )/;
// "tặng chữ con ạ": con là người xin, không phải chữ.
const ASKERS = new Set(['con', 'em', 'cháu', 'mình', 'tôi', 'tui', 'chau', 'minh', 'toi']);
// "xin chữ gì cũng được", "xin chữ hợp với em": nói về chữ chứ không nêu chữ.
const NOT_A_WORD = new Set(['chữ', 'chứ', 'chư', 'chử', 'gì', 'nào', 'này', 'kia', 'đó', 'ấy', 'khác', 'nữa', 'với', 'về', 'theo', 'để', 'cho', 'của', 'ký', 'kí', 'số', 'hán', 'nho',
  'hợp', 'bất', 'tùy', 'có', 'không', 'được', 'thư pháp', 'ý nghĩa', 'miễn phí', 'đầu xuân', 'đầu năm', 'năm mới', 'ngày tết', 'hay hay']);
const NOT_A_WORD_PLAIN = new Set([...NOT_A_WORD].map(stripMarks));
const isNotAWord = (asked, first) => [asked, first].some((word) => NOT_A_WORD.has(word) || (stripMarks(asked) === asked && NOT_A_WORD_PLAIN.has(word)));
// "xin nisa" là xin chữ, còn những lời này thì không.
const NOT_WANTED = new Set(['chào', 'chưa', 'lỗi', 'phép', 'cảm', 'cám', 'hỏi', 'mời', 'nghỉ', 'thôi', 'thua', 'hết', 'hãy', 'đừng', 'vâng', 'kính', 'trân', 'trả', 'nhờ',
  'follow', 'fl', 'flow', 'theo', 'tim', 'quà', 'vía', 'info', 'link', 'acc', 'nick', 'ib', 'add', 'kb', 'id', 'pass', 'key', 'code', 'mã', 'tên', 'tuổi', 'ảnh', 'hình', 'nhạc', 'bài',
  'giá', 'địa', 'sđt', 'zalo', 'face', 'fb', 'viết', 'cái', 'một', 'vài', 'ít', 'chút', 'tí', 'slot', 'vé', 'xu', 'xe', 'việc', 'chữ', 'ông', 'anh', 'chị', 'em', 'con', 'cháu', 'bác', 'chú', 'cô', 'thầy',
  'mọi', 'các', 'ai', 'đi', 'vào', 'ra', 'lại', 'thêm', 'giúp', 'đáp', 'ghi', 'nhận', 'chia', 'chúc', 'gửi', 'giới', 'bạn', 'mình', 'ok', 'hello', 'hi', 'alo', 'lộ', 'đường', 'lui', 'tha', 'chừa', 'kiếu', 'từ', 'solo', 'pk']
  .flatMap((word) => [word, stripMarks(word)]));
// Không viết lên màn hình dù được xin đích danh. Từ tục đã bị isSpeakable và moderation.cjs chặn.
const NEVER_WRITE = /(?:^| )(?:ngu|ngốc|đần|điên|khùng|chó|chết|cút|cu|chim to|bướm|vú|mông|dâm|đĩ|điếm|hiếp|nứng|bú|ma túy|cần sa|cờ bạc|cá độ|đảng|cộng sản|phản động|việt cộng|ba que|chính trị|bác hồ|hồ chí minh|khủng bố|hitler|lon|cac|buoi|dit|deo|dam|loz|lol|chet|dien|nigg\p{L}*|penis|pussy|cock|nude|rape|nazi)(?: |$)/u;
const SYLLABLE = /^(?=.*[aeiouyàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])[a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]{1,7}$/;
const canWrite = (words) => isSpeakable(words) && !NEVER_WRITE.test(words);
const titleCase = (words) => words.replace(/(^| )(\p{L})/gu, (_, space, letter) => space + letter.toUpperCase());

/** Mọi từ đều viết hoa trong bình luận gốc: "Bảo Vy" là tên người, "bảo vệ em" thì không. */
function isCapitalized(words, raw) {
  const tokens = raw.normalize('NFC').match(/[\p{L}\p{N}]+/gu) || [];
  const wanted = words.split(' ');
  return tokens.some((_, at) => wanted.every((word, i) => {
    const token = tokens[at + i];
    return token && normalizeWords(token) === word && /^\p{Lu}/u.test(token);
  }));
}

/** Khen "ông viết chữ đẹp quá" không phải là xin chữ "đẹp". */
const isCompliment = (text) => !/(?:^| )(?:xin|cho|tặng|tang|muốn|muon)(?: |$)/.test(text) &&
  /(?:^| )(?:chữ|chu) (?:đẹp|dep|xấu|xau|hay|nhanh|chậm|cham|giỏi|gioi)(?: |$)/.test(text);

/** Tên hai tiếng viết hoa mà cả hai đều có chữ Hán: "Bảo Vy". */
function composeName(words, raw) {
  const parts = words.split(' ').map((word) => EXACT.get(word));
  if (parts.length !== 2 || !parts.every((work) => work?.size === 1) || parts[0].han === parts[1].han) return null;
  if (isKnownPhrase(words) || !isCapitalized(words, raw)) return null;
  return wordWork(titleCase(words), parts.map((work) => work.han).join(''), '');
}

/** Ngắt câu ở dấu phẩy, dấu chấm: "xin chữ MY, con cảm ơn" là chữ My, không phải "My Con". */
function findRequestedWord(match, raw) {
  const whole = requestedIn(match, raw);
  if (whole && EXACT.get(whole.name.toLowerCase()) === whole) return whole;
  const clauses = /["“”«»]/.test(raw) ? [] : raw.split(/[,;!?\n]+|\.(?=\s|$)/);
  if (clauses.length < 2) return whole;
  for (const clause of clauses) {
    const found = requestedIn(createMatcher(tidyRequest(withoutSmallTalk(clause))), clause);
    if (found) return found;
  }
  return whole;
}

/**
 * Người xem xin đích danh chữ nào thì viết đúng chữ đó: chữ Hán nếu âm đó có trong kho, không thì quốc ngữ.
 * @returns {object|null|undefined} undefined: không nêu chữ cụ thể; null: có nêu nhưng không viết được
 */
function requestedIn(match, raw) {
  const text = match.words;
  const pattern = match.plain ? /(?:^| )(?:xin|cho|viet|tang|muon)((?: \S+){0,4}?) chu (.+)$/ : /(?:^| )(?:xin|cho|viết|tặng|muốn)((?: \S+){0,4}?) chữ (.+)$/;
  const [, between, rest] = text.match(pattern) || [];
  if (isCompliment(text)) return null;
  if (!rest || / (?:hỏi|hoi|biết|biet|xem)(?: |$)/.test(between)) return undefined;

  // Đặt trong ngoặc kép thì lấy đúng phần trong ngoặc.
  const quoted = raw.normalize('NFC').match(/(?:chữ|chu)[\s:]*["“”«']+([^"“”«»']+)["“”»']/iu)?.[1];
  let asked = quoted ? normalizeWords(quoted) : ` ${rest.replace(OPENING, '')}`.replace(ENDING, '').trim();
  if (!quoted && ASKERS.has(asked)) return undefined;
  // Xin hai chữ mà không phải hai tên thì viết chữ đầu: "xin chữ an lành và bình yên".
  if (!quoted && !EXACT.has(asked)) asked = asked.split(/ (?:vs|với|voi|và|va) /)[0].replace(ENDING, '');
  const syllables = asked.split(' ');
  // Gõ không dấu thì chữ trong kho được ưu tiên: "xin chu my" là chữ Mỹ, còn "xin chữ My" là tên My.
  const exactly = (word) => (match.plain && BY_ID.get(EXACT_PLAIN.get(word)?.id)) || EXACT.get(word);
  if (!quoted && EXACT.has(rest)) return exactly(rest); // chữ "Di" không phải lời đệm "đi"
  if (!asked || (!quoted && isNotAWord(asked, syllables[0]))) return undefined;
  const plain = stripMarks(asked) === asked;
  const known = exactly(asked) || (plain && !GIVEN.has(asked) && EXACT_PLAIN.get(asked)); // tên Chinh không phải chữ Chính
  if (known && canWrite(asked)) return known;
  // Câu dài mà không viết hoa, không đặt trong ngoặc là lời mong: "xin chữ thi đỗ đại học".
  const named = isCapitalized(asked, raw);
  if (syllables.length > (quoted || named || isKnownPhrase(asked) ? 4 : 2) || !syllables.every((word) => SYLLABLE.test(word))) return undefined;
  if (!canWrite(asked)) return null;
  // Hai tiếng gõ không dấu thì không biết đúng chữ nào; một tiếng như "nisa" thì cứ viết như đã gõ.
  if (match.plain && !quoted && !named && syllables.length > 1) return undefined;

  return composeName(asked, raw) ?? wordWork(titleCase(asked), '', '');
}

/** "xin nisa", "cho con xin Bảo Vy ạ": xin đích danh mà không có chữ "chữ". */
function findPlainRequest(match, raw, isWish) {
  const rest = match.words.match(/^(?:(?:dạ|da|ông|ong|đồ|do|ơi|oi|thầy|thay|cho|con|em|cháu|chau|mình|minh|tôi|toi|tui) )*xin (.+)$/)?.[1];
  if (!rest) return null;
  const asked = ` ${rest.replace(OPENING, '')}`.replace(ENDING, '').trim();
  const syllables = asked.split(' ');
  if (!asked || isNotAWord(asked, syllables[0]) || NOT_WANTED.has(syllables[0]) || !canWrite(asked)) return null;
  const known = EXACT.get(asked) ?? composeName(asked, raw);
  if (known) return known;
  if (isWish || isKnownPhrase(asked) || !syllables.every((word) => SYLLABLE.test(word))) return null;
  // Hai tiếng trở lên phải viết hoa như tên riêng, vì "xin đi chơi" là chuyện trò.
  if (syllables.length > 4 || (syllables.length > 1 && !isCapitalized(asked, raw))) return null;
  return (match.plain && EXACT_PLAIN.get(asked)) || wordWork(titleCase(asked), '', '');
}

/** Từ đã có nghĩa riêng ("hạnh phúc", "thi cử") thì không ghép từ hai chữ Hán lẻ. */
const isKnownPhrase = (words) => Object.values(WISHES).some(({ strong, weak }) => strong.includes(words) || weak.includes(words)) ||
  HOPES.some(({ phrases }) => phrases.includes(words));

// Đứng một mình thì những tiếng này là chuyện trò, không phải tên.
const NOT_ALONE = new Set(['anh', 'cô', 'bá', 'nam', 'thi', 'cao', 'công', 'đại', 'đồng', 'sinh', 'thế', 'thường', 'từ', 'khả', 'du', 'định']);

// Nhiều người chỉ gõ đúng một chữ, như "Thuận" hay "phúc ạ". Cả bình luận phải là chữ đó, vì
// "an cơm chưa" không phải lời xin. Gõ không dấu thì chỉ nhận những chữ khó lẫn với từ khác.
const CLEAR_WHEN_PLAIN = new Set(['phuc', 'loc', 'duyen', 'thuan', 'hoc', 'nhan']);
// Buổi live thật có nhiều người gõ trơn những lời này để xin.
const BARE_WORDS = new Set(['tốt', 'giỏi', 'yêu', 'giàu', 'tiền', 'tĩnh']);
const BARE_WISHES = new Map([['xin 10 điểm', 'exam'], ['có tiền', 'work'], ['làm giỏi', 'work'], ['vạn sự', 'peace'], ['10 điểm', 'exam'], ['điểm10', 'exam']]);
function findBareWord(match, raw) {
  // "Hùng ơi" là gọi nhau, không phải xin chữ.
  if (/ (?:ơi+|oi)$/.test(match.words) && !/ (?:ông|thầy|đồ) ơi+$/.test(match.words)) return null;
  const said = match.words.replace(/^(?:dạ|da|thưa|thua) /, '').replace(ENDING, '')
    .replace(/ (?:được|đc|dc) (?:không|ko|kh|k|hông|hong)$/, '');
  if (!canWrite(said)) return null;
  const exact = NOT_ALONE.has(said) ? null : EXACT.get(said) ?? composeName(said, raw);
  if (exact) return exact;
  // "yêu ông", "giỏi thầy" là lời khen, không phải lời xin.
  if (BARE_WORDS.has(said) && !/^\S+ (?:ông|thầy|cụ|lão|bạn)(?: |$)/.test(match.words)) return EXACT.get(said) ?? wordWork(titleCase(said), '', '');
  const found = NAMED.find(([phrase]) => phrase === said || (match.plain && CLEAR_WHEN_PLAIN.has(said) && stripMarks(phrase) === said));
  return found ? BY_ID.get(found[1]) : findBareName(match, raw);
}

const NAME_SINGLES = new Set(NAME_WORDS.map(({ name }) => name.toLowerCase()));
const isGiven = (word) => GIVEN.has(word) || NAME_SINGLES.has(word) || EXACT.get(word)?.size === 1;
// Lời đứng trước tên: "con tên", "ông viết cho con chữ". Có "tên" hoặc "chữ" thì chắc chắn là xin.
const BEFORE_NAME = /^(?:(?:dạ|da|thưa|thua|ông|thầy|ơi|cho|viết|vt|lại|tặng|xin|sin|cin|con|cháu|em|me|mình|tên|là|chữ) )+/;
const AFTER_NAME = /(?: (?:[aàạậâ]+(?:h[aàạậâ]*)?|được|đc|dc|không|ko|kh|k|hông|hong|đi|ông|thầy|nha|nhé))+$/;

// "kim em", "hằng ny": chỉ nhận sau những tiếng chỉ dùng làm tên, vì "thương em", "anh em", "chi em" là chuyện trò.
const NAME_BEFORE_EM = /^(?:kim|hằng|hồng|ngọc|thúy|diễm|tuyết|lan|loan|phượng|bích|cẩm|út|thắm|nhung|trang|oanh|yến) (?:em|ny)$/;

/**
 * Cả bình luận chỉ là một cái tên: "My", "Thanh trúc", "chinh đi ạ", "con tên Khánh Ly". Mọi tiếng đều phải
 * là tiếng hay đặt tên, nên "hello", "hay quá" vẫn là chuyện trò.
 */
function findBareName(match, raw) {
  const lead = match.words.match(BEFORE_NAME)?.[0] ?? '';
  const name = ` ${match.words.slice(lead.length)}`.replace(ENDING, '').replace(AFTER_NAME, '').replace(ENDING, '').trim();
  const parts = name.split(' ');
  // "Thảo Ngọc với khang": hai tên thì lấy tên đầu.
  if (NAME_BEFORE_EM.test(name)) return wordWork(titleCase(name), '', '');
  const [first, second] = name.split(/ (?:vs|với|và) /);
  if (second && first.includes(' ')) return findBareName(createMatcher(first), raw);
  if (!name || parts.length > 4 || NOT_NAMES.has(name) || NOT_NAMES.has(match.words) || isKnownPhrase(name) || !canWrite(name)) return null;
  if (parts.length === 1) {
    const called = lead.includes('tên ');
    if (NOT_ALONE.has(name) || !(isGiven(name) || (called && NAME_PARTS.has(name)))) return null;
    // "em học", "con tin": nói về mình, không phải tên.
    if (lead && !called && !/(?:chữ|xin|sin|cin) /.test(lead) && !NAME_SINGLES.has(name) && !isCapitalized(name, raw)) return null;
    return EXACT.get(name) ?? wordWork(titleCase(name), '', '');
  }
  // "phát tài phát lộc" là điều mong, "tuyển nhân viên" và "cao thế" là chuyện trò.
  const pairs = parts.slice(1).map((word, i) => `${parts[i]} ${word}`);
  if (parts.at(-1) === 'thế' || pairs.some((pair) => isKnownPhrase(pair) || NOT_NAMES.has(pair))) return null;
  if (new Set(parts).size === 1 && !isCapitalized(name, raw)) return null; // "vân vân", nhưng "Vy Vy" là tên
  if (!parts.every((word) => isGiven(word) || NAME_PARTS.has(word)) || !isGiven(parts.at(-1))) return null;
  if (EXACT.has(name)) return EXACT.get(name);
  const works = parts.map((word) => EXACT.get(word));
  const han = parts.length === 2 && works.every((work) => work?.size === 1) && works[0].han !== works[1].han;
  return wordWork(titleCase(name), han ? works.map((work) => work.han).join('') : '', '');
}

const SURNAMES = new Set(`nguyễn trần lê phạm phan huỳnh hoàng vũ võ đặng bùi đỗ hồ ngô dương lý phùng lã trịnh mạc tạ đinh đoàn lương lưu tô cù doãn triệu tống quách
hà mai đào cao tăng trương châu thái từ lâm kiều la vương văn đàm nghiêm khổng thạch kim an chu hứa tôn giang thân ông bạch viên ninh lục`.split(/\s+/));
// Trước hai tên: "cho hai con Minh Anh và Bảo Anh", "em tên".
const BEFORE_PAIR = /^(?:(?:cho|tặng|hai|2|con|em|cháu|bạn|bé|đứa|tên|là|chữ) )+/;

/** Một trong hai tên được xin chung. asked: có lời xin chữ, nên nhận cả tên lạ viết hoa như "Nisa". */
function readOneName(words, raw, asked) {
  const name = words.replace(BEFORE_PAIR, '').replace(AFTER_NAME, '').trim();
  const parts = name.split(' ');
  if (!name || parts.length > 4 || (ASKERS.has(name) && !(name === 'minh' && isCapitalized(name, raw))) || NOT_NAMES.has(name) || isNotAWord(name, parts[0]) || !canWrite(name)) return null;
  const capitalized = isCapitalized(name, raw);
  if (isKnownPhrase(name) && parts.length > 1 && !capitalized) return null; // "an lành và bình yên" là điều mong
  const familiar = parts.length === 1 ? isGiven(name) && !NOT_ALONE.has(name)
    : parts.every((word) => isGiven(word) || NAME_PARTS.has(word)) && isGiven(parts.at(-1));
  const foreign = asked && capitalized && raw !== raw.toUpperCase() && !NOT_WANTED.has(parts[0]) && parts.every((word) => SYLLABLE.test(word));
  if (!familiar && !foreign) return null;
  const known = EXACT.get(name);
  const works = parts.map((word) => EXACT.get(word));
  const han = known?.han ?? (parts.length === 2 && works.every((work) => work?.size === 1) && works[0].han !== works[1].han ? works.map((work) => work.han).join('') : '');
  return wordWork(titleCase(name), han, known?.meaning ?? '');
}

/**
 * Xin hai tên một lúc: "xin chữ Khánh Ly và Bích Hà", "Đắc Thuận & Tuyết Nhi", "Tuyết Nhi Đắc Thuận".
 * Cả hai phải đọc được là tên; không thì để các bước sau hiểu như xin một chữ.
 */
function findTwoNames(raw) {
  const joined = raw.normalize('NFC').replace(/[,;&+/\n]+/g, ' và ');
  let words = tidyRequest(withoutSmallTalk(joined));
  // "xin chữ Vy, Minh cảm ơn ông": Minh là người xin. "Hà, Vy ơi" là gọi nhau.
  if (/ và \S+(?: \S+){0,3} (?:cảm|cám) ơn/.test(words) || (/ (?:ơi+|oi)(?: |$)/.test(words) && !/ (?:ông|thầy|đồ) ơi+(?: |$)/.test(` ${words}`))) return null;
  const plain = stripMarks(words.replace(/ và /g, ' ')) === words.replace(/ và /g, ' ');
  const request = words.match(plain ? /^(?:.* )?(?:xin|cho|viet|tang)(?: \S+){0,4}? (?:chu|chữ) / : /^(?:.* )?(?:xin|cho|viết|tặng)(?: \S+){0,4}? chữ /)?.[0];
  words = request ? words.slice(request.length) : words.replace(BEFORE_NAME, '');
  words = ` ${words.replace(BEFORE_PAIR, '')}`.replace(ENDING, '').replace(AFTER_NAME, '').replace(ENDING, '').trim();
  let sides = words.split(plain ? / (?:và|va|vs|với|voi) / : / (?:và|vs|với) /).map((side) => ` ${side}`.replace(ENDING, '').trim());
  if (sides.length === 1) {
    // Không có dấu ngăn thì phải là hai cặp tên; mở đầu bằng họ thì là họ tên của một người, còn "tấn tài tấn lộc" là lời chúc.
    const parts = words.split(' ');
    if (parts.length !== 4 || SURNAMES.has(parts[0]) || parts[0] === parts[2] || !isGiven(parts[1])) return null;
    sides = [parts.slice(0, 2).join(' '), parts.slice(2).join(' ')];
  }
  if (sides.length !== 2) return null;
  // "Thảo Ngọc với khang em đi thầy": em là người xin.
  if (!NAME_BEFORE_EM.test(sides[1])) sides[1] = sides[1].replace(/ em$/, '');
  if (sides.every((side) => isKnownPhrase(side) && side.includes(' '))) return null;
  const [first, second] = sides.map((side) => readOneName(side, raw, Boolean(request)));
  return first && second && first.name !== second.name ? pairWork(first, second) : null;
}

function findHope(match) {
  let best = null;
  for (const { works, phrases } of HOPES) {
    for (const phrase of phrases) {
      if (match.has(phrase) && (!best || phrase.length > best.phrase.length)) best = { works, phrase };
    }
  }
  return best;
}

// Những cách gõ hụt chữ "chữ", kể cả gõ Telex chưa ra dấu. "chứ" còn là lời đệm ("xin chứ sao") nên xét riêng.
const MISTYPED = 'chữ|chũ|chuữ|chữu|chữx|chưx|chư|chử|chừ|chự|chuwx|chuwax|chuwxx|chuwz|chuw|chuux|chux|chwx|chưz|chx';
const LETTER = `(?:${MISTYPED}|chứ(?! (?:sao|gì|không|ko|ai)(?: |$)))`;
const ASKED_LETTER = new RegExp(`(^| )(?:xin|sin|cin) ${LETTER}(?: (?:${MISTYPED}|chứ))*(?= |$)`, 'g');
// "xin ông chứ", "viết cho con chứ ạ": chữ gõ hụt đứng cuối câu.
const ASKED_LAST = new RegExp(`(^| )((?:xin|cho|viết|tặng) (?:(?:cho|xin|ông|thầy|con|em|cháu|mình|tôi|1|một) ){1,4})(?:${MISTYPED}|chứ)(?: (?:${MISTYPED}|chứ))*(?=(?: (?:ạ+|đi|nha|nhé|với|ông|thầy|ơi))*$)`);
/** Lỗi gõ hay gặp quanh chữ "xin chữ", và câu bị dán lặp hai lần. */
const tidyRequest = (text) => text
  .replace(/(^| )xin(?=(?:chữ|chu)(?: |$))/g, '$1xin ').replace(/(^| )xin chu chu$/, '$1xin chu')
  .replace(ASKED_LETTER, '$1xin chữ').replace(ASKED_LAST, '$1$2chữ').replace(/(^| )xin chú$/, '$1xin chữ')
  .replace(/(^| )xin viết(?: (?:ạ+|đi|nha|nhé|với|ông|thầy))*$/, '$1xin chữ')
  .replace(/(^| )ăn khang(?= |$)/, '$1an khang').replace(/(^| )hạnh phục(?= |$)/, '$1hạnh phúc').replace(/(^| )(?:thi đồ|thị đỗ)(?= |$)/, '$1thi đỗ')
  .replace(/^(\S+(?: \S+)+?)(?: \1)+$/, '$1');

/** "Nhungg", "myyy" là gõ kéo dài; "Ngaan" là gõ Telex chưa ra dấu. */
const unstretch = (text) => String(text).replace(/(\p{L})\1+(?!\p{L})/giu, '$1')
  .replace(/aa|ee|oo|dd/gi, (pair) => {
    const letter = { a: 'â', e: 'ê', o: 'ô', d: 'đ' }[pair[0].toLowerCase()];
    return pair[0] === pair[0].toUpperCase() ? letter.toUpperCase() : letter;
  });

const HAND = /^(?:(?:dạ|da|thưa|thầy|ông|đồ|ơi|cho|viết|tặng) )*(?:con|em|cháu|chau|me|e|mình|tôi|tui|tớ)(?: (?:xin|nữa|với|đi|ik|ạ+|a|thầy|ông|đồ|ơi|nha|nhé|luôn))*$/;
/** Chỉ gõ "con", "em", "cho con với": giơ tay xin một lượt mà chưa nói muốn chữ gì. */
const isRaisingHand = (comment) => HAND.test(normalizeWords(unstretch(comment)));

// Lời chúc dành cho chính ông đồ. "chúc ông bà", "chúc thầy cô", "chúc ông nội con" là chúc người khác,
// "xin chữ chúc ông" là xin chữ đem tặng, "mong ông viết cho con" là nhờ.
const SCHOLAR = '(?:ông|ong|thầy|thay|cụ|cu|lão|lao)(?: (?:đồ|do))?';
const OTHER_PEOPLE = 'bà|ba|nội|noi|ngoại|ngoai|cô|co|giáo|giao|trò|tro|chủ|chu|cố|xã|của|cua|con|cháu|chau|em|mình|minh|tôi|toi|nhà|nha|em';
const GREETINGS = [
  new RegExp(`(?<!(?:^| )(?:chữ|chu|bức|câu))(?:^| )(?:chúc|chuc|cầu chúc|cau chuc)(?: cho)? ${SCHOLAR}(?! (?:${OTHER_PEOPLE})(?: |$))(?: |$)`),
  new RegExp(`(?:^| )(?:mong|cầu mong|cau mong)(?: cho)? ${SCHOLAR} (?:luôn |luon |thật |mãi )*(?:mạnh|manh|khỏe|khoe|sống|song|vui|bình an|binh an|hạnh phúc|hanh phuc|an khang|nhiều sức|nhieu suc)(?: |$)`),
  new RegExp(`^(?:(?:dạ|da|con|em|cháu) )?${SCHOLAR} (?:luôn |luon |nhớ |nho )*(?:mạnh khỏe|manh khoe|khỏe mạnh|khoe manh|giữ gìn|giu gin|giữ sức|giu suc|sống lâu|song lau|sống thọ|trường thọ)(?: |$)`),
  new RegExp(`(?:^| )(?:chúc mừng|chuc mung) (?:năm mới|nam moi) ${SCHOLAR}(?: (?:ạ+|a|nha|nhé|nhe|ơi))*$`)
];
const UNKIND = /(?:^| )(?<!(?:hết|khỏi|không|chóng|đừng) )(?:xui|xúi|nghèo|ế|phá sản|thất bại|bệnh|ốm|đau|chết|mất|sập|toang)(?: |$)/;
/** Người xem chúc chính ông đồ: ông đồ cảm ơn trước rồi mới tặng chữ. */
function isGreetingScholar(comment) {
  const words = normalizeWords(comment);
  return GREETINGS.some((pattern) => pattern.test(words)) && !UNKIND.test(words) && canWrite(words);
}

// Chữ hợp với từng chuyện thi cử. Hai bức sau dành cho quà lớn, pickWork tự lọc theo khổ giấy.
const EXAM_WORKS = Object.fromEntries(Object.entries({
  worry: ['An', 'Chí', 'Tâm', 'Đạt'], soon: ['Đạt', 'Chí', 'Trí'], score: ['Đạt', 'Học', 'Chí'], other: ['Đạt', 'An']
}).map(([kind, names]) => [kind, [...names, 'Đăng Khoa', 'Kim Bảng Đề Danh'].map((name) => BY_NAME.get(name))]));
const RETAKING = 'Thí sinh thi lại';
const STRESSED = 'Người mất ngủ, căng thẳng';
const DRIVING = 'Người thi bằng lái xe';

/**
 * Câu kể chuyện thi cử thì được lời động viên đúng chuyện đó. Chữ đã xin đích danh vẫn giữ nguyên.
 * exam: loại chuyện thi cử; told: chỉ kể chứ không xin, nên không đổi chữ đã xin trước.
 */
function withExamTalk(wish, comment) {
  const exam = wish?.kind === 'code' || wish?.group === 'code' ? null : readExamTalk(comment);
  if (!exam) return wish;
  // "xin chữ mai thi" là nói chuyện thi; viết hoa "Mai Thi" mới là tên người.
  const called = wish?.work?.name === 'Mai Thi';
  if (called && /Mai Thi/.test(comment.normalize('NFC'))) return wish;
  const named = wish?.work && !called;
  const told = !wish && { told: true };
  const person = wish?.audience ?? findAudience(createMatcher(comment))?.audience;
  // "sợ thi trượt" là chưa trượt, nên không nói "lần này" như với người thi lại.
  if (exam === 'failed' || (person?.name === RETAKING && createMatcher(comment).has('thi lại'))) {
    const audience = AUDIENCES.find((row) => row.name === RETAKING);
    return named ? { ...wish, audience } : { kind: 'wish', group: 'exam', work: null, audience, works: audience.works, exam, ...told };
  }
  const studying = person?.group === 'Học hành, thi cử' && person.name !== RETAKING ? person : null;
  // Lời động viên nói chuyện phòng thi, giấy bút, nên thi lái xe thì dùng lời chung của chữ.
  const cheer = studying?.name !== DRIVING && { lines: CHEERS[exam] };
  if (named || (wish?.works && wish.audience?.name !== STRESSED)) return { ...wish, exam, ...cheer };
  return { kind: 'wish', group: 'exam', work: null, ...(studying && { audience: studying }), works: studying?.works ?? EXAM_WORKS[exam], exam, ...cheer, ...told };
}

/** Đọc một bình luận. greets: người xem chúc ông đồ; lời chúc lạ cũng được tặng một chữ. */
function readWish(comment, raw = comment) {
  const understood = readAnyWish(comment, raw);
  const wish = understood?.distress || isInDistress(comment) ? understood : withExamTalk(understood, comment);
  if (wish?.distress || isInDistress(comment) || !isGreetingScholar(comment)) return wish;
  return { ...(wish ?? { kind: 'wish', group: 'peace', work: null }), greets: true };
}

/** Chưa hiểu thì thử lại sau khi bỏ chữ cái gõ kéo dài. */
function readAnyWish(comment, raw) {
  const wish = readComment(comment, raw);
  if (wish || isInDistress(comment)) return wish;
  const short = unstretch(comment);
  const again = short !== comment && normalizeWords(short).split(' ').length <= 4 ? readComment(short, unstretch(raw)) : null;
  return again?.exact ? again : readHalfSaid(comment, raw);
}

const CHATTING = /(?:^| )(?:quá|qua|thế|vậy|vay|ghê|lắm|lam|rồi|roi|hả|hử|nhỉ|ko|không|gì|sao|của|cua|đẹp|dep|xấu|xau)(?: |$)/;
/**
 * Lời xin nói hụt, thử lại khi chưa hiểu: gọi tên kênh ở đầu ("@Kênh ABC thảo ạ"), thiếu tiếng "xin"
 * ("chữ xô", "chu huy đi chú"), hay thưa với "chú", "bác" thay vì "ông" ("giỏi đi chú").
 */
function readHalfSaid(comment, raw) {
  const exactly = (text) => {
    const wish = readComment(text, text);
    return wish?.exact ? wish : null;
  };
  const text = String(comment || '').replace(/[\s.,!?]+$/u, '');
  if (/^\s*@/.test(raw)) {
    const words = text.split(' ');
    for (let at = Math.max(1, words.length - 3); at < words.length; at++) {
      const wish = exactly(words.slice(at).join(' '));
      if (wish) return wish;
    }
  }
  const unnamed = text.replace(/ +(?:đi|ạ|với|nha|nhé)?(?: (?:chú|bác))+(?: (?:ạ|ơi|nha|nhé))*$/iu, '');
  const word = /^(?:(?:dạ|ông|thầy|cho|viết|con|em|cháu) )*(?:chữ|chu) +(.+)$/iu.exec(unnamed)?.[1];
  if (word && word.split(' ').length <= 3 && !CHATTING.test(normalizeWords(word)) && !NOT_WANTED.has(normalizeWords(word).split(' ')[0])) {
    return exactly(`xin chữ ${word}`);
  }
  return unnamed !== text && !CHATTING.test(normalizeWords(unnamed)) ? exactly(unnamed) : null;
}

/**
 * Đọc một bình luận. Trả về null nếu người xem không xin chữ và không nói điều mong.
 * kind: named (gọi đích danh), code (xin chữ lập trình), wish (nói điều mong hoặc cho biết
 * mình là ai), ask (chỉ nói "xin chữ").
 * @param {string} comment
 * @param {string} [raw] bình luận còn nguyên ký hiệu, để đọc được "=>" hay "C++"
 */
function readComment(comment, raw) {
  const written = isInDistress(comment) ? null : findHanWork(raw);
  if (written) return { kind: 'named', group: written.group, work: written, exact: true };
  const text = tidyRequest(withoutSmallTalk(comment));
  if (!text) return null;
  const match = createMatcher(text);

  const asksForWork = ASKING.some((phrase) => match.has(phrase)) ||
    /(?:^| )xin(?: \S+){1,4} chữ(?: |$)/.test(match.words) || GIVE_ME.test(match.words) ||
    (match.plain && GIVE_ME_PLAIN.test(match.words)) ||
    (match.plain && /(?:^| )xin(?: \S+){1,4} chu(?: |$)/.test(match.words));
  const person = findAudience(match);
  const forAudience = (works, group = works[0].group) => (
    { kind: 'wish', group, work: null, audience: person.audience, works });

  if (isInDistress(text)) {
    if (!asksForWork) return null;
    const audience = AUDIENCES.find((row) => row.name === DISTRESS);
    return { kind: 'wish', group: 'peace', work: null, audience, works: audience.works, distress: true };
  }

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
  const code = readCode(raw, match);
  const asksForCode = code?.work &&
    /(?:^| )(?:xin|cho|viết|viet|tặng|tang)(?: \S+){0,4}? (?:chữ|chu|từ khóa|tu khoa)(?: |$)/.test(match.words);
  // Xin "hàm", "vòng lặp for" hay "const" là xin chữ lập trình.
  const aboutCode = asksForCode || (code && !code.work && (code.declared || (code.works.length && !FAVORITE_CODE.get(code.lang)?.some((work) => code.works.includes(work)))));
  const requested = aboutCode ? undefined : findTwoNames(raw) ?? findRequestedWord(match, raw);
  if (requested === null) return null;
  if (requested) {
    return { kind: 'named', group: requested.group, work: requested, exact: true, ...(person?.kind === 'when' && { audience: person.audience }) };
  }
  const introduced = asksForWork && EXACT.get(match.words.match(/(?:^| )tên(?: con)?(?: là)? (\S+)(?: |$)/)?.[1]);
  // "Hữu duyên tặng chữ con ạ": chữ đứng trước lời xin.
  const before = match.words.match(/^(.+?) (?:tặng|cho) chữ (?:con|em|cháu)(?: |$)/)?.[1];
  const alone = findBareWord(match, raw) || introduced || (before && findBareWord(createMatcher(before), raw)) || (!asksForWork && findPlainRequest(match, raw, Boolean(longest('strong') || findHope(match))));
  if (alone) return { kind: 'named', group: alone.group, work: alone, exact: true, ...(person?.kind === 'when' && { audience: person.audience }) };
  const named = findNamedWork(match);
  if (named && !(asksForCode && code.stated)) {
    return { kind: 'named', group: named.group, work: named, ...(person?.kind === 'when' && { audience: person.audience }) };
  }

  if (asksForCode) return { kind: 'named', group: 'code', work: code.work };

  const bare = BARE_WISHES.get(` ${match.words}`.replace(ENDING, '').trim());
  if (bare) return { kind: 'wish', group: bare, work: null };
  const elders = ELDERS.some((word) => match.has(word));
  const strong = longest('strong');
  const hoping = asksForWork || HOPING.some((word) => match.has(word, { singlePlain: true }));
  if (person?.kind === 'when' && (hoping || strong)) return forAudience(person.audience.works);
  if (strong) {
    // Điều mong nói rõ thì được giữ; đối tượng chỉ giúp chọn chữ hợp hơn trong nhóm đó.
    const fitting = person?.audience.works.filter((work) => work.group === strong.group) || [];
    if (fitting.length) return forAudience(fitting, strong.group);
  }
  const found = hoping ? findHope(match) : null;
  // Lời mong chung chung ("suôn sẻ", "may mắn", hay chỉ một chữ "giàu") thì chữ của nghề hay hoàn cảnh hợp hơn.
  const vague = found && (['thuan', 'phuc'].includes(found.works[0].id) || !found.phrase.includes(' '));
  const hope = person && vague ? null : found;
  // Cụm dài hơn nói rõ hơn: "buôn bán đông khách, thuận lợi" vẫn là chuyện làm ăn.
  if (hope && !(code && !code.work) && (!strong || strong.phrase.length <= hope.phrase.length)) {
    const shared = hope.works.filter((work) => person?.audience.works.includes(work));
    const works = shared.length ? shared : hope.works;
    return { kind: 'wish', group: strong?.group ?? works[0].group, work: null, works, ...(person && { audience: person.audience }), elders };
  }
  if (strong) return { kind: 'wish', group: strong.group, work: null, elders };
  if (code && !code.work && (hoping || code.declared)) {
    return {
      kind: 'code', group: 'code', work: null,
      works: code.works.length ? code.works : FAVORITE_CODE.get(code.lang),
      rest: code.rest // đã xin riêng "hàm" thì không cho sang loại khác
    };
  }
  if (person && hoping) return forAudience(person.audience.works);
  const hasSignal = asksForWork || SIGNALS.some((word) => match.has(word, { singlePlain: true }));
  const weak = hasSignal ? longest('weak') : null;
  if (weak) return { kind: 'wish', group: weak.group, work: null, elders };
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
  // Lượt miễn phí xin chữ nào viết đúng chữ đó. Quà lớn được bức hai, bốn chữ, trừ khi họ xin chữ ngoài kho.
  if (wish?.work && (wish.work.kind === 'code' || wish.work.group === 'word' || (wish.exact && tier < 3) || wish.work.size === size)) return wish.work;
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

const STUDENTS = /^(?:Học|Sinh viên|Thí sinh|Trẻ sắp vào|Thiếu niên|Thanh niên|Du học sinh)/;
const COUPLES = /Vợ chồng|cặp đang yêu|yêu xa|giục cưới/;
const FOR_ELDERS = /xin cho bố mẹ|xin cho ông bà|Cụ thượng thọ/;
/** Hoàn cảnh của người xin, để chọn lời hợp với họ. */
function contextsOf(wish) {
  const contexts = new Set();
  const audience = wish?.audience;
  const hoped = wish?.kind === 'wish';
  if (audience ? STUDENTS.test(audience.name) : hoped && wish.group === 'exam') contexts.add('study');
  if (audience ? audience.group === 'Kinh doanh, văn phòng' : hoped && wish.group === 'work') contexts.add('trade');
  if (audience && COUPLES.test(audience.name)) contexts.add('couple');
  if (wish?.elders || (audience && FOR_ELDERS.test(audience.name))) contexts.add('elders');
  if (audience && /Vận động viên|esports/.test(audience.name)) contexts.add('sport');
  return contexts;
}

function fittingLines(work, wish) {
  const contexts = contextsOf(wish);
  const own = work.blessings.filter((line) => contexts.has(CONTEXT_OF.get(line)));
  // Xin cho ông bà cha mẹ thì lời phải nói tới người được xin hộ.
  if (own.length && contexts.has('elders')) return own;
  return [...own, ...work.blessings.filter((line) => !CONTEXT_OF.has(line))];
}

/** Lời riêng của đối tượng thay cho lời chung của chữ, để không chúc vui người đang có tang. */
function pickBlessing(work, wish = null, random = Math.random) {
  const lines = wish?.audience?.lines;
  const pool = lines?.[work.name] || lines?.['*'] || wish?.lines || fittingLines(work, wish);
  return pool[Math.floor(random() * pool.length)];
}

/** Chữ này nghĩa là gì, hoặc từ khóa này dùng để làm gì. Rỗng nếu lời tặng đã giải nghĩa rồi. */
function explainWork(work, blessing) {
  if (work.kind === 'code') return codeMeaning(work).written;
  if (!work.meaning) return '';
  return blessing.startsWith('Là ') || blessing.includes(`${work.name} là `) ? '' : `nghĩa là ${work.meaning}`;
}

/** Câu ông đồ đọc: tên người, chữ, ý nghĩa của chữ rồi lời chúc. */
function composeSpeech(name, work, blessing) {
  const spokenName = String(name || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'bạn';
  const word = work.counted ?? { 3: 'ba chữ', 4: 'bốn chữ' }[work.size] ?? 'chữ';
  // Giọng đọc tiếng Việt cần phiên âm: "const" đọc là "con-xờ".
  const called = work.say || work.name;
  const line = work.say && blessing.startsWith(`${work.name} `) ? called + blessing.slice(work.name.length) : blessing;
  const say = (person, meaning) => `Lão đồ tặng ${person} ${word} ${called}${meaning && `, ${meaning}`}. ${line}`;
  const { spoken, purpose } = work.kind === 'code' ? codeMeaning(work) : {};
  const meanings = work.kind === 'code' ? [spoken, purpose] : [explainWork(work, blessing)];
  // Câu dài thì bỏ tên ngôn ngữ, rồi gọi tên ngắn lại; ý nghĩa và lời chúc luôn còn đủ.
  const words = spokenName.split(' ');
  const names = [...words.map((_, index) => words.slice(index).join(' ')), 'bạn'];
  const options = names.flatMap((short) => meanings.map((meaning) => say(short, meaning)));
  return options.find((text) => text.length <= MAX_SPEECH) ?? options.at(-1);
}

const publicWork = ({ id, group, size, han, name, names, kind, lang, type, example }) => (
  { id, group, size, han, name, ...(names && { names }), ...(kind === 'latin' && { kind }), ...(kind === 'code' && { kind, lang, type, example }) });

module.exports = {
  WORKS, CODE_WORKS, AUDIENCES, GROUPS, GROUP_LABELS, BY_ID,
  readWish, isRaisingHand, isInDistress, soundsLikeAsking, paperTier, pickWork, pickBlessing, composeSpeech, explainWork, publicWork
};
