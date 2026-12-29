import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { Database } from 'bun:sqlite';
import { EventEmitter } from 'node:events';
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import calligraphy from '../lib/calligraphy.cjs';
import commentFiles from '../lib/comment-files.cjs';
import liveHistory from '../lib/live-history.cjs';

const { CommentFiles, classify } = commentFiles;
const { LiveHistory } = liveHistory;

const understand = (text) => ({ clean: text, distress: calligraphy.isInDistress(text), wish: calligraphy.readWish(text) });
const startedAt = Date.UTC(2026, 11, 31, 17, 5); // 00:05 ngày 1/1/2027 giờ Việt Nam
const FILE = '2027/01/2027-01-01_00h05.csv';

let dir;
let history;
let files;
let nextId;

const open = () => {
  history = new LiveHistory(path.join(dir, 'live.sqlite'), { now: () => startedAt });
  files = new CommentFiles(path.join(dir, 'binh-luan'), understand, { separator: ',' });
  files.history = history;
};
const connect = (roomId = 'phong-1') => {
  const room = Object.assign(new EventEmitter(), { roomId });
  history.attach(room, 'kenh');
  return room;
};
const chat = (room, name, content, work) => {
  room.emit('chat', { common: { msgId: String(++nextId), createTime: String(startedAt) }, user: { id: name, displayId: name, nickname: name }, content });
  if (work) history.recordCalligraphy({ uniqueId: name, nickname: name, comment: content, work, tier: 0, coins: 0 });
};
const read = (file = FILE) => readFileSync(path.join(dir, 'binh-luan', file), 'utf8');
const lines = (file) => read(file).trimEnd().split('\r\n').slice(1);

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'binh-luan-'));
  nextId = 0;
  open();
});
afterEach(() => {
  files.stop();
  history.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('File đối chiếu đã đọc', () => {
  const say = (id, kind, words, result) => history.recordSpoken({ turnId: `luot-${id}`, kind, user: 'Lan', text: words, result, calligraphyId: id });
  it('mỗi bình luận một dòng: đã đọc hay chưa và vì sao', () => {
    const room = connect();
    chat(room, 'Lan', 'xin chữ an', 'An');
    const lan = history.db.query('SELECT MAX(id) AS id FROM calligraphy').get().id;
    chat(room, 'Mai', 'Mai', 'Mai');
    const mai = history.db.query('SELECT MAX(id) AS id FROM calligraphy').get().id;
    chat(room, 'Tú', 'hello');
    history.markReading(history.lastCommentId, 'chat');
    chat(room, 'Hà', 'Hà', 'Hà');
    say(lan, 'ask', 'Ông ơi cho con chữ An.', 'read');
    say(lan, 'ask', 'Ông ơi cho con chữ An.', 'late'); // màn hình thứ hai không xóa được kết quả đã đọc
    say(lan, 'gift', 'Tặng Lan chữ An.', 'late');
    say(mai, 'intro', 'Mai xin chữ Mai.', 'late');
    say(mai, 'gift', 'Tặng Mai chữ Mai.', 'read');
    files.flush();
    files.unwritten.add(1);
    files.flushReadings();
    const at = '"2027-01-01 00:05:00"';
    expect(lines(FILE.replace('.csv', '_doi-chieu.csv'))).toEqual([
      `${at},"Lan","Lan","xin chữ an","Đã đọc","","An","00:05:00","Ông ơi cho con chữ An.","Chưa đọc: giọng tạo không kịp"`,
      `${at},"Mai","Mai","Mai","Chưa đọc","Được chữ nhưng giọng tạo không kịp","Mai","","","Đã đọc"`,
      `${at},"Tú","Tú","hello","Không tính","Trò chuyện, không phải lời xin chữ","","","",""`,
      `${at},"Hà","Hà","Hà","Đang chờ","Chưa tới lượt, hoặc màn hình live đóng hay tải lại trước khi tới lượt","Hà","","",""`
    ]);
    expect(lines(FILE.replace('.csv', '_ong-do-da-doc.csv'))).toEqual([
      `${at},"Khách tự nói bình luận","Lan","Ông ơi cho con chữ An.","Đã đọc"`,
      `${at},"Lời tặng chữ","Lan","Tặng Lan chữ An.","Chưa đọc: giọng tạo không kịp"`,
      `${at},"Ông đồ đọc hộ bình luận, cảm ơn quà","Lan","Mai xin chữ Mai.","Chưa đọc: giọng tạo không kịp"`,
      `${at},"Lời tặng chữ","Lan","Tặng Mai chữ Mai.","Đã đọc"`
    ]);
  });
});

describe('File bình luận theo buổi live', () => {
  it('đặt theo năm, tháng, ngày, giờ Việt Nam, và ghi chữ đã cho đúng bình luận', () => {
    const room = connect();
    chat(room, 'Lan', 'xin chữ an', 'An');
    chat(room, 'Lan', 'xin chữ an');
    files.flush();
    expect(read().startsWith('\uFEFF"Thời gian","Tên người xem"')).toBe(true);
    expect(lines()).toEqual([
      '"2027-01-01 00:05:00","Lan","Lan","xin chữ an","Hiểu rõ","Bình an, gia đạo","","An",""',
      '"2027-01-01 00:05:00","Lan","Lan","xin chữ an","Hiểu rõ","Bình an, gia đạo","","","Chưa cho chữ vì đã có lượt trong 10 phút"'
    ]);
  });

  it('chỉ nối thêm dòng mới, giữ nguyên phần đã có và không ghi lại buổi cũ', () => {
    const room = connect();
    chat(room, 'Lan', 'a');
    files.flush();
    fs.appendFileSync(path.join(dir, 'binh-luan', FILE), 'ghi chú của tôi\r\n');
    chat(room, 'Tú', 'b');
    files.flush();
    files.flush();
    expect(lines().length).toBe(3);
    expect(lines()[1]).toBe('ghi chú của tôi');
    rmSync(path.join(dir, 'binh-luan', FILE));
    files.flush();
    expect(existsSync(path.join(dir, 'binh-luan', FILE))).toBe(false);
  });

  it('không mất dòng khi Excel khóa file rồi server tắt', () => {
    const room = connect();
    chat(room, 'Lan', 'a');
    files.flush();
    const locked = spyOn(fs, 'appendFileSync').mockImplementation(() => { throw new Error('EBUSY'); });
    chat(room, 'Tú', 'b');
    expect(() => files.flush()).not.toThrow();
    locked.mockRestore();
    files.stop();
    history.close();
    open();
    files.flush();
    expect(lines().map((line) => line.split(',')[3])).toEqual(['"a"', '"b"']);
  });

  it('ghi hết buổi đông bình luận, và tách file cho hai buổi cùng phút', async () => {
    const room = connect();
    for (let i = 0; i < 1201; i++) chat(room, 'Lan', `câu ${i}`);
    chat(connect('phong-2'), 'Tú', 'b');
    files.flush();
    for (let i = 0; i < 100 && files.timer; i++) await Bun.sleep(5);
    expect(lines().length).toBe(1201);
    expect(lines('2027/01/2027-01-01_00h05_2.csv').length).toBe(1);
  });

  it('giữ ô nguyên vẹn khi bình luận có dấu nháy, xuống dòng hay công thức', () => {
    chat(connect(), '=Lan', '=1+1, "a"\nb');
    files.flush();
    expect(lines()[0]).toContain(`"'=Lan","'=Lan"`);
    expect(lines()[0]).toContain(`"'=1+1, ""a"" b"`);
  });

  it('mở được cơ sở dữ liệu tạo từ bản trước', () => {
    const old = path.join(dir, 'cu');
    mkdirSync(old);
    const db = new Database(path.join(old, 'live.sqlite'), { create: true });
    db.exec(`CREATE TABLE sessions (id INTEGER PRIMARY KEY, room_id TEXT UNIQUE, username TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER);
      CREATE TABLE calligraphy (id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL, created_at INTEGER NOT NULL, unique_id TEXT, nickname TEXT,
        comment TEXT, wish_group TEXT, work TEXT NOT NULL, tier INTEGER NOT NULL, coins INTEGER NOT NULL);`);
    db.close();
    history.close();
    history = new LiveHistory(path.join(old, 'live.sqlite'), { now: () => startedAt });
    files.history = history;
    chat(connect(), 'Lan', 'xin chữ an', 'An');
    files.flush();
    expect(lines()[0]).toContain('"An"');
  });

  it.each([
    ['xin chữ thi đỗ', 'clear'], ['ông đồ cho con xin chữ với ạ', 'ask'], ['xin chữ cho con mèo nhà em', 'vague'],
    ['mong hết deadline', 'missed'], ['xin chào ông đồ', 'chat'], ['em không muốn sống nữa', 'distress']
  ])('xếp "%s" vào loại %s', (text, status) => {
    expect(classify(understand(text))).toBe(status);
  });
});
