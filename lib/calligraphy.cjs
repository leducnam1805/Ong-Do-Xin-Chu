'use strict';

const { stripMarks, normalizeWords, createMatcher } = require('./comment-text.cjs');
const { CODE_WORKS, BY_LANG, detectLanguage, readCode, codeMeaning } = require('./code-words.cjs');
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
    'Xưa sĩ tử xin chữ này trước ngày ứng thí. Chúc con vững bước.'] },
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
  ['đỗ', 'dat'], ['đậu', 'dat'], ['phát', 'loc'], ['vượng', 'loc'], ['thịnh', 'loc'],
  ...WORKS.filter((work) => work.size === 1).map((work) => [work.name.toLowerCase(), work.id])
];

// strong: đủ rõ để tính là điều mong. weak: chỉ tính khi câu có lời xin, cầu, mong, chúc...
const WISHES = {
  exam: {
    strong: ['thi đỗ', 'thi đậu', 'đỗ đạt', 'đỗ đại học', 'đậu đại học', 'vào đại học', 'thi đại học',
      'thi cử', 'thi tốt', 'học giỏi', 'vào lớp 10', 'vào 10', 'thi vào 10', 'điểm cao', 'thi tốt nghiệp',
      'thì đỗ', 'thì đậu', 'thi giỏi', // "thì đỗ" là "thi đỗ" bị máy tự sửa dấu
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

// Nhiều người chỉ gõ đúng một chữ, như "Thuận" hay "phúc ạ". Cả bình luận phải là chữ đó, vì
// "an cơm chưa" không phải lời xin. Gõ không dấu thì chỉ nhận những chữ khó lẫn với từ khác.
const POLITE = /^(?:(?:dạ|da|thưa|thua) )?(.+?)(?: (?:ạ|a|nha|nhé|nhe|đi|di|ông|ong|ông đồ|ong do|thầy|thay|ơi|oi))*$/;
const CLEAR_WHEN_PLAIN = new Set(['phuc', 'loc', 'duyen', 'thuan', 'hoc', 'nhan']);
function findBareWord(match) {
  const said = match.words.match(POLITE)?.[1];
  const found = NAMED.find(([phrase]) => phrase === said || (match.plain && CLEAR_WHEN_PLAIN.has(said) && stripMarks(phrase) === said));
  return found ? BY_ID.get(found[1]) : null;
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

/**
 * Đọc một bình luận. Trả về null nếu người xem không xin chữ và không nói điều mong.
 * kind: named (gọi đích danh), code (xin chữ lập trình), wish (nói điều mong hoặc cho biết
 * mình là ai), ask (chỉ nói "xin chữ").
 * @param {string} comment
 * @param {string} [raw] bình luận còn nguyên ký hiệu, để đọc được "=>" hay "C++"
 */
function readWish(comment, raw = comment) {
  const text = withoutSmallTalk(comment);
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

  const code = readCode(raw, match);
  const asksForCode = code?.work &&
    /(?:^| )(?:xin|cho|viết|viet|tặng|tang)(?: \S+){0,4}? (?:chữ|chu|từ khóa|tu khoa)(?: |$)/.test(match.words);
  const named = findNamedWork(match) || findBareWord(match);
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
  const pool = lines?.[work.name] || lines?.['*'] || fittingLines(work, wish);
  return pool[Math.floor(random() * pool.length)];
}

/** Chữ này nghĩa là gì, hoặc từ khóa này dùng để làm gì. Rỗng nếu lời tặng đã giải nghĩa rồi. */
function explainWork(work, blessing) {
  if (work.kind === 'code') return codeMeaning(work).written;
  return blessing.startsWith('Là ') || blessing.includes(`${work.name} là `) ? '' : `nghĩa là ${work.meaning}`;
}

/** Câu ông đồ đọc: tên người, chữ, ý nghĩa của chữ rồi lời chúc. */
function composeSpeech(name, work, blessing) {
  const spokenName = String(name || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'bạn';
  const word = work.size === 4 ? 'bốn chữ' : 'chữ';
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

const publicWork = ({ id, group, size, han, name, kind, lang, type, example }) => (
  { id, group, size, han, name, ...(kind === 'code' && { kind, lang, type, example }) });

module.exports = {
  WORKS, CODE_WORKS, AUDIENCES, GROUPS, GROUP_LABELS, BY_ID,
  readWish, isInDistress, soundsLikeAsking, paperTier, pickWork, pickBlessing, composeSpeech, explainWork, publicWork
};
