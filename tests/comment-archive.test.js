import { afterAll, describe, expect, it } from 'bun:test';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import archiveLib from '../lib/comment-archive.cjs';
import csv from '../lib/csv.cjs';
import liveHistory from '../lib/live-history.cjs';
import policy from '../lib/policy-file.cjs';

const { CommentArchive, matcher } = archiveLib;
const { parseCsv, toCsv } = csv;
const dir = mkdtempSync(path.join(tmpdir(), 'tong-hop-'));
const opened = [];
afterAll(() => {
  for (const history of opened) history.close();
  rmSync(dir, { recursive: true, force: true });
});

let nextId = 0;
/** Hiểu "xin X" là xin đích danh chữ X. */
const understand = (raw) => ({
  clean: raw, wish: raw.startsWith('xin ') ? { kind: 'named', group: 'word', work: { name: raw.slice(4) } } : null,
  blocked: raw === 'bậy', moderation: raw === 'bậy' ? { label: 'Lời tục' } : null
});
function open(options) {
  const history = new liveHistory.LiveHistory(path.join(dir, `${opened.length}.sqlite`));
  opened.push(history);
  const room = (roomId) => {
    const connection = Object.assign(new EventEmitter(), { roomId });
    history.attach(connection, `kenh_${roomId}`);
    return (name, content) => connection.emit('chat', { common: { msgId: String(++nextId) }, user: { id: name, displayId: name, nickname: name }, content });
  };
  return { history, room, archive: new CommentArchive(history, understand, options) };
}
const texts = async (archive, filter) => (await archive.browse(filter)).rows.map(({ comment }) => comment);

describe('bình luận của mọi buổi live', () => {
  const { history, room, archive } = open();
  const first = room('1');
  first('Đạt', 'xin An');
  history.recordCalligraphy({ uniqueId: 'Đạt', nickname: 'Đạt', comment: 'xin An', work: 'An', tier: 0, coins: 0 });
  first('Lan', 'bậy');
  room('2')('Hà', 'chào ông');

  it('gộp các buổi, mới nhất trước, và lọc được', async () => {
    expect(await texts(archive)).toEqual(['chào ông', 'bậy', 'xin An']);
    const { id } = history.commentSessions().find(({ username }) => username === 'kenh_1');
    expect(await texts(archive, { session: id })).toEqual(['bậy', 'xin An']);
    expect((await archive.browse({ status: 'blocked' })).rows).toMatchObject([{ comment: 'bậy', understood: 'Bị lọc', violation: 'Lời tục' }]);
    expect((await archive.browse({ status: 'given' })).rows).toMatchObject([{ work: 'An', result: 'Đang chờ' }]);
    expect(await texts(archive, { query: 'dat' })).toEqual(['xin An']);
    expect(await texts(archive, { query: 'CHÀO  ông' })).toEqual(['chào ông']);
  });

  it('lấy tiếp từng khúc thì không sót, không trùng', async () => {
    for (const options of [{ page: 1, maxScan: 10 }, { page: 10, maxScan: 1 }]) {
      const small = new CommentArchive(history, understand, options);
      const all = [];
      for (let before = 0; before !== null;) {
        const { rows, next } = await small.browse({ before });
        all.push(...rows.map(({ comment }) => comment));
        before = next;
      }
      expect(all).toEqual(['chào ông', 'bậy', 'xin An']);
      expect((await small.stats()).totals.comments).toBe(3);
    }
  });
});

describe('bình luận đi đâu', () => {
  const { history, room, archive } = open();
  const say = room('1');
  const marked = (name, text, reading) => { say(name, text); if (reading) history.markReading(history.lastCommentId, reading); };
  say('a', 'xin An');
  const given = history.recordCalligraphy({ uniqueId: 'a', nickname: 'a', comment: 'xin An', work: 'An', tier: 0, coins: 0 });
  marked('b', 'xin Lộc', 'again');
  marked('c', 'chào ông', 'chat');
  marked('d', 'bậy'); // live cũ chưa ghi lý do
  marked('e', '[nhãn dán]');
  marked('f', 'xin Tài'); // không biết đã đọc chưa
  marked('g', 'xin Phúc');
  archive.save({ comment: 'câu mẫu' });

  it('đã loại trừ kèm lý do, không lẫn câu không rõ', async () => {
    const [last] = (await archive.browse()).rows;
    history.setReviewDeleted(last.key, true);
    const { rows } = await archive.browse({ outcome: 'excluded' });
    expect(rows.map(({ comment, reason }) => [comment, reason])).toEqual([
      ['xin Phúc', 'Người trực đã xóa khỏi danh sách'], ['[nhãn dán]', 'Chỉ gửi nhãn dán'], ['bậy', 'Bị bộ lọc chặn'],
      ['chào ông', 'Trò chuyện, không phải lời xin chữ'], ['xin Lộc', 'Gõ lại điều vừa xin: chữ đó đang chờ viết hoặc đã viết rồi']
    ]);
    expect(await texts(archive, { outcome: 'again' })).toEqual(['xin Lộc']);
    expect(await texts(archive, { outcome: 'deleted' })).toEqual(['xin Phúc']);
    expect(await texts(archive, { outcome: 'waiting' })).toEqual(['xin An']);
    expect(await texts(archive, { outcome: 'unrecorded' })).toEqual(['xin Tài']);
    expect(await texts(archive, { session: -1, outcome: 'excluded' })).toEqual([]);
  });

  it('đã nói, và thống kê khớp với các danh sách', async () => {
    history.recordSpoken({ turnId: 't1', kind: 'ask', user: 'a', text: 'xin An', result: 'read', calligraphyId: given });
    history.recordSpoken({ turnId: 't1', kind: 'gift', user: 'a', text: 'Lão tặng con chữ An', result: 'late', calligraphyId: given });
    expect(archive.spoken().rows).toMatchObject([{ text: 'Lão tặng con chữ An', read: false }, { text: 'xin An', user: 'a', read: true, result: 'Đã đọc' }]);
    expect(archive.spoken({ result: 'read', query: 'an' }).rows).toHaveLength(1);
    expect(archive.spoken({ kind: 'gift' }).rows).toHaveLength(1);
    expect(archive.spoken({ session: 99 }).rows).toEqual([]);
    const { outcomes, excluded, spoken } = await archive.stats();
    expect(outcomes).toEqual({ all: 7, read: 1, waiting: 0, unrecorded: 1, excluded: 5 });
    expect(excluded.every(({ count }) => count === 1)).toBe(true);
    expect(spoken).toMatchObject([{ kind: 'ask', read: 1, dropped: 0 }, { kind: 'gift', read: 0, dropped: 1 }]);
  });
});

describe('duyệt bình luận', () => {
  it('ghi ý đúng cho cả câu giống hệt, và giữ nguyên câu gốc', async () => {
    const { room, archive } = open();
    const say = room('1');
    for (const name of ['a', 'b', 'c']) say(name, 'my đi');
    say('d', 'xin Đạt');
    const [right, latest] = (await archive.browse()).rows;
    expect(archive.save({ key: latest.key, comment: 'My đi', intent: 'word', want: 'My', same: true })).toEqual({ key: latest.key, same: 2 });
    archive.save({ key: right.key, comment: right.comment, intent: right.liveIntent, want: right.liveWork });
    const { rows } = await archive.browse({ review: 'wrong' });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ comment: 'my đi', fixed: 'My đi', want: 'My', right: false });
    expect(rows[1]).toMatchObject({ comment: 'my đi', fixed: '', want: 'My' });
    expect(await texts(archive, { review: 'todo' })).toEqual([]);

    const stats = await archive.stats();
    expect(stats.totals).toEqual({ comments: 4, deleted: 0, reviewed: 4, right: 1 });
    expect(stats.mistakes).toMatchObject([{ got: 'Trò chuyện, không xin chữ', count: 3, samples: ['my đi (đúng: My)'] }]);
    const table = await archive.reviewedRows();
    expect(table).toHaveLength(5);
    expect(table[1].slice(0, 7)).toEqual(['xin Đạt', '', 'Xin đích danh một chữ hoặc tên', 'Đạt', 'Xin đích danh một chữ hoặc tên', 'Đạt', 'Đúng']);
  });

  it('đúng ý mà sai chữ thì vẫn là sai', async () => {
    const { archive } = open();
    archive.save({ comment: 'xin My ạ', intent: 'word', want: 'My' });
    expect((await archive.browse({ session: -1 })).rows[0].right).toBe(false);
  });

  it('thêm, sửa, xóa và khôi phục; câu đã xóa không tính vào thống kê', async () => {
    const { history, room, archive } = open();
    room('1')('a', 'xin An');
    const { key } = archive.save({ comment: 'xin Lộc', nickname: 'Mẫu', intent: 'word', want: 'Lộc' });
    archive.save({ key, comment: 'xin Tài', nickname: 'Mẫu', intent: 'word', want: 'Tài' });
    expect((await archive.browse({ session: -1 })).rows).toMatchObject([{ key, comment: 'xin Tài', user: 'Mẫu', right: true }]);
    const [live] = (await archive.browse()).rows;
    for (const item of [key, live.key]) history.setReviewDeleted(item, true);
    expect(await texts(archive)).toEqual([]);
    expect(await texts(archive, { review: 'deleted' })).toEqual(['xin An']);
    expect((await archive.stats()).totals).toMatchObject({ comments: 0, deleted: 2 });
    history.setReviewDeleted(live.key, false);
    expect(await texts(archive)).toEqual(['xin An']);
  });

  it('từ chối dữ liệu sai', () => {
    const { archive } = open();
    expect(() => archive.save({ comment: ' ' })).toThrow('Chưa có nội dung');
    expect(() => archive.save({ comment: 'a', intent: 'toString' })).toThrow('không hợp lệ');
    expect(() => archive.save({ key: 'e99', comment: 'a' })).toThrow('Không tìm thấy');
  });
});

describe('file chính sách', () => {
  const original = path.join(import.meta.dir, '..', 'docs', 'CHINH-SACH-TIKTOK.csv');

  it('đọc đủ mọi dòng, và ghi ra rồi đọc lại vẫn y nguyên', () => {
    const rows = parseCsv(readFileSync(original, 'utf8'));
    expect(rows).toHaveLength(178);
    expect(rows.every((row) => row.length === 7)).toBe(true);
    for (const separator of [',', ';']) expect(parseCsv(toCsv(rows, separator))).toEqual(rows);
    expect(parseCsv('\uFEFF"a","b"\r\n"x, ""y""","1\n2"\r\n')).toEqual([['a', 'b'], ['x, "y"', '1\n2']]);
  });

  it('thêm, sửa, xóa vào bản riêng, không đụng bản gốc', () => {
    const before = readFileSync(original, 'utf8');
    const file = new policy.PolicyFile(original, path.join(dir, 'data', 'chinh-sach.csv'));
    expect(file.read().edited).toBe(false);
    expect(file.save({ values: { 'Loại': 'Từ lọc tự soạn', 'Nội dung hoặc từ': 'từ "mới"' } }).rows.at(-1).slice(0, 4)).toEqual(['178', 'Từ lọc tự soạn', '', 'từ "mới"']);
    expect(file.save({ id: '178', values: { 'Ghi chú': 'xem lại', 'STT': '1' } }).rows.at(-1)).toEqual(['178', 'Từ lọc tự soạn', '', 'từ "mới"', '', 'xem lại', '']);
    expect(file.remove('5').rows).toHaveLength(177);
    expect(() => file.remove('5')).toThrow('không còn trong bảng');
    expect(() => file.save({ values: {} })).toThrow('trống');
    expect(readFileSync(original, 'utf8')).toBe(before);
  });
});

it('gõ có dấu thì phân biệt dấu, gõ không dấu thì không', () => {
  expect(matcher('đạt')('Dat')).toBe(false);
  expect(matcher('dat')('Đạt')).toBe(true);
});
