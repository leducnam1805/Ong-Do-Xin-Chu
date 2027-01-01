'use strict';

const { BY_ID } = require('./calligraphy.cjs');
const { normalizeWords, stripMarks } = require('./comment-text.cjs');

/**
 * Đố chữ: lúc không ai chờ xin chữ, ông đồ viết một chữ Hán thật chậm kèm câu gợi ý, khách đoán tên chữ.
 * Người đang im lặng cũng có cớ để bình luận. Có người xin chữ giữa chừng thì câu đố kết thúc sớm.
 */
const QUIZ_MINUTES = [0, 2, 3, 5, 10]; // 0 là tắt
const QUIZ_POINTS = 30;
const GUESS_MS = 40000;    // hình live tới người xem trễ vài giây, họ còn phải gõ
const HURRY_MS = 10000;    // có người đang chờ xin chữ thì chỉ đợi thêm chừng này
const GRACE_MS = 15000;    // câu đoán tới muộn vẫn là câu đoán, không phải lời xin chữ
const OFFER_MS = 90000;    // màn hình live không kịp bắt đầu thì bỏ câu này, lát nữa đố câu khác

// Gợi ý không được chứa đáp án. Mỗi câu dưới 70 ký tự để vừa tờ giấy.
const PUZZLES = Object.entries({
  phuc: 'Điều lành ai cũng cầu, hay đi cùng Lộc và Thọ.',
  tam: 'Nằm trong lồng ngực, là gốc của lòng tốt.',
  loc: 'Đầu năm đi lễ chùa, ai cũng mong hái được.',
  nhan: 'Một điều nhịn, chín điều lành.',
  an: 'Yên ổn, không sóng gió. Hay đứng sau chữ Bình.',
  hieu: 'Công cha nghĩa mẹ, làm con phải giữ.',
  minh: 'Mặt trời đứng cạnh mặt trăng thì rất sáng.',
  hoc: 'Như chèo thuyền ngược nước, không tiến ắt lùi.',
  duc: 'Có chữ này thì mặc sức mà ăn.',
  tho: 'Điều con cháu chúc ông bà ngày Tết.',
  duyen: 'Xa ngàn dặm vẫn gặp, thiếu nó thì gần cũng lỡ.',
  tin: 'Buôn bán phải giữ lời, mất rồi khó lấy lại.',
  thanh: 'Thất bại là mẹ của chữ này.',
  hoa: 'Thiên thời, địa lợi, rồi tới nhân gì?',
  dat: 'Đi thi ai cũng mong. Tới đích là được.',
  tri: 'Nhân, Nghĩa, Lễ, rồi tới chữ này.',
  can: 'Siêng năng. Hay đi cùng Kiệm, Liêm, Chính.',
  chi: 'Có nó thì nên, việc khó cũng qua.',
  tai: 'Nghề giỏi trong tay. Hay sánh đôi với chữ Sắc.',
  trung: 'Một lòng một dạ. Hay đi cùng chữ Hiếu.',
  dung: 'Gan dạ, biết sợ mà vẫn bước.',
  thien: 'Ở hiền thì gặp lành. Trái với chữ Ác.'
}).map(([id, riddle]) => ({ work: BY_ID.get(id), riddle }));

const askOf = ({ riddle }) => `Lão đố cả nhà một chữ. ${riddle} Là chữ gì nào?`;
const answerOf = ({ work }) => `Đáp án là chữ ${work.name}, nghĩa là ${work.meaning}.`;
/** Câu cố định, không tên, để giọng được tạo sẵn (stock-voices.cjs). */
const QUIZ_LINES = PUZZLES.flatMap((puzzle) => [askOf(puzzle), answerOf(puzzle)]);
const praiseOf = (name) => `${name.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim()} đoán đúng đầu tiên. Lão khen!`;

const WORDS = new Map(PUZZLES.map(({ work }) => [normalizeWords(work.name), work.name]));
// "em là An" là xưng tên, nên "con", "em" chỉ bỏ khi đi với "đoán", "nghĩ".
const LEAD = /^(?:(?:dạ|da|thưa|thua|ông|ong|thầy|thay|đồ|ơi|oi) )*(?:(?:(?:con|em|cháu|chau|mình|tôi|toi|e) )?(?:đoán|doan|nghĩ|nghi) )?(?:(?:đáp án|dap an|đây|day|chắc|chac) )*(?:(?:là|la) )?(?:(?:chữ|chu) )?/;
const TAIL = /(?: (?:ạ+|a|ông|ong|thầy|thay|đồ|ơi|oi|nha|nhé|nhe|hả|ha|phải không|phai khong|đúng không|dung khong))+$/;

/** Bình luận chỉ gồm một chữ, có thể kèm lời đệm, thì trả về chữ đó. "xin chữ An" không phải câu đoán. */
function guessIn(comment) {
  const word = normalizeWords(comment).replace(LEAD, '').replace(TAIL, '').replace(/(\p{L})\1+$/u, '$1');
  return word && !word.includes(' ') ? word : '';
}

class Quiz {
  /**
   * @param {{offer:(quiz:object) => void, ended:(quiz:object) => void, hurried?:(quiz:object) => void, now?:() => number, first?:number}} options
   *   offer: nhờ màn hình live đố câu này khi rảnh tay; ended: hết giờ mà chưa ai đúng
   */
  constructor({ offer, ended, hurried = () => {}, now = Date.now, first = Math.floor(Math.random() * PUZZLES.length) }) {
    Object.assign(this, { offer, ended, hurried, now, turn: first, everyMs: 0, at: null, current: null, closed: null });
  }

  /** Gọi đều mỗi giây. quiet: không ai đang chờ, nên đố lúc này không làm ai chờ lâu. */
  tick({ minutes, watched, quiet }) {
    const now = this.now();
    const everyMs = QUIZ_MINUTES.includes(minutes) && watched ? minutes * 60000 : 0;
    if (everyMs !== this.everyMs) {
      this.everyMs = everyMs;
      this.at = everyMs ? now + everyMs : null;
      if (!everyMs && this.current && !this.current.until && !this.current.byHand) this.current = null;
    }
    const { current } = this;
    if (current?.until && now >= current.until) {
      this.close();
      this.ended(current);
    } else if (current && !current.until && now - current.offeredAt >= OFFER_MS) {
      this.current = null;
    }
    if (!this.current && this.at && now >= this.at && quiet) this.start();
  }

  /** @param {boolean} [byHand] người trực bấm "Đố ngay" */
  start(byHand = false) {
    if (this.current) return false;
    const now = this.now();
    this.current = { id: `do_${now}`, ...PUZZLES[this.turn++ % PUZZLES.length], offeredAt: now, until: null, byHand };
    this.offer(this.current);
    return true;
  }

  /** Màn hình live bắt đầu viết: từ lúc này mới nhận câu đoán. Mở hai màn hình thì bên sau theo giờ của bên trước. */
  open(id) {
    const { current } = this;
    if (current?.id !== id) return null;
    current.until ??= this.now() + GUESS_MS;
    return { leftMs: Math.max(0, current.until - this.now()) };
  }

  /** Có người đang chờ ông đồ viết. */
  hurry() {
    const { current } = this;
    if (!current?.until || current.until - this.now() <= HURRY_MS) return;
    current.until = this.now() + HURRY_MS;
    this.hurried({ id: current.id, leftMs: HURRY_MS });
  }

  /**
   * Gõ không dấu cũng tính là đúng. Chữ khác thì chỉ coi là đoán sai khi nằm trong kho chữ đố; còn lại là lời xin chữ như thường.
   * @param {string} nickname đoán sai mà trùng tên mình ("Minh Tâm" gõ "Tâm") thì là xin tên
   * @returns {null | {result:'right'|'late'|'wrong', quiz?:object, word?:string}}
   */
  guess(comment, nickname = '') {
    const open = this.current?.until > this.now() ? this.current : null;
    const quiz = open ?? (this.closed && this.now() - this.closed.at < GRACE_MS ? this.closed.quiz : null);
    const word = quiz && guessIn(comment);
    if (!word) return null;
    const answer = normalizeWords(quiz.work.name);
    const right = word === answer || word === stripMarks(answer);
    if (right && open) {
      this.close();
      return { result: 'right', quiz };
    }
    if (normalizeWords(nickname).split(' ').includes(word)) return null;
    if (right) return { result: 'late', quiz };
    return WORDS.has(word) ? { result: 'wrong', word: WORDS.get(word) } : null;
  }

  close() {
    this.closed = { quiz: this.current, at: this.now() };
    this.current = null;
    if (this.everyMs) this.at = this.now() + this.everyMs;
  }
}

module.exports = { QUIZ_MINUTES, QUIZ_POINTS, QUIZ_LINES, GUESS_MS, HURRY_MS, PUZZLES, Quiz, askOf, answerOf, praiseOf, guessIn };
