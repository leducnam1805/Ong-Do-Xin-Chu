const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent, ControlEvent, ControlAction } = require('tiktok-live-connector');
const { normalizeGiftPayload, getGiftComboDelta } = require('./lib/tiktok-gift-payload.cjs');
const { LiveHistory, eventTime } = require('./lib/live-history.cjs');
const { isBareWorry, pickCheer } = require('./lib/exam-talk.cjs');
const { WORKS, GROUP_LABELS, BY_ID, readWish, isRaisingHand, isInDistress, soundsLikeAsking, paperTier, pickWork, pickBlessing, composeSpeech, explainWork, publicWork } = require('./lib/calligraphy.cjs');
const { composeAsk, composeReading, hasContact } = require('./lib/read-aloud.cjs');
const { normalizeWords } = require('./lib/comment-text.cjs');
const { moderate, CATEGORIES } = require('./lib/moderation.cjs');
const { BlockList } = require('./lib/block-list.cjs');
const { VOICE_GROUPS, pickVoice } = require('./lib/viewer-voice.cjs');
const { giftLabel, replyToGreeting, composeGiftThanks, composeLikeThanks, LIKE_THANKS } = require('./lib/thanks.cjs');
const { CommentArchive, EXCLUDED, INTENTS, intentOf } = require('./lib/comment-archive.cjs');
const { PolicyFile } = require('./lib/policy-file.cjs');
const { listKeepsakes } = require('./lib/keepsakes.cjs');
const { PinnedLines } = require('./lib/pinned-lines.cjs');
const { TaughtLines, isRequest, keyOf } = require('./lib/taught-lines.cjs');
const { toCsv } = require('./lib/csv.cjs');
const { CommentFiles, STATUS, SPOKEN_KINDS, SPOKEN_RESULTS } = require('./lib/comment-files.cjs');
const { LiveDesk } = require('./lib/live-desk.cjs');
const { composeAnnouncement } = require('./lib/announcements.cjs');
const { GREETER_VOICE, GREETING_LINES, Greeter, composeNamedLine, composeWelcome } = require('./lib/greeter.cjs');
const { DOOR_LINES, TURN_LINES, TURN_THANKS, composeDoorCard, composeDoorName } = require('./lib/regulars.cjs');
const { trimCache } = require('./lib/tts-cache.cjs');
const { INTRO: ROOM_GIFT_INTRO, ROOM_GIFT_MINUTES, RoomGiftClock, speechOf } = require('./lib/room-gift.cjs');
const { TetClock, dayOf, roomGifts, tetLines } = require('./lib/tet.cjs');
const { QUIZ_MINUTES, QUIZ_POINTS, Quiz, askOf, answerOf, praiseOf } = require('./lib/quiz.cjs');
const { FOLLOW_GOALS, addFollow, newFollowGoal, takeGoal, viewGoal } = require('./lib/follow-goal.cjs');
const { createStockVoices } = require('./lib/stock-voices.cjs');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const TTS_CACHE_DIR = path.join(DATA_DIR, 'tts-cache');
const STATE_FILE = path.join(DATA_DIR, 'session-state.json');
const HISTORY_FILE = path.join(DATA_DIR, 'live-history.sqlite');
const COMMENT_DIR = path.join(DATA_DIR, 'binh-luan');
const BLOCKED_FILE = path.join(DATA_DIR, 'nick-bi-khoa.json');
const PINNED_FILE = path.join(DATA_DIR, 'cau-ghim.json');

const policyFile = new PolicyFile(path.join(__dirname, 'docs', 'CHINH-SACH-TIKTOK.csv'), path.join(DATA_DIR, 'chinh-sach-tiktok.csv'));

const TTS_CACHE_MB = Number(process.env.TTS_CACHE_MB) || 1024;

fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
trimCache(TTS_CACHE_DIR, TTS_CACHE_MB * 1024 * 1024);

// ============================================================================
// 1. NHỊP CỦA BUỔI CHO CHỮ
// ============================================================================
const FREE_TURN_MS = 10 * 60 * 1000;      // mỗi người một lượt miễn phí trong 10 phút
const FEW_WAITING = 2;                     // còn ít người chờ thế này thì người đã có chữ được xin thêm chữ khác
const REPEAT_MS = 2 * 60 * 1000;          // không còn ai chờ thì sau chừng này được xin lại đúng chữ cũ
const INK_GOAL = 1000;                    // số tim để đầy một nghiên mực
const COMMUNAL_WORK_MS = 10 * 60 * 1000;  // bức chữ tặng cả phòng cách nhau ít nhất 10 phút
const GIFT_IDLE_MS = 5000;                // chuỗi quà ngưng 5 giây thì coi là xong
const EVERYONE = 'Cả Nhà';
const DEFAULT_VOICE = 'huuduc';           // Hữu Đức: nam, lớn tuổi, trầm, điềm đạm
/** Nhịp đọc: càng nhỏ càng chậm và trầm, 1 là giọng gốc. */
const readPace = (value) => Math.round(Math.min(1.1, Math.max(0.8, Number(value) || 0.94)) * 100) / 100;
const DEFAULT_PACE = readPace(process.env.ELDER_PACE);
const currentPace = () => state.settings.ttsPace ?? DEFAULT_PACE;

// ============================================================================
// 2. ZEROTTS PYTHON WORKER MANAGER
// ============================================================================
class ZeroTTSManager {
  constructor() {
    this.proc = null;
    this.ready = false;
    this.status = 'starting';
    this.voice = DEFAULT_VOICE;
    this.voices = [DEFAULT_VOICE];
    this.model = 'zeroweight-ai/ZeroTTS';
    this.pending = new Map();
    this.inflight = new Map();
    this.finished = new Map(); // câu đã tạo giọng -> kết quả của worker
    this.reqCounter = 0;
    this.askedAt = 0; // lần cuối có người cần giọng, không kể câu tạo sẵn
    this.buffer = '';
    if (process.env.DISABLE_ZEROTTS_WORKER === '1') {
      this.status = 'disabled';
      return;
    }
    this.startWorker();
  }

  resolvePythonBin() {
    const onWindows = process.platform === 'win32';
    const venvPy = onWindows
      ? path.join(__dirname, '.venv', 'Scripts', 'python.exe')
      : path.join(__dirname, '.venv', 'bin', 'python');
    if (fs.existsSync(venvPy)) return venvPy;
    return onWindows ? 'python' : 'python3';
  }

  startWorker() {
    const pyBin = this.resolvePythonBin();
    const scriptPath = path.join(__dirname, 'tts_worker.py');
    console.log(`[ZeroTTS] Khởi chạy worker với ${pyBin} (giọng mặc định: Hữu Đức)...`);

    this.status = 'loading';
    this.proc = spawn(pyBin, [scriptPath], {
      cwd: __dirname,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk.toString('utf8');
      let lines = this.buffer.split('\n');
      this.buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        this.handleWorkerLine(line.trim());
      }
    });

    this.proc.stderr.on('data', (chunk) => {
      const msg = chunk.toString('utf8').trim();
      if (msg) console.log(`[ZeroTTS stderr] ${msg}`);
    });

    this.proc.on('error', (err) => {
      console.warn(`[ZeroTTS] Không chạy được ${pyBin}: ${err.message}. Live vẫn chạy, chỉ không có giọng đọc.`);
      this.ready = false;
      this.status = 'stopped';
    });

    this.proc.on('exit', (code) => {
      console.warn(`[ZeroTTS] Worker thoát với mã ${code}`);
      this.ready = false;
      this.status = 'stopped';
      for (const [, item] of this.pending) {
        clearTimeout(item.timer);
        item.resolve({ ok: false, error: 'ZeroTTS worker exited' });
      }
      this.pending.clear();
    });
  }

  handleWorkerLine(line) {
    try {
      const msg = JSON.parse(line);
      if (msg.type === 'status') {
        this.status = msg.status;
        this.model = msg.model || this.model;
        broadcastNotification('tts.status', this.getStatus());
      } else if (msg.type === 'ready') {
        this.ready = true;
        this.status = 'ready';
        this.voice = msg.voice || DEFAULT_VOICE;
        this.voices = msg.voices || [DEFAULT_VOICE];
        this.model = msg.model || this.model;
        console.log(`[ZeroTTS] Sẵn sàng sau ${msg.loadSec}s! Giọng: ${this.voice} (${this.voices.join(', ')})`);
        broadcastNotification('tts.status', this.getStatus());
      } else if (msg.type === 'result' && msg.id != null) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          clearTimeout(entry.timer);
          this.pending.delete(msg.id);
          entry.resolve(msg);
        }
      } else if (msg.type === 'error') {
        console.error('[ZeroTTS Error]', msg.error);
        this.status = 'error';
        broadcastNotification('tts.status', this.getStatus());
      }
    } catch (err) {
      console.log('[ZeroTTS stdout]', line);
    }
  }

  getStatus() {
    return {
      ready: this.ready,
      status: this.status,
      engine: 'ZeroTTS (zeroweight-ai/ZeroTTS)',
      voice: state.settings.ttsVoice || this.voice || DEFAULT_VOICE,
      voices: this.voices,
      pace: currentPace(),
      defaultVoice: DEFAULT_VOICE,
      groups: VOICE_GROUPS,
      defaultPace: DEFAULT_PACE,
      model: this.model
    };
  }

  synthesize(text, voiceOverride, paceOverride) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return Promise.resolve({ ok: false, error: 'Empty text' });
    const voice = (voiceOverride || state.settings.ttsVoice || DEFAULT_VOICE).toLowerCase();
    const pace = paceOverride ? readPace(paceOverride) : currentPace();
    const dedupKey = `${voice}::${pace}::${cleanText}`;
    this.askedAt = Date.now();

    if (this.inflight.has(dedupKey)) {
      return this.inflight.get(dedupKey);
    }
    // Worker làm từng câu một, nên câu đã có sẵn mà hỏi lại worker thì phải đợi câu đang tạo dở.
    const finished = this.finished.get(dedupKey);
    if (finished && fs.existsSync(path.join(TTS_CACHE_DIR, finished.file))) return Promise.resolve(finished);

    const promise = new Promise((resolve) => {
      if (!this.proc || !this.ready) {
        return resolve({ ok: false, error: `ZeroTTS đang ở trạng thái: ${this.status}` });
      }
      const id = ++this.reqCounter;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'ZeroTTS synthesis timeout' });
      }, 30000);

      this.pending.set(id, { resolve, timer });
      const payload = JSON.stringify({ id, text: cleanText, voice, pace }) + '\n';
      this.proc.stdin.write(payload);
    }).then((result) => {
      if (result.ok && result.file) {
        this.finished.set(dedupKey, result);
        trimMap(this.finished, 2000);
      }
      return result;
    }).finally(() => {
      this.inflight.delete(dedupKey);
    });

    this.inflight.set(dedupKey, promise);
    return promise;
  }

  /** Tạo sẵn một câu cố định, không tính là có người cần giọng. */
  prepare(text, voice, pace) {
    const { askedAt } = this;
    const result = this.synthesize(text, voice, pace);
    this.askedAt = askedAt;
    return result;
  }

  /** Câu đã có giọng sẵn, hoặc null. Không bắt máy tạo. */
  finishedLine(text, voice, pace) {
    const done = this.finished.get(`${voice.toLowerCase()}::${readPace(pace)}::${text}`);
    return done && fs.existsSync(path.join(TTS_CACHE_DIR, done.file)) ? done : null;
  }

  /** Đang live thì chờ vắng lâu hơn, vì lượt kế tiếp có thể tới bất cứ lúc nào. */
  get idle() {
    const quietMs = state.tiktok.connected ? 20000 : 4000;
    return this.ready && !this.pending.size && Date.now() - this.askedAt >= quietMs;
  }
}

// ============================================================================
// 3. TRẠNG THÁI BUỔI LIVE & BẢNG VÀNG SĨ TỬ
// ============================================================================
const DEFAULT_STATE = {
  sessionRoomId: null,
  totalPoints: 0,
  worksGiven: 0,
  ink: 0,
  inkPots: 0,
  drumBeats: 0,
  followGoal: newFollowGoal(),
  scholars: {},
  recentWorks: [],
  recentEvents: [],
  settings: {
    ttsVoice: DEFAULT_VOICE,
    viewerVoiceOn: true,        // tên rõ nữ, nam thì người xem tự nói bình luận
    viewerVoicesOff: [],        // giọng không dùng cho người xem
    keepHint: true,             // nhắc khách chụp màn hình lúc chữ viết xong
    greeterOn: true,            // trợ lý chào người mới vào phòng
    greeterVoice: GREETER_VOICE,
    regularsOn: true,           // ông đồ nhận ra người đã được chữ ở buổi trước (lib/regulars.cjs)
    roomGiftMinutes: 2,         // mấy phút tặng chữ cả phòng một lần, 0 là tắt (lib/room-gift.cjs)
    quizMinutes: 3,             // mấy phút đố chữ một lần, 0 là tắt (lib/quiz.cjs)
    tetOn: true,                // đếm ngược, cảnh và lời chúc theo ngày Tết (lib/tet.cjs)
    followGoal: 10,             // đủ chừng này follow mới thì viết bức bốn chữ tặng cả phòng, 0 là tắt (lib/follow-goal.cjs)
    roseDance: 'lon',           // điệu ông đồ nhảy khi có quà từ 1, 10, 20 xu, cùng các giá trị với jarDance
    dance10: 'lac',
    dance20: 'quay',
    jarDance: 'random',         // điệu ông đồ nhảy khi nổ hũ: random, off, hoặc mã trong public/js/elder-dance.js
    giftSounds: 'random',       // bộ tiếng tim và quà: random, a, b (public/js/gift-sounds.js)
    autoSim: false
  },
  tiktok: {
    connected: false,
    connecting: false,
    username: '',
    roomId: null,
    viewerCount: 0,
    lastError: null,
    connectedAt: null, // lúc nối được gần nhất
    droppedAt: null,   // lúc rớt giữa buổi; còn giá trị nghĩa là chưa nối lại được
    retryAt: null,     // lần nối đầu chưa được: lúc server sẽ tự thử lại
    endedAt: null      // lúc TikTok báo buổi live kết thúc
  }
};

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        ...structuredClone(DEFAULT_STATE),
        ...saved,
        settings: { ...DEFAULT_STATE.settings, ...(saved.settings || {}) },
        tiktok: { ...DEFAULT_STATE.tiktok }
      };
    }
  } catch (e) {
    console.warn('[State] Không đọc được session-state.json, dùng mặc định:', e.message);
  }
  return structuredClone(DEFAULT_STATE);
}

let state = loadState();

let saveTimer = null;
/** Lưu nhiều nhất mỗi 1,2 giây một lần. Không hẹn lại từ đầu khi có việc mới, vì lúc đông thì sẽ không bao giờ tới giờ lưu. */
function saveState() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    const toSave = {
      sessionRoomId: state.sessionRoomId,
      totalPoints: state.totalPoints,
      worksGiven: state.worksGiven,
      ink: state.ink,
      inkPots: state.inkPots,
      drumBeats: state.drumBeats,
      followGoal: state.followGoal,
      scholars: state.scholars,
      recentWorks: state.recentWorks,
      settings: { ...state.settings, autoSim: false }
    };
    try {
      // Ghi ra file nháp rồi mới thay, để tắt máy giữa chừng không làm hỏng bảng vàng.
      const draft = `${STATE_FILE}.tmp`;
      fs.writeFileSync(draft, JSON.stringify(toSave), 'utf8');
      fs.renameSync(draft, STATE_FILE);
    } catch (e) {
      console.error('[State] Lỗi lưu file:', e.message);
    }
  }, 1200);
}

const blockList = new BlockList(BLOCKED_FILE);
const pinnedLines = new PinnedLines(PINNED_FILE);

const HONORS = ['Trạng nguyên', 'Bảng nhãn', 'Thám hoa'];

function getLeaderboard(limit = 6) {
  return Object.values(state.scholars)
    .filter((s) => !blockList.has(s))
    .sort((a, b) => b.points - a.points)
    .slice(0, limit)
    .map((s, index) => ({
      rank: index + 1,
      title: HONORS[index] || '',
      name: s.name,
      uniqueId: s.uniqueId,
      avatar: s.avatar || '',
      points: s.points
    }));
}
// Ký tự lạ (Cuneiform 𒐫, Zalgo, Braille, ký tự spam). Từ ngữ phản cảm nằm trong lib/moderation.cjs.
const WEIRD_SPAM_RE = /[\u{12000}-\u{1254F}\uFDFD\u2800-\u28FF\u2580-\u259F]|[\u0300-\u036F]{3,}/u;
const BRACKET_EMOTE_RE = /\[[^\]]{1,24}\]/g;
const ALLOWED_VI_TEXT_RE = /[^0-9a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ\s.,!?]/g;
const ALLOWED_VI_NAME_RE = /[^0-9a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ\s._-]/g;
// Lời xin chữ lập trình giữ thêm ký hiệu như "=>", "C++". Trang live chỉ hiện nó bằng textContent.
const ALLOWED_CODE_TEXT_RE = /[^\x20-\x7EÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/g;
const VI_LETTER_RE = /[a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/g;

function isBlockedSpamOrToxic(raw) {
  if (!raw) return true;
  const s = String(raw);
  if (WEIRD_SPAM_RE.test(s)) return true;
  return Boolean(moderate(s));
}

const NAMELESS = 'Sĩ Tử Hữu Duyên'; // thay cho tên không hiện được
function sanitizeUserName(rawName) {
  const normalized = String(rawName || '')
    .normalize('NFKC')
    .normalize('NFC')
    .replace(BRACKET_EMOTE_RE, ' ')
    .replace(ALLOWED_VI_NAME_RE, ' ')
    .replace(/(.)\1{3,}/gi, '$1$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 26);

  if (!normalized || moderate(rawName)) {
    return NAMELESS;
  }
  const letters = normalized.match(VI_LETTER_RE) || [];
  if (letters.length < 2) {
    return NAMELESS;
  }
  return normalized;
}

function sanitizeWishText(rawWish) {
  if (!rawWish) return '';
  const cleaned = String(rawWish)
    .normalize('NFKC')
    .normalize('NFC')
    .replace(BRACKET_EMOTE_RE, ' ')
    .replace(ALLOWED_VI_TEXT_RE, ' ')
    .replace(/([.,!?])\1+/g, '$1')
    .replace(/(.)\1{2,}/gi, '$1$1')
    .replace(/\s+/g, ' ')
    .replace(/^[.,!?\s-]+|[.,!?\s-]+$/g, '')
    .slice(0, 120);

  if (!cleaned || moderate(cleaned)) return '';
  const letters = cleaned.match(VI_LETTER_RE) || [];
  if (letters.length < 2) return '';
  return cleaned;
}

/** Lời mong để hiện trong bong bóng của người xin và lưu lại cho lượt quà sau. */
function presentWish(raw, wish) {
  if (hasContact(raw)) return ''; // không phơi link, số điện thoại lên màn hình
  if (wish?.group !== 'code') return sanitizeWishText(raw);
  const cleaned = String(raw || '').normalize('NFC').replace(ALLOWED_CODE_TEXT_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return isBlockedSpamOrToxic(cleaned) ? '' : cleaned;
}

const userKey = (user, uniqueId) => String(uniqueId || user || '').slice(0, 40);

function recordScholar(user, uniqueId, avatar, points) {
  const displayName = sanitizeUserName(user || uniqueId);
  const key = userKey(displayName, uniqueId);
  const scholar = (state.scholars[key] ??= {
    name: displayName,
    uniqueId: uniqueId || '',
    avatar: '',
    points: 0,
    works: []
  });
  scholar.name = displayName;
  if (avatar) scholar.avatar = avatar;
  scholar.points += points;
  state.totalPoints += points;
  return scholar;
}

function pushEventLog(evt) {
  const entry = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...evt
  };
  state.recentEvents.unshift(entry);
  if (state.recentEvents.length > 35) {
    state.recentEvents.length = 35;
  }
  return entry;
}

function getPublicState() {
  return {
    totalPoints: state.totalPoints,
    worksGiven: state.worksGiven,
    ink: state.ink,
    inkGoal: INK_GOAL,
    inkPots: state.inkPots,
    drumBeats: state.drumBeats,
    leaderboard: getLeaderboard(12),
    recentWorks: state.recentWorks,
    recentEvents: state.recentEvents.slice(0, 15),
    settings: state.settings,
    roomGift: roomGiftClock.view(),
    tet: tetClock.view(),
    followGoal: viewGoal(state.followGoal, state.settings.followGoal),
    tiktok: state.tiktok,
    tts: zeroTts ? zeroTts.getStatus() : { ready: false, status: 'init', voice: DEFAULT_VOICE }
  };
}

// ============================================================================
// 4. CÁC VIỆC DIỄN RA TRONG SÂN CHỮ
// ============================================================================
const freeTurns = new Map();    // người xem -> lượt miễn phí gần nhất: { at, id, wish, work, historyId, started }
const historyRows = new Map();  // mã lượt -> dòng trong lịch sử, để ghi giờ viết
const askedBack = new Map();    // người xem -> lúc ông đồ hỏi lại gần nhất
const lastWishes = new Map();   // người xem -> điều mong gần nhất, dùng khi họ tặng quà
let lastCommunalWorkAt = 0;
const desk = new LiveDesk();     // bình luận và câu đã đọc, cho trang quản trị
const announceTurns = new Map(); // loại lời với cả phòng -> lượt kế tiếp, để chữ và thơ đổi luân phiên

function publish(event) {
  if (event.type === 'calligraphy' || event.type === 'announce') quiz.hurry();
  const entry = pushEventLog(event);
  saveState();
  const result = { event: entry, state: getPublicState() };
  broadcastNotification('ongdo.event', result);
  return result;
}

function clampCount(value, max) {
  return Math.max(1, Math.min(max, Math.floor(Number(value)) || 1));
}

// Tim tới liên tục, nên ông đồ gộp lại rồi cảm ơn một lần, không đọc tên từng người.
const LIKE_THANKS_MS = 90000;
const LIKE_THANKS_MIN = 20;
let likesToThank = new Map();
let likeThanksAt = 0;
let likeThanksTimer = null;
let likeThanksTurn = 0;

function resetLikeThanks() {
  clearTimeout(likeThanksTimer);
  likeThanksTimer = null;
  likesToThank = new Map();
}

function countLikes(name, count, everyMs) {
  likesToThank.set(name, (likesToThank.get(name) || 0) + count);
  const total = [...likesToThank.values()].reduce((sum, value) => sum + value, 0);
  if (likeThanksTimer || total < LIKE_THANKS_MIN) return;
  likeThanksTimer = setTimeout(() => {
    const text = composeLikeThanks(likesToThank);
    resetLikeThanks();
    likeThanksAt = Date.now();
    publish({ type: 'thanks', user: EVERYONE, text, ttsText: LIKE_THANKS[likeThanksTurn++ % LIKE_THANKS.length], ttsVoice: state.settings.ttsVoice || DEFAULT_VOICE });
  }, Math.max(1500, likeThanksAt + everyMs - Date.now()));
}

/** Báo ngay khi quà tới. Lượt viết chữ có thể còn phải chờ người trước, hoặc chờ hết chuỗi quà. */
function showGift({ key, user, uniqueId, avatar, giftName, coins }) {
  broadcastNotification('ongdo.giftReceived', {
    key, user: sanitizeUserName(user || uniqueId), avatar: avatar || '', gift: giftLabel(giftName), coins, tier: paperTier(coins)
  });
}

let lastViewerVoice = '';

/**
 * Giọng của người xem theo tên, giữ nguyên trong cả buổi. Không bao giờ trùng giọng ông đồ.
 * Rỗng khi tên không rõ, đang tắt, hoặc không còn giọng nào: ông đồ đọc hộ.
 */
function viewerVoice(scholar) {
  const { viewerVoiceOn, viewerVoicesOff, ttsVoice } = state.settings;
  if (!viewerVoiceOn) return '';
  scholar.voice = pickVoice(scholar.name, {
    voices: zeroTts.ready ? zeroTts.voices : undefined,
    except: [DEFAULT_VOICE, ttsVoice, ...viewerVoicesOff],
    current: scholar.voice,
    previous: lastViewerVoice
  });
  lastViewerVoice = scholar.voice || lastViewerVoice;
  return scholar.voice;
}

const Rituals = {
  /** Ông đồ cho một người một chữ. Bình luận là tier 0; quà đổi khổ giấy và thứ tự chờ. */
  /**
   * params.replaces: lượt miễn phí chưa viết của chính người này, nay đổi sang chữ khác và giữ nguyên chỗ trong hàng.
   * params.entry: bình luận trên bàn người trực được lượt này. params.byHand: do người trực cho.
   */
  requestCalligraphy(params = {}) {
    const { replaces, entry } = params;
    const coins = Math.max(0, Number(params.coins) || 0);
    const tier = paperTier(coins);
    const wish = params.workId && BY_ID.has(params.workId)
      ? { kind: 'named', group: BY_ID.get(params.workId).group, work: BY_ID.get(params.workId) }
      : params.wish || readWish(params.comment);
    const points = replaces ? 0 : tier === 0 ? 10 : Math.max(20, coins * (coins >= 100 ? 50 : coins >= 10 ? 30 : 20));
    const scholar = recordScholar(params.user, params.uniqueId, params.avatar, points);

    if (replaces) scholar.works = scholar.works.filter((id) => id !== replaces.work.id);
    const work = pickWork(wish, tier, scholar.works);
    scholar.works = [...scholar.works.filter((id) => id !== work.id), work.id].slice(-10);
    const blessing = pickBlessing(work, wish);
    const shownWish = wish?.distress ? '' : presentWish(params.comment, wish);

    // Quà dùng lại điều mong đã nói từ trước thì không đọc lại bình luận cũ.
    const comment = params.remembered ? '' : shownWish;
    const askVoice = viewerVoice(scholar);
    const ask = askVoice ? composeAsk(comment, { wish, work }) : '';

    const returning = replaces ? replaces.returning : !wish?.distress && meetAtTurn(params.uniqueId);
    const thanked = wish?.greets && !params.remembered;
    const reply = thanked ? (returning ? TURN_THANKS : replyToGreeting())
      : returning ? TURN_LINES[Math.floor(Math.random() * TURN_LINES.length)] : '';

    const composeIntro = () => {
      const reading = ask ? '' : composeReading(scholar.name, comment, { wish, work });
      if (!coins) return reading;
      const thanks = composeGiftThanks(scholar.name, params.giftName, tier);
      return reading && `${thanks} ${reading}`.length <= 160 ? `${thanks} ${reading}` : thanks;
    };

    const shown = { ...publicWork(work), user: scholar.name, tier, blessing, at: Date.now() };
    if (replaces) {
      state.recentWorks = state.recentWorks.map((item) => (item === replaces.recent ? shown : item));
    } else {
      state.worksGiven += 1;
      state.recentWorks = [shown, ...state.recentWorks].slice(0, 5);
    }

    const result = publish({
      type: replaces ? 'changeWork' : 'calligraphy',
      ...(replaces && { replaces: replaces.id }),
      ...(params.byHand && { byHand: true }),
      user: scholar.name,
      uniqueId: scholar.uniqueId,
      avatar: scholar.avatar,
      wish: shownWish, // không phơi lời tuyệt vọng lên màn hình
      work: publicWork(work),
      tier,
      coins,
      giftName: params.giftName || '',
      giftLabel: coins ? giftLabel(params.giftName) : '',
      points,
      blessing,
      meaning: explainWork(work, blessing),
      // Trong lúc viết: ông đồ cảm ơn quà, rồi người xem nói điều mình xin (hoặc ông đồ đọc hộ).
      // Viết xong thì ông đồ đọc lời tặng.
      ttsIntro: composeIntro(),
      ttsAsk: ask,
      ttsReply: reply, // đáp ngay sau lời người xem
      returning,
      ttsAskVoice: ask ? askVoice : '',
      ttsText: composeSpeech(scholar.name, work, blessing),
      ttsVoice: state.settings.ttsVoice || DEFAULT_VOICE
    });
    let historyId = replaces?.historyId ?? null;
    if (params.live) {
      const given = {
        uniqueId: params.uniqueId, nickname: params.user, comment: params.comment,
        group: wish?.group, work: work.name, tier, coins,
        picture: { work: publicWork(work), user: scholar.name, tier, blessing },
        ...(entry && { eventId: entry.eventId })
      };
      if (historyId) liveHistory.changeCalligraphy(historyId, given);
      else historyId = liveHistory.recordCalligraphy(given);
      if (historyId && !replaces) {
        historyRows.set(result.event.id, historyId);
        trimMap(historyRows, 2000);
      }
    }
    if (params.free) {
      const key = userKey(sanitizeUserName(params.user), params.uniqueId);
      freeTurns.delete(key);
      freeTurns.set(key, { at: replaces?.at ?? Date.now(), id: replaces?.id ?? result.event.id, wish, work, recent: shown, points: replaces?.points ?? points, historyId, returning, started: false });
      trimMap(freeTurns, 5000);
    }
    if (entry) {
      const id = replaces?.id ?? result.event.id;
      desk.give(entry, id, { ...result.event, id, type: 'calligraphy', points: replaces?.points ?? points });
    }
    return result;
  },

  /** Thả tim để mài mực. Đầy nghiên thì cả phòng được tặng chung một bức. */
  grindInk(params = {}) {
    const count = clampCount(params.count, 50);
    const scholar = recordScholar(params.user, params.uniqueId, params.avatar, count);
    state.ink += count;
    const full = state.ink >= INK_GOAL;
    if (full) {
      state.ink %= INK_GOAL;
      state.inkPots += 1;
    }
    const result = publish({ type: 'grindInk', user: scholar.name, count, points: count, full });
    if (full && Date.now() - lastCommunalWorkAt >= COMMUNAL_WORK_MS) {
      resetLikeThanks(); // lời đầy nghiên đã cảm ơn cả nhà
      this.announce({ kind: 'ink' });
    } else {
      countLikes(scholar.name, count, params.manual ? 10000 : LIKE_THANKS_MS);
    }
    return result;
  },

  /** Follow hoặc chia sẻ: một hồi trống trường thi. Follow thì còn tính vào mục tiêu của cả phòng. */
  beatDrum(params = {}) {
    const scholar = recordScholar(params.user, params.uniqueId, params.avatar, 10);
    state.drumBeats += 1;
    const kind = params.kind === 'share' ? 'share' : 'follow';
    const counted = kind === 'follow' && state.settings.followGoal > 0
      && addFollow(state.followGoal, params.manual ? '' : userKey(scholar.name, scholar.uniqueId));
    const result = publish({ type: 'beatDrum', kind, counted, user: scholar.name, points: 10 });
    giveFollowGoal();
    return result;
  },

  /** Lời ông đồ nói với cả phòng: khai bút, đầy mực, đủ follow, xướng danh, khép buổi. */
  announce(params = {}) {
    const top = getLeaderboard(3);
    const turn = announceTurns.get(params.kind) ?? Math.floor(Math.random() * 6);
    const { kind, title, text, work, verse, meaning, giftText } = composeAnnouncement(params.kind, top, turn);
    announceTurns.set(kind, turn + 1);
    lastCommunalWorkAt = Date.now();
    return publish({
      type: 'announce', kind, user: EVERYONE, title, text,
      honors: kind === 'honors' ? top : [],
      work: publicWork(work),
      tier: 4,
      blessing: verse,
      meaning,
      ttsIntro: text,      // đọc ngay khi bắt đầu viết
      ttsText: giftText,   // đọc khi viết xong: tặng chữ, nghĩa của chữ và câu thơ
      ttsVoice: state.settings.ttsVoice || DEFAULT_VOICE
    });
  },

  /** Tới giờ tặng chữ cả phòng. Khổ giấy thường nên viết nhanh, không xin ai điều gì. */
  giveRoom(gift) {
    const intro = gift.intro ?? ROOM_GIFT_INTRO;
    return publish({
      type: 'announce', kind: 'gift', user: EVERYONE, title: gift.title ?? 'Tặng chữ cả phòng', text: intro,
      work: publicWork(gift.work),
      tier: 0,
      blessing: gift.blessing,
      meaning: '',
      hope: gift.hope,
      ttsIntro: intro,
      ttsText: speechOf(gift),
      ttsVoice: state.settings.ttsVoice || DEFAULT_VOICE
    });
  },

  updateSettings(params = {}) {
    if ('roomGiftMinutes' in params && !ROOM_GIFT_MINUTES.includes(params.roomGiftMinutes)) throw new Error('Số phút tặng chữ không hợp lệ');
    if ('quizMinutes' in params && !QUIZ_MINUTES.includes(params.quizMinutes)) throw new Error('Số phút đố chữ không hợp lệ');
    if ('followGoal' in params && !FOLLOW_GOALS.includes(params.followGoal)) throw new Error('Số follow không hợp lệ');
    state.settings = {
      ...state.settings,
      ...params
    };
    // Nhịp để trống là theo mặc định, nên không lưu thành số: đổi ELDER_PACE sau này vẫn có tác dụng.
    if (params.ttsPace) state.settings.ttsPace = readPace(params.ttsPace);
    else if ('ttsPace' in params) delete state.settings.ttsPace;
    if (typeof params.autoSim === 'boolean') {
      configureAutoSim(params.autoSim);
    }
    tickRoomGift();
    tickQuiz();
    tickTet();
    saveState();
    broadcastNotification('ongdo.state', getPublicState());
    return getPublicState();
  },

  /** Bắt đầu buổi mới: bảng vàng, dây treo chữ và lượt miễn phí tính lại từ đầu. */
  newSession(roomId = null) {
    const { settings, tiktok } = state;
    state = { ...structuredClone(DEFAULT_STATE), settings, tiktok, sessionRoomId: roomId };
    freeTurns.clear();
    askedBack.clear();
    lastWishes.clear();
    greeter.clear();
    metAtDoor.clear();
    metAtTurn.clear();
    lastCommunalWorkAt = 0;
    resetLikeThanks();
    likeThanksAt = 0;
    saveState();
    broadcastNotification('ongdo.state', getPublicState());
    return getPublicState();
  }
};

const tetClock = new TetClock({
  changed: () => broadcastNotification('ongdo.state', getPublicState()),
  newYear: () => Rituals.announce({ kind: 'newYear' })
});
const tickTet = () => tetClock.tick(state.settings.tetOn);

const roomGiftClock = new RoomGiftClock({ give: (gift) => Rituals.giveRoom(gift), gifts: () => roomGifts(tetClock.today) });
const tickRoomGift = () => roomGiftClock.tick({ minutes: state.settings.roomGiftMinutes, watched: wss.clients.size > 0 });

/** Chưa mở màn hình nào thì giữ lại, có màn hình mới viết. */
function giveFollowGoal() {
  if (wss.clients.size > 0 && takeGoal(state.followGoal, state.settings.followGoal)) Rituals.announce({ kind: 'follow' });
}

const quiz = new Quiz({
  offer: (puzzle) => {
    const { id, work, riddle } = puzzle;
    broadcastNotification('ongdo.quiz', {
      id, type: 'quiz', user: EVERYONE, tier: 0, work: publicWork(work), riddle,
      ttsIntro: askOf(puzzle), ttsText: answerOf(puzzle), ttsVoice: state.settings.ttsVoice || DEFAULT_VOICE
    });
  },
  ended: ({ id }) => broadcastNotification('ongdo.quizEnd', { id, winner: null }),
  hurried: (change) => broadcastNotification('ongdo.quizHurry', change)
});

/** Chỉ đố khi không còn câu nào chờ đọc, và chưa sắp tới giờ tặng chữ cả phòng. */
function tickQuiz() {
  const { quizMinutes, roomGiftMinutes } = state.settings;
  const gift = roomGiftClock.view();
  // Sát giao thừa thì không đố, để lời chúc năm mới khỏi phải chờ.
  const quiet = !desk.waiting.length && !(tetClock.view()?.leftMs < 90000) && (!gift || gift.leftMs >= Math.min(45000, roomGiftMinutes * 30000));
  quiz.tick({ minutes: quizMinutes, watched: wss.clients.size > 0, quiet });
}

let quizNoticeAt = 0;
/** @returns {string} vì sao bình luận này không phải lời xin chữ, hoặc rỗng nếu không phải câu đoán */
function takeGuess(comment, { user, uniqueId, avatar }) {
  const guess = quiz.guess(comment, user);
  if (!guess) return '';
  const name = sanitizeUserName(user || uniqueId);
  if (guess.result === 'right') {
    const scholar = recordScholar(user, uniqueId, avatar, QUIZ_POINTS);
    const { id, work } = guess.quiz;
    broadcastNotification('ongdo.quizEnd', {
      id, winner: { user: scholar.name, avatar: scholar.avatar, points: QUIZ_POINTS, ttsPraise: praiseOf(scholar.name) }
    });
    publish({ type: 'quizWon', user: scholar.name, points: QUIZ_POINTS, work: publicWork(work) });
    return 'quizRight';
  }
  // Thẻ dùng chung cho cả phòng và thưa ra, để lúc nhiều người đoán không che màn hình.
  if (Date.now() - quizNoticeAt >= 3000) {
    quizNoticeAt = Date.now();
    broadcastNotification('ongdo.quizGuess', { user: name, avatar: avatar || '', result: guess.result, word: guess.word || '' });
  }
  return guess.result === 'late' ? 'quizLate' : 'quizWrong';
}

/** Trợ lý chào người mới vào: tên hiện ngay trên màn hình, giọng đọc gửi sau khi có. */
const greeter = new Greeter({
  greet: ({ names, total, line }) => {
    if (!state.settings.greeterOn) return;
    broadcastNotification('ongdo.welcome', { text: composeWelcome(names, total) });
    voiceGreeting({ line, namedLine: composeNamedLine(names), voice: state.settings.greeterVoice, pace: 1 }).catch(logGreetingError);
  }
});

const NAMED_GREETING_MS = 20000; // khớp QUIET_GAP_MS ở màn hình live, tạo dày hơn cũng không được đọc
let namedGreetingAt = 0;

const logGreetingError = (err) => console.warn('[Lời chào]', err.message);

/** Lúc đông chỉ dùng câu đã có giọng sẵn, để máy tạo giọng lo cho lời ông đồ. Vắng khách thì mới tạo câu có gọi tên. */
async function voiceGreeting({ line, namedLine, voice, pace, regular = false }) {
  const quiet = !desk.waiting.length && zeroTts.idle && Date.now() - namedGreetingAt >= NAMED_GREETING_MS;
  const callName = quiet && Boolean(namedLine);
  if (callName) namedGreetingAt = Date.now();
  const named = callName ? await zeroTts.prepare(namedLine, voice, pace) : null;
  const ready = named?.ok ? named : zeroTts.finishedLine(line, voice, pace);
  if (!ready) return;
  broadcastNotification('ongdo.greeting', {
    id: `chao_${Date.now()}`, text: named?.ok ? namedLine : line, url: ready.url, voice, named: Boolean(named?.ok), regular
  });
}

// Khách quen đã được chào trong buổi này: lúc vào phòng, và lúc tới lượt viết chữ.
const metAtDoor = new Set();
const metAtTurn = new Set();
let doorTurn = 0;

const lastVisitOf = (uniqueId) => (state.settings.regularsOn && !isHost(uniqueId) ? liveHistory.lastVisit(uniqueId) : null);

/** @returns {boolean} true khi lượt này là lượt đầu trong buổi của một khách quen */
function meetAtTurn(uniqueId) {
  if (metAtTurn.has(uniqueId) || !lastVisitOf(uniqueId)) return false;
  metAtTurn.add(uniqueId);
  return true;
}

/** Ông đồ chào khách quen vừa vào phòng, mỗi buổi một lần. @returns {boolean} false khi không phải khách quen */
function meetAtDoor({ user, uniqueId, avatar }) {
  const visit = lastVisitOf(uniqueId);
  if (!visit) return false;
  if (metAtDoor.has(uniqueId) || metAtTurn.has(uniqueId)) return true;
  metAtDoor.add(uniqueId);
  greetRegular({ user, uniqueId, avatar, work: visit.work });
  return true;
}

function greetRegular({ user, uniqueId, avatar, work }) {
  const name = sanitizeUserName(user || uniqueId);
  const nameless = name === NAMELESS || hasContact(user);
  broadcastNotification('ongdo.regular', { user: nameless ? NAMELESS : name, avatar: avatar || '', text: composeDoorCard(work) });
  voiceGreeting({
    line: DOOR_LINES[doorTurn++ % DOOR_LINES.length], namedLine: nameless ? '' : composeDoorName(name),
    voice: state.settings.ttsVoice || DEFAULT_VOICE, pace: currentPace(), regular: true
  }).catch(logGreetingError);
}

/** @returns {boolean} false khi đang tắt, là chủ phòng, hoặc người này vừa được chào */
function welcome(user, uniqueId) {
  if (!state.settings.greeterOn || isHost(uniqueId)) return false;
  const name = sanitizeUserName(user || uniqueId);
  const nameless = name === NAMELESS || hasContact(user);
  return greeter.arrive({ key: userKey(name, uniqueId), name: nameless ? '' : name });
}

/** Nối lại cùng một phòng live thì giữ bảng vàng; phòng khác là buổi mới. */
function ensureSession(roomId) {
  const id = roomId ? String(roomId) : null;
  if (!id || id === state.sessionRoomId) return;
  Rituals.newSession(id);
  desk.clear();
}

function trimMap(map, max) {
  while (map.size > max) map.delete(map.keys().next().value);
}

// ============================================================================
// 5. TIKTOK LIVE CONNECTOR & COMMENT PARSER
// ============================================================================
let tiktokConn = null;

const commentCooldownMap = new Map();

/** Ông đồ hiểu một bình luận thế nào. File bình luận cũng dùng hàm này, nên ghi đúng điều live đã hiểu. */
function understandComment(raw) {
  // Người đang tuyệt vọng có thể văng tục. Họ cần được hỏi han, không bị khóa.
  const distress = isInDistress(raw);
  if (isBlockedSpamOrToxic(raw)) return { blocked: true, distress, moderation: distress ? null : moderate(raw), wish: null };
  const clean = sanitizeWishText(raw);
  const wish = readWish(clean, raw);
  return { clean, distress, wish, hand: !wish && !distress && isRaisingHand(clean), shown: wish ? presentWish(raw, wish) : '' };
}

const isHost = (uniqueId) => Boolean(uniqueId) && uniqueId.toLowerCase() === state.tiktok.username.toLowerCase();

/** Khóa người vừa nhập lời vi phạm. Chủ kênh thì không, để khỏi tự khóa mình khi thử. */
function lockViewer({ user, uniqueId, userId, comment, reason, at }) {
  if (isHost(uniqueId)) return;
  if (blockList.has({ uniqueId, userId })) return;
  const locked = blockList.lock({ uniqueId, userId, name: user, reason, comment, at });
  if (!locked) return;
  desk.touch();
  lastWishes.delete(userKey(sanitizeUserName(user), uniqueId));
  console.log(`[Khóa nick] @${locked.uniqueId}: ${reason}`);
  broadcastNotification('ongdo.state', getPublicState());
}

function parseViewerComment(commentText, user, uniqueId, avatar, { live = false, userId = '', at } = {}) {
  const raw = String(commentText || '').trim();
  const understood = understandComment(raw);
  const { blocked, clean, distress, moderation } = understood;
  const lesson = blocked || distress ? null : taught.find(raw);
  const wish = wishAsTaught(lesson, understood);
  const comment = wish ? presentWish(raw, wish) : '';
  const hand = understood.hand && !wish;
  const entry = raw ? desk.addComment({
    user: sanitizeCommentName(user, uniqueId), uniqueId, userId, avatar, comment: raw.slice(0, 300), live, eventId: live ? liveHistory.lastCommentId : null
  }) : null;
  // Ghi vì sao bình luận này không được đọc. Được lượt thì màn hình live sẽ báo sau.
  const unread = (reason) => {
    if (entry) desk.mark(entry, reason);
    if (live) liveHistory.markReading(liveHistory.lastCommentId, reason);
  };
  // Chủ phòng dán câu hướng dẫn để ghim, không phải đang xin chữ.
  if (live && isHost(uniqueId) && pinnedLines.has(raw)) {
    unread('pinned');
    return null;
  }
  if (distress) {
    broadcastNotification('ongdo.attention', { user: sanitizeUserName(user), uniqueId: uniqueId || '', comment: raw.slice(0, 200) });
  }
  if (moderation) {
    unread('blocked');
    const lock = moderation.action === 'lock';
    if (live && lock) lockViewer({ user, uniqueId, userId, comment: raw, reason: moderation.label, at });
    // Lời thử ở trang quản trị chỉ báo kết quả, không khóa ai.
    return live ? null : { refused: `${moderation.label}: ${lock ? 'người xem thật sẽ bị khóa nick' : 'chỉ bỏ qua bình luận, không khóa nick'}.` };
  }
  if (blockList.has({ uniqueId, userId })) {
    unread('locked');
    return null;
  }
  const guessed = !blocked && !distress && takeGuess(clean, { user, uniqueId, avatar });
  if (guessed) {
    unread(guessed);
    return null;
  }
  const key = userKey(sanitizeUserName(user), uniqueId);
  const now = Date.now();
  // Người trực đã dặn đọc câu này, mà không phải lời xin chữ: chỉ đọc lên.
  if (live && !wish && lesson?.speak) {
    const said = `${key}|${keyOf(raw)}`;
    if (now - (readAloudAt.get(said) || 0) < FREE_TURN_MS) {
      unread('again');
      return null;
    }
    readAloudAt.delete(said);
    readAloudAt.set(said, now);
    trimMap(readAloudAt, 2000);
    readAloud({ user, uniqueId, avatar, comment: raw, eventId: liveHistory.lastCommentId, entry }).catch((err) => console.warn('[Đọc bình luận]', err.message));
    return null;
  }
  // Vừa nói chuyện thi xong mà than "lo quá ông ơi" thì vẫn là lo thi.
  const turnBefore = freeTurns.get(key);
  if (!wish && !blocked && !distress && turnBefore && now - turnBefore.at < FREE_TURN_MS && (turnBefore.cheeredAt || turnBefore.wish?.group === 'exam') && isBareWorry(clean)) {
    unread('cheered');
    cheerOn(turnBefore, { user, uniqueId, avatar }, now, 'worry');
    return null;
  }
  if (hand) answerRaisedHand(key, { user, uniqueId, avatar }, now);
  if (!wish) {
    // TikTok không báo mọi người vào phòng, nên khách quen chỉ trò chuyện cũng được chào.
    if (live && !distress && !blocked && !hand) meetAtDoor({ user, uniqueId, avatar });
    unread(distress ? 'distress' : blocked ? 'blocked' : hand ? 'hand' : soundsLikeAsking(clean) ? 'missed' : 'chat');
    return null;
  }

  // Gõ "xin chữ" rồi gõ tiếp "An" ngay là nói thêm, chỉ gõ lại y câu cũ mới là dồn dập.
  const before = commentCooldownMap.get(key);
  if (before && now - before.at < (before.raw === raw ? 3500 : 800)) {
    unread('fast');
    return null;
  }
  commentCooldownMap.delete(key);
  commentCooldownMap.set(key, { at: now, raw });
  trimMap(commentCooldownMap, 600);

  // Lời chúc ông đồ, hay chuyện thi cử kể thêm, không thay chữ mà họ đã xin trước đó.
  if (!(((wish.greets && !wish.work) || wish.told) && lastWishes.has(key))) {
    lastWishes.delete(key);
    lastWishes.set(key, { wish, comment });
  }
  trimMap(lastWishes, 2000);

  const turn = freeTurns.get(key);
  if (!turn || now - turn.at >= FREE_TURN_MS) {
    return Rituals.requestCalligraphy({ user, uniqueId, avatar, comment, wish, live, free: true, entry });
  }
  if (wish.distress) {
    unread('distress');
    return null;
  }
  if (wish.told) {
    unread('cheered');
    cheerOn(turn, { user, uniqueId, avatar }, now, wish.exam);
    return null;
  }
  if (!turn.started && wantsAnother(turn, wish)) {
    Rituals.requestCalligraphy({ user, uniqueId, avatar, comment, wish, live, free: true, entry, replaces: turn });
    return null;
  }
  // Chữ trước đã viết: ít người chờ, hoặc người trực đã dặn đọc câu này, thì viết luôn chữ họ xin thêm.
  const another = wantsAnother(turn, wish);
  if (turn.started && (another ? lesson?.speak || countWaiting() <= FEW_WAITING : now - turn.at >= REPEAT_MS && countWaiting() === 0)) {
    return Rituals.requestCalligraphy({ user, uniqueId, avatar, comment, wish, live, free: true, entry });
  }
  unread(another ? 'another' : 'again');
  remindOfTurn(turn, { user, uniqueId, avatar }, now, wish.greets);
  return null;
}

/** Số lượt miễn phí chưa viết. */
function countWaiting(now = Date.now()) {
  let waiting = 0;
  for (const turn of freeTurns.values()) if (!turn.started && now - turn.at < FREE_TURN_MS) waiting += 1;
  return waiting;
}

/** Lời xin theo ý người trực đã dạy. null: live đã hiểu đúng như vậy rồi, hoặc câu này không phải lời xin. */
function taughtWish({ intent, want }, own) {
  if (!isRequest(intent)) return null;
  const sameWord = intent !== 'word' || !want || normalizeWords(own.wish?.work?.name) === normalizeWords(want);
  if (own.wish && intentOf(own) === intent && sameWord) return null;
  if (intent === 'word') return want ? understandComment(`xin chữ ${want}`).wish ?? null : null;
  if (intent === 'greet') return { kind: 'wish', group: 'peace', work: null, greets: true };
  if (intent === 'ask') return readWish('xin chữ');
  return intent === 'code' ? readWish('xin chữ lập trình') : { kind: 'wish', group: intent, work: null };
}

/** Lời xin của một câu, sau khi xét điều người trực đã dạy. null: không phải lời xin. */
function wishAsTaught(lesson, own) {
  if (!lesson) return own.wish;
  if (lesson.speak && !isRequest(lesson.intent)) return null; // dặn chỉ đọc lên
  return taughtWish(lesson, own) ?? own.wish;
}

const readAloudAt = new Map();     // người và câu -> lúc đọc, để một người gõ đi gõ lại thì chỉ đọc một lần
const readAloudEvents = new Map(); // mã câu đang phát -> bình luận được đọc

/** Đọc một bình luận lên live mà không viết chữ: bằng giọng người xem, hoặc ông đồ đọc hộ. */
async function readAloud({ user, uniqueId, avatar, comment: raw, eventId, entry = null }) {
  const mark = (reading) => {
    if (entry) desk.mark(entry, reading);
    liveHistory.markReading(eventId, reading);
  };
  const scholar = recordScholar(user, uniqueId, avatar, 0);
  const comment = hasContact(raw) ? '' : sanitizeWishText(raw);
  const voice = viewerVoice(scholar);
  const ask = voice ? composeAsk(comment) : '';
  const text = ask || composeReading(scholar.name, comment);
  if (!text) throw new Error('Câu này không có gì để đọc lên');
  mark('waiting');
  const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  readAloudEvents.set(id, mark);
  trimMap(readAloudEvents, 500);
  const spoken = await sayOnLive({ id, text, voice: ask ? voice : state.settings.ttsVoice || DEFAULT_VOICE, pace: ask ? 1 : undefined, viewer: { user, avatar }, said: comment });
  if (spoken.ok) return;
  mark('error');
  throw new Error(spoken.error || 'Không tạo được giọng');
}

/** Không thêm lượt, nhưng báo cho người xem biết ông đồ đã nghe. Màn hình live biết còn mấy người trước họ. */
function remindOfTurn(turn, { user, uniqueId, avatar }, now, greets = false) {
  broadcastNotification('ongdo.heard', {
    id: turn.id, user: sanitizeUserName(user || uniqueId), avatar: avatar || '', work: turn.work.name,
    greets, started: turn.started, minutesLeft: Math.ceil((turn.at + FREE_TURN_MS - now) / 60000)
  });
}

/** Đang có lượt mà kể chuyện thi cử: giữ chữ cũ, hiện thẻ động viên. Mỗi người nhiều nhất một thẻ mỗi 20 giây. */
function cheerOn(turn, { user, uniqueId, avatar }, now, kind) {
  if (now - (turn.cheeredAt || 0) < 20000) return;
  turn.cheeredAt = now;
  broadcastNotification('ongdo.cheer', {
    id: turn.id, user: sanitizeUserName(user || uniqueId), avatar: avatar || '', text: pickCheer(kind)
  });
}

/** Người chỉ gõ "con", "em": đang có lượt thì nhắc, chưa có thì hỏi muốn chữ gì. Mỗi người nhiều nhất một lần mỗi phút. */
function answerRaisedHand(key, viewer, now) {
  if (now - (askedBack.get(key) || 0) < 60000) return;
  askedBack.delete(key);
  askedBack.set(key, now);
  trimMap(askedBack, 600);
  const turn = freeTurns.get(key);
  if (turn && now - turn.at < FREE_TURN_MS) remindOfTurn(turn, viewer, now);
  else broadcastNotification('ongdo.askBack', { user: sanitizeUserName(viewer.user || viewer.uniqueId), avatar: viewer.avatar || '' });
}

/** Điều vừa nói có khác lượt đang chờ không. "Xin chữ" trống không đổi gì; điều mong cùng nhóm thì giữ chữ đã chọn. */
function wantsAnother(turn, wish) {
  if (wish.kind === 'ask' || turn.wish.distress || (wish.greets && !wish.work)) return false;
  if (wish.work) return wish.work.id !== turn.work.id;
  return wish.group !== turn.wish.group;
}

/** Màn hình live báo đã bắt đầu viết một lượt: từ lúc này không đổi chữ được nữa. */
function markTurnStarted(id) {
  for (const turn of freeTurns.values()) if (turn.id === id) turn.started = true;
  desk.move(id, 'writing');
  if (historyRows.has(id)) liveHistory.markStarted(historyRows.get(id));
  return true;
}

/** Hàng đã đầy, hoặc người trực bỏ qua: trả lại lượt, để lát nữa họ xin lại được. */
function returnTurn(id, reason = 'full') {
  const found = [...freeTurns].find(([, turn]) => turn.id === id && !turn.started);
  if (!found) return false;
  const [key, turn] = found;
  freeTurns.delete(key);
  state.worksGiven -= 1;
  state.recentWorks = state.recentWorks.filter((item) => item !== turn.recent);
  const scholar = state.scholars[key];
  if (scholar) {
    scholar.works = scholar.works.filter((work) => work !== turn.work.id);
    scholar.points -= turn.points;
    state.totalPoints -= turn.points;
    if (turn.returning) metAtTurn.delete(scholar.uniqueId); // chưa kịp chào
  }
  if (turn.historyId) liveHistory.removeCalligraphy(turn.historyId, reason);
  historyRows.delete(id);
  desk.drop(id, reason);
  saveState();
  broadcastNotification('ongdo.state', getPublicState());
  return true;
}

/** Màn hình live báo một câu đã đọc được hay chưa, kèm nguyên văn câu đó. */
function recordSpoken({ id, kind, user, text, result, ago, voice }) {
  if (!id || !text || !SPOKEN_KINDS[kind] || !SPOKEN_RESULTS[result]) return false;
  desk.addSpoken({ id: String(id), kind, user: String(user || '').slice(0, 80), text: String(text).slice(0, 600), result, voice: String(voice || '').slice(0, 40) });
  readAloudEvents.get(String(id))?.(result);
  liveHistory.recordSpoken({
    turnId: String(id), kind, user: String(user || '').slice(0, 80), text: String(text).slice(0, 600), result,
    ago: Math.min(120000, Math.max(0, Number(ago) || 0)), calligraphyId: historyRows.get(id)
  });
  return true;
}

/** Màn hình live báo những câu đang chờ đọc. */
function noteWaiting({ turns }) {
  if (!Array.isArray(turns)) return false;
  desk.setWaiting(turns.slice(0, 200).map((turn) => ({
    id: String(turn?.id || ''),
    user: String(turn?.user || '').slice(0, 80),
    lines: (Array.isArray(turn?.lines) ? turn.lines : []).filter((line) => line?.text && SPOKEN_KINDS[line.kind])
      .slice(0, 8).map(({ kind, text }) => ({ kind, text: String(text).slice(0, 600) }))
  })).filter(({ id, lines }) => id && lines.length));
  return true;
}

/** Màn hình live báo vừa bắt đầu phát một câu. */
function noteSpeaking({ id, kind, user, text }) {
  if (!id || !text || !SPOKEN_KINDS[kind]) return false;
  desk.startSpeaking({ id: String(id), kind, user: String(user || '').slice(0, 80), text: String(text).slice(0, 600) });
  return true;
}

/** Màn hình live báo đã viết xong nét cuối. */
function markTurnWritten(id) {
  desk.move(id, 'done');
  if (historyRows.has(id)) liveHistory.markWritten(historyRows.get(id));
  return true;
}

/** Tên hiện cho người trực: giữ nguyên cả tên shop, tên có số; chỉ rút gọn. */
const sanitizeCommentName = (user, uniqueId) => String(user || uniqueId || 'Không tên').slice(0, 60);

/** Tạo giọng rồi phát trên màn hình live. Lời đáp riêng một người thì hiện thêm thẻ có tên họ. */
async function sayOnLive({ id = `tay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text, voice, pace, viewer = null, said = '' }) {
  const spoken = await zeroTts.synthesize(text, voice, pace);
  if (spoken.ok) {
    broadcastNotification('tts.play', {
      id, text, voice: spoken.voice, url: spoken.url, said,
      ...(viewer && { user: sanitizeUserName(viewer.user), avatar: viewer.avatar })
    });
  }
  return spoken;
}

/** Người trực đánh giá một bình luận bị loại là đúng: nhớ cho các buổi sau, và đọc ngay nếu câu đó thuộc buổi đang live. */
const Lessons = {
  relearn() {
    taught.load(liveHistory.taughtRows());
  },

  save(params) {
    const saved = archive.save(params);
    this.relearn();
    return saved;
  },

  setDeleted(key, deleted) {
    const done = liveHistory.setReviewDeleted(key, deleted);
    this.relearn();
    return done;
  },

  /** @returns {{now:boolean, reason:string, intent:string, want:string}} now: đã đưa vào live; không thì reason nói vì sao */
  approve({ key }) {
    const item = liveHistory.commentByKey(key);
    const plan = archive.planOf(item);
    if (!plan) throw new Error('Câu này không đọc lên live được: bị bộ lọc chặn, cần quan tâm, có số điện thoại hoặc link, hay không có chữ nào');
    liveHistory.setReviewSpeak(key, { speak: true, ...plan });
    this.relearn();
    return { ...plan, ...this.speakNow(item) };
  },

  forget({ key }) {
    const { intent = '', want = '' } = liveHistory.commentByKey(key);
    liveHistory.setReviewSpeak(key, { speak: false, intent: intent ?? '', want: want ?? '' });
    this.relearn();
    return { key };
  },

  speakNow(item) {
    const later = (reason) => ({ now: false, reason });
    const { id: eventId, nickname: user, uniqueId, userId, comment: raw } = item;
    if (!item.session || item.session !== liveHistory.sessionId) return later('câu này không thuộc buổi đang live');
    if (!wss.clients.size) return later('chưa mở màn hình live');
    if (blockList.has({ uniqueId, userId })) return later('nick này đang bị khóa');
    if (['read', 'waiting'].includes(item.reading)) return later('câu này đã đọc hoặc đang chờ đọc');
    const entry = desk.findEvent(eventId) ?? { eventId, user, uniqueId, userId, comment: raw, live: true };
    const avatar = entry.avatar || '';
    const own = understandComment(raw);
    const wish = wishAsTaught(taught.find(raw), own);
    const turn = freeTurns.get(userKey(sanitizeUserName(user), uniqueId));
    const waiting = turn && !turn.started;
    // Đang chờ đúng chữ đó rồi thì không thêm lượt, chỉ đọc câu này lên.
    if (wish && !(waiting && !wantsAnother(turn, wish))) {
      Rituals.requestCalligraphy({
        user, uniqueId, avatar, comment: presentWish(raw, wish), wish, live: true, free: true, entry, byHand: true, replaces: waiting ? turn : null
      });
    } else {
      readAloud({ user, uniqueId, avatar, comment: raw, eventId, entry }).catch((err) => console.warn('[Đọc bình luận]', err.message));
    }
    return { now: true, reason: '' };
  }
};

/** Những việc người trực làm được với một bình luận hay một câu đọc, từ trang quản trị. */
const Desk = {
  view() {
    return { ...desk.view(({ uniqueId, userId }) => blockList.has({ uniqueId, userId })), screens: wss.clients.size };
  },

  comment(id) {
    const entry = desk.find(id);
    if (!entry) throw new Error('Bình luận này không còn trong danh sách');
    return entry;
  },

  /** Cho chữ người trực gõ; để trống thì theo chính bình luận đó. Người này đang chờ sẵn thì đổi chữ, không thêm lượt. */
  give({ id, word }) {
    const entry = this.comment(id);
    const { user, uniqueId, userId, avatar, live, comment: raw } = entry;
    if (blockList.has({ uniqueId, userId })) throw new Error('Nick này đang bị khóa, hãy mở khóa trước');
    const wanted = String(word || '').trim().slice(0, 60);
    const own = understandComment(raw);
    const { blocked, wish } = wanted ? understandComment(`xin chữ ${wanted}`) : own;
    if (wanted && (blocked || !wish)) throw new Error(`Ông đồ không viết được "${wanted}"`);
    const key = userKey(sanitizeUserName(user), uniqueId);
    const turn = freeTurns.get(key);
    const replaces = turn && !turn.started ? turn : null;
    const chosen = wish ?? readWish('xin chữ');
    // Lời tuyệt vọng hay lời bị lọc thì không đưa lên màn hình, cũng không đọc.
    const comment = own.distress || own.blocked ? '' : presentWish(raw, chosen);
    lastWishes.delete(key);
    lastWishes.set(key, { wish: chosen, comment });
    Rituals.requestCalligraphy({ user, uniqueId, avatar, comment, wish: chosen, live, free: true, entry, byHand: true, replaces });
    return this.view();
  },

  skip({ id }) {
    this.skipTurn(this.comment(id));
    return this.view();
  },

  skipTurn(entry) {
    if (entry.stage !== 'waiting') throw new Error('Lượt này không còn chờ nữa');
    const { turnId } = entry;
    returnTurn(turnId, 'skipped');
    desk.drop(turnId, 'skipped'); // vừa bấm "Bắt đầu buổi mới" thì không còn lượt để trả, nhưng màn hình live vẫn giữ
    broadcastNotification('ongdo.control', { action: 'skip', id: turnId });
  },

  promote({ id }) {
    const { stage, turnId } = this.comment(id);
    if (stage !== 'waiting') throw new Error('Lượt này không còn chờ nữa');
    broadcastNotification('ongdo.control', { action: 'promote', id: turnId, event: desk.turns.get(turnId)?.event });
    return this.view();
  },

  lock({ id }) {
    const entry = this.comment(id);
    const { user, uniqueId, userId, comment, live } = entry;
    if (!live || !uniqueId) throw new Error('Chỉ khóa được người xem trong phòng live thật');
    lockViewer({ user, uniqueId, userId, comment, reason: CATEGORIES.manual });
    if (!blockList.has({ uniqueId, userId })) throw new Error('Không khóa được nick này. Nick của chính kênh thì không khóa');
    for (const other of desk.comments) if (other.uniqueId === uniqueId && other.stage === 'waiting') this.skipTurn(other);
    return this.view();
  },

  async reply({ id, text }) {
    const entry = this.comment(id);
    const words = String(text || '').trim();
    if (!words) throw new Error('Chưa có câu trả lời');
    return this.say({ text: words, viewer: entry });
  },

  async replay({ id }) {
    const line = desk.spoken.find((item) => item.id === id);
    if (!line) throw new Error('Câu này không còn trong danh sách');
    return this.say({ text: line.text, voice: line.voice || undefined, pace: line.kind === 'ask' ? 1 : undefined });
  },

  async say(speech) {
    const { ok, error } = await sayOnLive({ ...speech, voice: speech.voice || state.settings.ttsVoice || DEFAULT_VOICE });
    if (!ok) throw new Error(error || 'Không tạo được giọng');
    return this.view();
  },

  /** Ngừng câu đang đọc và các câu còn lại của lượt đó. Chữ vẫn viết tiếp. */
  hush({ turnId }) {
    broadcastNotification('ongdo.control', { action: 'hush', id: String(turnId || '') });
    return this.view();
  }
};

/** Quà dùng điều mong gần nhất của người tặng; chưa nói thì pickWork cho chữ mặc định. */
function giveForGift({ user, uniqueId, avatar, coins, giftName, comment, live = false, shown = false }) {
  if (!shown) showGift({ key: `${Date.now()}.${Math.random()}`, user, uniqueId, avatar, giftName, coins: Math.max(1, Number(coins) || 1) });
  const spoken = comment && !isBlockedSpamOrToxic(comment) ? sanitizeWishText(comment) : '';
  const wish = readWish(spoken, comment);
  const remembered = lastWishes.get(userKey(sanitizeUserName(user), uniqueId));
  return Rituals.requestCalligraphy({
    user, uniqueId, avatar, giftName, live,
    coins: Math.max(1, Number(coins) || 1),
    wish: wish || remembered?.wish,
    remembered: !wish,
    comment: wish ? presentWish(comment, wish) : remembered?.comment
  });
}

/**
 * TikTok gửi một chuỗi quà thành nhiều tin. Gộp cả chuỗi thành một lượt viết,
 * nếu không mười bông hồng liên tiếp sẽ chiếm mười lượt.
 */
const openGiftStreaks = new Map();

const nameOfStreak = ({ count, giftName }) => (count > 1 ? `${count}x ${giftName}` : giftName);

function finishGiftStreak(groupId) {
  const streak = openGiftStreaks.get(groupId);
  if (!streak) return;
  clearTimeout(streak.timer);
  openGiftStreaks.delete(groupId);
  giveForGift({
    ...streak.sender,
    coins: streak.coins,
    giftName: nameOfStreak(streak),
    live: true,
    shown: true
  });
}

function addToGiftStreak(groupId, sender, giftName, count, coins) {
  const streak = openGiftStreaks.get(groupId) || { sender, giftName, count: 0, coins: 0, timer: null };
  streak.count += count;
  streak.coins += coins;
  clearTimeout(streak.timer);
  streak.timer = setTimeout(() => finishGiftStreak(groupId), GIFT_IDLE_MS);
  openGiftStreaks.set(groupId, streak);
  showGift({ ...sender, key: String(groupId), giftName: nameOfStreak(streak), coins: streak.coins });
}

function finishAllGiftStreaks() {
  for (const groupId of [...openGiftStreaks.keys()]) finishGiftStreak(groupId);
}

const giftComboTracker = new Map();

// Khi nối lại, TikTok gửi lại vài tin cũ; một lượt follow cũng có thể tới hai lần.
const seenMessages = new Set();
function isNewMessage(data) {
  const id = String(data?.common?.msgId ?? '');
  if (!id || id === '0') return true;
  if (seenMessages.has(id)) return false;
  seenMessages.add(id);
  if (seenMessages.size > 5000) seenMessages.delete(seenMessages.values().next().value);
  return true;
}
const commentFiles = new CommentFiles(COMMENT_DIR, understandComment, { isLocked: (uniqueId) => blockList.has({ uniqueId }) });
const liveHistory = new LiveHistory(HISTORY_FILE, { onComment: () => commentFiles.schedule(), onReading: (sessionId) => commentFiles.scheduleReadings(sessionId) });
commentFiles.start(liveHistory);
const archive = new CommentArchive(liveHistory, understandComment);
const taught = new TaughtLines(liveHistory.taughtRows());

async function resolveTikTokUsername(rawInput) {
  let input = String(rawInput || '').trim();
  if (!input) {
    throw new Error('Vui lòng nhập @username hoặc link TikTok Live cần kết nối');
  }
  if (input.startsWith('http://') || input.startsWith('https://') || input.includes('tiktok.com/')) {
    const urlToFetch = input.startsWith('http') ? input : `https://${input}`;
    const directMatch = urlToFetch.match(/tiktok\.com\/@([^/?#]+)/i);
    if (directMatch && directMatch[1]) {
      return directMatch[1];
    }
    try {
      const resp = await fetch(urlToFetch, { redirect: 'follow' });
      const finalUrl = resp.url || '';
      const resolvedMatch = finalUrl.match(/tiktok\.com\/@([^/?#]+)/i);
      if (resolvedMatch && resolvedMatch[1]) {
        return resolvedMatch[1];
      }
    } catch (e) {
      console.warn('[TikTok URL Resolve Warning]', e.message);
    }
  }
  return input.replace(/^@/, '').split(/[/?#]/)[0].trim();
}

function extractUserFromEvent(data) {
  const u = data?.user || data || {};
  const uniqueId = u.uniqueId || u.displayId || data?.uniqueId || '';
  const user = u.nickname || uniqueId || data?.nickname || 'Sĩ Tử';
  const avatar =
    u.profilePictureUrl ||
    u.avatarLarge?.urlList?.[0] ||
    u.avatarThumb?.urlList?.[0] ||
    u.avatarMedium?.urlList?.[0] ||
    data?.profilePictureUrl ||
    '';
  const userId = u.id && String(u.id) !== '0' ? String(u.id) : '';
  return { user, uniqueId, avatar, userId };
}

// Rớt kết nối giữa buổi thì tự nối lại, thưa dần; quá 30 phút vẫn không được thì thôi.
const RECONNECT_DELAYS_MS = [2000, 5000, 10000, 20000, 30000, 60000];
const RECONNECT_LIMIT_MS = 30 * 60 * 1000;
let reconnectTimer = null;
let reconnectTurn = 0; // đổi mỗi khi người trực live bấm Kết nối hoặc Ngắt, để lượt tự nối cũ dừng lại

function cancelReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  return ++reconnectTurn;
}

function scheduleReconnect(channel, attempt = 0, since = Date.now()) {
  cancelReconnect();
  if (Date.now() - since > RECONNECT_LIMIT_MS) {
    console.warn(`[TikTok Live] Đã thôi tự nối lại @${channel}, hãy bấm Kết nối.`);
    return;
  }
  const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
  state.tiktok.connecting = true;
  console.log(`[TikTok Live] Tự nối lại @${channel} sau ${delay / 1000} giây`);
  broadcastNotification('ongdo.state', getPublicState());
  reconnectTimer = setTimeout(async () => {
    const connecting = connectTikTokLive(channel, state.tiktok.droppedAt);
    const turn = reconnectTurn;
    try {
      await connecting;
    } catch (err) {
      console.warn(`[TikTok Live] Chưa nối lại được @${channel}:`, err.message);
      if (turn === reconnectTurn) scheduleReconnect(channel, attempt + 1, since);
    }
  }, delay);
}

// Vừa bấm phát live thì TikTok có khi chưa trả thông tin phòng, nên lần nối đầu lỗi thì tự thử lại, thưa dần
// trong khoảng 5 phút. Hỏi dồn dập dễ bị TikTok chặn. Kiểm thử rút ngắn bằng CONNECT_RETRY_SECONDS.
const FIRST_RETRY_DELAYS_MS = (process.env.CONNECT_RETRY_SECONDS || '15,30,60,60,120').split(',').map((seconds) => Number(seconds) * 1000);

async function connectWithRetry(channel, attempt = 0) {
  const connecting = connectTikTokLive(channel);
  const turn = reconnectTurn;
  try {
    return await connecting;
  } catch (err) {
    if (err.retry && turn === reconnectTurn && attempt < FIRST_RETRY_DELAYS_MS.length) {
      const delay = FIRST_RETRY_DELAYS_MS[attempt];
      state.tiktok.connecting = true;
      state.tiktok.retryAt = Date.now() + delay;
      console.log(`[TikTok Live] Tự thử nối @${state.tiktok.username} sau ${delay / 1000} giây`);
      broadcastNotification('ongdo.state', getPublicState());
      reconnectTimer = setTimeout(() => connectWithRetry(channel, attempt + 1).catch(() => {}), delay);
    }
    throw err;
  }
}

/** Đáng thử lại: chưa thấy phòng, kênh chưa phát, hoặc mạng chập chờn. Bị chặn vì hỏi quá nhiều thì không. */
function isWorthRetrying(err) {
  const text = `${err?.name || ''} ${err?.message || err || ''}`;
  return !RATE_LIMITED.test(text) && [OFFLINE, NO_ROOM, NO_NETWORK].some((pattern) => pattern.test(text));
}

const OFFLINE = /offline|isn't online/i;
const RATE_LIMITED = /RateLimit|too many connections/i;
const NO_ROOM = /Room ?ID|SIGI_STATE|LiveRoom/i;
const NO_NETWORK = /timed? ?out|ENOTFOUND|ECONN|EAI_AGAIN|Failed to connect|Unable to connect|fetch failed/i;

/** Lý do không nối được, nói cho người trực live hiểu. Câu gốc nằm ở cửa sổ server. */
function connectErrorText(err) {
  const text = `${err?.name || ''} ${err?.message || err || ''}`;
  if (OFFLINE.test(text)) return 'Kênh này chưa phát live.';
  if (RATE_LIMITED.test(text)) return 'Đã nối quá nhiều lần, hãy chờ vài phút rồi thử lại.';
  if (NO_ROOM.test(text)) return 'Không tìm thấy phòng live. Hãy kiểm tra tên kênh và xem kênh có đang phát live không.';
  if (NO_NETWORK.test(text)) return 'Không tới được TikTok. Hãy kiểm tra mạng rồi thử lại.';
  return err?.message || 'Không thể kết nối phòng Live (kiểm tra tài khoản đang phát Live chưa)';
}

/** @param {number|null} droppedAt lúc rớt, khi đây là lượt tự nối lại */
async function connectTikTokLive(usernameOrUrl, droppedAt = null) {
  cancelReconnect();
  const cleanUser = await resolveTikTokUsername(usernameOrUrl);
  if (!cleanUser) {
    throw new Error('Không tìm thấy @username hợp lệ từ dữ liệu nhập vào');
  }

  finishAllGiftStreaks();
  if (tiktokConn) {
    const previous = tiktokConn;
    tiktokConn = null; // bỏ trước khi đóng, để việc đóng này không bị coi là rớt kết nối
    try {
      await previous.disconnect();
    } catch (_) {}
  }
  // A reconnect starts a new streak session; never carry cumulative counts
  // across rooms/connections even if TikTok reuses a group ID.
  configureAutoSim(false); // không trộn người xem giả vào buổi live thật
  giftComboTracker.clear();

  state.tiktok = {
    connected: false,
    connecting: true,
    username: cleanUser,
    roomId: null,
    viewerCount: 0,
    lastError: null,
    connectedAt: null,
    droppedAt,
    retryAt: null,
    endedAt: null
  };
  broadcastNotification('ongdo.state', getPublicState());

  const connection = new TikTokLiveConnection(cleanUser, {
    processInitialData: true,
    fetchRoomInfoOnConnect: false,
    enableExtendedGiftInfo: false
  });
  tiktokConn = connection;

  // TikTok phát lại vài tin gần nhất trong lúc nối, trước cả sự kiện CONNECTED,
  // nên mỗi tin đều phải biết mình thuộc phòng nào.
  const isCurrentConnection = () => {
    if (tiktokConn !== connection) return false;
    ensureSession(connection.roomId);
    return true;
  };
  liveHistory.attach(connection, cleanUser, isCurrentConnection);

  connection.on(ControlEvent.CONNECTED, (roomState) => {
    if (!isCurrentConnection()) return;
    state.tiktok.connected = true;
    state.tiktok.connecting = false;
    state.tiktok.roomId = roomState?.roomId || tiktokConn?.roomId || null;
    state.tiktok.lastError = null;
    state.tiktok.connectedAt = Date.now();
    state.tiktok.droppedAt = null;
    console.log(`[TikTok Live] Đã kết nối phòng @${cleanUser} (roomId: ${state.tiktok.roomId})`);
    broadcastNotification('ongdo.state', getPublicState());
  });

  let ended = false;
  connection.on(WebcastEvent.STREAM_END, ({ action } = {}) => {
    ended = action === ControlAction.CONTROL_ACTION_STREAM_ENDED;
  });

  connection.on(ControlEvent.DISCONNECTED, ({ code, reason } = {}) => {
    if (!isCurrentConnection()) return;
    const dropped = state.tiktok.connected && !ended;
    giftComboTracker.clear();
    state.tiktok.connected = false;
    state.tiktok.connecting = false;
    console.log(`[TikTok Live] ${ended ? 'Buổi live đã kết thúc' : 'Mất kết nối'} @${cleanUser} (mã ${code ?? 'không rõ'}${reason ? `, ${reason}` : ''})`);
    if (ended) state.tiktok.endedAt = Date.now();
    if (dropped) state.tiktok.droppedAt = Date.now();
    if (dropped) scheduleReconnect(cleanUser);
    else broadcastNotification('ongdo.state', getPublicState());
  });

  connection.on(ControlEvent.ERROR, (err) => {
    if (!isCurrentConnection()) return;
    state.tiktok.lastError = err?.message || String(err);
    console.warn('[TikTok Live Warning]', state.tiktok.lastError);
    broadcastNotification('ongdo.state', getPublicState());
  });

  connection.on(WebcastEvent.ROOM_USER, (data) => {
    if (!isCurrentConnection()) return;
    const viewerCount = Number(data?.total ?? data?.viewerCount ?? 0);
    if (viewerCount > 0) {
      state.tiktok.viewerCount = viewerCount;
      broadcastNotification('ongdo.viewerCount', { viewerCount });
    }
  });

  connection.on(WebcastEvent.MEMBER, (data) => {
    if (!isCurrentConnection() || !isNewMessage(data)) return;
    const { user, uniqueId, avatar, userId } = extractUserFromEvent(data);
    if (blockList.has({ uniqueId, userId })) return;
    recordScholar(user, uniqueId, avatar, 1);
    broadcastStateSoon();
    // Tin TikTok phát lại trong lúc nối là người vào từ trước, không chào.
    if (state.tiktok.connected && !meetAtDoor({ user, uniqueId, avatar })) welcome(user, uniqueId);
  });

  connection.on(WebcastEvent.CHAT, (data) => {
    if (!isCurrentConnection() || !isNewMessage(data)) return;
    const { user, uniqueId, avatar, userId } = extractUserFromEvent(data);
    const commentText = data?.content || data?.comment || '';
    console.log(`[TikTok Chat] ${user}: ${commentText}`);
    parseViewerComment(commentText, user, uniqueId, avatar, { live: true, userId, at: eventTime(data, Date.now()) });
  });

  connection.on(WebcastEvent.LIKE, (data) => {
    if (!isCurrentConnection() || !isNewMessage(data)) return;
    const { user, uniqueId, avatar, userId } = extractUserFromEvent(data);
    if (blockList.has({ uniqueId, userId })) return;
    const likeCount = Math.min(15, Math.max(1, Number(data?.count ?? data?.likeCount ?? 1)));
    Rituals.grindInk({ user, uniqueId, avatar, count: likeCount });
  });

  const handleSocialEvent = (kind) => (data) => {
    if (!isCurrentConnection() || !isNewMessage(data)) return;
    const { user, uniqueId, avatar, userId } = extractUserFromEvent(data);
    if (blockList.has({ uniqueId, userId })) return;
    Rituals.beatDrum({ user, uniqueId, avatar, kind });
  };
  connection.on(WebcastEvent.FOLLOW, handleSocialEvent('follow'));
  connection.on(WebcastEvent.SHARE, handleSocialEvent('share'));
  connection.on(WebcastEvent.SOCIAL, (data) => {
    if (!isCurrentConnection()) return;
    const action = String(data?.action || '');
    const disp = String(data?.common?.displayText?.displayType || data?.displayType || '').toLowerCase();
    if (action === '1' || disp.includes('follow')) handleSocialEvent('follow')(data);
    else if (action === '3' || disp.includes('share')) handleSocialEvent('share')(data);
  });

  connection.on(WebcastEvent.GIFT, (data) => {
    if (!isCurrentConnection() || !isNewMessage(data)) return;
    const { user, uniqueId, avatar } = extractUserFromEvent(data);
    const giftPayload = normalizeGiftPayload(data, uniqueId);
    const {
      giftId, giftName: rawGiftName, diamondCount, repeatCount, repeatEnd, groupId
    } = giftPayload;

    const deltaCount = getGiftComboDelta(giftComboTracker, giftPayload);
    if (deltaCount <= 0) {
      if (repeatEnd) finishGiftStreak(groupId);
      return;
    }

    const totalCoins = diamondCount * deltaCount;
    const giftName = rawGiftName || 'món quà';

    console.log(`[TikTok Gift] ${user} gửi ${deltaCount}x ${giftName} (${totalCoins} xu)`);
    console.log('[TikTok Gift Payload]', {
      giftId: giftId || null,
      giftName: rawGiftName || null,
      diamondCount,
      repeatCount,
      repeatEnd,
      comboDelta: deltaCount,
      groupId
    });

    if (giftPayload.streakable) {
      addToGiftStreak(groupId, { user, uniqueId, avatar }, giftName, deltaCount, totalCoins);
      if (repeatEnd) finishGiftStreak(groupId);
    } else {
      giveForGift({
        user, uniqueId, avatar, coins: totalCoins, live: true,
        giftName: deltaCount > 1 ? `${deltaCount}x ${giftName}` : giftName
      });
    }
  });

  try {
    const roomState = await connection.connect();
    if (!isCurrentConnection()) return state.tiktok;
    state.tiktok.connected = true;
    state.tiktok.connecting = false;
    state.tiktok.roomId = roomState?.roomId || tiktokConn?.roomId || null;
    broadcastNotification('ongdo.state', getPublicState());
    return state.tiktok;
  } catch (err) {
    console.warn(`[TikTok Live] Không nối được @${cleanUser}:`, err?.message || err);
    // Thư viện thử nhiều cách tìm phòng; ghi lý do từng cách để biết là chưa phát live hay bị TikTok chặn.
    for (const cause of err?.config?.requestErrs ?? []) console.warn('  -', cause?.message || cause);
    const message = connectErrorText(err);
    if (isCurrentConnection()) {
      giftComboTracker.clear();
      state.tiktok.connected = false;
      state.tiktok.connecting = false;
      state.tiktok.lastError = message;
      broadcastNotification('ongdo.state', getPublicState());
    }
    throw Object.assign(new Error(message), { retry: isWorthRetrying(err) });
  }
}

function disconnectTikTokLive() {
  cancelReconnect();
  finishAllGiftStreaks();
  if (tiktokConn) {
    const previous = tiktokConn;
    tiktokConn = null;
    previous.disconnect().catch(() => {});
  }
  giftComboTracker.clear();
  state.tiktok.connected = false;
  state.tiktok.connecting = false;
  state.tiktok.viewerCount = 0;
  state.tiktok.lastError = null;
  state.tiktok.droppedAt = null;
  state.tiktok.retryAt = null;
  broadcastNotification('ongdo.state', getPublicState());
  return state.tiktok;
}

// ============================================================================
// 6. AUTO-SIMULATION ENGINE (CHẾ ĐỘ TỰ ĐỘNG GIẢ LẬP ĐÔNG NGƯỜI XEM)
// ============================================================================
const SIM_EVERY_MS = 9500;
let autoSimTimer = null;
const SIM_VIEWERS = [
  { user: 'Ngọc Anh', uniqueId: 'sim.ngocanh', comment: 'Cầu cho bố mẹ luôn mạnh khỏe' },
  { user: 'Minh Quân', uniqueId: 'sim.minhquan', comment: 'Mong công việc thuận lợi, buôn bán đông khách' },
  { user: 'Thảo Vy', uniqueId: 'sim.thaovy', comment: 'Con xin chữ thi đỗ đại học' },
  { user: 'Hoàng Nam', uniqueId: 'sim.hoangnam', comment: 'Xin chữ Nhẫn ạ' },
  { user: 'Thanh Hà', uniqueId: 'sim.thanhha', comment: 'Mong gia đình bình an, mưa thuận gió hòa' },
  { user: 'Đức Thịnh', uniqueId: 'sim.ducthinh', comment: 'Cầu tình duyên năm mới' },
  { user: 'Tuấn Kiệt', uniqueId: 'sim.tuankiet', comment: 'Em code JavaScript, xin chữ const' },
  { user: 'Khánh Linh', uniqueId: 'sim.khanhlinh', comment: 'Dev Python xin chữ khai báo hàm' },
  { user: 'Gia Huy', uniqueId: 'sim.giahuy', comment: 'Em code Java, xin chữ vòng lặp for' },
  { user: 'Bảo Trâm', uniqueId: 'sim.baotram', comment: 'Shop em xin chữ nổ đơn' }
];

function runSingleSimulationStep() {
  const viewer = SIM_VIEWERS[Math.floor(Math.random() * SIM_VIEWERS.length)];
  const roll = Math.random();
  if (roll < 0.6) {
    // Bỏ qua giới hạn 10 phút để màn hình thử luôn có việc.
    Rituals.requestCalligraphy(viewer);
  } else if (roll < 0.75) {
    Rituals.grindInk({ ...viewer, count: 15 });
  } else if (roll < 0.85) {
    Rituals.beatDrum({ ...viewer, manual: true });
  } else {
    const coins = [1, 5, 30, 100][Math.floor(Math.random() * 4)];
    giveForGift({ ...viewer, coins, giftName: 'Quà thử' });
  }
}

function configureAutoSim(enabled) {
  const live = state.tiktok.connected || state.tiktok.connecting;
  state.settings.autoSim = Boolean(enabled) && !live;
  if (autoSimTimer) {
    clearInterval(autoSimTimer);
    autoSimTimer = null;
  }
  if (state.settings.autoSim) {
    runSingleSimulationStep();
    autoSimTimer = setInterval(runSingleSimulationStep, SIM_EVERY_MS);
  }
}

// ============================================================================
// 7. JSON-RPC 2.0 DISPATCHER
// ============================================================================
async function handleRpcCall(method, params = {}) {
  switch (method) {
    case 'ongdo.getState':
      return getPublicState();
    case 'ongdo.requestCalligraphy':
      return Rituals.requestCalligraphy({ ...params, live: false, wish: undefined, entry: undefined });
    case 'ongdo.grindInk':
      return Rituals.grindInk({ ...params, manual: true });
    case 'ongdo.beatDrum':
      return Rituals.beatDrum({ ...params, manual: true });
    case 'ongdo.join':
      return { greeted: welcome(params.user, params.uniqueId) };
    case 'ongdo.regular.test':
      greetRegular({ user: params.user, work: 'An' });
      return { screens: wss.clients.size };
    case 'ongdo.announce':
      return Rituals.announce(params);
    case 'ongdo.tet.preview':
      tetClock.preview(params.id || '');
      return { tet: tetClock.view(), screens: wss.clients.size };
    case 'ongdo.quiz.now':
      return { started: wss.clients.size > 0 && quiz.start(true), screens: wss.clients.size };
    case 'ongdo.quiz.open':
      return quiz.open(params.id);
    case 'ongdo.gift':
      return giveForGift({ ...params, live: false });
    case 'ongdo.updateSettings':
      return Rituals.updateSettings(params);
    case 'ongdo.newSession':
      return Rituals.newSession(state.tiktok.roomId ? String(state.tiktok.roomId) : null);
    case 'ongdo.comment':
      return parseViewerComment(params.comment, params.user, params.uniqueId, params.avatar);
    case 'ongdo.turnStarted':
      return markTurnStarted(params.id);
    case 'ongdo.queueFull':
      return returnTurn(params.id);
    case 'ongdo.turnWritten':
      return markTurnWritten(params.id);
    case 'ongdo.spoken':
      return recordSpoken(params);
    case 'ongdo.waitingLines':
      return noteWaiting(params);
    case 'ongdo.speaking':
      return noteSpeaking(params);
    case 'ongdo.desk':
      // Chưa có gì mới thì khỏi gửi lại cả danh sách.
      return params.version === desk.currentVersion() ? { version: desk.version, screens: wss.clients.size } : Desk.view();
    case 'ongdo.desk.give':
      return Desk.give(params);
    case 'ongdo.desk.skip':
      return Desk.skip(params);
    case 'ongdo.desk.promote':
      return Desk.promote(params);
    case 'ongdo.desk.lock':
      return Desk.lock(params);
    case 'ongdo.desk.reply':
      return Desk.reply(params);
    case 'ongdo.desk.replay':
      return Desk.replay(params);
    case 'ongdo.desk.hush':
      return Desk.hush(params);
    case 'ongdo.review.save':
      return Lessons.save(params);
    case 'ongdo.review.approve':
      return Lessons.approve(params);
    case 'ongdo.review.forget':
      return Lessons.forget(params);
    case 'ongdo.review.remove':
      return Lessons.setDeleted(params.key, true);
    case 'ongdo.review.restore':
      return Lessons.setDeleted(params.key, false);
    case 'ongdo.policy.save':
      return policyFile.save(params);
    case 'ongdo.policy.remove':
      return policyFile.remove(params.id);
    case 'ongdo.pinned':
      return pinnedLines.lines;
    case 'ongdo.pinned.save':
      return pinnedLines.save(params);
    case 'ongdo.pinned.remove':
      return pinnedLines.remove(params.id);
    case 'ongdo.blockedUsers':
      return blockList.users;
    case 'ongdo.lockUser': {
      const uniqueId = await resolveTikTokUsername(params.uniqueId);
      if (!/^[\w.]+$/.test(uniqueId)) throw new Error('Tên tài khoản chỉ gồm chữ không dấu, số, dấu chấm và gạch dưới');
      lockViewer({ user: '', uniqueId, reason: CATEGORIES.manual });
      return blockList.users;
    }
    case 'ongdo.unlockUser':
      blockList.unlock(params.uniqueId);
      desk.touch();
      broadcastNotification('ongdo.state', getPublicState());
      return blockList.users;
    case 'ongdo.speak':
      return params.broadcast === false
        ? zeroTts.synthesize(params.text, params.voice, params.pace)
        : sayOnLive({ text: params.text, voice: params.voice, pace: params.pace });
    case 'ongdo.ttsStatus':
      return zeroTts.getStatus();
    case 'live.connect':
      return await connectWithRetry(params.username);
    case 'live.disconnect':
      return disconnectTikTokLive();
    case 'live.setAutoSim':
      configureAutoSim(Boolean(params.enabled));
      saveState();
      broadcastNotification('ongdo.state', getPublicState());
      return getPublicState();
    default:
      throw new Error(`Không tìm thấy phương thức JSON-RPC: ${method}`);
  }
}

// ============================================================================
// 8. EXPRESS + WEBSOCKET SERVER
// ============================================================================
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use('/tts-cache', express.static(TTS_CACHE_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// HTTP JSON-RPC 2.0 Endpoint
app.post('/rpc', async (req, res) => {
  const { jsonrpc, id, method, params } = req.body || {};
  if (!method) {
    return res.status(400).json({
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC Request: thiếu method' }
    });
  }
  try {
    const result = await handleRpcCall(method, params || {});
    res.json({
      jsonrpc: jsonrpc || '2.0',
      id: id ?? null,
      result
    });
  } catch (err) {
    res.status(200).json({
      jsonrpc: jsonrpc || '2.0',
      id: id ?? null,
      error: { code: -32000, message: err.message || 'Server error' }
    });
  }
});

// ZeroTTS HTTP Endpoint (giọng mặc định: Hữu Đức)
app.all('/api/tts', async (req, res) => {
  const text = (req.body?.text || req.query?.text || '').trim();
  const voice = (req.body?.voice || req.query?.voice || state.settings.ttsVoice || DEFAULT_VOICE).trim();
  if (!text) {
    return res.status(400).json({ ok: false, error: 'Thiếu nội dung text cần đọc' });
  }
  const result = await zeroTts.synthesize(text, voice, req.body?.pace || req.query?.pace);
  res.json(result);
});

app.get('/api/works', (_req, res) => {
  res.json({
    groups: GROUP_LABELS,
    works: WORKS.map((work) => ({ ...publicWork(work), blessings: work.blessings }))
  });
});

app.get('/tong-hop', (_req, res) => {
  res.redirect('/admin#binh-luan/tat-ca'); // địa chỉ cũ
});

app.get('/api/comment-sessions', (_req, res) => {
  res.json({ saving: Boolean(liveHistory.db), statuses: STATUS, intents: INTENTS, reasons: EXCLUDED, kinds: SPOKEN_KINDS, sessions: liveHistory.commentSessions() });
});

/** Lỗi thì trả lời bằng câu nói rõ lý do, thay vì để trang chờ mãi. */
const answer = (work) => async (req, res) => {
  try {
    await work(req, res);
  } catch (err) {
    console.warn(`[Trang tổng hợp] ${req.path}:`, err.message);
    res.status(500).json({ error: err.message });
  }
};

app.get('/api/comments', answer(async (req, res) => {
  const { session, q, status, review, outcome, before } = req.query;
  res.json(await archive.browse({
    session: Number(session) || 0, query: String(q || '').slice(0, 100), status: String(status || ''),
    review: String(review || ''), outcome: String(outcome || ''), before: Number(before) || 0
  }));
}));

app.get('/api/spoken', answer((req, res) => {
  const { session, q, kind, result, before } = req.query;
  res.json(archive.spoken({
    session: Number(session) || 0, query: String(q || '').slice(0, 100), kind: String(kind || ''), result: String(result || ''), before: Number(before) || 0
  }));
}));

// Bức chữ để vẽ lại thành ảnh. session -1: mấy bức mới nhất trên dây treo, có cả lời thử vì lời thử không được lưu.
app.get('/api/keepsakes', answer((req, res) => {
  const { session, q, before } = req.query;
  const query = String(q || '').slice(0, 100);
  if (Number(session) === -1) {
    const rows = state.recentWorks.map(({ user, tier, blessing = '', at = Date.now(), ...work }, index) => ({
      id: state.recentWorks.length - index, at, nickname: user, work: work.name, channel: state.tiktok.username, picture: JSON.stringify({ work, user, tier, blessing })
    }));
    return res.json(listKeepsakes(rows, { query }));
  }
  res.json(listKeepsakes(liveHistory.writtenWorks(Number(session) || 0), { query, before: Number(before) || 0, nameOf: sanitizeUserName }));
}));

app.get('/api/comment-stats', answer(async (req, res) => {
  res.json(await archive.stats(Number(req.query.session) || 0));
}));

app.get('/api/reviewed.csv', answer(async (_req, res) => {
  res.attachment('binh-luan-da-duyet.csv').type('text/csv; charset=utf-8').send(toCsv(await archive.reviewedRows()));
}));

// Đọc lại file mỗi lần hỏi, nên sửa file trong Excel rồi tải lại trang là thấy.
app.get('/api/policy', answer((_req, res) => {
  res.json(policyFile.read());
}));

app.get('/api/state', (_req, res) => {
  res.json(getPublicState());
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastNotification(method, params) {
  const payload = JSON.stringify({
    jsonrpc: '2.0',
    method,
    params
  });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

/** Người vào phòng tới dồn dập, nên gộp lại mỗi giây báo một lần, để màn hình live khỏi vẽ lại liên tục. */
let stateTimer = null;
function broadcastStateSoon() {
  stateTimer ??= setTimeout(() => {
    stateTimer = null;
    broadcastNotification('ongdo.state', getPublicState());
  }, 1000);
}

wss.on('connection', (ws) => {
  tickRoomGift(); // màn hình đầu tiên mở thì bắt đầu đếm
  ws.send(
    JSON.stringify({
      jsonrpc: '2.0',
      method: 'ongdo.state',
      params: getPublicState()
    })
  );

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString('utf8'));
    } catch (_) {
      return;
    }
    if (!msg || !msg.method) return;
    try {
      const result = await handleRpcCall(msg.method, msg.params || {});
      if (msg.id !== undefined) {
        ws.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            result
          })
        );
      }
    } catch (err) {
      if (msg.id !== undefined) {
        ws.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            error: { code: -32000, message: err.message || 'RPC Error' }
          })
        );
      }
    }
  });
});

const zeroTts = new ZeroTTSManager();
const stockVoices = createStockVoices({
  isIdle: () => zeroTts.idle,
  voiceKey: () => `${state.settings.ttsVoice || DEFAULT_VOICE}::${currentPace()}`,
  prepare: (...line) => zeroTts.prepare(...line)
});
// Câu chào có giọng riêng và ít câu, nên làm trước.
const greeterVoices = createStockVoices({
  lines: GREETING_LINES,
  isIdle: () => state.settings.greeterOn && zeroTts.idle,
  voiceKey: () => state.settings.greeterVoice,
  prepare: (text) => zeroTts.prepare(text, state.settings.greeterVoice, 1)
});
// Lời của hôm nay và ngày mai, nên làm trước những câu dùng quanh năm.
const tetVoices = createStockVoices({
  lines: () => tetLines(Date.now()),
  isIdle: () => state.settings.tetOn && zeroTts.idle,
  voiceKey: () => `${state.settings.ttsVoice || DEFAULT_VOICE}::${currentPace()}::${dayOf(Date.now())?.day}`,
  prepare: (...line) => zeroTts.prepare(...line)
});
setInterval(() => {
  tickTet();
  tickRoomGift();
  tickQuiz();
  giveFollowGoal();
}, 1000).unref();
setInterval(() => {
  greeterVoices.tick();
  tetVoices.tick();
  stockVoices.tick();
}, 1000).unref();

server.listen(PORT, () => {
  console.log(`============================================================`);
  console.log(`🖌️ SÂN CHỮ ÔNG ĐỒ ĐÃ KHỞI ĐỘNG`);
  console.log(`📺 Màn hình Live (9:16 OBS): http://localhost:${PORT}`);
  console.log(`🎛️ Bảng điều khiển RPC Admin: http://localhost:${PORT}/admin`);
  console.log(`🔌 JSON-RPC 2.0 Endpoint   : http://localhost:${PORT}/rpc (ws://localhost:${PORT}/ws)`);
  console.log(`============================================================`);

  // Visual/browser audits can opt out of external live connections.
  if (process.env.DISABLE_TIKTOK_AUTOCONNECT !== '1') {
    // Chỉ tự kết nối khi đặt biến TIKTOK_USER; nếu không, nhập kênh trên trang điều khiển.
    const defaultChannel = process.env.TIKTOK_USER || state.tiktok?.username || '';
    if (defaultChannel) {
      connectWithRetry(defaultChannel).catch((err) => {
        console.warn(`[Auto-Connect @${defaultChannel}] Chưa kết nối được ngay:`, err.message);
      });
    }
  }
});
