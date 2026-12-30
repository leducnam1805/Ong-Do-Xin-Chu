'use strict';

const fs = require('fs');
const path = require('path');
const { parseCsv, toCsv } = require('./csv.cjs');

/**
 * Bảng chính sách. Bản gốc nằm trong docs và đi theo git; sửa trên trang thì ghi vào bản riêng
 * trong data, để git pull không bao giờ vướng file người dùng đã sửa.
 */
class PolicyFile {
  constructor(original, edited) {
    this.original = original;
    this.edited = edited;
  }

  read() {
    const edited = fs.existsSync(this.edited);
    const [columns = [], ...rows] = parseCsv(fs.readFileSync(edited ? this.edited : this.original, 'utf8'));
    return { columns, rows: rows.map((row) => columns.map((_, at) => row[at] ?? '')), edited };
  }

  write(columns, rows) {
    fs.mkdirSync(path.dirname(this.edited), { recursive: true });
    const draft = `${this.edited}.tmp`;
    fs.writeFileSync(draft, toCsv([columns, ...rows]), 'utf8');
    fs.renameSync(draft, this.edited);
    return this.read();
  }

  /** Dòng được nhận ra bằng số thứ tự, là cột đầu tiên. */
  indexOf(rows, id) {
    const at = rows.findIndex((row) => row[0] === String(id));
    if (at < 0) throw new Error('Dòng này không còn trong bảng, hãy tải lại trang');
    return at;
  }

  /** @param {{id?:string, values:object}} change values: tên cột -> nội dung; không có id là thêm dòng */
  save({ id, values = {} }) {
    const { columns, rows } = this.read();
    const old = id ? rows[this.indexOf(rows, id)] : columns.map(() => '');
    const row = columns.map((name, at) => (at > 0 && name in values ? String(values[name] ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000) : old[at]));
    if (!row.slice(1).some(Boolean)) throw new Error('Dòng đang trống');
    if (id) rows[this.indexOf(rows, id)] = row;
    else {
      row[0] = String(Math.max(0, ...rows.map(([number]) => Number(number) || 0)) + 1);
      rows.push(row);
    }
    return this.write(columns, rows);
  }

  remove(id) {
    const { columns, rows } = this.read();
    rows.splice(this.indexOf(rows, id), 1);
    return this.write(columns, rows);
  }
}

module.exports = { PolicyFile };
