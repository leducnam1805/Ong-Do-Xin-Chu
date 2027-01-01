'use strict';

const { stripMarks, normalizeWords } = require('./comment-text.cjs');

/**
 * Chuyện thi cử kể ra mà không xin chữ: "Mai thi rồi mà lo quá ông ạ", "đi thi được 10".
 * Ở đây chỉ nhận ra và soạn lời động viên; chọn chữ vẫn là việc của calligraphy.cjs.
 */

// Lời động viên đi với chữ nào cũng được, nên không nhắc tên chữ. Không hứa chắc đỗ.
const CHEERS = {
  // Đang lo, run, học không vào
  worry: [
    'Lo là vì con để tâm. Hít một hơi thật sâu rồi gỡ từng việc một.',
    'Bài dễ làm trước, bài khó để sau. Lão tin con làm được.',
    'Ai đi thi mà chẳng run. Viết xong câu đầu là lòng yên lại.',
    'Ôn vừa sức, ngủ đủ giấc nghe con. Đầu tỉnh thì chữ tự về.',
    'Điểm số không đo hết một con người. Con cứ làm hết sức mình.',
    'Học tới đâu chắc tới đó, đừng so với ai. Lão mong con vững dạ.'
  ],
  // Sắp thi
  soon: [
    'Chúc con vào phòng thi lòng tĩnh, tay vững, đọc kỹ từng câu.',
    'Soạn sẵn giấy bút, ngủ đủ giấc. Chúc con gặp đề vừa sức.',
    'Bao ngày đèn sách nay tới lúc dùng. Bình tĩnh làm bài nghe con.',
    'Câu dễ làm trước, câu khó làm sau. Chúc con thi thật tốt.',
    'Đi thi như qua đò, vững tay chèo thì tới. Chúc con bình tâm.'
  ],
  // Mong điểm cao, lên lớp
  score: [
    'Muốn điểm cao thì học đều tay. Chúc con được như lòng mong.',
    'Mỗi ngày một trang, cuối kỳ thành núi. Chúc con điểm đẹp.',
    'Lão mong con làm bài cẩn thận, không sót câu nào.',
    'Có công học thì có ngày vui. Chúc con cố thêm chút nữa.'
  ],
  // Anh em, bạn bè của người nhắn đi thi
  other: [
    'Chúc người đi thi bình tĩnh, làm bài trọn vẹn.',
    'Con nhắn lại giúp lão: cứ bình tĩnh, làm hết sức là được.'
  ],
  // Đã trượt: chỉ dùng cho thẻ, còn lời tặng chữ lấy của "Thí sinh thi lại"
  failed: [
    'Trượt một lần chưa phải hết đường. Nghỉ cho lại sức rồi mình đi tiếp nghe con.',
    'Buồn thì cứ buồn một hôm. Mai lão vẫn tin con đứng dậy được.'
  ]
};

const part = (pattern) => new RegExp(`(?<= )(?:${pattern})(?= )`, 'u');
const ME = 'con|em|cháu|mình|tôi|tui|e';
const WHEN = 'mai|mốt|hôm nay|sáng nay|chiều nay|tối nay|ngày kia|tuần sau|tuần này|tuần tới|tháng sau|tháng này|tháng tới|cuối kỳ|cuối tháng|thứ (?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật|sắp|sắp sửa|chuẩn bị|gần';
const DROPPED = 'trượt|rớt|tạch';
const WORRY = 'lo|lo lắng|sợ|run|hồi hộp|căng thẳng|áp lực|stress|hoang mang|bồn chồn|mất ngủ|rén|chưa học|chưa ôn|chưa thuộc';

// "thi đấu", "cuộc thi" và "thi công" không phải đi thi ở trường.
const OTHER_THI = /(?<= )(?:thi (?:đấu|hoa hậu|nhau|sĩ|công|thoảng|hành|thể|ca|hài|hát|nhảy|game)|(?:cuộc|thực|hội|đề|trận) thi)(?= )/gu;
const EXAM = part('thi|kiểm tra|thi cử|sát hạch');
const SOON = part(`(?:${WHEN})(?: (?!đi chơi)\\S+){0,3} (?:thi|kiểm tra)|(?:thi|kiểm tra)(?: \\S+){0,3} (?:mai|mốt|tuần sau|tuần tới|tháng sau|tháng tới)|(?:${ME}) (?:đi|vào phòng) thi`);
const WORRIED = part(WORRY);
// "con không sợ thi", "hết lo rồi"
const CALM = part('(?:không|ko|k|đừng|hết|khỏi|chẳng|chả|bớt) (?:còn )?(?:lo|lo lắng|sợ|run|hồi hộp|áp lực)');
const FEAR_OF_FAILING = part(`(?:sợ|lo)(?: \\S+){0,2} (?:${DROPPED})(?! (?:chân|ngã|mạng|hạng|rank|đồ|tim|live))`);
const CANNOT_STUDY = part('học (?:\\S+ ){0,2}(?:không|ko|chẳng|hoài không|mãi không) (?:vào|vô|thuộc|nổi)');
const FAILED = part(`(?:thi|đại học|môn|tốt nghiệp)(?: \\S+)? (?:${DROPPED})|(?:${DROPPED}) (?:đại học|môn|tốt nghiệp|lớp 10)`);
const NOT_FAILED = part(`(?:sợ|lo|lỡ|nhỡ|nếu|không|ko|đừng|khỏi)(?: \\S+){0,3} (?:${DROPPED})`);
const TEN = part('(?:được|đc|dc|đạt|toàn|điểm|cũng) (?:toàn |điểm )?(?:10|9|mười|chín)(?! (?:năm|tuổi|lần|ngày|tháng|tuần|phút|người|bạn|k|xu|câu|bài))');
const NEXT_CLASS = part('(?:lên|vào|đỗ|đậu) (?:được |đc |dc )?lớp (?:\\d{1,2}|chuyên|chọn)');
const HOPING = part('cho|mong|xin|cầu|cố gắng|ráng|muốn');
const DONE = / (?:thi|kiểm tra)(?: \S+){0,2} (?:xong|về)(?= )/u;
const OTHERS = part('(?:em|anh|chị) (?:trai|gái|họ)|bạn (?:con|em|cháu|mình|thân)|người yêu|con (?:trai|gái)');
// Hỏi chuyện thi của ông đồ hay của người khác thì không phải kể chuyện mình.
const ASKING_BACK = /(?: (?:chưa|hả|nào|gì|khi nào)|(?<! (?:được|đc|dc)) (?:không|ko|hong))(?: (?:ạ|ông|thầy|ơi|đồ|vậy|thế|mn|mọi người|mấy bạn|bạn))* $/u;
const ABOUT_YOU = /^ (?:(?:dạ|thế|vậy|mà) )*(?:ông|thầy|ai|bạn|idol|mọi người|mn|chủ phòng)(?! ơi )(?: \S+){0,3} thi(?= )/u;

// Gõ không dấu thì "thi" có thể là "thì", nên chỉ nhận những câu không đọc nhầm được.
const PLAIN_WORRY = /(?<= )(?:lo qua|lo lang|so qua|run qua|hoi hop|ap luc|cang thang)(?= )/;
const PLAIN_SOON = / (?:mai|sap|tuan sau)(?: (?:con|em|chau|minh))? (?:di )?thi (?:$|roi |hoc ky |cuoi ky |toan |van |anh |tot nghiep )/;

/**
 * @param {string} comment
 * @returns {'worry'|'soon'|'score'|'other'|'failed'|null} người nhắn đang ở chuyện thi cử nào
 */
function readExamTalk(comment) {
  const all = ` ${normalizeWords(comment)} `;
  const words = all.replace(OTHER_THI, '·');
  const about = (kind) => (OTHERS.test(words) ? 'other' : kind);
  if (stripMarks(words) === words && !/ (?:thi|lo)(?: \S+)* 10 /.test(words)) {
    if (!/ thi /.test(words)) return null;
    return PLAIN_WORRY.test(words) ? about('worry') : PLAIN_SOON.test(words) ? about('soon') : null;
  }
  if (ABOUT_YOU.test(words) || ASKING_BACK.test(words)) return null;
  if (FAILED.test(words) && !NOT_FAILED.test(words)) return 'failed';
  const worried = WORRIED.test(words) && !CALM.test(words);
  const exam = EXAM.test(words);
  if (FEAR_OF_FAILING.test(words) || CANNOT_STUDY.test(words) || (exam && worried)) return about('worry');
  if (exam && TEN.test(words)) return about('score');
  if (NEXT_CLASS.test(words) && HOPING.test(words) && !/ rồi (?:ạ |ông |nha )*$/.test(words)) return about('score');
  if (exam && !DONE.test(words) && SOON.test(words)) return about('soon');
  return null;
}

const BARE_WORRY = /^(?:(?:dạ|ông|thầy|đồ|ơi|mà|con|em|cháu|mình|đang|thấy|vẫn|cũng) )*(?:lo|lo lắng|run|sợ|hồi hộp|căng thẳng|lo qua|run qua|hoi hop)(?: (?:quá|lắm|ghê|ạ+|ông|thầy|đồ|ơi|luôn|á|à|trời|qua|a|oi|ong|thay))*$/u;
/** Chỉ than "lo quá ông ơi": phải biết trước đó họ nói chuyện thi mới hiểu được. */
const isBareWorry = (comment) => BARE_WORRY.test(normalizeWords(comment));

function pickCheer(kind, random = Math.random) {
  const lines = CHEERS[kind] ?? CHEERS.worry;
  return lines[Math.floor(random() * lines.length)];
}

module.exports = { CHEERS, readExamTalk, isBareWorry, pickCheer };
