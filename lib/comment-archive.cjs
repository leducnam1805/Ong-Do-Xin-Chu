'use strict';

const { READINGS, STATUS, classify } = require('./comment-files.cjs');
const { GROUP_LABELS } = require('./calligraphy.cjs');
const { stripMarks } = require('./comment-text.cjs');

const PAGE = 100;
const MAX_SCAN = 5000;
const SLICE_MS = 20;

/** Ý của một bình luận. Người duyệt chọn ý đúng, máy đem so với ý mà live hiểu. */
const INTENTS = {
  word: 'Xin đích danh một chữ hoặc tên',
  ...Object.fromEntries(Object.entries(GROUP_LABELS).filter(([key]) => key !== 'word').map(([key, label]) => [key, `Mong: ${label}`])),
  code: 'Xin chữ lập trình, chưa nói từ nào',
  ask: 'Muốn xin chữ nhưng chưa nói chữ gì',
  greet: 'Chúc ông đồ',
  chat: 'Trò chuyện, không xin chữ',
  distress: 'Lời cần quan tâm',
  blocked: 'Lời vi phạm'
};

const fold = (text) => String(text ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Gõ có dấu thì tìm đúng dấu; gõ không dấu thì "dat" ra cả "Đạt". */
function matcher(query) {
  const wanted = fold(query);
  if (!wanted) return () => true;
  const plain = stripMarks(wanted) === wanted;
  return (...fields) => fields.some((field) => (plain ? stripMarks(fold(field)) : fold(field)).includes(wanted));
}

function intentOf({ blocked, distress, wish, hand }) {
  if (distress) return 'distress';
  if (blocked) return 'blocked';
  if (wish?.work) return 'word';
  if (wish?.greets) return 'greet';
  if (wish?.kind === 'ask' || hand) return 'ask';
  return wish?.group ?? 'chat';
}

/** Nghỉ sau mỗi khúc ngắn: hiểu một câu mất gần 1 ms, dò cả nghìn câu liền thì buổi live đang chạy bị khựng. */
function breather() {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS) return;
    await new Promise((resolve) => setImmediate(resolve));
    since = performance.now();
  };
}

/** Mọi bình luận đã lưu, kèm phần người trực đã duyệt: tìm, lọc, thống kê. */
class CommentArchive {
  /** @param {(comment:string) => object} understand live hiểu bình luận thế nào */
  constructor(history, understand, { page = PAGE, maxScan = MAX_SCAN } = {}) {
    this.history = history;
    this.understand = understand;
    this.page = page;
    this.maxScan = maxScan;
    this.known = new Map(); // người xem hay gõ lại y câu cũ
  }

  read(comment) {
    const text = String(comment || '').trim();
    let reading = this.known.get(text);
    if (!reading) {
      const understood = this.understand(text);
      reading = { kind: classify(understood), intent: intentOf(understood), work: understood.wish?.work?.name ?? '', violation: understood.moderation?.label ?? '' };
      this.known.set(text, reading);
      if (this.known.size > 20000) this.known.delete(this.known.keys().next().value);
    }
    return reading;
  }

  /** Câu ghim của chủ phòng thì live không xét là lời xin, dù trong câu có "xin chữ". */
  readItem({ comment, reading }) {
    return reading === 'pinned' ? { kind: 'chat', intent: 'chat', work: '', violation: '' } : this.read(comment);
  }

  /** Live hiểu đúng ý người duyệt đã ghi không. null: chưa duyệt. Luôn xét câu gốc, vì live nhận đúng câu đó. */
  isRight(item, live = this.readItem(item)) {
    if (!item.intent) return null;
    return item.intent === live.intent && (item.intent !== 'word' || !item.want || fold(item.want) === fold(live.work));
  }

  /**
   * Mới nhất trước.
   * @param {{session?:number, query?:string, status?:string, review?:string, before?:number}} filter
   *   session: 0 là mọi buổi, -1 là những câu tự thêm; status: khóa của STATUS, hoặc "given";
   *   review: "todo", "done", "wrong", "deleted"
   * @returns {Promise<{rows:object[], next:number|null}>} next: truyền vào `before` để lấy tiếp; null là hết
   */
  async browse({ session = 0, query = '', status = '', review = '', before = 0 } = {}) {
    const matches = matcher(query);
    const scanned = this.history.commentsBefore({ sessionId: session, before, limit: this.maxScan });
    const breathe = breather();
    const rows = [];
    for (const item of scanned) {
      if (Boolean(item.deleted) !== (review === 'deleted')) continue;
      if ((review === 'todo' && item.intent) || (['done', 'wrong'].includes(review) && !item.intent)) continue;
      if (status === 'given' && !item.work) continue;
      if (!matches(item.nickname, item.uniqueId, item.comment, item.fixed)) continue;
      await breathe();
      const live = this.readItem(item);
      if (status && status !== 'given' && status !== live.kind) continue;
      const right = this.isRight(item, live);
      if (review === 'wrong' && right) continue;
      const [result = '', reason = ''] = READINGS[item.reading] ?? [];
      rows.push({
        key: item.key, at: item.at, session: item.session, user: item.nickname, uniqueId: item.uniqueId, comment: item.comment,
        fixed: item.fixed, intent: item.intent, want: item.want, note: item.note, deleted: Boolean(item.deleted), right,
        kind: live.kind, understood: STATUS[live.kind], liveIntent: live.intent, liveWork: live.work, violation: live.violation,
        work: item.work, result, reason
      });
      if (rows.length === this.page) return { rows, next: item.id };
    }
    return { rows, next: scanned.length === this.maxScan ? scanned.at(-1).id : null };
  }

  async *all(session) {
    const breathe = breather();
    for (const source of session ? [session] : [0, -1]) {
      for (let before = 0; ;) {
        const items = this.history.commentsBefore({ sessionId: source, before, limit: this.maxScan });
        for (const item of items) {
          await breathe();
          yield item;
        }
        if (items.length < this.maxScan) break;
        before = items.at(-1).id;
      }
    }
  }

  /** Tính lại bằng bộ hiểu đang chạy, nên sửa code xong mở lại là thấy tỉ lệ đúng đổi. */
  async stats(session = 0) {
    const totals = { comments: 0, deleted: 0, reviewed: 0, right: 0 };
    const kinds = Object.fromEntries(Object.keys(STATUS).map((key) => [key, 0]));
    const intents = {};
    const mistakes = new Map();
    const unclear = new Map();
    for await (const item of this.all(session)) {
      if (item.deleted) { totals.deleted += 1; continue; }
      const live = this.readItem(item);
      totals.comments += 1;
      kinds[live.kind] += 1;
      const right = this.isRight(item, live);
      if (right === null) {
        if (!['missed', 'vague'].includes(live.kind)) continue;
        const text = fold(item.comment);
        const group = unclear.get(text) ?? { comment: item.comment, kind: STATUS[live.kind], count: 0 };
        group.count += 1;
        unclear.set(text, group);
        continue;
      }
      totals.reviewed += 1;
      const tally = (intents[item.intent] ??= { total: 0, right: 0 });
      tally.total += 1;
      if (right) { totals.right += 1; tally.right += 1; continue; }
      const pair = `${item.intent}>${live.intent}`;
      const mistake = mistakes.get(pair) ?? { expected: INTENTS[item.intent], got: INTENTS[live.intent], count: 0, samples: new Set() };
      mistake.count += 1;
      if (mistake.samples.size < 5) mistake.samples.add(`${item.comment}${item.want ? ` (đúng: ${item.want}${live.work ? `, live: ${live.work}` : ''})` : ''}`);
      mistakes.set(pair, mistake);
    }
    const most = (map) => [...map.values()].sort((a, b) => b.count - a.count);
    return {
      totals,
      kinds: Object.entries(kinds).map(([key, count]) => ({ key, label: STATUS[key], count })),
      intents: Object.entries(intents).map(([key, tally]) => ({ label: INTENTS[key], ...tally })).sort((a, b) => b.total - a.total),
      mistakes: most(mistakes).map((item) => ({ ...item, samples: [...item.samples] })),
      unclear: most(unclear).slice(0, 20)
    };
  }

  /** Những câu đã duyệt, để tải về hoặc đưa vào việc sửa bộ hiểu. */
  async reviewedRows() {
    const rows = [['Bình luận gốc', 'Câu đã sửa', 'Ý đúng', 'Chữ đúng', 'Live hiểu', 'Chữ live hiểu', 'Kết quả', 'Ghi chú', 'Tên người xem', 'ID TikTok', 'Thời gian']];
    for await (const item of this.all(0)) {
      if (item.deleted || !(item.intent || item.note || item.fixed)) continue;
      const live = this.readItem(item);
      const right = this.isRight(item, live);
      const time = new Date(item.at + 7 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
      rows.push([item.comment, item.fixed, INTENTS[item.intent], item.want, INTENTS[live.intent], live.work,
        right === null ? 'Chưa duyệt' : right ? 'Đúng' : 'Sai', item.note, item.nickname, item.uniqueId, time]);
    }
    return rows.map((row) => row.map((text) => (/^[=+\-@]/.test(text ?? '') ? `'${text}` : text))); // Excel không được coi lời người xem là công thức
  }

  save({ key, comment, nickname, intent = '', want = '', note = '', same = false }) {
    if (intent && !Object.hasOwn(INTENTS, intent)) throw new Error('Ý đúng không hợp lệ');
    const tidy = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    return this.history.saveReview({
      key, comment: tidy(comment, 500), nickname: tidy(nickname, 60), intent, want: intent === 'word' ? tidy(want, 60) : '', note: tidy(note, 500), same
    });
  }
}

module.exports = { CommentArchive, INTENTS, matcher };
