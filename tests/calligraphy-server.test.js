import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import calligraphy from '../lib/calligraphy.cjs';
import examTalk from '../lib/exam-talk.cjs';
import liveHistory from '../lib/live-history.cjs';
import regulars from '../lib/regulars.cjs';
import thanks from '../lib/thanks.cjs';

const { readWish } = calligraphy;
const { CHEERS } = examTalk;
const { LIKE_THANKS } = thanks;

const root = path.join(import.meta.dir, '..');
// Dưới 32768: từ đó trở lên hệ điều hành cấp cho kết nối ra ngoài, dễ trùng.
const port = 20000 + (process.pid % 6000);
let dir;
let server;
let socket;
let nextId = 0;
let failReady = () => {};
const events = [];
const alerts = [];
const gifts = [];
const heard = [];
const askedBack = [];
const cheered = [];
const welcomed = [];
const regularsMet = [];
const quizzes = [];
const states = [];

const rpc = async (method, params = {}) => {
  const res = await fetch(`http://localhost:${port}/rpc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  return res.json();
};
const person = (name) => ({ id: name, displayId: name, nickname: name });
const live = (event, name, data) => {
  server.stdin.write(`${JSON.stringify({ event, data: { common: { msgId: String(++nextId) }, user: person(name), ...data } })}\n`);
  server.stdin.flush();
};
const rose = (name, groupId, repeatCount, repeatEnd = 0) => live('GIFT', name, {
  giftId: '5655', gift: { name: 'Rose', diamondCount: 1, type: 1 }, groupId, repeatCount, repeatEnd
});
async function waitFor(check, ms = 3000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const found = check();
    if (found) return found;
    await Bun.sleep(20);
  }
  throw new Error(`Chờ quá lâu. Đã nhận: ${JSON.stringify(events.map((e) => [e.type, e.user, e.coins]))}`);
}
const turnsOf = (name) => events.filter((event) => event.type === 'calligraphy' && event.user === name);

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'san-chu-'));
  const lastWeek = new liveHistory.LiveHistory(path.join(dir, 'live-history.sqlite'), { now: () => Date.now() - 7 * 86400000 });
  lastWeek.sessionId = lastWeek.openSession('phong-cu', 'kenh_thu');
  for (const name of ['Khách Quen', 'Quen Chúc']) {
    lastWeek.recordCalligraphy({ uniqueId: name, nickname: name, comment: 'xin chữ an', group: 'peace', work: 'An', tier: 0, coins: 0 });
  }
  lastWeek.close();
  server = Bun.spawn(['bun', '--preload', './tests/fixtures/fake-tiktok.mjs', 'server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, DISABLE_ZEROTTS_WORKER: '1', DISABLE_TIKTOK_AUTOCONNECT: '1', CONNECT_RETRY_SECONDS: '1,1' },
    stdin: 'pipe', stdout: 'ignore', stderr: 'inherit',
    ipc: () => failReady()
  });
  for (let i = 0; i < 200; i++) {
    if (await fetch(`http://localhost:${port}/api/state`).then((res) => res.ok, () => false)) break;
    await Bun.sleep(25);
  }
  socket = new WebSocket(`ws://localhost:${port}/ws`);
  socket.onmessage = ({ data }) => {
    const { method, params } = JSON.parse(data);
    if (method === 'ongdo.event') events.push(params.event);
    if (method === 'ongdo.quiz' || method === 'ongdo.quizEnd') quizzes.push(params);
    if (method === 'ongdo.attention') alerts.push(params);
    if (method === 'ongdo.giftReceived') gifts.push(params);
    if (method === 'ongdo.heard') heard.push(params);
    if (method === 'ongdo.state') states.push(params);
    if (method === 'ongdo.askBack') askedBack.push(params);
    if (method === 'ongdo.cheer') cheered.push(params);
    if (method === 'ongdo.regular') regularsMet.push(params);
    if (method === 'ongdo.welcome') welcomed.push(params.text);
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

describe('Sân chữ trong một buổi live', () => {
  it('cho một chữ khi người xem bình luận điều mong', async () => {
    live('CHAT', 'Minh', { content: 'con xin chữ thi đỗ đại học' });
    const event = await waitFor(() => turnsOf('Minh')[0]);
    expect(event).toMatchObject({ tier: 0, coins: 0, work: { group: 'exam', size: 1 } });
    const meaning = event.meaning && `, ${event.meaning}`;
    expect(event.ttsText).toBe(`Lão đồ tặng Minh chữ ${event.work.name}${meaning}. ${event.blessing}`);
  });

  it('chỉ cho mỗi người một lượt miễn phí, và bỏ qua lời chuyện trò', async () => {
    live('CHAT', 'Lan', { content: 'xin chữ an' });
    live('CHAT', 'Lan', { content: 'xin chữ lộc' });
    live('CHAT', 'Tú', { content: 'chào mọi người' });
    live('CHAT', 'Hà', { content: 'xin chữ tâm' });
    await waitFor(() => turnsOf('Hà')[0]);
    expect(turnsOf('Lan')).toHaveLength(1);
    expect(turnsOf('Tú')).toHaveLength(0);
  });

  it('chữ viết xong thì có trong danh sách ảnh, đang chờ thì chưa', async () => {
    const find = async (session) => (await fetch(`http://localhost:${port}/api/keepsakes?session=${session}&q=${encodeURIComponent('giu anh')}`)).json();
    live('CHAT', 'Giữ Ảnh', { content: 'xin nisa' });
    const turn = await waitFor(() => turnsOf('Giữ Ảnh')[0]);
    expect((await find(0)).rows).toEqual([]);
    expect((await find(-1)).rows).toHaveLength(1);
    await rpc('ongdo.turnStarted', { id: turn.id });
    await rpc('ongdo.turnWritten', { id: turn.id });
    expect((await find(0)).rows).toMatchObject([{ user: 'Giữ Ảnh', work: turn.work, blessing: turn.blessing, tier: 0 }]);
  });

  it('đố chữ: câu đoán không tốn lượt xin chữ, ai đúng đầu tiên thì thắng', async () => {
    expect((await rpc('ongdo.quiz.now')).result.started).toBe(true);
    const quiz = await waitFor(() => quizzes.find(({ type }) => type === 'quiz'));
    expect((await rpc('ongdo.quiz.open', { id: quiz.id })).result.leftMs).toBeGreaterThan(30000);
    const wrong = quiz.work.name === 'Lộc' ? 'Thọ' : 'Lộc';
    live('CHAT', 'Đoán Sai', { content: wrong });
    live('CHAT', 'Đoán Trúng', { content: `chữ ${quiz.work.name} ạ` });
    live('CHAT', 'Đoán Chậm', { content: quiz.work.name });
    live('CHAT', 'Đoán Sai', { content: `xin chữ ${wrong}` });
    const won = await waitFor(() => events.find(({ type }) => type === 'quizWon'));
    expect(won).toMatchObject({ user: 'Đoán Trúng', points: 30 });
    expect(quizzes.filter(({ winner }) => winner)).toMatchObject([{ id: quiz.id, winner: { user: 'Đoán Trúng' } }]);
    expect((await waitFor(() => turnsOf('Đoán Sai')[0])).work.name).toBe(wrong);
    expect(turnsOf('Đoán Sai')).toHaveLength(1);
    expect(turnsOf('Đoán Trúng')).toHaveLength(0);
    expect(turnsOf('Đoán Chậm')).toHaveLength(0);
    const { comments } = (await rpc('ongdo.desk')).result;
    expect(comments.find(({ user }) => user === 'Đoán Trúng').status).toContain('đoán đúng đầu tiên');
    expect((await rpc('ongdo.updateSettings', { quizMinutes: 7 })).error.message).toContain('không hợp lệ');
  });

  it('chúc ông đồ thì được cảm ơn rồi tặng chữ, và không mất chữ đã xin trước', async () => {
    live('CHAT', 'Chúc Ông', { content: 'Con chúc ông mạnh khỏe' });
    const turn = await waitFor(() => turnsOf('Chúc Ông')[0]);
    expect(turn).toMatchObject({ work: { name: 'Thọ' } });
    expect(turn.ttsReply).toContain('cảm ơn con');
    live('CHAT', 'Xin Trước', { content: 'My' });
    expect((await waitFor(() => turnsOf('Xin Trước')[0])).ttsReply).toBe('');
    await Bun.sleep(3600);
    live('CHAT', 'Xin Trước', { content: 'chúc ông mạnh khỏe' });
    expect(await waitFor(() => heard.find(({ user }) => user === 'Xin Trước'))).toMatchObject({ work: 'My', greets: true });
  }, 15000);

  it('lo thi khi đã có lượt thì hiện thẻ động viên, chữ đã xin vẫn giữ', async () => {
    live('CHAT', 'Lo Thi', { content: 'xin chữ My' });
    await waitFor(() => turnsOf('Lo Thi')[0]);
    await Bun.sleep(3600);
    live('CHAT', 'Lo Thi', { content: 'Mai thi rồi mà lo quá ông ạ' });
    const card = await waitFor(() => cheered.find(({ user }) => user === 'Lo Thi'));
    expect(CHEERS.worry).toContain(card.text);
    expect(turnsOf('Lo Thi')).toHaveLength(1);

    live('CHAT', 'Chưa Xin', { content: 'mai con thi' });
    const turn = await waitFor(() => turnsOf('Chưa Xin')[0]);
    expect(CHEERS.soon).toContain(turn.blessing);
    live('CHAT', 'Chưa Xin', { content: 'lo quá ông ơi' });
    expect(CHEERS.worry).toContain((await waitFor(() => cheered.find(({ user }) => user === 'Chưa Xin'))).text);
  }, 15000);

  it('chỉ gõ "con" thì được hỏi lại một lần, không chiếm lượt', async () => {
    live('CHAT', 'Giơ Tay', { content: 'con ạ' });
    live('CHAT', 'Giơ Tay', { content: 'con' });
    live('CHAT', 'Giơ Tay', { content: 'My' });
    expect(await waitFor(() => turnsOf('Giơ Tay')[0])).toMatchObject({ work: { name: 'My' } });
    expect(askedBack.filter(({ user }) => user === 'Giơ Tay')).toHaveLength(1);
  });

  it('chưa tới lượt thì đổi được chữ, đã viết thì chỉ nhắc', async () => {
    const pause = () => Bun.sleep(3600); // server bỏ qua hai lời xin của một người cách nhau dưới 3,5 giây
    const changesOf = () => events.filter((event) => event.type === 'changeWork' && event.user === 'Đổi Ý');
    const heardOf = () => heard.filter((item) => item.user === 'Đổi Ý');
    const given = (await rpc('ongdo.getState')).result.worksGiven;
    live('CHAT', 'Đổi Ý', { content: 'xin chữ' });
    const turn = await waitFor(() => turnsOf('Đổi Ý')[0]);
    await pause();
    live('CHAT', 'Đổi Ý', { content: 'Thanh trúc' });
    const change = await waitFor(() => changesOf()[0]);
    expect(change).toMatchObject({ replaces: turn.id, points: 0, work: { name: 'Thanh Trúc' } });
    expect(change.ttsText).toContain('Thanh Trúc');
    await pause();
    live('CHAT', 'Đổi Ý', { content: 'Thanh trúc' });
    expect(await waitFor(() => heardOf()[0])).toMatchObject({ id: turn.id, work: 'Thanh Trúc', started: false, minutesLeft: 10 });
    await rpc('ongdo.turnStarted', { id: turn.id });
    await rpc('ongdo.turnWritten', { id: turn.id });
    await pause();
    live('CHAT', 'Đổi Ý', { content: 'xin chữ Lộc' });
    expect(await waitFor(() => heardOf()[1])).toMatchObject({ work: 'Thanh Trúc', started: true });
    expect(changesOf()).toHaveLength(1);
    expect(turnsOf('Đổi Ý')).toHaveLength(1);
    expect((await rpc('ongdo.getState')).result.worksGiven).toBe(given + 1);
    const db = new Database(path.join(dir, 'live-history.sqlite'), { readonly: true });
    const rows = db.query("SELECT c.work, e.comment, c.started_at >= c.created_at AS started, c.written_at >= c.started_at AS written FROM calligraphy c JOIN events e ON e.id = c.event_id WHERE c.nickname = 'Đổi Ý'").all();
    db.close();
    expect(rows).toEqual([{ work: 'Thanh Trúc', comment: 'Thanh trúc', started: 1, written: 1 }]);
  }, 20000);

  it('ghi vì sao từng bình luận chưa được đọc', async () => {
    const say = (content) => live('CHAT', 'Đối Chiếu', { content });
    say('hello');
    say('con');
    say('xin chữ Lộc');
    const turn = await waitFor(() => turnsOf('Đối Chiếu')[0]);
    say('xin chữ Phúc');
    await Bun.sleep(3600);
    say('xin chữ My'); // đổi chữ khi chưa tới lượt
    await Bun.sleep(3600);
    await rpc('ongdo.turnStarted', { id: turn.id });
    say('xin chữ My');
    await Bun.sleep(3600);
    say('xin chữ Tú');
    await Bun.sleep(100);
    const intro = { id: turn.id, kind: 'intro', user: 'Đối Chiếu', text: 'Đối Chiếu xin chữ My.', result: 'read' };
    expect((await rpc('ongdo.spoken', intro)).result).toBe(true);
    expect((await rpc('ongdo.spoken', { ...intro, result: 'bậy' })).result).toBe(false);
    const db = new Database(path.join(dir, 'live-history.sqlite'), { readonly: true });
    const rows = db.query("SELECT comment, reading FROM events WHERE nickname = 'Đối Chiếu' ORDER BY id").all();
    const spoken = db.query("SELECT s.kind, s.text, s.result, e.comment FROM spoken s JOIN events e ON e.id = s.event_id WHERE s.nickname = 'Đối Chiếu'").all();
    db.close();
    expect(spoken).toEqual([{ kind: 'intro', text: 'Đối Chiếu xin chữ My.', result: 'read', comment: 'xin chữ My' }]);
    expect(rows.map(({ comment, reading }) => [comment, reading])).toEqual([
      ['hello', 'chat'], ['con', 'hand'], ['xin chữ Lộc', 'replaced'], ['xin chữ Phúc', 'fast'], ['xin chữ My', 'read'], ['xin chữ My', 'again'], ['xin chữ Tú', 'another']
    ]);
  }, 20000);

  it('hàng đầy thì trả lại lượt: khách xin lại được ngay, không tính là đã cho chữ', async () => {
    const before = (await rpc('ongdo.getState')).result;
    live('CHAT', 'Tới Muộn', { content: 'xin chữ Lộc' });
    const turn = await waitFor(() => turnsOf('Tới Muộn')[0]);
    expect((await rpc('ongdo.queueFull', { id: turn.id })).result).toBe(true);
    expect((await rpc('ongdo.queueFull', { id: turn.id })).result).toBe(false);
    const after = (await rpc('ongdo.getState')).result;
    expect([after.worksGiven, after.totalPoints]).toEqual([before.worksGiven, before.totalPoints]);
    await Bun.sleep(3600);
    live('CHAT', 'Tới Muộn', { content: 'xin chữ Lộc' });
    const again = await waitFor(() => turnsOf('Tới Muộn')[1]);
    await rpc('ongdo.turnStarted', { id: again.id });
    expect((await rpc('ongdo.queueFull', { id: again.id })).result).toBe(false); // đã viết thì không trả lại
    const db = new Database(path.join(dir, 'live-history.sqlite'), { readonly: true });
    const rows = db.query("SELECT work FROM calligraphy WHERE nickname = 'Tới Muộn'").all();
    db.close();
    expect(rows).toEqual([{ work: 'Lộc' }]);
  }, 20000);

  it('đông người, sự kiện tới liên tục thì bảng vàng vẫn được lưu, và cả loạt người vào phòng chỉ báo một lần', async () => {
    const file = path.join(dir, 'session-state.json');
    await Bun.sleep(1300); // chờ lần lưu của phép thử trước
    rmSync(file, { force: true });
    states.length = 0;
    for (let i = 0; i < 20; i++) {
      live('MEMBER', `Vào Phòng ${i}`, {});
      live('FOLLOW', 'Đông Vui', {});
      await Bun.sleep(100);
    }
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    expect(saved.scholars['Đông Vui'].points).toBeGreaterThan(0);
    expect(states.length).toBeGreaterThan(0);
    expect(states.length).toBeLessThanOrEqual(3);
  }, 10000);

  it('trợ lý chào người mới vào, không chào chủ phòng, không lộ tên bậy; tắt thì thôi', async () => {
    await waitFor(() => welcomed.length, 9000); // khách của các bài trước
    await Bun.sleep(300);
    welcomed.length = 0;
    live('MEMBER', 'kenh_thu', {});
    live('MEMBER', 'địt mẹ', {});
    live('MEMBER', 'Thu Trang', {});
    live('MEMBER', 'Thu Trang', {});
    await waitFor(() => welcomed.length, 9000);
    expect(welcomed).toEqual(['Em chào Thu Trang và 1 bạn nữa!']);
    await rpc('ongdo.updateSettings', { greeterOn: false });
    expect((await rpc('ongdo.join', { user: 'Hải Yến', uniqueId: 'hai.yen' })).result.greeted).toBe(false);
    await rpc('ongdo.updateSettings', { greeterOn: true });
  }, 20000);

  it('khách quen được ông đồ chào riêng mỗi buổi một lần, tới lượt thì mừng gặp lại', async () => {
    const met = (name) => regularsMet.filter(({ user }) => user === name);
    live('MEMBER', 'Khách Quen', {});
    await waitFor(() => met('Khách Quen')[0]);
    expect(met('Khách Quen')[0].text).toBe('Con lại tới thăm lão à! Lần trước lão tặng con chữ An.');
    live('MEMBER', 'Khách Quen', {});
    live('CHAT', 'Khách Quen', { content: 'chào mọi người' });
    live('CHAT', 'Khách Quen', { content: 'xin chữ lộc' });
    const turn = await waitFor(() => turnsOf('Khách Quen')[0]);
    expect(turn.returning).toBe(true);
    expect(regulars.TURN_LINES).toContain(turn.ttsReply);
    // Không có tin vào phòng, chúc ông đồ: vẫn được cảm ơn, và đổi chữ thì lời đó còn nguyên.
    live('CHAT', 'Quen Chúc', { content: 'chào mọi người' });
    await waitFor(() => met('Quen Chúc')[0]);
    live('CHAT', 'Quen Chúc', { content: 'Con chúc ông mạnh khỏe' });
    expect((await waitFor(() => turnsOf('Quen Chúc')[0])).ttsReply).toBe(regulars.TURN_THANKS);
    await Bun.sleep(3600);
    live('CHAT', 'Quen Chúc', { content: 'xin chữ tâm' });
    const changed = await waitFor(() => events.find(({ type, user }) => type === 'changeWork' && user === 'Quen Chúc'));
    expect(regulars.TURN_LINES).toContain(changed.ttsReply);
    expect(met('Khách Quen')).toHaveLength(1);
    expect(met('Quen Chúc')).toHaveLength(1);
    expect(met('Minh')).toHaveLength(0);
  }, 15000);

  it('tắt nhận khách quen thì không chào riêng nữa', async () => {
    await rpc('ongdo.newSession');
    await rpc('ongdo.updateSettings', { regularsOn: false });
    regularsMet.length = 0;
    live('MEMBER', 'Khách Quen', {});
    live('CHAT', 'Khách Quen', { content: 'xin chữ an' });
    expect((await waitFor(() => turnsOf('Khách Quen')[1])).returning).toBe(false);
    expect(regularsMet).toHaveLength(0);
    await rpc('ongdo.updateSettings', { regularsOn: true });
  });

  it('viết chữ lập trình còn nguyên ký hiệu', async () => {
    live('CHAT', 'Kiệt', { content: 'Em code C++, xin chữ [ ]( )' });
    const event = await waitFor(() => turnsOf('Kiệt')[0]);
    expect(event).toMatchObject({ wish: 'Em code C++, xin chữ [ ]( )', work: { kind: 'code', lang: 'C++', name: '[ ]( )' } });
    rose('Kiệt', '88', 30, 1);
    const gift = await waitFor(() => turnsOf('Kiệt')[1]);
    expect(gift).toMatchObject({ tier: 3, work: { name: '[ ]( )' } });
    expect(gift.work.example).toBeTruthy();
  });

  it('báo người trực live khi có lời tuyệt vọng, và không hiện lời đó lên màn hình', async () => {
    live('CHAT', 'Ẩn', { content: 'em không muốn sống nữa' });
    await waitFor(() => alerts.find((alert) => alert.user === 'Ẩn'));
    expect(turnsOf('Ẩn')).toHaveLength(0);
    live('CHAT', 'Ẩn', { content: 'em không muốn sống nữa, xin chữ' });
    const event = await waitFor(() => turnsOf('Ẩn')[0]);
    expect(event).toMatchObject({ wish: '', work: { name: 'An' } });
  });

  it('gộp một chuỗi quà thành một lượt và dùng điều mong gần nhất', async () => {
    live('CHAT', 'Sơn', { content: 'cầu sức khỏe cho mẹ' });
    await waitFor(() => turnsOf('Sơn')[0]);
    rose('Sơn', '77', 1);
    rose('Sơn', '77', 2);
    rose('Sơn', '77', 6, 1);
    const gift = await waitFor(() => turnsOf('Sơn')[1]);
    await Bun.sleep(100);
    expect(turnsOf('Sơn')).toHaveLength(2);
    expect(gift).toMatchObject({ coins: 6, tier: 2, giftName: '6x Rose' });
    expect(gift.work.group).toBe(turnsOf('Sơn')[0].work.group);
  });

  it('không viết lại khi TikTok gửi trùng một tin', async () => {
    const content = { content: 'xin chữ phúc', common: { msgId: 'trung' } };
    live('CHAT', 'Vy', content);
    live('CHAT', 'Vy', content);
    live('FOLLOW', 'Vy', {});
    await waitFor(() => events.find((event) => event.type === 'beatDrum' && event.user === 'Vy'));
    expect(turnsOf('Vy')).toHaveLength(1);
  });

  it('đủ follow mới thì viết bức bốn chữ tặng cả phòng, người follow lại hay chia sẻ không tính', async () => {
    await rpc('ongdo.newSession');
    await rpc('ongdo.updateSettings', { followGoal: 5 });
    const given = () => events.filter((event) => event.type === 'announce' && event.kind === 'follow');
    for (const name of ['Fa', 'Fb', 'Fc', 'Fd', 'Fa']) live('FOLLOW', name, {});
    live('SHARE', 'Fe', {});
    await waitFor(() => events.find((event) => event.type === 'beatDrum' && event.user === 'Fe'));
    expect((await rpc('ongdo.getState')).result.followGoal).toEqual({ goal: 5, count: 4 });
    expect(given()).toHaveLength(0);
    live('SOCIAL', 'Ff', { action: '1' });
    expect((await waitFor(() => given()[0])).work.size).toBe(4);
    expect((await rpc('ongdo.getState')).result.followGoal).toEqual({ goal: 5, count: 0 });
    expect((await rpc('ongdo.updateSettings', { followGoal: 7 })).error).toBeTruthy();
  });

  it('người xem giả được chữ theo đúng điều họ xin', async () => {
    await rpc('live.disconnect');
    const before = events.length;
    const given = () => events.slice(before).filter((event) => event.type === 'calligraphy');
    for (let i = 0; i < 60; i++) await rpc('live.setAutoSim', { enabled: true });
    await rpc('live.setAutoSim', { enabled: false });
    await waitFor(() => given().length >= 10);
    const single = given().filter((event) => event.tier < 3);
    for (const event of single) {
      expect(event.wish).not.toBe('');
      const wish = readWish(event.wish);
      const allowed = wish.work ? [wish.work] : wish.works;
      if (allowed) expect(allowed.map((work) => work.id)).toContain(event.work.id);
      else expect(event.work.group).toBe(wish.group);
    }
    await rpc('live.connect', { username: 'kenh_thu' });
  });

  it('đọc bình luận của người xin, nhưng không đọc số điện thoại hay lời tuyệt vọng', async () => {
    live('CHAT', 'Đọc To', { content: 'mong gia đình bình an' });
    expect((await waitFor(() => turnsOf('Đọc To')[0])).ttsIntro).toBe('Đọc To nhắn lão, mong gia đình bình an.');
    live('CHAT', 'Có Số', { content: 'xin chữ bình an, gọi 0912 345 678' });
    expect((await waitFor(() => turnsOf('Có Số')[0])).ttsIntro).toBe('');
    live('CHAT', 'Buồn', { content: 'em không muốn sống nữa, xin chữ' });
    expect((await waitFor(() => turnsOf('Buồn')[0])).ttsIntro).toBe('');
  });

  it('quà hiện ngay khi tới, cả chuỗi dùng chung một thẻ, và được cảm ơn bằng lời', async () => {
    rose('Tặng Hoa', '77', 1);
    await waitFor(() => gifts.find((gift) => gift.user === 'Tặng Hoa'));
    expect(turnsOf('Tặng Hoa')).toEqual([]);
    rose('Tặng Hoa', '77', 6);
    rose('Tặng Hoa', '77', 6, 1);
    const [event] = await waitFor(() => turnsOf('Tặng Hoa').length && turnsOf('Tặng Hoa'));
    const shown = gifts.filter((gift) => gift.user === 'Tặng Hoa');
    expect(shown.map((gift) => gift.gift)).toEqual(['bông hồng', '6 bông hồng']);
    expect(new Set(shown.map((gift) => gift.key)).size).toBe(1);
    expect(event).toMatchObject({ giftLabel: '6 bông hồng', coins: 6, tier: 2 });
    expect(event.ttsIntro).toStartWith('Lão cảm ơn Tặng Hoa đã tặng 6 bông hồng.');
  });

  it('thử thả 50 tim thì ông đồ cảm ơn một lần', async () => {
    for (let i = 0; i < 3; i++) await rpc('ongdo.grindInk', { user: 'Thả Tim', uniqueId: 'tt', count: 50 });
    await waitFor(() => events.some((event) => event.type === 'thanks'));
    const said = events.filter((event) => event.type === 'thanks');
    expect(said.length).toBe(1);
    expect(said[0].text).toContain('Thả Tim');
    expect(LIKE_THANKS).toContain(said[0].ttsText); // câu cố định, không tên, để có giọng sẵn
    // Tim của người xem giả ở phép thử trước cũng được gộp vào.
    expect(Number(said[0].text.match(/(\d+) tim/)[1])).toBeGreaterThanOrEqual(150);
  });

  it('tên rõ nam nữ thì người xem tự nói bình luận, không thì ông đồ đọc hộ', async () => {
    const ask = async (user, params = {}) => {
      await rpc('ongdo.gift', { user, uniqueId: `giong.${user}`, comment: 'Mong gia đình bình an', giftName: 'Rose', coins: 1, ...params });
      return waitFor(() => turnsOf(user).at(-1));
    };
    const woman = await ask('Ngọc Lan');
    expect(woman).toMatchObject({ ttsAsk: 'Mong gia đình bình an.', ttsVoice: 'huuduc' });
    expect(['baotrang', 'hamy', 'kimoanh', 'maichi']).toContain(woman.ttsAskVoice);
    expect(woman.ttsIntro).toBe('Lão cảm ơn Ngọc Lan đã tặng bông hồng.');
    for (let i = 0; i < 5; i++) {
      const seen = turnsOf('Ngọc Lan').length;
      await ask('Ngọc Lan');
      expect((await waitFor(() => turnsOf('Ngọc Lan')[seen])).ttsAskVoice).toBe(woman.ttsAskVoice); // giữ giọng cả buổi
    }
    await rpc('ongdo.updateSettings', { viewerVoicesOff: ['giahuy', 'nhatphong', 'quangminh'] });
    expect((await ask('Văn Hùng')).ttsAskVoice).toBe('tiendat');
    const unclear = await ask('Minh Anh');
    expect(unclear.ttsAsk).toBe('');
    expect(unclear.ttsIntro).toContain('Minh Anh nhắn lão');
    await rpc('ongdo.updateSettings', { viewerVoiceOn: false });
    expect((await ask('Thu Hương')).ttsAsk).toBe('');
    await rpc('ongdo.updateSettings', { viewerVoiceOn: true, viewerVoicesOff: [] });
  });

  it('đổi giọng và nhịp đọc khi server đang chạy, xóa nhịp thì về mặc định', async () => {
    const save = async (params) => (await rpc('ongdo.updateSettings', params)).result.tts;
    expect(await save({ ttsVoice: 'giong_khac', ttsPace: 0.87 })).toMatchObject({ voice: 'giong_khac', pace: 0.87 });
    expect((await save({ ttsPace: 5 })).pace).toBe(1.1);
    expect((await save({ musicVolume: 0.2 })).pace).toBe(1.1);
    expect(await save({ ttsVoice: 'huuduc', ttsPace: null })).toMatchObject({ voice: 'huuduc', pace: 0.94 });
  });

  it('nút nói với cả phòng nào cũng tặng một chữ kèm thơ, bấm lại thì đổi', async () => {
    for (const kind of ['opening', 'honors', 'ink', 'follow', 'closing']) {
      const said = [];
      for (let i = 0; i < 3; i++) said.push((await rpc('ongdo.announce', { kind })).result.event);
      for (const event of said) {
        expect(event).toMatchObject({ type: 'announce', kind, tier: 4 });
        expect(event.ttsText).toContain(event.work.name);
        expect(event.ttsText).toContain(event.blessing.replace('\n', ' '));
      }
      expect(new Set(said.map((event) => event.blessing)).size).toBe(3);
      expect(said[0].work.id).not.toBe(said[1].work.id);
    }
  });

  it('không bật người xem giả khi đang live', async () => {
    await rpc('live.setAutoSim', { enabled: true });
    expect((await rpc('ongdo.getState')).result.settings.autoSim).toBe(false);
  });

  it('ghi chữ đã cho vào lịch sử, nhưng không ghi lượt thử qua RPC', async () => {
    await rpc('ongdo.gift', { user: 'Người thử', uniqueId: 'thu', coins: 5, giftName: 'Quà thử' });
    const db = new Database(path.join(dir, 'live-history.sqlite'), { readonly: true });
    const rows = db.query('SELECT nickname, wish_group, coins FROM calligraphy').all();
    db.close();
    expect(rows).toContainEqual({ nickname: 'Minh', wish_group: 'exam', coins: 0 });
    expect(rows.filter((row) => row.nickname === 'Sơn').map((row) => row.coins)).toEqual([0, 6]);
    expect(rows.some((row) => row.nickname === 'Người thử')).toBe(false);
  });

  it('tự lưu bình luận của phòng thật ra file, không lưu bình luận thử', async () => {
    const folder = path.join(dir, 'binh-luan');
    live('CHAT', 'Người Ghi File', { content: 'xin chữ Nhẫn' });
    await rpc('ongdo.comment', { user: 'Người Thử', uniqueId: 'thu.file', comment: 'xin chữ an' });
    const text = await waitFor(() => {
      if (!existsSync(folder)) return null;
      const name = readdirSync(folder, { recursive: true }).find((file) => /_\d\dh\d\d\.csv$/.test(file));
      const content = name ? readFileSync(path.join(folder, String(name)), 'utf8') : '';
      return content.includes('Người Ghi File') && content;
    }, 5000);
    expect(text).toMatch(/"xin chữ Nhẫn"[,;]"Hiểu rõ"[,;]"Tình duyên, tu thân"[,;]""[,;]"Nhẫn"/);
    expect(text).not.toContain('Người Thử');
  }, 8000);

  it('khóa người nhập lời tục cho tới khi được mở khóa', async () => {
    const blocked = async () => (await rpc('ongdo.blockedUsers')).result;
    const ids = async () => (await blocked()).map((user) => user.uniqueId);
    const settled = async (name) => { // tin gửi sau đã xử lý xong thì tin gửi trước cũng vậy
      live('CHAT', name, { content: 'xin chữ an' });
      await waitFor(() => turnsOf(name)[0]);
    };
    live('CHAT', 'tuc.tiu', { content: 'địt mẹ ông đồ, xin chữ phúc' });
    live('CHAT', 'tuc.tiu', { content: 'xin chữ phúc' });
    live('FOLLOW', 'tuc.tiu', {});
    live('LIKE', 'tuc.tiu', { count: 5 });
    live('CHAT', 'quang.cao', { content: 'nhà cái uy tín' });
    live('CHAT', 'kenh_thu', { content: 'đm thử lọc' });
    live('CHAT', 'dang.buon', { content: 'đm em không muốn sống nữa' });
    await settled('Chờ Một');
    expect(await ids()).toEqual(['tuc.tiu']);
    expect((await blocked())[0]).toMatchObject({ reason: 'Lời tục, tình dục', comment: 'địt mẹ ông đồ, xin chữ phúc' });
    expect(events.filter((event) => event.user === 'tuc.tiu')).toEqual([]);
    expect(alerts.some((alert) => alert.uniqueId === 'dang.buon')).toBe(true);

    rose('tuc.tiu', '991', 1, 1);
    const gift = await waitFor(() => turnsOf('tuc.tiu')[0]);
    expect(gift).toMatchObject({ coins: 1, wish: '' });
    expect((await rpc('ongdo.getState')).result.leaderboard.map((row) => row.uniqueId)).not.toContain('tuc.tiu');

    await rpc('ongdo.unlockUser', { uniqueId: 'tuc.tiu' });
    live('CHAT', 'tuc.tiu', { content: 'xin chữ phúc' });
    await waitFor(() => turnsOf('tuc.tiu')[1]);

    await rpc('ongdo.lockUser', { uniqueId: '@Khoa.Tay' });
    expect(await ids()).toEqual(['khoa.tay']);
    expect((await rpc('ongdo.lockUser', { uniqueId: 'tên có dấu' })).error.message).toContain('Tên tài khoản');
    await rpc('ongdo.unlockUser', { uniqueId: 'khoa.tay' });
  }, 10000);

  it('chủ phòng đăng câu ghim thì ông đồ không tưởng là đang xin chữ', async () => {
    const guide = (await rpc('ongdo.pinned')).result.find(({ text }) => text.includes('xin chữ An')).text;
    expect(readWish(guide.toLowerCase(), guide)).toBeTruthy();
    const mine = 'Gõ xin chữ Phúc để nhận chữ Phúc';
    const saved = (await rpc('ongdo.pinned.save', { text: `  ${mine} ` })).result.at(-1);
    expect(saved.text).toBe(mine);

    const turns = () => events.filter((event) => event.type === 'calligraphy' && event.uniqueId === 'kenh_thu').length;
    const before = turns();
    live('CHAT', 'kenh_thu', { content: guide });
    live('CHAT', 'kenh_thu', { content: guide.slice(0, 60) });
    live('CHAT', 'kenh_thu', { content: `📌 ${mine.toUpperCase()}!!!` });
    live('CHAT', 'Khách Chép', { content: mine });
    await waitFor(() => turnsOf('Khách Chép')[0]);
    expect(turns()).toBe(before);
    const { comments } = (await rpc('ongdo.desk')).result;
    expect(comments.filter(({ uniqueId }) => uniqueId === 'kenh_thu').slice(0, 3).map(({ status }) => status)).toEqual(Array(3).fill('Câu ghim của chủ phòng'));
    const { rows } = await fetch(`http://localhost:${port}/api/comments?q=${encodeURIComponent('📌')}`).then((res) => res.json());
    expect(rows[0]).toMatchObject({ liveIntent: 'chat', liveWork: '' });

    live('CHAT', 'kenh_thu', { content: 'xin chữ Lộc' });
    await waitFor(() => turns() === before + 1);

    expect((await rpc('ongdo.pinned.save', { text: ' ' })).error.message).toContain('trống');
    expect((await rpc('ongdo.pinned.save', { text: 'a'.repeat(151) })).error.message).toContain('150');
    const left = (await rpc('ongdo.pinned.remove', { id: saved.id })).result;
    expect(left.some(({ id }) => id === saved.id)).toBe(false);
    expect(JSON.parse(readFileSync(path.join(dir, 'cau-ghim.json'), 'utf8'))).toEqual(left);
  }, 10000);

  it('lời thử ở trang quản trị chỉ báo kết quả, không khóa ai', async () => {
    const { result } = await rpc('ongdo.comment', { user: 'Thử', uniqueId: 'thu.tuc', comment: 'xin chữ lồn' });
    expect(result.refused).toContain('khóa nick');
    expect((await rpc('ongdo.blockedUsers')).result).toEqual([]);
  });

  describe('rớt kết nối TikTok', () => {
    const drop = (data = {}) => live('DROP', '', data);
    const tiktok = async () => (await rpc('ongdo.getState')).result.tiktok;
    const settle = async (wanted, ms) => {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        if ((await tiktok()).connected === wanted) return;
        await Bun.sleep(50);
      }
      throw new Error(`Chờ quá lâu: ${JSON.stringify(await tiktok())}`);
    };

    it('thì tự nối lại, kể cả khi lần đầu chưa được, rồi nhận bình luận tiếp', async () => {
      drop({ failures: 1 });
      await settle(false, 1000);
      expect(await tiktok()).toMatchObject({ connecting: true, username: 'kenh_thu', droppedAt: expect.any(Number) });
      await settle(true, 10000);
      expect(await tiktok()).toMatchObject({ droppedAt: null, lastError: null, connectedAt: expect.any(Number) });
      live('CHAT', 'Sau Khi Rớt', { content: 'con xin học giỏi' });
      expect((await waitFor(() => turnsOf('Sau Khi Rớt')[0])).work.group).toBe('exam');
    }, 15000);

    it('nhưng không nối lại khi buổi live kết thúc hay khi người trực bấm Ngắt', async () => {
      drop({ ended: true });
      await settle(false, 1000);
      await Bun.sleep(2500);
      expect(await tiktok()).toMatchObject({ connected: false, connecting: false, droppedAt: null, endedAt: expect.any(Number) });

      await rpc('live.connect', { username: 'kenh_thu' });
      drop();
      await settle(false, 1000);
      await rpc('live.disconnect');
      await Bun.sleep(2500);
      expect(await tiktok()).toMatchObject({ connected: false, connecting: false });
    }, 10000);

    const noRoom = 'Failed to retrieve Room ID from all sources.';
    const failNext = (failures, failure) => new Promise((resolve) => {
      failReady = resolve;
      live('FAIL', '', { failures, failure });
    });

    it('lần nối đầu chưa thấy phòng thì tự thử lại cho tới khi được', async () => {
      await failNext(2, noRoom);
      await rpc('live.connect', { username: 'kenh_thu' });
      expect(await tiktok()).toMatchObject({ connected: false, connecting: true, retryAt: expect.any(Number), lastError: expect.stringContaining('Không tìm thấy phòng live') });
      await settle(true, 5000);
      expect(await tiktok()).toMatchObject({ retryAt: null, lastError: null });
    }, 10000);

    it('thử hết số lần thì thôi, bấm Ngắt thì dừng, bị giới hạn số lần nối thì không thử', async () => {
      await failNext(3, noRoom);
      await rpc('live.connect', { username: 'kenh_thu' });
      await Bun.sleep(3500);
      expect(await tiktok()).toMatchObject({ connected: false, connecting: false, retryAt: null, lastError: expect.any(String) });

      await failNext(1, noRoom);
      await rpc('live.connect', { username: 'kenh_thu' });
      await rpc('live.disconnect');
      await Bun.sleep(1500);
      expect(await tiktok()).toMatchObject({ connected: false, connecting: false, retryAt: null });

      await failNext(1, 'too many connections');
      await rpc('live.connect', { username: 'kenh_thu' });
      expect(await tiktok()).toMatchObject({ connecting: false, retryAt: null, lastError: expect.stringContaining('quá nhiều lần') });
    }, 12000);
  });
});
