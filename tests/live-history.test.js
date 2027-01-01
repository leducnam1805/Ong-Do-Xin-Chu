import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { LiveHistory } = require('../lib/live-history.cjs');

const user = { id: '42', displayId: 'minh.tam', nickname: 'Minh Tâm' };
const message = (msgId, rest = {}) => ({
  common: { msgId, createTime: '1798378000000' }, user, ...rest
});
const rose = (msgId, repeatCount, rest = {}) => message(msgId, {
  giftId: '5655', gift: { name: 'Rose', diamondCount: 1, type: 1 },
  groupId: '900', repeatCount, repeatEnd: 0, ...rest
});

let dir;
let file;
let history;

function connect(roomId = 'room-1', isActive) {
  const connection = Object.assign(new EventEmitter(), { roomId, isConnected: true, isConnecting: false });
  history.attach(connection, 'chua_online', isActive);
  return connection;
}
const rows = (sql) => history.db.query(sql).all();

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'live-history-'));
  file = path.join(dir, 'data', 'live-history.sqlite');
  history = new LiveHistory(file, { now: () => 1798379000000 });
});
afterEach(() => {
  history.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('Live history', () => {
  it('nhận ra người đã được chữ ở buổi trước, không tính buổi này hay phòng vừa mở lại', () => {
    let now = 1798379000000;
    history.now = () => now;
    const give = (roomId, uniqueId, work) => {
      history.sessionId = history.openSession(roomId, 'chua_online');
      return history.recordCalligraphy({ uniqueId, work, tier: 0, coins: 0 });
    };
    const first = give('buổi 1', 'lan', 'An');
    give('buổi 1', 'ha', 'Phúc');
    expect(history.lastVisit('lan')).toBeNull();
    now += 30 * 60000;
    history.sessionId = history.openSession('mở lại', 'chua_online');
    expect(history.lastVisit('lan')).toBeNull();
    now += 86400000;
    history.sessionId = history.openSession('buổi 2', 'chua_online');
    expect(history.lastVisit('lan')).toEqual({ work: 'An' }); // buổi cũ chưa ghi giờ viết
    expect(history.lastVisit('ai đó')).toBeNull();
    expect(history.lastVisit('')).toBeNull();
    history.markStarted(first);
    history.markWritten(first);
    expect(history.lastVisit('ha')).toEqual({ work: '' }); // chờ mà chưa được viết
    give('buổi 2', 'lan', 'Lộc');
    expect(history.lastVisit('lan')).toEqual({ work: 'An' });
  });

  it('stores comments with their author and TikTok timestamp', () => {
    connect().emit('chat', message('1', { content: 'Cầu bình an 🙏' }));
    expect(rows('SELECT * FROM events')).toMatchObject([{
      type: 'comment', comment: 'Cầu bình an 🙏', user_id: '42',
      unique_id: 'minh.tam', nickname: 'Minh Tâm', created_at: 1798378000000
    }]);
  });

  it('ignores messages replayed after reconnecting to the same live', () => {
    const first = connect();
    first.emit('chat', message('1', { content: 'a' }));
    first.emit('disconnected', {});
    expect(rows('SELECT ended_at FROM sessions')).toEqual([{ ended_at: 1798379000000 }]);

    const second = connect();
    second.emit('chat', message('1', { content: 'a' }));
    second.emit('chat', message('2', { content: 'b' }));
    expect(rows('SELECT comment FROM events ORDER BY id')).toEqual([{ comment: 'a' }, { comment: 'b' }]);
    expect(rows('SELECT ended_at FROM sessions')).toEqual([{ ended_at: null }]);
  });

  it('keeps one row per gift combo, across repeats, reconnects and restarts', () => {
    const connection = connect();
    connection.emit('gift', rose('1', 1));
    connection.emit('gift', rose('2', 4));
    history.close();
    history = new LiveHistory(file);
    const reconnected = connect();
    reconnected.emit('gift', rose('3', 5));
    reconnected.emit('gift', rose('4', 5, { repeatEnd: 1 }));
    reconnected.emit('gift', rose('2', 4));
    reconnected.emit('gift', rose('5', 2, { groupId: '901' }));
    expect(rows('SELECT gift_name, quantity, coins FROM events ORDER BY id')).toEqual([
      { gift_name: 'Rose', quantity: 5, coins: 5 },
      { gift_name: 'Rose', quantity: 2, coins: 2 }
    ]);
  });

  it('counts a combo without a group id once, from its final message', () => {
    const connection = connect();
    connection.emit('gift', rose('1', 2, { groupId: '0' }));
    connection.emit('gift', rose('2', 3, { groupId: '0', repeatEnd: 1 }));
    expect(rows('SELECT quantity FROM events')).toEqual([{ quantity: 3 }]);
  });

  it('stores separate non-combo gifts separately', () => {
    const connection = connect();
    const gift = { giftId: '7', gift: { name: 'Lion', diamondCount: 29999, type: 2 }, repeatCount: 1 };
    connection.emit('gift', message('1', gift));
    connection.emit('gift', message('2', gift));
    expect(rows('SELECT SUM(coins) AS coins, COUNT(*) AS n FROM events')).toEqual([{ coins: 59998, n: 2 }]);
  });

  it('stores likes uncapped, social actions, joins and viewer counts', () => {
    const connection = connect();
    connection.emit('like', message('1', { count: 40 }));
    connection.emit('follow', message('2'));
    connection.emit('social', message('3', { action: '3' }));
    connection.emit('member', message('4'));
    connection.emit('roomUser', { common: { msgId: '5' }, total: '120' });
    expect(rows('SELECT type, quantity FROM events ORDER BY id')).toEqual([
      { type: 'like', quantity: 40 },
      { type: 'follow', quantity: null },
      { type: 'share', quantity: null },
      { type: 'join', quantity: null },
      { type: 'viewers', quantity: 120 }
    ]);
  });

  it('records nothing for a connection the server has replaced', () => {
    connect('room-1', () => false).emit('chat', message('1', { content: 'a' }));
    expect(rows('SELECT * FROM sessions')).toEqual([]);
  });

  it('never throws into the live when storage fails', () => {
    const connection = connect();
    history.db.exec('DROP TABLE events');
    expect(() => connection.emit('chat', message('1', { content: 'a' }))).not.toThrow();

    const blocker = path.join(dir, 'not-a-folder');
    writeFileSync(blocker, '');
    const broken = new LiveHistory(path.join(blocker, 'x.sqlite'));
    expect(broken.db).toBeNull();
    expect(() => broken.attach(new EventEmitter(), 'x')).not.toThrow();
  });

  it('stores stickers and Q&A questions, which TikTok sends outside chat', () => {
    const connection = connect();
    connection.emit('emote', message('1', { emoteList: [{ emoteId: '9' }] }));
    connection.emit('questionNew', { common: { msgId: '2', createTime: '1798378000000' }, data: { content: 'Ông ơi con thi đỗ không?', user } });
    connection.emit('questionNew', { common: { msgId: '3' }, data: undefined });
    expect(rows('SELECT type, comment, unique_id FROM events ORDER BY id')).toEqual([
      { type: 'comment', comment: '[nhãn dán]', unique_id: 'minh.tam' },
      { type: 'comment', comment: 'Ông ơi con thi đỗ không?', unique_id: 'minh.tam' }
    ]);
  });

  it('keeps comments that arrive while the database is locked, and saves them afterwards', () => {
    const connection = connect();
    connection.emit('chat', message('1', { content: 'a' }));
    history.db.exec('PRAGMA busy_timeout = 0');
    const other = new Database(file);
    other.exec('BEGIN IMMEDIATE');
    connection.emit('chat', message('2', { content: 'b' }));
    connection.emit('chat', message('3', { content: 'c' }));
    history.saveUnsaved();
    expect(history.unsaved.length).toBe(2);
    other.exec('ROLLBACK');
    other.close();
    connection.emit('disconnected', {});
    history.saveUnsaved();
    expect(rows('SELECT comment, created_at FROM events ORDER BY id')).toEqual(
      ['a', 'b', 'c'].map((comment) => ({ comment, created_at: 1798378000000 }))
    );
    expect(rows('SELECT COUNT(*) AS n, MAX(ended_at) AS ended FROM sessions')).toEqual([{ n: 1, ended: 1798379000000 }]);
  });

  it('writes a file other tools can open while the server is running', () => {
    connect().emit('chat', message('1', { content: 'a' }));
    const reader = new Database(file, { readonly: true });
    expect(reader.query('SELECT COUNT(*) AS n FROM events').get()).toEqual({ n: 1 });
    reader.close();
  });
});
