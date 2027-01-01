'use strict';

const { READINGS, SPOKEN_KINDS, SPOKEN_RESULTS } = require('./comment-files.cjs');

const MAX_ROWS = 300;
const SPEAKING_MS = 45000; // màn hình live đóng giữa câu thì không ai báo là đã đọc xong

/** Những bình luận người trực nên ngó qua: đang xin mà chưa được gì, hoặc được chữ mà chưa được đọc. */
const NEEDS_LOOK = new Set(['missed', 'hand', 'distress', 'full', 'late', 'error']);

// Đã hoặc đang được đọc, hay không được phép đọc lên live.
const CLOSED = new Set(['read', 'waiting', 'blocked', 'distress', 'locked', 'pinned']);

/**
 * Bàn của người trực live: bình luận vừa tới và câu vừa đọc, kèm trạng thái, để can thiệp ngay lúc live.
 * Chỉ giữ trong bộ nhớ. Bản lưu lâu dài nằm ở LiveHistory và các file CSV.
 */
class LiveDesk {
  constructor({ now = Date.now, max = MAX_ROWS } = {}) {
    this.now = now;
    this.max = max;
    this.version = now(); // server khởi động lại thì trang quản trị cũng biết là danh sách đã khác
    this.lastId = 0;
    this.waiting = []; // màn hình live giữ hàng chờ và báo sang, nên sang buổi mới cũng không tự xóa ở đây
    this.clear();
  }

  clear() {
    this.comments = [];
    this.spoken = [];
    this.turns = new Map(); // mã lượt -> { entry, event }
    this.speaking = null;
    this.version += 1;
  }

  addComment({ user, uniqueId = '', userId = '', avatar = '', comment, live = false, eventId = null }) {
    const entry = {
      id: `bl_${++this.lastId}`, at: this.now(), user, uniqueId, userId, avatar, comment, live, eventId,
      reading: '', stage: '', work: '', turnId: ''
    };
    this.comments.unshift(entry);
    this.comments.length = Math.min(this.comments.length, this.max);
    this.version += 1;
    return entry;
  }

  find(id) {
    return this.comments.find((entry) => entry.id === id) ?? null;
  }

  mark(entry, reading) {
    entry.reading = reading;
    this.version += 1;
  }

  /** Bình luận này được một lượt, hoặc đổi chữ của lượt đang chờ. */
  give(entry, turnId, event) {
    const previous = this.turns.get(turnId)?.entry;
    if (previous && previous !== entry) Object.assign(previous, { reading: 'replaced', stage: '', turnId: '' });
    Object.assign(entry, { reading: 'waiting', stage: 'waiting', work: event.work.name, turnId });
    this.turns.set(turnId, { entry, event });
    while (this.turns.size > this.max) this.turns.delete(this.turns.keys().next().value);
    this.version += 1;
  }

  move(turnId, stage) {
    const entry = this.turns.get(turnId)?.entry;
    if (!entry) return;
    entry.stage = stage;
    this.version += 1;
  }

  findEvent(eventId) {
    return this.comments.find((entry) => entry.eventId === eventId) ?? null;
  }

  /** Lượt không được viết nữa: hàng đầy, hoặc người trực bỏ qua. */
  drop(turnId, reading) {
    const entry = this.turns.get(turnId)?.entry;
    if (!entry) return;
    Object.assign(entry, { reading, stage: '' });
    this.version += 1;
  }

  /** @param {{id:string, user:string, lines:{kind:string, text:string}[]}[]} turns những câu màn hình live chưa đọc, theo thứ tự sẽ đọc */
  setWaiting(turns) {
    this.waiting = turns;
    this.version += 1;
  }

  /** Lượt còn chờ thì kèm mã bình luận, để người trực đưa lên trước hoặc bỏ qua. */
  waitingRows() {
    return this.waiting.map(({ id, user, lines }) => {
      const entry = this.turns.get(id)?.entry;
      const held = entry?.stage === 'waiting' && entry.turnId === id;
      return {
        id, user, work: held ? entry.work : '', commentId: held ? entry.id : '',
        lines: lines.map(({ kind, text }) => ({ label: SPOKEN_KINDS[kind], text }))
      };
    });
  }

  startSpeaking({ id, kind, user, text }) {
    this.speaking = { turnId: id, kind, user, text, at: this.now() };
    this.version += 1;
  }

  /** Mở hai màn hình live thì cùng một câu được báo hai lần: chỉ giữ một dòng, bên nào đọc được thì tính là đã đọc. */
  addSpoken({ id, kind, user, text, result, voice = '' }) {
    if (this.speaking?.turnId === id && this.speaking.kind === kind) this.speaking = null;
    const entry = this.turns.get(id)?.entry;
    if (entry && (kind === 'ask' || kind === 'intro') && entry.reading !== 'read') entry.reading = result;
    const known = this.spoken.find((line) => line.turnId === id && line.kind === kind);
    if (!known) {
      this.spoken.unshift({ id: `cau_${++this.lastId}`, at: this.now(), turnId: id, kind, user, text, result, voice });
      this.spoken.length = Math.min(this.spoken.length, this.max);
    } else if (known.result !== 'read') {
      Object.assign(known, { text, result, voice });
    }
    this.version += 1;
  }

  /** Có gì ngoài bàn này đổi theo, như danh sách nick bị khóa. */
  touch() {
    this.version += 1;
  }

  currentVersion() {
    if (this.speaking && this.now() - this.speaking.at >= SPEAKING_MS) {
      this.speaking = null;
      this.version += 1;
    }
    return this.version;
  }

  /** @param {(entry:object) => boolean} isLocked */
  view(isLocked = () => false) {
    const version = this.currentVersion();
    const { speaking } = this;
    return {
      version,
      speaking: speaking && { turnId: speaking.turnId, user: speaking.user, text: speaking.text, label: SPOKEN_KINDS[speaking.kind] },
      comments: this.comments.map((entry) => ({
        id: entry.id, at: entry.at, user: entry.user, uniqueId: entry.uniqueId, comment: entry.comment, live: entry.live,
        stage: entry.stage, status: statusOf(entry), look: NEEDS_LOOK.has(entry.reading),
        key: entry.live && entry.eventId && !entry.stage && !CLOSED.has(entry.reading) ? `e${entry.eventId}` : '', locked: isLocked(entry)
      })),
      waiting: this.waitingRows(),
      spoken: this.spoken.map(({ id, at, kind, user, text, result }) => ({
        id, at, user, text, result, label: SPOKEN_KINDS[kind], outcome: SPOKEN_RESULTS[result]
      }))
    };
  }
}

function statusOf({ stage, work, reading }) {
  if (stage === 'waiting') return `Đang chờ viết chữ ${work}`;
  if (stage === 'writing') return `Đang viết chữ ${work}`;
  const [result, reason] = READINGS[reading] ?? ['', ''];
  if (stage === 'done') return `Đã cho chữ ${work}${reading === 'read' || !reason ? '' : `. Bình luận chưa đọc: ${reason.replace(/^Được chữ nhưng /, '')}`}`;
  return reason || result;
}

module.exports = { LiveDesk };
