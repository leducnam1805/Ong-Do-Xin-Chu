'use strict';

const { normalizeWords } = require('./comment-text.cjs');

const POLITE = /(?: (?:ạ+|a|ah|ak|nha|nhé|nhe|đi|ik|với|ơi))+$/;
/** Hai câu chỉ khác hoa thường, dấu câu hay lời đệm cuối câu thì coi là một. */
const keyOf = (comment) => normalizeWords(comment).replace(POLITE, '');

/** Ý của người duyệt mà live làm theo được. Những ý khác (trò chuyện, vi phạm) thì không thành lượt viết chữ. */
const isRequest = (intent) => Boolean(intent) && !['chat', 'blocked', 'distress'].includes(intent);

/**
 * Những câu người trực đã dạy, lấy từ phần duyệt bình luận: gặp lại thì live làm theo, không phải nhắc nữa.
 * speak: người trực bấm "Đúng, đọc lên". Câu chỉ được sửa ý thì live hiểu theo ý đã sửa, còn luật chờ lượt vẫn như thường.
 */
class TaughtLines {
  constructor(rows = []) {
    this.load(rows);
  }

  /** @param {{comment:string, intent:string, want:string, speak:number|null}[]} rows theo thứ tự duyệt, dòng sau thắng dòng trước */
  load(rows) {
    this.lines = new Map();
    for (const { comment, intent, want, speak } of rows) {
      const key = keyOf(comment);
      if (!key) continue;
      if (speak === 1 || (speak === null && isRequest(intent))) this.lines.set(key, { intent, want, speak: speak === 1 });
      else this.lines.delete(key);
    }
  }

  find(comment) {
    return this.lines.get(keyOf(comment)) ?? null;
  }
}

module.exports = { TaughtLines, isRequest, keyOf };
