import { describe, expect, it } from 'bun:test';
import keepsakes from '../lib/keepsakes.cjs';
import { fileNameOf, wrapText } from '../public/js/keepsake.js';

const { PAGE, listKeepsakes } = keepsakes;
const row = (id, rest = {}) => ({ id, at: 1000, writtenAt: 2000, uniqueId: `u${id}`, nickname: 'Ngọc Lan', work: 'Phúc', tier: 0, channel: 'kenh', picture: null, ...rest });
const drawn = { work: { name: 'nisa', kind: 'latin' }, user: 'Nisa', tier: 1, blessing: 'Chúc con vui.' };

describe('Danh sách bức chữ để vẽ ảnh', () => {
  it('trả đúng bức đã lưu, kèm lúc viết xong và tên kênh', () => {
    expect(listKeepsakes([row(1, { picture: JSON.stringify(drawn) })], {}).rows).toEqual([{ id: 1, at: 2000, channel: 'kenh', ...drawn }]);
  });

  it('buổi cũ: dựng lại từ tên chữ, tên khách qua bộ lọc, bỏ chữ không dựng đúng được', () => {
    const { rows } = listKeepsakes([row(3), row(2, { work: 'Tú' }), row(1, { work: 'const' })], { nameOf: () => 'đã lọc' });
    expect(rows.map(({ work, user, rebuilt }) => [work.name, user, rebuilt])).toEqual([['Phúc', 'đã lọc', true], ['Tú', 'đã lọc', true]]);
  });

  it('tìm theo tên khách, tài khoản hoặc chữ, không cần dấu', () => {
    const rows = [row(3, { nickname: 'Đức Thuận' }), row(2), row(1, { work: 'Lộc' })];
    const ids = (query) => listKeepsakes(rows, { query }).rows.map(({ id }) => id);
    expect([ids('duc thuan'), ids('ngoc'), ids('lộc'), ids('u2'), ids('không có')]).toEqual([[3], [2, 1], [1], [2], []]);
  });

  it('chia trang không sót, không trùng', () => {
    const rows = Array.from({ length: PAGE + 3 }, (_, at) => row(PAGE + 3 - at));
    const first = listKeepsakes(rows, {});
    const second = listKeepsakes(rows, { before: first.next });
    expect([...first.rows, ...second.rows].map(({ id }) => id)).toEqual(rows.map(({ id }) => id));
    expect(second.next).toBe(0);
  });
});

describe('Vẽ ảnh bức chữ', () => {
  it('ngắt dòng vừa bề rộng, cắt cả từ quá dài', () => {
    expect(wrapText('một hai abcdefghijkl ba', 7, (text) => text.length)).toEqual(['một hai', 'abcdefg', 'hijkl', 'ba']);
  });

  it('tên file không dấu, bỏ tên khách khi ảnh không ghi tên', () => {
    const item = { id: 7, user: 'Đức Thuận 🎉/..', work: { name: 'Bình An' } };
    expect(fileNameOf(item)).toBe('chu-binh-an-tang-duc-thuan-7.png');
    expect(fileNameOf(item, false)).toBe('chu-binh-an-7.png');
    expect(fileNameOf({ id: 8, user: '', work: { name: '=>' } })).toBe('chu-ong-do-8.png');
  });
});
