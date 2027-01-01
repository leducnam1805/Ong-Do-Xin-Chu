import { expect, it } from 'bun:test';
import calligraphy from '../lib/calligraphy.cjs';
import taughtLines from '../lib/taught-lines.cjs';

const { TaughtLines } = taughtLines;

it('nhớ câu đã dạy, bỏ qua hoa thường, dấu câu và lời đệm; lần duyệt sau thắng lần trước', () => {
  const row = (comment, intent, speak = null, want = '') => ({ comment, intent, want, speak });
  const taught = new TaughtLines([row('Doosan', 'word', 1, 'Doosan'), row('hi', 'chat'), row('ông vui quá', 'chat', 1), row('nhâth', 'word', null, 'Nhật'), row('mu', 'word', 1, 'Mu'), row('Mu', 'word', 0, 'Mu')]);
  expect(taught.find('doosan đi ạ!')).toEqual({ intent: 'word', want: 'Doosan', speak: true });
  expect(taught.find('Doosan 55')).toBeNull();
  expect(taught.find('hi')).toBeNull(); // chỉ ghi là chuyện trò, chưa dặn đọc
  expect(taught.find('ông vui quá')).toMatchObject({ intent: 'chat', speak: true });
  expect(taught.find('nhâth')).toMatchObject({ want: 'Nhật', speak: false });
  expect(taught.find('mu')).toBeNull(); // đã thôi dặn
  expect(taught.find('😄')).toBeNull();
});

it('hiểu lời xin nói hụt của người xem thật', () => {
  const given = { 'chữ xô': 'Xô', 'chữ trắng ik ạ': 'Trắng', 'chu huy đi chú': 'Huy', 'chu phúc đi chú': 'Phúc', '@FC Mobile VN ZERO thảo ạ': 'Thảo' };
  for (const [comment, name] of Object.entries(given)) expect(calligraphy.readWish(comment.replace('@', ''), comment)?.work?.name).toBe(name);
  for (const comment of ['chữ đẹp quá', 'chữ gì vậy', 'chữ này là gì', 'chữ ông xấu', 'cam on chú', '@FC Mobile VN ZERO cho']) expect(calligraphy.readWish(comment.replace('@', ''), comment)).toBeNull();
});
