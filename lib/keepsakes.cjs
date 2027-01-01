'use strict';

/**
 * Những bức chữ đã tặng, để vẽ lại thành ảnh ở trang quản trị.
 * Chỉ trả dữ liệu để vẽ; ảnh do trình duyệt của người trực vẽ ra (public/js/keepsake.js), không đưa đi đâu.
 */
const { WORKS, readWish, publicWork } = require('./calligraphy.cjs');
const { normalizeWords, stripMarks } = require('./comment-text.cjs');

const PAGE = 24;
const fold = (text) => stripMarks(normalizeWords(text));

/** Các buổi cũ chỉ lưu tên chữ. Chữ lập trình thì tên không đủ để biết của ngôn ngữ nào, nên bỏ qua. */
function rebuildWork(name) {
  const known = WORKS.find((work) => work.name === name) ?? readWish(`xin chữ ${name}`)?.work;
  return known?.name === name && known.kind !== 'code' ? publicWork(known) : null;
}

function pictureOf(row, nameOf) {
  const shared = { id: row.id, at: row.writtenAt ?? row.at, channel: row.channel };
  if (row.picture) return { ...shared, ...JSON.parse(row.picture) };
  const work = rebuildWork(row.work);
  return work && { ...shared, work, user: nameOf(row.nickname), tier: row.tier, blessing: '', rebuilt: true };
}

/**
 * @param {object[]} rows các dòng chữ đã tặng, mới nhất trước
 * @param {(nickname:string) => string} nameOf tên được phép hiện, như trên live
 * @returns {{rows:object[], next:number}} next: hỏi tiếp từ mã này, 0 là hết
 */
function listKeepsakes(rows, { query = '', before = 0, nameOf = String }) {
  const wanted = fold(query);
  const found = [];
  for (const row of rows) {
    if (before && row.id >= before) continue;
    if (wanted && ![row.nickname, row.uniqueId, row.work].some((text) => fold(text).includes(wanted))) continue;
    const picture = pictureOf(row, nameOf);
    if (!picture) continue;
    if (found.length === PAGE) return { rows: found, next: found.at(-1).id };
    found.push(picture);
  }
  return { rows: found, next: 0 };
}

module.exports = { listKeepsakes, PAGE };
