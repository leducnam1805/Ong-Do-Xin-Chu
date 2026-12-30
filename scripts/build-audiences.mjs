/**
 * Đọc docs/DANH-SACH-DOI-TUONG-XIN-CHU.xlsx, ghi lib/audiences.json và lib/code-words.json.
 * Chạy lại sau khi sửa file Excel:
 *   bun install --no-save read-excel-file@9.3.32 && node scripts/build-audiences.mjs
 * Đối tượng mới còn cần từ khóa nhận ra trong lib/audience-keywords.cjs.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readSheet } from 'read-excel-file/node';

const source = fileURLToPath(new URL('../docs/DANH-SACH-DOI-TUONG-XIN-CHU.xlsx', import.meta.url));
const HAN = /\p{Script=Han}/u;

async function rows(sheet) {
  // trim: false để giữ đúng ký hiệu; ô trống là null.
  const [head, ...body] = await readSheet(source, sheet, { trim: false });
  const text = (value) => (value === null || value === undefined ? '' : String(value).trim());
  return body.map((row) => Object.fromEntries(head.map((name, i) => [text(name), text(row[i])])))
    .filter((row) => row.STT);
}
// Các chữ trong một ô cách nhau bằng dấu phẩy; "( , )" là một chữ nên không tách trong ngoặc.
const list = (cell) => cell.split(/,\s+(?![^(]*\))/).map((item) => item.trim()).filter(Boolean);
const hanName = (item) => item.replace(/\s*\p{Script=Han}+$/u, '');

const audiences = (await rows('Đối tượng xin chữ')).map((row) => {
  const words = [...list(row['Chữ hợp nhất']), ...list(row['Chữ khác cũng hợp'])];
  const more = list(row['Chữ nên thêm (live chưa có)']).filter((item) => HAN.test(item));
  const code = words.filter((item) => !HAN.test(item));
  return {
    group: row['Nhóm'],
    name: row['Đối tượng'],
    words: [...words.filter((item) => HAN.test(item)), ...more].map(hanName),
    ...(code.length && { code }),
    sample: row['Câu bình luận mẫu']
  };
});
const codeWords = (await rows('Chữ lập trình')).map((row) => ({
  lang: row['Ngôn ngữ'], text: row['Chữ'], type: row['Loại'], say: row['Gợi ý đọc'],
  example: row['Ví dụ khai báo'], blessing: row['Lời ông đồ tặng (gợi ý)']
}));

const write = (file, items) => {
  const body = items.map((item) => `  ${JSON.stringify(item)}`).join(',\n');
  writeFileSync(new URL(`../lib/${file}`, import.meta.url), `[\n${body}\n]\n`);
  console.log(`Đã ghi ${items.length} mục vào lib/${file}.`);
};
write('audiences.json', audiences);
write('code-words.json', codeWords);
