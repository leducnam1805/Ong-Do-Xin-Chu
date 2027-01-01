'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeGiftPayload } = require('./tiktok-gift-payload.cjs');

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY,
    room_id TEXT UNIQUE,
    username TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    msg_id TEXT,
    type TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    user_id TEXT,
    unique_id TEXT,
    nickname TEXT,
    comment TEXT,
    quantity INTEGER,
    gift_id TEXT,
    gift_name TEXT,
    coins INTEGER,
    UNIQUE (session_id, msg_id)
  );
  CREATE INDEX IF NOT EXISTS events_by_time ON events (session_id, type, created_at);
  CREATE TABLE IF NOT EXISTS calligraphy (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    created_at INTEGER NOT NULL,
    unique_id TEXT,
    nickname TEXT,
    comment TEXT,
    wish_group TEXT,
    work TEXT NOT NULL,
    tier INTEGER NOT NULL,
    coins INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS spoken (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    at INTEGER NOT NULL,       -- lúc bắt đầu đọc, hoặc lúc bỏ câu
    turn_id TEXT NOT NULL,
    event_id INTEGER,          -- bình luận được đọc trong lượt này
    kind TEXT NOT NULL,        -- các khóa của SPOKEN_KINDS trong comment-files.cjs
    nickname TEXT,
    text TEXT NOT NULL,        -- nguyên văn câu
    result TEXT NOT NULL,      -- read, late, error, off, stopped
    UNIQUE (session_id, turn_id, kind)
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY,
    event_id INTEGER UNIQUE REFERENCES events(id), -- bình luận được duyệt; trống là câu người trực tự thêm
    nickname TEXT NOT NULL DEFAULT '',
    comment TEXT NOT NULL,             -- câu đã sửa, trống là giữ câu gốc; với câu tự thêm thì là chính câu đó
    intent TEXT NOT NULL DEFAULT '',   -- ý đúng: các khóa của INTENTS trong comment-archive.cjs
    want TEXT NOT NULL DEFAULT '',     -- chữ đúng, khi xin đích danh
    note TEXT NOT NULL DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS spoken_by_comment ON spoken (session_id, event_id);
`;

// Cột thêm sau; file cơ sở dữ liệu cũ được bổ sung khi mở.
const ADDED_COLUMNS = [
  ['sessions', 'comment_file', 'TEXT'],                   // file bình luận của buổi, tính từ thư mục binh-luan
  ['sessions', 'exported_id', 'INTEGER NOT NULL DEFAULT 0'], // sự kiện cuối cùng đã ghi vào file đó
  ['calligraphy', 'event_id', 'INTEGER'],                 // bình luận được chữ này; quà thì để trống
  // Màn hình live báo lúc bắt đầu lượt và lúc viết xong nét cuối. Trừ created_at (lúc xin) là ra thời gian chờ.
  ['calligraphy', 'started_at', 'INTEGER'],
  ['calligraphy', 'written_at', 'INTEGER'],
  ['events', 'reading', 'TEXT'],            // bình luận đã được đọc chưa, hoặc vì sao không: các khóa của READINGS trong comment-files.cjs
  ['events', 'read_at', 'INTEGER'],
  ['calligraphy', 'gift_reading', 'TEXT'],  // lời tặng chữ: read, late, error, off, stopped
  ['reviews', 'speak', 'INTEGER'],          // 1: người trực dặn đọc câu này, cả khi gặp lại; 0: đã thôi dặn
  ['calligraphy', 'picture', 'TEXT']        // JSON đủ để vẽ lại bức chữ thành ảnh: work, user, tier, blessing
];

// Tạo sau khi đã thêm cột. Thiếu nó thì mỗi lần ghi file đối chiếu phải dò cả bảng chữ, buổi đông là live khựng.
const ADDED_INDEXES = `
  CREATE INDEX IF NOT EXISTS calligraphy_by_comment ON calligraphy (session_id, event_id);
  CREATE INDEX IF NOT EXISTS calligraphy_by_viewer ON calligraphy (unique_id);
`;

const NEW_ROOM_MS = 60 * 60 * 1000; // phát lại sau khi rớt thì TikTok mở phòng mới, chưa phải một buổi khác

const RETRY_MS = 3000;
const MAX_UNSAVED = 20000;
const STICKER = '[nhãn dán]';

const text = (value) => (value === undefined || value === null || value === '' ? null : String(value));

// TikTok sends 64-bit fields as strings, and "0" when a field is not set.
const messageId = (value) => (text(value) === '0' ? null : text(value));

function eventTime(data, now) {
  const raw = Number(data?.common?.createTime);
  if (!Number.isFinite(raw) || raw <= 0) return now;
  return raw < 1e12 ? raw * 1000 : raw;
}

function readUser(data) {
  const u = data?.user || {};
  const id = text(u.id ?? u.userId);
  return {
    userId: id === '0' ? null : id,
    uniqueId: text(u.uniqueId || u.displayId),
    nickname: text(u.nickname)
  };
}

/**
 * Stores every live event in SQLite for later analysis.
 * One session row is one TikTok room, so reconnecting to the same live continues it.
 * A storage failure is logged and never interrupts the live itself.
 */
class LiveHistory {
  constructor(file, { now = Date.now, onComment = () => {}, onReading = () => {} } = {}) {
    this.now = now;
    this.onComment = onComment;
    this.onReading = onReading;
    this.lastCommentId = null;
    this.db = null;
    this.lastError = null;
    this.sessionId = null;
    this.file = file;
    this.unsaved = []; // bình luận chưa ghi được, chờ ghi lại
    this.retryTimer = null;
    this.open();
  }

  open() {
    const { file } = this;
    try {
      const { Database } = require('bun:sqlite');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      this.db = new Database(file, { create: true });
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 2000;');
      this.db.exec(SCHEMA);
      for (const [table, column, type] of ADDED_COLUMNS) {
        const known = this.db.query(`PRAGMA table_info(${table})`).all().some(({ name }) => name === column);
        if (!known) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
      this.db.exec(ADDED_INDEXES);
    } catch (err) {
      this.db = null;
      console.warn('[History] Không mở được cơ sở dữ liệu, sẽ không lưu lịch sử live:', err.message);
    }
  }

  guard(action) {
    if (!this.db) return;
    try {
      action();
      this.lastError = null;
    } catch (err) {
      // Log a repeated failure once, not once per event.
      if (this.lastError !== err.message) console.warn('[History] Lỗi lưu sự kiện:', err.message);
      this.lastError = err.message;
    }
  }

  openSession(roomId, username) {
    const { id } = this.db.query(`
      INSERT INTO sessions (room_id, username, started_at) VALUES (?, ?, ?)
      ON CONFLICT (room_id) DO UPDATE SET ended_at = NULL
      RETURNING id
    `).get(text(roomId), username, this.now());
    return id;
  }

  /** TikTok replays recent messages on reconnect; the unique msg_id drops the repeats. */
  insert(sessionId, type, data, fields = {}) {
    const user = readUser(data);
    const { id } = this.db.query(`
      INSERT INTO events
        (session_id, msg_id, type, created_at, user_id, unique_id, nickname,
         comment, quantity, gift_id, gift_name, coins)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (session_id, msg_id) DO UPDATE SET
        quantity = MAX(quantity, excluded.quantity),
        coins = MAX(coins, excluded.coins)
      RETURNING id
    `).get(
      sessionId, fields.key ?? messageId(data?.common?.msgId), type, eventTime(data, this.now()),
      user.userId, user.uniqueId, user.nickname,
      fields.comment ?? null, fields.quantity ?? null,
      fields.giftId ?? null, fields.giftName ?? null, fields.coins ?? null
    );
    return id;
  }

  /**
   * Bình luận không được mất: cơ sở dữ liệu đang bận hay bị khóa thì giữ trong bộ nhớ và ghi lại sau.
   * @returns {number|null} mã dòng; null là chưa ghi được
   */
  saveComment(session, data, comment, room) {
    let id = null;
    this.guard(() => { id = this.insert(session(), 'comment', data, { comment }); });
    if (id === null) {
      if (this.unsaved.length < MAX_UNSAVED) this.unsaved.push({ data, comment, room });
      this.retryTimer ??= setTimeout(() => this.saveUnsaved(), RETRY_MS);
    } else this.onComment();
    return id;
  }

  saveUnsaved() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    while (this.db && this.unsaved.length) {
      const { data, comment, room } = this.unsaved[0];
      let saved = false;
      this.guard(() => {
        // Buổi có thể đã kết thúc trong lúc chờ: dùng lại dòng cũ để không mở lại buổi đó.
        const known = this.db.query('SELECT id FROM sessions WHERE room_id = ?').get(text(room.roomId))?.id;
        this.insert(known ?? this.openSession(room.roomId, room.username), 'comment', data, { comment });
        saved = true;
      });
      if (!saved) {
        this.retryTimer = setTimeout(() => this.saveUnsaved(), RETRY_MS);
        return;
      }
      this.unsaved.shift();
      if (!this.unsaved.length) this.onComment();
    }
  }

  insertGift(sessionId, data) {
    const gift = normalizeGiftPayload(data);
    const fields = {
      quantity: gift.repeatCount,
      giftId: text(gift.giftId),
      giftName: text(gift.giftName),
      coins: gift.diamondCount * gift.repeatCount
    };
    if (gift.streakable) {
      // A combo arrives as many messages carrying a running total. Keep one row
      // per combo and raise its total, so replays and restarts cannot double it.
      const groupId = messageId(data?.groupId);
      if (groupId) {
        const { userId, uniqueId } = readUser(data);
        fields.key = `combo:${groupId}:${userId || uniqueId || ''}:${gift.giftId}`;
      } else if (!gift.repeatEnd) {
        return; // Without a combo id, only the final message has a usable total.
      }
    }
    this.insert(sessionId, 'gift', data, fields);
  }

  /** Chữ đã cho trong buổi live đang ghi; trả về mã dòng. Lượt thử không có phiên nên không được lưu. */
  recordCalligraphy({ uniqueId, nickname, comment, group, work, tier, coins, picture, eventId = this.lastCommentId }) {
    const sessionId = this.sessionId;
    if (sessionId === null) return null;
    let id = null;
    this.guard(() => { id = this.db.query(`
      INSERT INTO calligraphy
        (session_id, created_at, unique_id, nickname, comment, wish_group, work, tier, coins, event_id, picture)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id
    `).get(sessionId, this.now(), text(uniqueId), text(nickname), text(comment), text(group), work, tier, coins,
      coins ? null : eventId, picture ? JSON.stringify(picture) : null).id; });
    if (!coins) this.markReading(eventId, 'waiting');
    return id;
  }

  /** Người xem đổi chữ khi chưa tới lượt: sửa dòng cũ, để mỗi lượt vẫn là một dòng. */
  changeCalligraphy(id, { comment, group, work, picture, eventId = this.lastCommentId }) {
    this.markReading(this.commentOf(id), 'replaced');
    this.markReading(eventId, 'waiting');
    this.guard(() => this.db.query('UPDATE calligraphy SET comment = ?, wish_group = ?, work = ?, event_id = ?, picture = ? WHERE id = ?')
      .run(text(comment), text(group), work, eventId, picture ? JSON.stringify(picture) : null, id));
  }

  /** Hàng chờ đầy, hoặc người trực bỏ qua, nên lượt này không được viết. Bình luận của họ vẫn còn nguyên. */
  removeCalligraphy(id, reading = 'full') {
    this.markReading(this.commentOf(id), reading);
    this.guard(() => this.db.query('DELETE FROM calligraphy WHERE id = ? AND started_at IS NULL').run(id));
  }

  /**
   * Lần gần nhất người này xin chữ ở một buổi live trước.
   * @returns {{work:string}|null} work rỗng khi lần đó chưa kịp viết; null là khách mới
   */
  lastVisit(uniqueId) {
    if (!uniqueId) return null;
    let visit = null;
    this.guard(() => {
      // Các buổi đầu chưa ghi giờ viết: cả buổi không có dòng nào ghi giờ thì coi như đã viết.
      visit = this.db.query(`
        SELECT work, written_at IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM calligraphy WHERE session_id = k.session_id AND started_at IS NOT NULL
        ) AS written
        FROM calligraphy k WHERE unique_id = ?1 AND session_id IS NOT ?2 AND created_at < ?3
        ORDER BY written DESC, id DESC LIMIT 1
      `).get(uniqueId, this.sessionId, this.now() - NEW_ROOM_MS);
    });
    return visit && { work: visit.written ? visit.work : '' };
  }

  markStarted(id) {
    this.guard(() => this.db.query('UPDATE calligraphy SET started_at = COALESCE(started_at, ?) WHERE id = ?').run(this.now(), id));
  }

  markWritten(id) {
    this.guard(() => this.db.query('UPDATE calligraphy SET written_at = COALESCE(written_at, ?) WHERE id = ?').run(this.now(), id));
  }

  /** Những bức đã viết xong, mới nhất trước. Buổi cũ chưa ghi lúc viết xong thì lấy hết. sessionId: 0 là mọi buổi. */
  writtenWorks(sessionId = 0) {
    if (!this.db) return [];
    return this.db.query(`
      SELECT k.id, k.created_at AS at, k.written_at AS writtenAt, k.unique_id AS uniqueId, k.nickname, k.work, k.tier, k.picture, s.username AS channel
      FROM calligraphy k JOIN sessions s ON s.id = k.session_id
      WHERE (?1 = 0 OR k.session_id = ?1) AND (k.written_at IS NOT NULL OR k.picture IS NULL) ORDER BY k.id DESC
    `).all(sessionId);
  }

  /** Bình luận được lượt này; quà thì không có. */
  commentOf(id) {
    let eventId = null;
    this.guard(() => { eventId = this.db.query('SELECT event_id AS eventId FROM calligraphy WHERE id = ?').get(id)?.eventId ?? null; });
    return eventId;
  }

  /** Ghi bình luận đã được đọc chưa và vì sao. Mở hai màn hình live thì chỉ cần một bên đọc được. */
  markReading(eventId, reading) {
    if (!eventId) return;
    this.guard(() => {
      this.db.query("UPDATE events SET reading = ?, read_at = ? WHERE id = ? AND reading IS NOT 'read'")
        .run(reading, reading === 'read' ? this.now() : null, eventId);
      this.onReading(this.db.query('SELECT session_id AS id FROM events WHERE id = ?').get(eventId)?.id);
    });
  }

  /** Một câu ông đồ hay người xem đã đọc, hoặc phải bỏ. Mở hai màn hình live thì chỉ cần một bên đọc được. */
  recordSpoken({ turnId, kind, user, text: words, result, ago = 0, calligraphyId = null }) {
    const sessionId = this.sessionId;
    if (sessionId === null) return;
    const eventId = calligraphyId ? this.commentOf(calligraphyId) : null;
    this.guard(() => {
      this.db.query(`
        INSERT INTO spoken (session_id, at, turn_id, event_id, kind, nickname, text, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (session_id, turn_id, kind) DO UPDATE SET at = excluded.at, text = excluded.text, result = excluded.result
        WHERE result <> 'read'
      `).run(sessionId, this.now() - ago, turnId, eventId, kind, text(user), words, result);
      if (kind === 'gift' && calligraphyId) {
        this.db.query("UPDATE calligraphy SET gift_reading = ? WHERE id = ? AND gift_reading IS NOT 'read'").run(result, calligraphyId);
      }
      this.onReading(sessionId);
    });
    if (kind === 'ask' || kind === 'intro') this.markReading(eventId, result);
  }

  /** Buổi gần nhất có ghi việc đọc, để ghi bù file sau khi server khởi động lại. */
  lastReadSession() {
    return this.db.query('SELECT session_id AS id FROM events WHERE reading IS NOT NULL ORDER BY id DESC LIMIT 1').get()?.id;
  }

  commentFileOf(sessionId) {
    return this.db.query('SELECT comment_file AS file FROM sessions WHERE id = ?').get(sessionId)?.file;
  }

  spokenOf(sessionId) {
    return this.db.query('SELECT at, kind, nickname, text, result FROM spoken WHERE session_id = ? ORDER BY at, id').all(sessionId);
  }

  /** Câu đã đọc hoặc phải bỏ, mới nhất trước. sessionId: 0 là mọi buổi. */
  spokenBefore({ sessionId = 0, before = 0, limit }) {
    if (!this.db) return [];
    return this.db.query(`
      SELECT id, session_id AS session, at, kind, nickname, text, result FROM spoken
      WHERE (?1 = 0 OR session_id = ?1) AND (?2 = 0 OR id < ?2) ORDER BY id DESC LIMIT ?3
    `).all(sessionId, before, limit);
  }

  spokenCounts(sessionId = 0) {
    if (!this.db) return [];
    return this.db.query(`
      SELECT kind, SUM(result = 'read') AS read, SUM(result <> 'read') AS dropped FROM spoken WHERE ?1 = 0 OR session_id = ?1 GROUP BY kind
    `).all(sessionId);
  }

  readingsOf(sessionId) {
    return this.db.query(`
      SELECT e.created_at AS at, e.unique_id AS uniqueId, e.nickname, e.comment, e.reading, e.read_at AS readAt,
        k.work, k.gift_reading AS giftReading,
        (SELECT text FROM spoken WHERE session_id = e.session_id AND event_id = e.id AND kind IN ('ask', 'intro') AND result = 'read' ORDER BY kind LIMIT 1) AS spoken
      FROM events e LEFT JOIN calligraphy k ON k.session_id = e.session_id AND k.event_id = e.id
      WHERE e.session_id = ? AND e.type = 'comment' AND e.reading IS NOT NULL ORDER BY e.id
    `).all(sessionId);
  }

  /** Call before connection.connect(): TikTok replays recent messages while connecting. */
  attach(connection, username, isActive = () => true) {
    if (!this.db) this.open();
    if (!this.db) return;
    let sessionId = null;
    const session = () => {
      sessionId ??= this.openSession(connection.roomId, username);
      this.sessionId = sessionId;
      return sessionId;
    };
    const on = (event, handler) => connection.on(event, (data) => {
      if (isActive()) this.guard(() => handler(data));
    });
    const saveComment = (data, comment) => this.saveComment(session, data, String(comment ?? ''), { roomId: connection.roomId, username });
    const social = (type) => (data) => this.insert(session(), type, data);
    const endSession = () => {
      if (sessionId === null) return;
      this.guard(() => this.db.query('UPDATE sessions SET ended_at = ? WHERE id = ?').run(this.now(), sessionId));
      if (this.sessionId === sessionId) this.sessionId = null;
      sessionId = null;
    };

    on('connected', () => session());
    on('chat', (data) => {
      // Server xử lý bình luận ngay sau đây, trong cùng một lượt, nên chữ vừa cho là của bình luận này.
      this.lastCommentId = null;
      this.lastCommentId = saveComment(data, data?.content ?? data?.comment);
    });
    // Hai loại này TikTok gửi riêng, không nằm trong "chat". Ông đồ không đáp, chỉ lưu lại.
    on('emote', (data) => saveComment(data, STICKER));
    on('questionNew', ({ common, data: question } = {}) => {
      if (question?.content) saveComment({ common, user: question.user }, question.content);
    });
    on('gift', (data) => this.insertGift(session(), data));
    on('like', (data) => this.insert(session(), 'like', data, {
      quantity: Number(data?.count ?? data?.likeCount) || 1
    }));
    on('member', social('join'));
    on('follow', social('follow'));
    on('share', social('share'));
    on('social', (data) => {
      const action = String(data?.action ?? '');
      if (action === '1') this.insert(session(), 'follow', data);
      else if (action === '3') this.insert(session(), 'share', data);
    });
    on('roomUser', (data) => {
      const viewers = Number(data?.total ?? data?.viewerCount);
      if (viewers > 0) this.insert(session(), 'viewers', data, { quantity: viewers });
    });

    connection.on('disconnected', endSession);
    // A failed connect emits "error" without "disconnected".
    connection.on('error', () => {
      if (!connection.isConnected && !connection.isConnecting) endSession();
    });
  }

  /** Các buổi có bình luận chưa ghi ra file. */
  sessionsToExport() {
    return this.db.query(`
      SELECT id, username, started_at AS startedAt, comment_file AS file, exported_id AS exportedId FROM sessions s
      WHERE EXISTS (SELECT 1 FROM events WHERE session_id = s.id AND type = 'comment' AND id > s.exported_id)
      ORDER BY id
    `).all();
  }

  commentsAfter(sessionId, eventId, limit) {
    return this.db.query(`
      SELECT e.id, e.created_at AS at, e.unique_id AS uniqueId, e.nickname, e.comment, e.reading,
        (SELECT work FROM calligraphy WHERE session_id = e.session_id AND event_id = e.id) AS work
      FROM events e WHERE e.session_id = ? AND e.type = 'comment' AND e.id > ? ORDER BY e.id LIMIT ?
    `).all(sessionId, eventId, limit);
  }

  /** Các buổi có bình luận, mới nhất trước. */
  commentSessions() {
    if (!this.db) return [];
    return this.db.query(`
      SELECT s.id, s.username, s.started_at AS startedAt, COUNT(*) AS comments
      FROM sessions s JOIN events e ON e.session_id = s.id AND e.type = 'comment' GROUP BY s.id ORDER BY s.started_at DESC
    `).all();
  }

  /**
   * Bình luận mới nhất trước, kèm phần đã duyệt. sessionId: 0 là mọi buổi, -1 là những câu người trực tự thêm.
   * fixed: câu đã sửa; comment luôn là câu gốc.
   */
  commentsBefore({ sessionId = 0, before = 0, limit }) {
    if (!this.db) return [];
    if (sessionId === -1) {
      return this.db.query(`
        SELECT id, 'r' || id AS key, NULL AS session, created_at AS at, '' AS uniqueId, nickname, comment, NULL AS reading, NULL AS work,
          '' AS fixed, intent, want, note, deleted, speak
        FROM reviews WHERE event_id IS NULL AND (?1 = 0 OR id < ?1) ORDER BY id DESC LIMIT ?2
      `).all(before, limit);
    }
    return this.db.query(`
      SELECT e.id, 'e' || e.id AS key, e.session_id AS session, e.created_at AS at, e.unique_id AS uniqueId, e.nickname, e.comment, e.reading,
        (SELECT work FROM calligraphy WHERE session_id = e.session_id AND event_id = e.id) AS work,
        r.comment AS fixed, r.intent, r.want, r.note, r.deleted, r.speak
      FROM events e LEFT JOIN reviews r ON r.event_id = e.id
      WHERE e.type = 'comment' AND (?1 = 0 OR e.session_id = ?1) AND (?2 = 0 OR e.id < ?2) ORDER BY e.id DESC LIMIT ?3
    `).all(sessionId, before, limit);
  }

  /** "e12": bình luận trong phòng live. "r5": câu tự thêm. */
  findReviewed(key) {
    if (!this.db) throw new Error('Server không mở được nơi lưu bình luận');
    const [, type, id] = /^([er])(\d+)$/.exec(key) ?? [];
    const found = type === 'e' ? this.db.query("SELECT id, comment FROM events WHERE id = ? AND type = 'comment'").get(Number(id))
      : type === 'r' ? this.db.query('SELECT id, comment FROM reviews WHERE id = ? AND event_id IS NULL').get(Number(id)) : null;
    if (!found) throw new Error('Không tìm thấy bình luận này');
    return { ...found, live: type === 'e' };
  }

  /**
   * Ghi phần duyệt của một bình luận; không có key là thêm câu mới. Bình luận gốc của người xem không bị sửa.
   * @returns {{key:string, same:number}} same: số câu giống hệt được ghi theo, trừ những câu đã duyệt riêng
   */
  saveReview({ key, comment, nickname, intent, want, note, same = false }) {
    const now = this.now();
    if (!key) {
      if (!this.db) throw new Error('Server không mở được nơi lưu bình luận');
      if (!comment) throw new Error('Chưa có nội dung bình luận');
      const { id } = this.db.query(`
        INSERT INTO reviews (nickname, comment, intent, want, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
      `).get(nickname, comment, intent, want, note, now, now);
      return { key: `r${id}`, same: 0 };
    }
    const { id, comment: original, live } = this.findReviewed(key);
    if (!live) {
      if (!comment) throw new Error('Chưa có nội dung bình luận');
      this.db.query('UPDATE reviews SET nickname = ?, comment = ?, intent = ?, want = ?, note = ?, updated_at = ? WHERE id = ?')
        .run(nickname, comment, intent, want, note, now, id);
      return { key, same: 0 };
    }
    const fixed = comment && comment !== String(original).replace(/\s+/g, ' ').trim() ? comment : '';
    this.db.query(`
      INSERT INTO reviews (event_id, comment, intent, want, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (event_id) DO UPDATE SET comment = excluded.comment, intent = excluded.intent, want = excluded.want,
        note = excluded.note, updated_at = excluded.updated_at
    `).run(id, fixed, intent, want, note, now, now);
    if (!same || !intent) return { key, same: 0 };
    const { changes } = this.db.query(`
      INSERT INTO reviews (event_id, comment, intent, want, note, created_at, updated_at)
      SELECT id, '', ?1, ?2, '', ?3, ?3 FROM events WHERE type = 'comment' AND comment = ?4 AND id <> ?5
      ON CONFLICT (event_id) DO NOTHING
    `).run(intent, want, now, original, id);
    return { key, same: changes };
  }

  /** Dặn ông đồ đọc câu này, hoặc thôi dặn. Câu đã sửa và ghi chú giữ nguyên. */
  setReviewSpeak(key, { speak, intent, want }) {
    const { id, live } = this.findReviewed(key);
    const now = this.now();
    if (!live) this.db.query('UPDATE reviews SET speak = ?, intent = ?, want = ?, updated_at = ? WHERE id = ?').run(speak ? 1 : 0, intent, want, now, id);
    else {
      this.db.query(`
        INSERT INTO reviews (event_id, comment, intent, want, speak, created_at, updated_at) VALUES (?1, '', ?2, ?3, ?4, ?5, ?5)
        ON CONFLICT (event_id) DO UPDATE SET intent = excluded.intent, want = excluded.want, speak = excluded.speak, updated_at = excluded.updated_at
      `).run(id, intent, want, speak ? 1 : 0, now);
    }
  }

  /** Phần duyệt của mọi bình luận chưa xóa, cũ trước, để live làm theo. */
  taughtRows() {
    if (!this.db) return [];
    return this.db.query(`
      SELECT COALESCE(e.comment, r.comment) AS comment, r.intent, r.want, r.speak
      FROM reviews r LEFT JOIN events e ON e.id = r.event_id
      WHERE r.deleted = 0 AND (r.intent <> '' OR r.speak IS NOT NULL) ORDER BY r.updated_at, r.id
    `).all();
  }

  /** Một bình luận kèm phần đã duyệt, cùng dạng với commentsBefore. */
  commentByKey(key) {
    const { id, live } = this.findReviewed(key);
    const item = this.commentsBefore({ sessionId: live ? 0 : -1, before: id + 1, limit: 1 })[0];
    return live ? { ...item, userId: this.db.query('SELECT user_id AS userId FROM events WHERE id = ?').get(id).userId ?? '' } : item;
  }

  /** Xóa chỉ là giấu đi và không tính vào thống kê, nên khôi phục được. */
  setReviewDeleted(key, deleted) {
    const { id, live } = this.findReviewed(key);
    const now = this.now();
    if (!live) this.db.query('UPDATE reviews SET deleted = ?, updated_at = ? WHERE id = ?').run(deleted ? 1 : 0, now, id);
    else {
      this.db.query(`
        INSERT INTO reviews (event_id, comment, deleted, created_at, updated_at) VALUES (?1, '', ?2, ?3, ?3)
        ON CONFLICT (event_id) DO UPDATE SET deleted = excluded.deleted, updated_at = excluded.updated_at
      `).run(id, deleted ? 1 : 0, now);
    }
    return { key };
  }

  setCommentFile(sessionId, file) {
    this.db.query('UPDATE sessions SET comment_file = ?, exported_id = 0 WHERE id = ?').run(file, sessionId);
  }

  markExported(sessionId, eventId) {
    this.db.query('UPDATE sessions SET exported_id = ? WHERE id = ?').run(eventId, sessionId);
  }

  close() {
    this.saveUnsaved();
    clearTimeout(this.retryTimer);
    this.db?.close();
    this.db = null;
  }
}

module.exports = { eventTime, LiveHistory, STICKER };
