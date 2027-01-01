import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { TurnQueue, linesOf } from '../public/js/calligraphy-queue.js';
import liveDesk from '../lib/live-desk.cjs';

const { LiveDesk } = liveDesk;
// Dưới 32768 và khác khoảng của calligraphy-server.test.js, để không trùng cổng.
const port = 26000 + (process.pid % 6000);
let dir;
let server;
let socket;
let nextId = 0;
const events = [];
const controls = [];

const rpc = async (method, params = {}) => {
  const res = await fetch(`http://localhost:${port}/rpc`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  return res.json();
};
const chat = (name, content) => {
  const data = { common: { msgId: String(++nextId) }, user: { id: name, displayId: name, nickname: name }, content };
  server.stdin.write(`${JSON.stringify({ event: 'CHAT', data })}\n`);
  server.stdin.flush();
};
async function waitFor(check, ms = 3000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const found = await check();
    if (found) return found;
    await Bun.sleep(20);
  }
  throw new Error('Chờ quá lâu');
}
const board = async () => (await rpc('ongdo.desk')).result;
const rowOf = (name) => waitFor(async () => (await board()).comments.find((item) => item.user === name));
const eventsOf = (name) => events.filter((event) => event.user === name);

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'ban-truc-'));
  server = Bun.spawn(['bun', '--preload', './tests/fixtures/fake-tiktok.mjs', 'server.js'], {
    cwd: path.join(import.meta.dir, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, DISABLE_ZEROTTS_WORKER: '1', DISABLE_TIKTOK_AUTOCONNECT: '1' },
    stdin: 'pipe', stdout: 'ignore', stderr: 'inherit'
  });
  await waitFor(() => fetch(`http://localhost:${port}/api/state`).then((res) => res.ok, () => false), 8000);
  socket = new WebSocket(`ws://localhost:${port}/ws`);
  socket.onmessage = ({ data }) => {
    const { method, params } = JSON.parse(data);
    if (method === 'ongdo.event') events.push(params.event);
    if (method === 'ongdo.control') controls.push(params);
  };
  await new Promise((resolve) => { socket.onopen = resolve; });
  await rpc('live.connect', { username: 'kenh_thu' });
});

afterAll(async () => {
  socket?.close();
  server.kill();
  await server.exited;
  rmSync(dir, { recursive: true, force: true });
});

describe('bàn của người trực live', () => {
  it('bấm Đúng thì câu bị loại được vào live, và lần sau gặp lại thì tự được', async () => {
    chat('Lạ', 'Doosan');
    const { key } = await rowOf('Lạ');
    expect(eventsOf('Lạ')).toHaveLength(0);
    expect((await rpc('ongdo.review.approve', { key })).result).toMatchObject({ now: true, intent: 'word', want: 'Doosan' });
    expect(await waitFor(() => eventsOf('Lạ')[0])).toMatchObject({ type: 'calligraphy', work: { name: 'Doosan' } });
    expect(await rowOf('Lạ')).toMatchObject({ stage: 'waiting', key: '' });
    chat('Lạ Hai', 'doosan ạ');
    expect(await waitFor(() => eventsOf('Lạ Hai')[0])).toMatchObject({ work: { name: 'Doosan' } });

    await rpc('ongdo.review.forget', { key });
    chat('Lạ Ba', 'Doosan');
    expect(await rowOf('Lạ Ba')).toMatchObject({ stage: '', key: expect.stringMatching(/^e/) });

    // Sửa ý đúng mà không dặn đọc: live vẫn hiểu theo ý đã sửa.
    await rpc('ongdo.review.save', { key: (await rowOf('Lạ Ba')).key, comment: 'Doosan', intent: 'word', want: 'Bảo Vy' });
    chat('Lạ Bốn', 'Doosan');
    expect(await waitFor(() => eventsOf('Lạ Bốn')[0])).toMatchObject({ work: { name: 'Bảo Vy' } });
  });

  it('chuyện trò được dặn đọc thì chỉ đọc lên, không thành lượt viết chữ; lời vi phạm thì không', async () => {
    chat('Khen', 'ông đẹp trai');
    const { key } = await rowOf('Khen');
    expect((await rpc('ongdo.review.approve', { key })).result).toMatchObject({ now: true, intent: 'chat' });
    await waitFor(async () => (await rowOf('Khen')).status.includes('không tạo')); // phép thử này tắt giọng đọc
    chat('Khen Hai', 'ông đẹp trai ạ');
    await waitFor(async () => (await rowOf('Khen Hai')).status.includes('không tạo'));
    expect([...eventsOf('Khen'), ...eventsOf('Khen Hai')]).toHaveLength(0);
    chat('Bậy', 'địt mẹ');
    await rowOf('Bậy');
    const { rows } = await fetch(`http://localhost:${port}/api/comments?outcome=blocked`).then((res) => res.json());
    expect(rows[0]).toMatchObject({ user: 'Bậy', plan: null });
    expect((await rpc('ongdo.review.approve', { key: rows[0].key })).error.message).toContain('bộ lọc');
  });

  it('đã có chữ thì được xin thêm khi ít người chờ, đông thì không', async () => {
    chat('Xin Thêm', 'xin chữ Lộc');
    const first = await waitFor(() => eventsOf('Xin Thêm')[0]);
    for (const { id } of [...events]) await rpc('ongdo.turnStarted', { id });
    await Bun.sleep(900);
    chat('Xin Thêm', 'xin chữ Lộc');
    await Bun.sleep(200);
    expect(eventsOf('Xin Thêm')).toHaveLength(1); // gõ lại y câu cũ
    chat('Xin Thêm', 'xin chữ Thọ');
    const second = await waitFor(() => eventsOf('Xin Thêm')[1]);
    expect(second).toMatchObject({ type: 'calligraphy', work: { name: 'Thọ' } });
    expect(second.id).not.toBe(first.id);
    await rpc('ongdo.turnStarted', { id: second.id });
    for (const name of ['Đông A', 'Đông B', 'Đông C']) chat(name, 'xin chữ An');
    await waitFor(() => eventsOf('Đông C')[0]);
    await Bun.sleep(900);
    chat('Xin Thêm', 'xin chữ Phúc');
    await waitFor(async () => (await rowOf('Xin Thêm')).status.includes('nhiều người đang chờ'));
    for (const name of ['Đông A', 'Đông B', 'Đông C']) await rpc('ongdo.turnStarted', { id: eventsOf(name)[0].id });
  });

  it('hiện bình luận kèm chữ đang chờ, và chỉ gửi lại khi có gì mới', async () => {
    chat('Minh', 'xin chữ an');
    chat('Khách', 'chào mọi người');
    expect(await rowOf('Minh')).toMatchObject({ comment: 'xin chữ an', live: true, stage: 'waiting', status: 'Đang chờ viết chữ An' });
    expect(await rowOf('Khách')).toMatchObject({ stage: '', look: false });
    const { version, comments, screens } = await board();
    expect(screens).toBe(1);
    expect(comments[0].user).toBe('Khách');
    expect((await rpc('ongdo.desk', { version })).result).toEqual({ version, screens: 1 });
  });

  it('theo lượt từ lúc viết tới lúc đọc xong', async () => {
    chat('Theo Dõi', 'xin chữ phúc');
    await rowOf('Theo Dõi');
    const { id } = eventsOf('Theo Dõi')[0];
    const line = { id, kind: 'ask', user: 'Theo Dõi', text: 'xin chữ phúc.' };
    await rpc('ongdo.turnStarted', { id });
    await rpc('ongdo.speaking', line);
    expect((await board()).speaking).toMatchObject({ turnId: id, text: 'xin chữ phúc.' });
    await rpc('ongdo.spoken', { ...line, result: 'read', voice: 'maiphuong' });
    await rpc('ongdo.spoken', { ...line, result: 'late' }); // màn hình live thứ hai không đọc kịp
    await rpc('ongdo.turnWritten', { id });
    const { speaking, spoken } = await board();
    expect(speaking).toBeNull();
    expect(spoken.filter(({ user }) => user === 'Theo Dõi')).toMatchObject([{ text: 'xin chữ phúc.', result: 'read', outcome: 'Đã đọc' }]);
    expect(await rowOf('Theo Dõi')).toMatchObject({ stage: 'done', status: 'Đã cho chữ Phúc' });
  });

  it('hiện các câu đang chờ nói do màn hình live báo, kèm nút cho lượt còn chờ', async () => {
    chat('Chờ Nói', 'xin chữ thọ');
    const { id: commentId } = await rowOf('Chờ Nói');
    const { id } = eventsOf('Chờ Nói')[0];
    const lines = [{ kind: 'ask', text: 'xin chữ thọ' }, { kind: 'lạ', text: 'bỏ' }];
    await rpc('ongdo.waitingLines', { turns: [{ id: 'tay_1', user: '', lines: [{ kind: 'manual', text: 'Lão chào' }] }, { id, user: 'Chờ Nói', lines }, null] });
    expect((await board()).waiting).toEqual([
      { id: 'tay_1', user: '', work: '', commentId: '', lines: [{ label: 'Người trực cho đọc', text: 'Lão chào' }] },
      { id, user: 'Chờ Nói', work: 'Thọ', commentId, lines: [{ label: 'Khách tự nói bình luận', text: 'xin chữ thọ' }] }
    ]);
    await rpc('ongdo.turnStarted', { id });
    expect((await board()).waiting[1].commentId).toBe('');
    await rpc('ongdo.waitingLines', { turns: [] });
    expect((await board()).waiting).toEqual([]);
  });

  it('đổi chữ của lượt đang chờ, không thêm lượt', async () => {
    chat('Đổi Giúp', 'xin chữ lộc');
    const { id } = await rowOf('Đổi Giúp');
    expect((await rpc('ongdo.desk.give', { id, word: 'Trúc' })).result.comments.find((item) => item.id === id)).toMatchObject({ status: 'Đang chờ viết chữ Trúc' });
    const [first, change] = await waitFor(() => eventsOf('Đổi Giúp').length === 2 && eventsOf('Đổi Giúp'));
    expect(change).toMatchObject({ type: 'changeWork', replaces: first.id, byHand: true, work: { name: 'Trúc' } });
  });

  it('cho chữ người mà ông đồ không hiểu; chữ bậy thì từ chối', async () => {
    chat('Chưa Hiểu', 'chào mọi người');
    const { id } = await rowOf('Chưa Hiểu');
    expect((await rpc('ongdo.desk.give', { id, word: 'địt' })).error.message).toContain('không viết được');
    expect(eventsOf('Chưa Hiểu')).toHaveLength(0);
    await rpc('ongdo.desk.give', { id, word: 'Đạt' });
    expect(await waitFor(() => eventsOf('Chưa Hiểu')[0])).toMatchObject({ type: 'calligraphy', work: { name: 'Đạt' } });
  });

  it('cho chữ người đang tuyệt vọng mà không đưa lời họ lên màn hình', async () => {
    chat('Buồn', 'con muốn chết');
    const row = await rowOf('Buồn');
    expect(row.look).toBe(true);
    await rpc('ongdo.desk.give', { id: row.id, word: 'An' });
    const event = await waitFor(() => eventsOf('Buồn')[0]);
    expect(event.wish).toBe('');
    expect(`${event.ttsIntro}${event.ttsAsk}`).not.toContain('chết');
  });

  it('bỏ qua thì màn hình live gỡ lượt, và người đó xin lại được', async () => {
    chat('Bỏ', 'xin chữ tâm');
    const { id } = await rowOf('Bỏ');
    const given = (await rpc('ongdo.getState')).result.worksGiven;
    await rpc('ongdo.desk.skip', { id });
    await waitFor(() => controls.find((item) => item.action === 'skip' && item.id === eventsOf('Bỏ')[0].id));
    expect(await rowOf('Bỏ')).toMatchObject({ stage: '', status: 'Người trực bỏ qua' });
    expect((await rpc('ongdo.getState')).result.worksGiven).toBe(given - 1);
    expect((await rpc('ongdo.desk.skip', { id })).error).toBeDefined();
    await rpc('ongdo.desk.give', { id });
    await waitFor(() => eventsOf('Bỏ').length === 2);
  });

  it('khóa nick thì bỏ luôn lượt đang chờ; lời thử thì không khóa', async () => {
    chat('pha.live', 'xin chữ tài');
    const { id } = await rowOf('pha.live');
    await rpc('ongdo.desk.lock', { id });
    expect(await rowOf('pha.live')).toMatchObject({ locked: true, stage: '' });
    expect((await rpc('ongdo.desk.give', { id })).error.message).toContain('khóa');
    await rpc('ongdo.comment', { user: 'Lời Thử', uniqueId: 'thu.1', comment: 'xin chữ an' });
    const row = await rowOf('Lời Thử');
    expect(row.live).toBe(false);
    expect((await rpc('ongdo.desk.lock', { id: row.id })).error).toBeDefined();
  });

  it('đưa lên trước và ngừng đọc thì báo màn hình live; giọng chưa có thì nói rõ là không đọc được', async () => {
    chat('Gấp', 'xin chữ nhẫn');
    const { id } = await rowOf('Gấp');
    await rpc('ongdo.desk.promote', { id });
    const turnId = eventsOf('Gấp')[0].id;
    expect(await waitFor(() => controls.find((item) => item.action === 'promote'))).toMatchObject({ id: turnId, event: { user: 'Gấp', type: 'calligraphy' } });
    await rpc('ongdo.desk.hush', { turnId });
    await waitFor(() => controls.find((item) => item.action === 'hush' && item.id === turnId));
    expect((await rpc('ongdo.desk.reply', { id, text: 'Lão chào con' })).error).toBeDefined();
  });
});

describe('danh sách giữ trong bộ nhớ', () => {
  it('chỉ giữ những dòng mới nhất, và không treo mãi câu đang đọc', () => {
    let now = 1000;
    const desk = new LiveDesk({ now: () => now, max: 2 });
    for (const user of ['a', 'b', 'c']) desk.addComment({ user, comment: 'chào' });
    expect(desk.view().comments.map(({ user }) => user)).toEqual(['c', 'b']);
    desk.startSpeaking({ id: 'x', kind: 'gift', user: 'a', text: 'câu' });
    const { version } = desk.view();
    now += 60000;
    expect(desk.view().speaking).toBeNull();
    expect(desk.version).not.toBe(version);
  });
});

describe('hàng chờ khi người trực can thiệp', () => {
  const turn = (id, tier = 0) => ({ id, type: 'calligraphy', user: id, tier, points: 10, work: { id: 'an', size: 1 } });
  const order = (queue) => queue.upcoming(9).map(({ id }) => id);

  it('đưa lên trước cả quà, vẫn đổi chữ và bỏ được', () => {
    const queue = new TurnQueue();
    for (const item of [turn('a'), turn('b'), turn('quà', 4)]) queue.add(item);
    expect(queue.promote('b')).toBe(true);
    expect(order(queue)).toEqual(['b', 'quà', 'a']);
    expect(queue.change('b', { ...turn('mới'), work: { id: 'my', size: 1 } })).toBe(true);
    expect(queue.upcoming(1)[0]).toMatchObject({ id: 'b', work: { id: 'my' } });
    expect(queue.remove('b')).toBe(true);
    expect(queue.remove('b')).toBe(false);
    expect(order(queue)).toEqual(['quà', 'a']);
  });

  it('kể ra các câu sẽ đọc theo đúng thứ tự', () => {
    const queue = new TurnQueue();
    queue.add({ ...turn('a'), ttsAsk: 'xin chữ an', ttsReply: '', ttsText: 'Tặng con' });
    queue.add({ id: 'phòng', type: 'announce', tier: 4, ttsIntro: 'Xướng danh', ttsText: 'Tặng cả phòng' });
    expect(queue.all().map(linesOf)).toEqual([
      [{ kind: 'room', text: 'Xướng danh' }, { kind: 'gift', text: 'Tặng cả phòng' }],
      [{ kind: 'ask', text: 'xin chữ an' }, { kind: 'gift', text: 'Tặng con' }]
    ]);
  });

  it('màn hình vừa tải lại nên mất lượt thì thêm lại từ server', () => {
    const queue = new TurnQueue();
    expect(queue.promote('a')).toBe(false);
    expect(queue.promote('a', turn('a'))).toBe(true);
    expect(order(queue)).toEqual(['a']);
  });
});
