'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { GROUP_LABELS, soundsLikeAsking } = require('./calligraphy.cjs');
const { normalizeWords, stripMarks } = require('./comment-text.cjs');

const WRITE_AFTER_MS = 2000;
const RETRY_MS = 15000;
const BATCH = 500;
const READINGS_AFTER_MS = 10000;

const COLUMNS = ['Thời gian', 'Tên người xem', 'ID TikTok', 'Bình luận', 'Live hiểu', 'Điều mong', 'Đối tượng', 'Chữ đã cho', 'Ghi chú'];

const STATUS = {
  clear: 'Hiểu rõ',
  ask: 'Chỉ nói xin chữ',
  vague: 'Không rõ xin chữ gì',
  missed: 'Bỏ qua, có vẻ đang xin',
  hand: 'Giơ tay, chưa nói chữ gì',
  chat: 'Trò chuyện',
  distress: 'Cần quan tâm',
  blocked: 'Bị lọc'
};

const READ_COLUMNS = ['Thời gian', 'Tên người xem', 'ID TikTok', 'Bình luận', 'Kết quả', 'Nguyên nhân', 'Chữ đã cho', 'Giờ đọc', 'Câu đã đọc lên', 'Lời tặng chữ'];

/** Bình luận đã được đọc thành tiếng chưa, và vì sao không. */
const READINGS = {
  read: ['Đã đọc', ''],
  waiting: ['Đang chờ', 'Chưa tới lượt, hoặc màn hình live đóng hay tải lại trước khi tới lượt'],
  late: ['Chưa đọc', 'Được chữ nhưng giọng tạo không kịp'],
  error: ['Chưa đọc', 'Được chữ nhưng không tạo hoặc không phát được giọng'],
  off: ['Chưa đọc', 'Được chữ nhưng đang tắt giọng đọc'],
  again: ['Chưa đọc', 'Gõ lại điều vừa xin: chữ đó đang chờ viết hoặc đã viết rồi'],
  another: ['Chưa đọc', 'Xin thêm chữ khác trong lúc nhiều người đang chờ'],
  replaced: ['Chưa đọc', 'Khách đổi sang chữ khác trước khi tới lượt'],
  cheered: ['Không tính', 'Kể chuyện thi cử khi đã có lượt, đã hiện thẻ động viên'],
  fast: ['Chưa đọc', 'Gõ liên tiếp cùng một câu quá nhanh'],
  full: ['Chưa đọc', 'Hàng chờ đã đầy'],
  stopped: ['Chưa đọc', 'Được chữ nhưng người trực cho ngừng đọc'],
  skipped: ['Không tính', 'Người trực bỏ qua'],
  missed: ['Chưa đọc', 'Có vẻ đang xin chữ nhưng ông đồ không hiểu'],
  hand: ['Chưa đọc', 'Chỉ gõ "con", "em", chưa nói muốn chữ gì'],
  distress: ['Không tính', 'Lời cần quan tâm, chỉ báo cho người vận hành'],
  blocked: ['Không tính', 'Bị bộ lọc chặn'],
  locked: ['Không tính', 'Nick đang bị khóa'],
  pinned: ['Không tính', 'Câu ghim của chủ phòng'],
  quizRight: ['Không tính', 'Đố chữ: đoán đúng đầu tiên'],
  quizLate: ['Không tính', 'Đố chữ: đoán đúng nhưng chậm hơn'],
  quizWrong: ['Không tính', 'Đố chữ: đoán chưa đúng'],
  chat: ['Không tính', 'Trò chuyện, không phải lời xin chữ']
};
/** Live đã biết chắc không phải lời xin chữ, dù đọc riêng câu đó thì giống lời xin. */
const NOT_ASKING = new Set(['pinned', 'quizRight', 'quizLate', 'quizWrong']);
const SPOKEN_RESULTS = { read: 'Đã đọc', late: 'Chưa đọc: giọng tạo không kịp', error: 'Chưa đọc: lỗi giọng', off: 'Chưa đọc: đang tắt giọng', stopped: 'Người trực cho ngừng' };

/** File mọi câu đã đọc trên live, theo thứ tự đọc. */
const SPOKEN_COLUMNS = ['Giờ đọc', 'Loại câu', 'Đọc cho ai', 'Nguyên văn', 'Kết quả'];
const SPOKEN_KINDS = {
  ask: 'Khách tự nói bình luận', intro: 'Ông đồ đọc hộ bình luận, cảm ơn quà', reply: 'Ông đồ đáp lời chúc',
  gift: 'Lời tặng chữ', room: 'Lời với cả phòng', practice: 'Luyện chữ lúc vắng khách', greet: 'Trợ lý chào khách', regular: 'Ông đồ chào khách quen',
  quiz: 'Đố chữ: câu đố', quizAnswer: 'Đố chữ: đáp án', quizPraise: 'Đố chữ: khen người đoán đúng', manual: 'Người trực cho đọc'
};

// Lời đệm quanh "xin chữ". Còn chữ nào ngoài những chữ này là người xem có nói thêm điều gì đó.
const FILLER = new Set(('xin cho viet tang chu buc mot 1 em con chau minh toi tui anh chi ban a oi nhe nha voi di ong do lao cu thay ' +
  'bac u da vang duoc khong ko k muon nua lai cai hay gi cung dep nao may them please have calligraphy for me').split(' '));
const saysMore = (comment) => stripMarks(normalizeWords(comment)).split(' ').some((word) => word && !FILLER.has(word));

function classify({ blocked, clean, distress, wish, hand }) {
  if (distress) return 'distress';
  if (blocked) return 'blocked';
  if (wish?.kind === 'ask') return saysMore(clean) ? 'vague' : 'ask';
  if (wish) return 'clear';
  if (hand) return 'hand';
  return soundsLikeAsking(clean) ? 'missed' : 'chat';
}

/** Giờ Việt Nam, không theo múi giờ của máy: "2026-12-28 20:05:09". */
const vietnamTime = (ms) => new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');

/** "2026/12/2026-12-28_20h05" */
function fileNameOf(startedAt) {
  const [day, time] = vietnamTime(startedAt).split(' ');
  const [year, month] = day.split('-');
  return `${year}/${month}/${day}_${time.slice(0, 2)}h${time.slice(3, 5)}`;
}

/** Excel tách cột theo dấu ngăn cách trong cài đặt vùng của Windows, có máy là ";". */
function listSeparator() {
  if (process.platform !== 'win32') return ',';
  const { stdout } = spawnSync('reg', ['query', 'HKCU\\Control Panel\\International', '/v', 'sList'], { encoding: 'utf8', windowsHide: true });
  return /sList\s+REG_SZ\s+;/.test(stdout || '') ? ';' : ',';
}

function cell(value) {
  let text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (/^[=+\-@]/.test(text)) text = `'${text}`; // người xem gõ gì Excel cũng không được coi là công thức
  return `"${text.replaceAll('"', '""')}"`;
}

/**
 * Mỗi buổi live một file CSV: <thư mục>/2026/12/2026-12-28_20h05.csv.
 * Bình luận nằm trong SQLite trước; file chỉ được nối thêm những dòng chưa ghi. Vì thế khi
 * Excel đang khóa file, hoặc server tắt giữa chừng, lần ghi sau sẽ ghi bù đủ.
 */
class CommentFiles {
  constructor(dir, understand, { separator = listSeparator(), writeAfterMs = WRITE_AFTER_MS, retryMs = RETRY_MS, readingsAfterMs = READINGS_AFTER_MS, isLocked = () => false } = {}) {
    this.dir = dir;
    this.understand = understand;
    this.isLocked = isLocked;
    this.separator = separator;
    this.writeAfterMs = writeAfterMs;
    this.retryMs = retryMs;
    this.readingsAfterMs = readingsAfterMs;
    this.readingsTimer = null;
    this.unwritten = new Set(); // buổi có kết quả đọc chưa ghi ra file
    this.history = null;
    this.timer = null;
    this.lastError = null;
  }

  /** Ghi bù những dòng lần chạy trước chưa kịp ghi. */
  start(history) {
    this.history = history;
    this.schedule();
    if (!history.db) return;
    const last = history.lastReadSession();
    if (last) this.scheduleReadings(last);
  }

  /** Kết quả đọc đổi theo từng lượt, nên file này được viết lại cả file, gom mỗi 10 giây một lần. */
  scheduleReadings(sessionId, delay = this.readingsAfterMs) {
    if (sessionId) this.unwritten.add(sessionId);
    this.readingsTimer ??= setTimeout(() => {
      this.readingsTimer = null;
      this.flushReadings();
    }, delay);
  }

  flushReadings() {
    if (!this.history?.db) return;
    for (const sessionId of [...this.unwritten]) {
      try {
        const file = this.history.commentFileOf(sessionId);
        if (!file) continue; // file bình luận chưa ghi được, lần sau thử lại
        const row = (values) => `${values.map(cell).join(this.separator)}\r\n`;
        const write = (suffix, columns, rows) => fs.writeFileSync(
          path.join(this.dir, file.replace(/\.csv$/, suffix)), `\uFEFF${[columns, ...rows].map(row).join('')}`, 'utf8'
        );
        write('_ong-do-da-doc.csv', SPOKEN_COLUMNS, this.history.spokenOf(sessionId).map(({ at, kind, nickname, text, result }) => (
          [vietnamTime(at), SPOKEN_KINDS[kind], nickname, text, SPOKEN_RESULTS[result]]
        )));
        write('_doi-chieu.csv', READ_COLUMNS, this.history.readingsOf(sessionId).map((item) => this.readingRow(item)));
        this.unwritten.delete(sessionId);
      } catch (err) {
        console.warn('[Bình luận] Chưa ghi được file ông đồ đã đọc, sẽ thử lại (file đang mở trong Excel?):', err.message);
      }
    }
    if (this.unwritten.size) this.scheduleReadings(null, this.retryMs);
  }

  readingRow({ at, nickname, uniqueId, comment, reading, readAt, work, spoken, giftReading }) {
    const [result, reason] = READINGS[reading] ?? [reading, ''];
    return [vietnamTime(at), nickname, uniqueId, comment, result, reason, work, readAt ? vietnamTime(readAt).slice(11) : '', spoken, SPOKEN_RESULTS[giftReading]];
  }

  schedule(delay = this.writeAfterMs) {
    this.timer ??= setTimeout(() => {
      this.timer = null;
      this.flush();
    }, delay);
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    clearTimeout(this.readingsTimer);
    this.readingsTimer = null;
  }

  flush() {
    if (!this.history?.db) return;
    let more = false;
    let failure = null;
    try {
      for (const session of this.history.sessionsToExport()) {
        try {
          more = this.write(session) || more;
        } catch (err) {
          failure = err; // một file bị khóa không chặn file của buổi khác
        }
      }
    } catch (err) {
      failure = err;
    }
    if (failure && this.lastError !== failure.message) {
      console.warn('[Bình luận] Chưa ghi được file, sẽ tự ghi bù (file đang mở trong Excel?):', failure.message);
    }
    this.lastError = failure?.message ?? null;
    if (more) this.schedule(0);
    else if (failure) this.schedule(this.retryMs);
  }

  /** @returns {boolean} buổi này còn dòng chưa ghi */
  write(session) {
    let { file, exportedId } = session;
    if (!file) {
      const base = fileNameOf(session.startedAt);
      file = `${base}.csv`;
      for (let n = 2; fs.existsSync(path.join(this.dir, file)); n++) file = `${base}_${n}.csv`;
    }
    const target = path.join(this.dir, file);
    const isNew = !fs.existsSync(target);
    if (isNew) exportedId = 0;

    const rows = this.history.commentsAfter(session.id, exportedId, BATCH);
    const lines = rows.map((row) => this.line(row));
    // BOM để Excel nhận ra tiếng Việt.
    if (isNew) lines.unshift(`\uFEFF${COLUMNS.map(cell).join(this.separator)}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.appendFileSync(target, lines.map((line) => `${line}\r\n`).join(''), 'utf8');
    if (isNew) this.history.setCommentFile(session.id, file);
    this.history.markExported(session.id, rows.at(-1).id);
    return rows.length === BATCH;
  }

  line({ at, nickname, uniqueId, comment, work, reading }) {
    if (NOT_ASKING.has(reading)) {
      return [vietnamTime(at), nickname, uniqueId, comment, STATUS.chat, '', '', work, READINGS[reading][1]].map(cell).join(this.separator);
    }
    const understood = this.understand(String(comment || '').trim());
    const { wish } = understood;
    const known = wish && wish.kind !== 'ask';
    const note = () => {
      if (understood.moderation) return `${understood.moderation.label}${understood.moderation.action === 'lock' ? ' (khóa nick)' : ''}`;
      if (!wish || work) return '';
      return this.isLocked(uniqueId) ? 'Nick đang bị khóa' : 'Chưa cho chữ vì đã có lượt trong 10 phút';
    };
    return [
      vietnamTime(at), nickname, uniqueId, comment,
      STATUS[classify(understood)],
      known ? GROUP_LABELS[wish.group] : '',
      wish?.audience?.name,
      work,
      note()
    ].map(cell).join(this.separator);
  }
}

module.exports = { CommentFiles, READINGS, NOT_ASKING, STATUS, SPOKEN_KINDS, SPOKEN_RESULTS, classify, listSeparator };
