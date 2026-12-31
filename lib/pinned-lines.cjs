'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeWords } = require('./comment-text.cjs');

const MAX_LENGTH = 150;
const CUT_LENGTH = 40; // TikTok cắt bớt câu dài thì phần đầu chừng này ký tự là đủ nhận ra

// Câu mẫu lúc chưa sửa gì. Nói đúng những gì live đang làm: đổi luật chơi thì sửa cả ở đây.
const SAMPLES = [
  'Muốn xin chữ thì gõ tên mình hoặc chữ mình thích, ví dụ: xin chữ An. Miễn phí!',
  'Chưa biết xin chữ gì? Cứ gõ điều mong: thi đỗ, bình an, buôn may bán đắt.',
  'Gõ một lần rồi chờ ông đồ viết lần lượt nhé. Mỗi người một chữ trong 10 phút.',
  'Thả tim để mài mực: đủ 1.000 tim, ông đồ viết tặng cả phòng một bức.',
  'Bình luận lịch sự giúp ông đồ nhé. Lời tục, chửi bới sẽ bị khóa nick.'
];

/**
 * Những câu chủ phòng soạn sẵn để chép, rồi tự dán và ghim trong TikTok. Phần mềm này không đăng thay.
 * Câu hướng dẫn thường có "xin chữ", nên live cũng dùng danh sách này để không tưởng chủ phòng đang xin.
 */
class PinnedLines {
  constructor(file) {
    this.file = file;
    this.lines = SAMPLES.map((text, at) => ({ id: at + 1, text }));
    if (!fs.existsSync(file)) return;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(saved) || !saved.every((line) => line?.id && typeof line.text === 'string')) throw new Error('sai định dạng');
      this.lines = saved;
    } catch (err) {
      const kept = `${file}.hong`;
      fs.renameSync(file, kept);
      console.warn(`[Câu ghim] Không đọc được danh sách (${err.message}). Bản cũ giữ ở ${kept}`);
    }
  }

  /** @param {{id?:number, text:string}} change không có id là thêm câu */
  save({ id, text }) {
    const clean = String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!clean) throw new Error('Câu đang trống');
    if (clean.length > MAX_LENGTH) throw new Error(`Câu dài quá ${MAX_LENGTH} ký tự`);
    if (id && !this.lines.some((line) => line.id === id)) throw new Error('Câu này không còn, hãy tải lại trang');
    if (id) return this.write(this.lines.map((line) => (line.id === id ? { id, text: clean } : line)));
    return this.write([...this.lines, { id: Math.max(0, ...this.lines.map((line) => line.id)) + 1, text: clean }]);
  }

  remove(id) {
    return this.write(this.lines.filter((line) => line.id !== id));
  }

  /** Ghi được ra file rồi mới đổi danh sách đang dùng. */
  write(lines) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const draft = `${this.file}.tmp`;
    fs.writeFileSync(draft, JSON.stringify(lines, null, 2), 'utf8');
    fs.renameSync(draft, this.file);
    this.lines = lines;
    return lines;
  }

  /** Bỏ qua hoa thường, dấu câu và biểu tượng, vì lúc dán chủ phòng hay thêm vào. */
  has(comment) {
    const words = normalizeWords(comment);
    return Boolean(words) && this.lines.some(({ text }) => {
      const line = normalizeWords(text);
      return line === words || (words.length >= CUT_LENGTH && line.startsWith(words));
    });
  }
}

module.exports = { PinnedLines, MAX_LENGTH };
