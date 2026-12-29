'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { GROUP_LABELS, soundsLikeAsking } = require('./calligraphy.cjs');
const { normalizeWords, stripMarks } = require('./comment-text.cjs');

const WRITE_AFTER_MS = 2000;
const RETRY_MS = 15000;
const BATCH = 500;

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
  constructor(dir, understand, { separator = listSeparator(), writeAfterMs = WRITE_AFTER_MS, retryMs = RETRY_MS, isLocked = () => false } = {}) {
    this.dir = dir;
    this.understand = understand;
    this.isLocked = isLocked;
    this.separator = separator;
    this.writeAfterMs = writeAfterMs;
    this.retryMs = retryMs;
    this.history = null;
    this.timer = null;
    this.lastError = null;
  }

  /** Ghi bù những dòng lần chạy trước chưa kịp ghi. */
  start(history) {
    this.history = history;
    this.schedule();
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

  line({ at, nickname, uniqueId, comment, work }) {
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

module.exports = { CommentFiles, classify };
