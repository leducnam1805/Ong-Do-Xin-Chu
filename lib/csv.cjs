'use strict';

const { listSeparator } = require('./comment-files.cjs');

/** Đọc CSV có dấu ngoặc kép. Excel lưu lại có thể đổi dấu ngăn cách sang ";". */
function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, '');
  const head = source.slice(0, source.search(/\r?\n|$/));
  const separator = head.split(';').length > head.split(',').length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  endRow();
  return rows;
}

const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

/** BOM và dấu ngăn cách theo máy, để Excel mở lên là đúng tiếng Việt và đúng cột. */
function toCsv(rows, separator = listSeparator()) {
  return `\uFEFF${rows.map((row) => `${row.map(quote).join(separator)}\r\n`).join('')}`;
}

module.exports = { parseCsv, toCsv };
