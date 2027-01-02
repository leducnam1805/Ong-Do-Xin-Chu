/**
 * Màn hình live 9:16 của sân chữ ông đồ.
 * Server quyết định cho chữ gì; trang này xếp hàng, diễn từng lượt và phát tiếng.
 */
import { TurnQueue, linesOf, planTurn } from './calligraphy-queue.js';
import { CalligraphyWriter, drawStaticGlyph, drawStaticWork } from './calligraphy-stage.js';
import { ElderDancer, DanceTurns, GIFT_DANCES, NO_DANCE, DANCES, pickDance } from './elder-dance.js';
import { BURST_AT, GiftSoundCounter, JAR_LEVEL, LEVELS, SOUND_SETS, danceSound, levelSound, pickSet } from './gift-sounds.js';
import { LuckJar } from './luck-jar.js';
import { GreetingSlot } from './greeting-slot.js';
import { countdownText, hasYellowPetals, sceneOf } from './tet-scene.js';

const $ = (id) => document.getElementById(id);
const IDLE_PRACTICE_MS = 40000;
const MAX_SPEECH_WAIT_MS = 9000;
const MAX_VOICE_WAIT_MS = 8000; // máy yếu cần chừng 1 giây để tạo 1 giây tiếng
const INVITE = 'Mời các vị xin chữ. Gõ tên hoặc chữ mình muốn, lão viết tặng.';

if (new URLSearchParams(location.search).get('obs') === '1') document.body.classList.add('obs-mode');

const stage = $('stage9x16');
const easel = $('easel');
function fitStage() {
  stage.style.transform = `scale(${$('stageWrapper').clientWidth / 1080})`;
}
window.addEventListener('resize', fitStage);
fitStage();

const particles = new window.InkParticleEngine($('petalCanvas'));
const audio = new window.InkAudioEngine();
const [han, latin] = await Promise.all(['han', 'latin'].map((kind) =>
  fetch(`/assets/${kind}/strokes.json`).then((res) => res.json())));
const glyphs = { han, latin };
const writer = new CalligraphyWriter($('ink'), $('brush'), glyphs);
const queue = new TurnQueue();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

// ---------------------------------------------------------------------------
// 1. NHÂN VẬT
// ---------------------------------------------------------------------------
const ROBES = ['#2f5d7c', '#7a3b69', '#3f6b46', '#8a5a1f', '#374a8a', '#9b3f35'];
function hash(text) {
  let value = 0;
  for (const char of String(text)) value = (value * 31 + char.codePointAt(0)) >>> 0;
  return value;
}

/** Sĩ tử khăn xếp áo dài. `back` là nhìn từ sau lưng, dành cho người đang đứng trước bàn. */
function scholarSvg(name, back = false) {
  const robe = ROBES[hash(name) % ROBES.length];
  const head = back
    ? '<ellipse cx="60" cy="42" rx="23" ry="26" fill="#241a18"/><path d="M34 40C32 14 46 4 60 4S88 14 86 40C78 48 42 48 34 40Z" fill="#17151d"/><path d="M36 32Q60 42 84 32M37 24Q60 33 83 24" fill="none" stroke="#3d3948" stroke-width="3"/>'
    : '<ellipse cx="60" cy="44" rx="22" ry="25" fill="#efc39a"/><path d="M34 34C34 12 46 3 60 3S86 12 86 34C76 27 44 27 34 34Z" fill="#17151d"/><path d="M36 26Q60 16 84 26" fill="none" stroke="#3d3948" stroke-width="3"/><path d="M45 44q5 4 9 0M64 44q5 4 9 0" fill="none" stroke="#3a2418" stroke-width="3" stroke-linecap="round"/><path d="M53 57q6 5 12 0" fill="none" stroke="#a8503a" stroke-width="3" stroke-linecap="round"/>';
  const front = back
    ? '<path d="M60 78V236" stroke="#000" stroke-opacity=".22" stroke-width="3"/><path d="M24 104Q14 140 34 158M96 104Q106 140 86 158" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="3"/>'
    : '<path d="M50 70L60 82L70 70Z" fill="#f6efe2"/><path d="M60 82Q74 92 80 130" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="3"/><path d="M26 98C14 130 30 150 54 146L56 128L42 122ZM94 98C106 130 90 150 66 146L64 128L78 122Z" fill="#000" fill-opacity=".16"/><ellipse cx="60" cy="136" rx="13" ry="10" fill="#efc39a"/>';
  return `<svg class="figure" viewBox="0 0 120 250" aria-hidden="true">
    <ellipse cx="60" cy="243" rx="44" ry="7" fill="#2a0f0a" opacity=".35"/>
    <path d="M44 226H56V242H40ZM64 226H76L80 242H64Z" fill="#17151d"/>
    <path d="M60 68C40 68 28 78 24 98L10 236Q60 246 110 236L96 98C92 78 80 68 60 68Z" fill="${robe}"/>
    ${front}${head}</svg>`;
}

const SPOTS = [
  { side: 'left', x: 208, y: 1168, scale: 0.84 }, { side: 'right', x: 872, y: 1168, scale: 0.84 },
  { side: 'left', x: 112, y: 1266, scale: 0.98 }, { side: 'right', x: 968, y: 1266, scale: 0.98 },
  { side: 'left', x: 232, y: 1372, scale: 1.08 }, { side: 'right', x: 900, y: 1372, scale: 1.08 }
];
let renderedQueue = '';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Sáu chỗ đứng hai bên: người sắp tới lượt có tên, chỗ trống là khách xem không tên. */
function renderQueue() {
  reportWaiting();
  $('waitingCount').textContent = String(queue.length);
  const names = queue.upcoming(SPOTS.length).map((event) => event.user);
  const signature = names.join('\n');
  if (signature === renderedQueue && $('queueLayer').childElementCount) return;
  renderedQueue = signature;
  $('queueLayer').replaceChildren(...SPOTS.map((spot, index) => {
    const node = el('div', `waiting ${spot.side}`);
    node.style.cssText = `left:${spot.x - 62}px;top:${spot.y}px;transform:scale(${spot.scale});z-index:${11 + Math.floor(index / 2)}`;
    node.innerHTML = scholarSvg(names[index] || `khách ${index}`);
    if (names[index]) node.append(el('span', 'waiting-name', names[index]));
    return node;
  }));
}

function showAvatar(node, name, url) {
  node.replaceChildren();
  if (/^https:\/\//.test(url || '')) {
    const img = el('img');
    img.alt = '';
    img.src = url;
    img.onerror = () => { node.textContent = name.charAt(0).toUpperCase(); };
    node.append(img);
  } else {
    node.textContent = String(name).charAt(0).toUpperCase();
  }
}

// ---------------------------------------------------------------------------
// 2. DÂY TREO CHỮ, BẢNG VÀNG, NGHIÊN MỰC
// ---------------------------------------------------------------------------
const hung = [];

function hangWork(event) {
  hung.unshift({ ...event.work, user: event.user, tier: event.tier });
  hung.length = Math.min(hung.length, 5);
  renderHanging();
}

/** Bức bốn chữ và chữ lập trình dài chiếm hai chỗ trên dây. */
const isWide = (work) => (work.kind ? work.name.length > 4 : [...work.han].length === 4);

function renderHanging() {
  let room = 5;
  const shown = hung.filter((item) => (room -= isWide(item) ? 2 : 1) >= 0);
  $('hangingLine').replaceChildren(...shown.map((item) => {
    const node = el('div', 'hung');
    node.dataset.tier = item.tier;
    const code = item.kind === 'code';
    const [w, h] = isWide(item) ? [400, 200] : item.kind ? [120, 100] : [item.han.length * 100, 100];
    const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    drawing.setAttribute('viewBox', `0 0 ${w} ${h}`);
    drawStaticWork(drawing, item, glyphs, w, h, '#1c0f0b');
    node.append(drawing, el('div', 'hung-name', code ? item.lang : item.name), el('div', 'hung-user', item.user));
    return node;
  }));
}

function updateState(state) {
  if (!state) return;
  $('honorList').replaceChildren(...state.leaderboard.slice(0, 3).map((item) => {
    const row = el('li');
    row.append(el('span', '', item.title), el('b', '', item.name), el('em', '', item.points.toLocaleString('vi-VN')));
    return row;
  }));
  $('inkFill').style.width = `${Math.min(100, (state.ink / state.inkGoal) * 100)}%`;

  const { tiktok, settings, tts } = state;
  $('liveDot').classList.toggle('connected', tiktok.connected);
  $('liveStatusText').textContent = tiktok.connected
    ? `@${tiktok.username} · ${tiktok.viewerCount.toLocaleString('vi-VN')} người xem`
    : tiktok.connecting ? `Đang nối @${tiktok.username}` : 'Xin chữ ông đồ';
  $('connectHint').textContent = tiktok.lastError
    ? `Chưa nối được: ${tiktok.lastError}`
    : tiktok.connected ? `Đang nhận bình luận từ @${tiktok.username}.` : 'Kênh phải đang phát live thì mới kết nối được.';
  $('btnToggleAutoSim').setAttribute('aria-pressed', String(Boolean(settings.autoSim)));
  $('btnToggleAutoSim').disabled = tiktok.connected || tiktok.connecting;
  $('ttsStatus').textContent = tts.ready ? '' : `Giọng đọc chưa sẵn sàng (${tts.status}). Lời ông đồ vẫn hiện thành chữ.`;
  renderVoices(tts, settings);
  jarDance = settings.jarDance;
  for (const { key, level, dance } of GIFT_DANCES) giftDances[level] = settings[key] ?? dance;
  $('keepHint').hidden = !settings.keepHint;
  giftSounds = settings.giftSounds;
  $('greeter').hidden = !settings.greeterOn;
  roomGift = state.roomGift && { at: performance.now() + state.roomGift.leftMs, hope: state.roomGift.hope };
  renderRoomClock();
  updateTet(state.tet);
  followGoal = state.followGoal;
  renderFollowGoal();
  if (typeof settings.musicVolume === 'number') setSlider('Music', settings.musicVolume);
  if (typeof settings.ttsVolume === 'number') setSlider('Tts', settings.ttsVolume);

  $('eventFeed').replaceChildren(...state.recentEvents.slice(0, 8).map((event) => el('div', '', describe(event))));
}

// Đồng hồ tặng chữ cả phòng. Tới giờ mà đang viết dở cho ai thì báo là sắp viết, không đếm lại ngay.
let roomGift = null;
let roomGiftTurn = null; // lượt tặng đã tới giờ mà chưa viết xong
const roomGiftSeconds = () => (roomGift && !roomGiftTurn ? Math.max(0, Math.ceil((roomGift.at - performance.now()) / 1000)) : 0);

function renderRoomClock() {
  const seconds = roomGiftSeconds();
  const clock = $('roomClock');
  clock.hidden = !roomGift && !roomGiftTurn;
  clock.classList.toggle('now', !seconds);
  clock.classList.toggle('soon', seconds > 0 && seconds <= 10);
  const time = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : current?.kind === 'gift' ? 'Đang viết' : 'Sắp viết';
  if ($('roomClockTime').textContent !== time) $('roomClockTime').textContent = time;
  $('roomClockHope').textContent = `cầu ${roomGiftTurn?.hope ?? roomGift?.hope ?? ''}`;
}
setInterval(renderRoomClock, 250);

// Không khí Tết. Server quyết định hôm nay là ngày nào, trang này vẽ cảnh và đếm giây.
let tet = null;
let tetScene = '';
/** Còn bao lâu tới giao thừa, chỉ tính trong ngày cuối năm. */
const tetLeftMs = () => (tet?.leftMs === undefined ? Infinity : tet.at - performance.now());
const inviteNow = () => tet?.invite ?? INVITE;

function updateTet(next) {
  const invited = $('speechText').textContent === inviteNow();
  tet = next && { ...next, at: performance.now() + (next.leftMs ?? 0) };
  if (invited) $('speechText').textContent = inviteNow();
  const scene = sceneOf(tet);
  if (scene !== tetScene) {
    tetScene = scene;
    $('tetScene').innerHTML = scene;
    particles.setMai(hasYellowPetals(tet));
  }
  renderTet();
}

function renderTet() {
  $('tetClock').hidden = !tet;
  const leftMs = tetLeftMs();
  if (tet) {
    const time = countdownText(tet, leftMs);
    if ($('tetLabel').textContent !== tet.label) $('tetLabel').textContent = tet.label;
    if ($('tetTime').textContent !== time) $('tetTime').textContent = time;
  }
  const last = leftMs > 0 && leftMs <= 10000 ? String(Math.ceil(leftMs / 1000)) : '';
  if ($('tetLast').textContent === last) return;
  $('tetLast').textContent = last;
  $('tetLast').classList.remove('beat');
  if (!last) return;
  void $('tetLast').offsetWidth;
  $('tetLast').classList.add('beat');
  audio.playDrum(0.8);
}
setInterval(renderTet, 200);

/** Đúng giao thừa: pháo hoa nở ngay, không đợi lượt đang viết dở. */
const NEW_YEAR_FIREWORKS = 60;
function celebrateNewYear() {
  courtBow();
  showBanner('Chúc mừng năm mới', 8000);
  if (!playLevel(LEVELS.length - 1)) audio.playDrum(1);
  let left = NEW_YEAR_FIREWORKS;
  const timer = setInterval(() => {
    particles.spawnFirework();
    if (--left <= 0) clearInterval(timer);
  }, 650);
}
// Đêm giao thừa sang mùng 1 thì lâu lâu lại có một chùm.
setInterval(() => {
  if (tet?.night && tet.id === 'mung-1') particles.spawnFirework();
}, 7000);
// Mục tiêu follow. Đủ rồi thì thanh giữ đầy tới khi viết xong bức tặng, dù server đã đếm sang mốc sau.
let followGoal = null;
let followTurn = null; // bức tặng đã đủ follow mà chưa viết xong

function renderFollowGoal() {
  $('followGoal').hidden = !followGoal && !followTurn;
  if (followTurn) {
    $('followCount').textContent = 'Đủ';
    $('followFill').style.width = '100%';
    $('followHint').textContent = current === followTurn ? 'Đang viết bức tặng' : 'Sắp viết bức tặng';
  } else if (followGoal) {
    $('followCount').textContent = `${followGoal.count}/${followGoal.goal}`;
    $('followFill').style.width = `${(followGoal.count / followGoal.goal) * 100}%`;
    $('followHint').textContent = 'Đủ là tặng cả phòng';
  }
}

function followCardText({ kind, counted }) {
  if (kind === 'share') return 'vừa chia sẻ, gióng một hồi trống';
  const left = counted && followGoal && !followTurn ? followGoal.goal - followGoal.count : 0;
  return left ? `vừa follow. Thêm ${left} follow nữa là cả phòng có bức bốn chữ` : 'vừa follow, gióng một hồi trống';
}

function describe(event) {
  switch (event.type) {
    case 'calligraphy':
      return `${event.user} được chữ ${event.work.name}${event.coins ? ` (${event.giftName || 'quà'}, ${event.coins} xu)` : ''}`;
    case 'changeWork': return `${event.user} đổi sang chữ ${event.work.name}`;
    case 'grindInk': return `${event.user} mài mực ${event.count} vòng`;
    case 'beatDrum': return `${event.user} ${event.kind === 'share' ? 'chia sẻ' : 'follow'}`;
    case 'announce': return event.title;
    case 'quizWon': return `${event.user} đoán đúng chữ ${event.work.name}`;
    case 'thanks': return event.text;
    default: return event.user || '';
  }
}

function renderVoices(tts, settings) {
  const select = $('selectVoice');
  if (document.activeElement === select) return;
  const current = settings.ttsVoice || tts.voice;
  const voices = [...new Set([...(tts.voices || []), current])];
  select.replaceChildren(...voices.map((voice) => new Option(voice, voice, false, voice === current)));
}

// ---------------------------------------------------------------------------
// 3. DIỄN MỘT LƯỢT XIN CHỮ
// ---------------------------------------------------------------------------
let performing = false;
let current = null; // lượt đang diễn
let unsaid = [];    // những câu của lượt đang diễn chưa đọc tới
const manualWaiting = new Map(); // câu người trực cho đọc, đang xếp hàng phát
let idleTimer = 0;
let bannerTimer = 0;

let reported = '[]';
let reportTimer = 0;
/** Báo trang quản trị những câu đang chờ đọc, theo thứ tự sẽ đọc. Nhiều thay đổi liền nhau thì báo một lần. */
function reportWaiting() {
  clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    if (ws?.readyState !== WebSocket.OPEN) return; // nối lại được thì báo
    const turns = [
      ...[...manualWaiting.values()].map(({ id, user, text }) => ({ id, user, lines: [{ kind: 'manual', text }] })),
      ...(current && unsaid.length ? [{ id: current.id, user: current.practice ? '' : current.user, lines: unsaid }] : []),
      ...queue.all().map((event) => ({ id: event.id, user: event.practice ? '' : event.user, lines: linesOf(event) }))
    ];
    const signature = JSON.stringify(turns);
    if (signature === reported) return;
    reported = signature;
    callRpc('ongdo.waitingLines', { turns });
  }, 150);
}

function showBanner(title, ms = 4200) {
  $('bannerTitle').textContent = title;
  $('banner').classList.add('visible');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('banner').classList.remove('visible'), ms);
}

function courtBow() {
  stage.classList.remove('court-bow');
  void stage.offsetWidth;
  stage.classList.add('court-bow');
}

function resetEasel(event) {
  writer.clear();
  easel.classList.remove('named', 'sealed', 'hanging', 'busy', 'quiz', 'keepsake');
  easel.dataset.tier = event?.tier ?? 0;
  easel.dataset.size = event?.work?.kind ? 'code' : { 3: 4 }[event?.work?.size] ?? event?.work?.size ?? 1; // ba chữ viết trên giấy ngang của bức bốn chữ
  const [w, h] = { 1: [1000, 1000], 2: [500, 1000], 4: [2000, 500], code: [2000, 760] }[easel.dataset.size];
  $('ink').setAttribute('viewBox', `0 0 ${w} ${h}`);
}

/**
 * Đọc một câu. Xong khi đọc hết, hoặc sau một khoảng vừa đủ để đọc bằng mắt.
 * Đọc được hay không đều báo server ghi lại nguyên văn: read (đã đọc), late (giọng không kịp), error (lỗi giọng), off (đang tắt), stopped (người trực cho ngừng).
 */
async function speak(event, kind, text, prepared, readingMs, voiceWaitMs = MAX_VOICE_WAIT_MS) {
  let begun = performance.now();
  const line = { id: event.id, kind, user: event.practice ? '' : event.user, text };
  const said = () => {
    if (current?.id === event.id) unsaid = unsaid.filter((item) => item.kind !== kind);
    reportWaiting();
  };
  const report = (result) => {
    said();
    callRpc('ongdo.spoken', { ...line, voice: kind === 'ask' ? event.ttsAskVoice : '', result, ago: Math.round(performance.now() - begun) });
  };
  const silent = (reason) => {
    report(reason);
    return wait(readingMs);
  };
  if (!audio.ttsEnabled) return silent('off');
  if (event.muted) return silent('stopped');
  const voice = await Promise.race([prepared, wait(voiceWaitMs)]);
  if (event.muted) return silent('stopped');
  if (!voice?.url) return silent(voice ? 'error' : 'late');
  begun = performance.now();
  report(await Promise.race([
    new Promise((onEnd) => audio.enqueueTts(voice.url, { id: event.id, onStart: () => { said(); callRpc('ongdo.speaking', line); }, onEnd })),
    wait(readingMs + MAX_SPEECH_WAIT_MS).then(() => 'read')
  ]));
}

// Dùng giọng đang chọn, không dùng giọng lúc người đó vào hàng: đổi giọng thì lượt kế tiếp đổi ngay.
const prepareVoice = (item, text) => (audio.ttsEnabled && text ? audio.fetchZeroTtsAudio(text, $('selectVoice').value || item.ttsVoice) : null);
// Nhịp chậm là của ông đồ, người xem nói bình thường.
const prepareAsk = (item) => (audio.ttsEnabled && item.ttsAsk ? audio.fetchZeroTtsAudio(item.ttsAsk, item.ttsAskVoice, 1) : null);

/** Tạo sẵn giọng cho các lượt sắp tới, tới hết người xin chữ gần nhất. Server giữ lại nên lúc đọc không phải chờ. */
async function prepareNext() {
  for (const next of queue.all()) {
    await prepareVoice(next, next.ttsIntro);
    await prepareAsk(next);
    await prepareVoice(next, next.ttsReply);
    await prepareVoice(next, next.ttsText);
    if (next.type === 'calligraphy') return;
  }
}

async function perform(event) {
  const plan = planTurn(event, queue.freeWaiting);
  const quick = plan.mode === 'quick';
  // Trong lúc viết có câu mở của ông đồ (cảm ơn quà, đọc hộ bình luận, lời với cả phòng) và lời người xem tự nói;
  // nét cuối khô thì ông đồ nói lời tặng. Máy tạo giọng lần lượt, theo đúng thứ tự sẽ đọc.
  const introReady = prepareVoice(event, event.ttsIntro);
  const askReady = Promise.resolve(introReady).then(() => prepareAsk(event));
  const replyReady = askReady.then(() => prepareVoice(event, event.ttsReply));
  const giftReady = replyReady.then(() => prepareVoice(event, event.ttsText));
  giftReady.then(prepareNext);
  const begun = performance.now();
  const until = (mark) => wait(mark - (performance.now() - begun));

  const visitor = $('visitor');
  const personal = event.type === 'calligraphy';
  resetEasel(event);
  if (event.work) easel.classList.add('busy');
  if (event.type === 'announce') showBanner(event.title);
  if (event.tier === 4 && personal) showBanner(event.work.kind === 'code' ? `${event.user} xin chữ lập trình` : `${event.user} xin bức đại tự`);

  if (personal && !event.practice) {
    $('visitorName').textContent = event.user;
    showAvatar($('visitorAvatar'), event.user, event.avatar);
    $('visitorFigure').innerHTML = scholarSvg(event.user, true);
    $('wishBubble').textContent = [event.coins ? `Tặng ông đồ ${event.giftLabel}` : '', event.wish].filter(Boolean).join('\n');
    visitor.className = 'visitor';
    void visitor.offsetWidth;
    visitor.className = `visitor here${quick ? ' quick' : ''}`;
    audio.playDrum(0.5);
  }
  $('speechText').textContent = event.practice ? 'Vắng khách, lão luyện một chữ cho ấm tay.'
    : event.coins ? `Cảm ơn ${event.user} đã tặng ${event.giftLabel}. Để lão mài mực.`
    : event.ttsReply ? `${event.ttsReply} Để lão mài mực, tặng ${event.user} một chữ.`
    : personal ? `${event.user} xin chữ. Để lão mài mực.` : event.text;
  // Lời với cả phòng có cả lúc viết đại tự để chờ giọng, nên chờ lâu hơn: xướng ba cái tên thì câu khá dài.
  const sayOpening = async () => {
    if (event.ttsIntro) await speak(event, personal ? 'intro' : 'room', event.ttsIntro, introReady, personal ? 3000 : 6000, personal ? MAX_VOICE_WAIT_MS : 15000);
    if (event.ttsAsk) await speak(event, 'ask', event.ttsAsk, askReady, 3000);
    if (event.ttsReply) await speak(event, 'reply', event.ttsReply, replyReady, 1500);
  };
  const introduced = event.ttsIntro || event.ttsAsk || event.ttsReply ? sayOpening() : null;

  await until(plan.prepare);
  visitor.classList.add('bowing');
  $('master').classList.add('nod');
  if (event.work && !quick) audio.playInkGrind();
  if (event.tier === 4) courtBow();

  await until(plan.write);
  $('master').classList.remove('nod');
  if (event.work) {
    $('master').classList.add('writing');
    // Chữ quốc ngữ đã tự đọc được, không cần chú tên bên dưới.
    $('workName').textContent = { code: event.work.lang, latin: '' }[event.work.kind] ?? event.work.name;
    // Quà từ 20 xu: chữ lập trình có thêm một dòng ví dụ, thay cho bức hai hay bốn chữ.
    $('workExample').textContent = event.tier >= 3 ? event.work.example ?? '' : '';
    $('workUser').textContent = event.practice ? '' : `Tặng ${event.user}`;
    await writer.write(event.work, {
      duration: plan.give - plan.write - 300,
      onStroke: (ms) => audio.playBrushStroke(ms / 1000)
    });
    $('master').classList.remove('writing');
    if (personal && !event.practice) callRpc('ongdo.turnWritten', { id: event.id });
  }

  await until(plan.give);
  $('wishBubble').textContent = '';
  if (event.work) {
    easel.classList.add('named', 'sealed');
    if (!event.practice) easel.classList.add('keepsake');
    audio.playStamp();
    $('speechText').textContent = event.meaning ? `Chữ ${event.work.name} ${event.meaning}.${personal ? ' ' : '\n'}${event.blessing}` : event.blessing;
    if (event.points) particles.spawnFloatingText(`+${event.points} điểm bút`, 540, 1330, '#ffe3a1');
    if (event.tier >= 3) particles.spawnPetalRain();
  }
  await introduced;
  await speak(event, event.practice ? 'practice' : event.type === 'thanks' ? 'room' : 'gift', event.ttsText, giftReady, plan.hang - plan.give, introduced ? 12000 : undefined);

  await until(plan.hang);
  if (event.work) {
    easel.classList.add('hanging');
    audio.playDrum(0.4);
  }
  visitor.classList.add('leaving');
  await wait(plan.end - plan.hang);
  if (event.work && !event.practice) hangWork(event);
  visitor.className = 'visitor';
  resetEasel(null);
}

// Đố chữ. Server nhận câu đoán và giữ giờ; trang này viết chậm, hiện gợi ý rồi mở đáp án.
const QUIZ_WRITE_MS = 24000;
const QUIZ_LETTER_MS = 15000; // còn chừng này thì mở chữ cái đầu
let quiz = null; // câu đang đố: { id, name, until, end }

function renderQuiz() {
  $('quizPanel').hidden = !quiz;
  if (!quiz) return;
  const seconds = Math.max(0, Math.ceil((quiz.until - performance.now()) / 1000));
  if ($('quizTime').textContent !== String(seconds)) $('quizTime').textContent = String(seconds);
  const letters = [...quiz.name];
  const mask = letters.map((letter, at) => (at === 0 && seconds * 1000 <= QUIZ_LETTER_MS ? letter : '_')).join('\u2002');
  if ($('workName').textContent !== mask) $('workName').textContent = mask;
}
setInterval(renderQuiz, 250);

async function performQuiz(event) {
  const { result: opened } = await callRpc('ongdo.quiz.open', { id: event.id });
  if (!opened) return; // để lâu quá, server đã bỏ câu này
  const askReady = prepareVoice(event, event.ttsIntro);
  const answerReady = Promise.resolve(askReady).then(() => prepareVoice(event, event.ttsText));
  resetEasel(event);
  const ended = new Promise((end) => {
    quiz = { id: event.id, name: event.work.name, until: performance.now() + opened.leftMs, end };
  });
  $('workExample').textContent = '';
  $('workUser').textContent = event.riddle;
  renderQuiz();
  easel.classList.add('busy', 'quiz');
  showBanner('Đố chữ: đây là chữ gì?');
  $('speechText').textContent = `${event.riddle} Là chữ gì nào? Gõ đáp án vào bình luận.`;
  $('master').classList.add('writing');
  const asked = speak(event, 'quiz', event.ttsIntro, askReady, 0);
  writer.write(event.work, { duration: QUIZ_WRITE_MS, maxStroke: 1100, onStroke: (ms) => audio.playBrushStroke(ms / 1000) })
    .then(() => $('master').classList.remove('writing'));

  // Mất kết nối thì không ai báo hết giờ, nên tự khép lại.
  const winner = await Promise.race([ended, wait(opened.leftMs + 4000)]);
  quiz = null;
  renderQuiz();
  writer.finish();
  const praiseReady = winner && answerReady.then(() => prepareVoice(event, winner.ttsPraise));
  $('workName').textContent = event.work.name;
  $('workUser').textContent = winner ? `${winner.user} đoán đúng đầu tiên` : 'Lần này chưa ai đoán trúng';
  easel.classList.add('named', 'sealed');
  audio.playStamp();
  $('speechText').textContent = `${event.ttsText}${winner ? ` ${winner.ttsPraise}` : ' Lần này chưa ai đoán trúng, lát nữa lão đố chữ khác.'}`;
  if (winner) {
    easel.classList.add('keepsake');
    showBanner(`${winner.user} đoán đúng rồi!`, 3500);
    particles.spawnFloatingText(`+${winner.points} điểm bút`, 540, 1330, '#ffe3a1');
    particles.spawnPetalRain();
    audio.playDrum(0.8);
  }
  const shown = wait(winner ? 7000 : 5000);
  await asked;
  await speak(event, 'quizAnswer', event.ttsText, answerReady, 2500);
  if (winner) await speak({ ...event, user: winner.user }, 'quizPraise', winner.ttsPraise, praiseReady, 2500);
  await shown;
  easel.classList.add('hanging');
  await wait(1000);
  if (winner) hangWork({ work: event.work, user: winner.user, tier: 0 });
  resetEasel(null);
}

/** Đoán sai, hoặc đúng mà chậm. Chữ gõ trơn lúc này không tính là lời xin, nên chỉ luôn cách xin. */
function answerGuess({ user, avatar, result, word }) {
  const text = result === 'late' ? 'Đúng rồi, mà chậm hơn một chút. Lát nữa lão đố tiếp.'
    : `Chưa phải chữ này. Muốn xin chữ đó thì gõ: xin chữ ${word}`;
  showCard('quiz', { user, avatar, text, ms: 5000 });
}

async function runQueue() {
  if (performing) return;
  performing = true;
  clearTimeout(idleTimer);
  for (let event = queue.next(); event; event = queue.next()) {
    renderQueue();
    current = event;
    unsaid = linesOf(event);
    reportWaiting();
    renderFollowGoal();
    if (event.type === 'calligraphy' && !event.practice) callRpc('ongdo.turnStarted', { id: event.id });
    try {
      await (event.type === 'quiz' ? performQuiz(event) : perform(event));
    } catch (err) {
      console.error('[Sân chữ] Lỗi khi diễn một lượt:', err);
      $('visitor').className = 'visitor';
      $('master').className = 'master';
      quiz = null;
      resetEasel(null);
    }
    if (event === roomGiftTurn?.event) roomGiftTurn = null;
    if (event === followTurn) {
      followTurn = null;
      renderFollowGoal();
    }
    if (queue.length) greetAloud();
  }
  performing = false;
  current = null;
  unsaid = [];
  reportWaiting();
  $('speechText').textContent = inviteNow();
  greetAloud();
  scheduleIdlePractice();
}

function enqueue(event) {
  const added = queue.add(event);
  if (!added && event.type === 'calligraphy') {
    // Một thẻ dùng chung: lúc đông mà mỗi người một thẻ thì che hết màn hình.
    showCard('heard.full', { user: event.user, avatar: event.avatar, text: `Đang có ${queue.freeWaiting} người chờ rồi. Con đợi một lát rồi gõ lại nhé.`, ms: 7000 });
    callRpc('ongdo.queueFull', { id: event.id });
    return;
  }
  // Tới lượt ngay thì khỏi báo. Người tặng quà đã có thẻ quà.
  if (added && performing && event.type === 'calligraphy' && !event.coins) showHeard(event, event.returning ? 'Lão cảm ơn con đã quay lại, tặng' : event.ttsReply ? 'Lão cảm ơn con, tặng' : 'Lão nghe rồi,');
  renderQueue();
  runQueue();
}

const ROOM_VOICE_WAIT_MS = 25000;
/**
 * Lời với cả phòng và lời cảm ơn tim chen trước người đang chờ, nên đợi có giọng rồi mới vào hàng:
 * trong lúc đó người khác vẫn được viết, còn câu nói ra thì không bị im.
 */
async function enqueueRoom(event) {
  if (event.type === 'announce' && !performing) showBanner(event.title);
  await Promise.race([prepareVoice(event, event.ttsIntro || event.ttsText), wait(ROOM_VOICE_WAIT_MS)]);
  enqueue(event);
}

/** Người xem đổi chữ khi chưa tới lượt. Lỡ đã viết rồi thì thôi. */
function changeWork(event) {
  if (!queue.change(event.replaces, event)) {
    // Màn hình vừa tải lại nên không còn lượt này: người trực đã cho thì vẫn viết.
    if (event.byHand && current?.id !== event.replaces) enqueue({ ...event, id: event.replaces, type: 'calligraphy' });
    return;
  }
  showHeard({ ...event, id: event.replaces }, 'Lão đổi rồi,');
  renderQueue();
}

/** Người trực can thiệp từ trang quản trị. */
function handleControl({ action, id, event }) {
  if (action === 'hush') {
    if (current?.id === id) current.muted = true;
    audio.hushTts(id);
  } else if (action === 'skip') {
    queue.remove(id);
    renderQueue();
  } else if (action === 'promote' && current?.id !== id) {
    queue.promote(id, event);
    renderQueue();
    runQueue();
  }
}

/** Câu người trực cho đọc: lời đáp một bình luận, đọc lại một câu cũ, hoặc câu gõ ở trang quản trị. */
function playManual({ id, url, text, voice, user, avatar, said }) {
  const line = { id, kind: 'manual', user: user || '', text, voice };
  if (user) showCard(`reply.${id}`, { user, avatar, text: said ? `“${said}”` : `Lão đáp: ${text}`, ms: 9000 });
  const started = () => {
    manualWaiting.delete(id);
    reportWaiting();
  };
  manualWaiting.set(id, line);
  reportWaiting();
  audio.enqueueTts(url, {
    id,
    onStart: () => {
      started();
      callRpc('ongdo.speaking', line);
    },
    onEnd: (result) => {
      started();
      callRpc('ongdo.spoken', { ...line, result });
    }
  });
}

// Trợ lý chào người mới vào. Thẻ hiện ngay, còn giọng thì đợi khe giữa hai lượt để không đè lời ông đồ.
const greetingSlot = new GreetingSlot();
let greeterTimer = 0;

function showWelcome({ text }) {
  $('greeterHello').textContent = text;
  const seconds = roomGiftSeconds();
  $('greeterHint').textContent = !performing && !queue.length ? 'Gõ tên mình là tới lượt ngay.'
    : seconds >= 10 && seconds <= 90 ? `Gõ tên mình xin chữ, hoặc đợi ${seconds} giây nhận chữ cả phòng.` : 'Gõ tên mình, ông đồ viết tặng.';
  $('greeter').classList.add('greeting');
  clearTimeout(greeterTimer);
  greeterTimer = setTimeout(() => $('greeter').classList.remove('greeting'), 6500);
}

/** Không đợi đọc xong: lượt kế tiếp vẫn bắt đầu viết, lời của lượt đó xếp ngay sau câu chào. */
function greetAloud() {
  const line = audio.ttsEnabled && greetingSlot.take({ busy: performing });
  if (!line) return;
  const spoken = { id: line.id, kind: line.regular ? 'regular' : 'greet', user: '', text: line.text, voice: line.voice };
  audio.enqueueTts(line.url, {
    id: line.id,
    onStart: () => callRpc('ongdo.speaking', spoken),
    onEnd: (result) => callRpc('ongdo.spoken', { ...spoken, result })
  });
}

// Vắng khách thì ông đồ tự luyện một chữ và giảng nghĩa. Không gắn tên người xem nào.
let library = [];
fetch('/api/works').then((res) => res.json()).then(({ works }) => {
  library = works.filter((work) => work.size === 1);
}).catch(() => {});

function scheduleIdlePractice() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!library.length || performing || tetLeftMs() < 60000) return scheduleIdlePractice();
    const work = library[Math.floor(Math.random() * library.length)];
    const blessing = work.blessings[Math.floor(Math.random() * work.blessings.length)];
    const text = `Lão luyện chữ ${work.name}. ${blessing}`;
    enqueue({
      id: `luyen_${Date.now()}`, type: 'calligraphy', practice: true, user: 'Ông đồ', tier: 0, work, blessing,
      ttsText: text, ttsVoice: $('selectVoice').value || 'huuduc'
    });
  }, IDLE_PRACTICE_MS);
}

// Thẻ báo hiện ngay khi có quà, tim hay lượt theo dõi, không đợi tới lượt viết chữ.
const MAX_CARDS = 3;
const isHeard = (key) => key.startsWith('heard.');
const cards = new Map(); // khóa -> { node, timer }

/** Trang đang bị che (người trực đứng ở trang quản trị) thì giữ thẻ tới khi trang hiện lại. */
function keepCard(key, ms) {
  const card = cards.get(key);
  clearTimeout(card.timer);
  card.timer = setTimeout(() => {
    if (document.hidden) return keepCard(key, 3000);
    cards.delete(key);
    card.node.classList.add('gone');
    setTimeout(() => card.node.remove(), 400);
  }, ms);
}

function showCard(key, { user, avatar, icon, text, note = '', tier = 0, ms = 5000 }) {
  let card = cards.get(key);
  if (!card) {
    card = { node: el('div'), timer: 0 };
    cards.set(key, card);
    $('cards').append(card.node);
    // Chật chỗ thì bỏ thẻ cũ nhất, thẻ "lão nghe rồi" nhường thẻ quà.
    const crowd = [...cards].slice(0, -1).sort(([a], [b]) => isHeard(b) - isHeard(a));
    for (const [old, { node, timer }] of crowd.slice(0, Math.max(0, cards.size - MAX_CARDS))) {
      clearTimeout(timer);
      node.remove();
      cards.delete(old);
    }
  }
  card.node.className = 'card-in';
  card.node.dataset.tier = tier;
  const face = el('span', 'card-face', icon || '');
  if (!icon) showAvatar(face, user, avatar);
  const words = el('div', 'card-words');
  words.append(el('b', '', user), el('span', '', text));
  card.node.replaceChildren(face, words, ...(note ? [el('span', 'card-note', note)] : []));
  keepCard(key, ms);
}

/** Báo người xem biết ông đồ đã nghe, sẽ viết chữ gì và còn mấy người trước họ. */
function showHeard({ id, user, avatar, work }, opening) {
  const ahead = queue.ahead(id);
  if (ahead < 0) return;
  const before = ahead + (current && current.type === 'calligraphy' && !current.practice ? 1 : 0);
  showCard(`heard.${id}`, {
    user, avatar, text: `${opening} chữ ${work.name}. ${before ? `Còn ${before} người nữa tới lượt.` : 'Sắp tới lượt rồi.'}`, ms: 6000
  });
}

/** Người đã có lượt lại xin tiếp: nhắc họ đang ở đâu, thay vì im lặng. */
function answerRepeat({ id, user, avatar, work, greets, started, minutesLeft }) {
  if (queue.ahead(id) >= 0) return showHeard({ id, user, avatar, work: { name: work } }, greets ? 'Lão cảm ơn con, sẽ viết' : 'Lão nhớ rồi,');
  if (!started) return;
  const text = greets ? `Lão cảm ơn con. ${current?.id === id ? 'Lão đang viết' : 'Lão đã tặng con'} chữ ${work} rồi đó.` : current?.id === id ? `Lão đang viết chữ ${work} tặng đây.` : `Lão đã tặng chữ ${work}. Xin chữ khác sau ${minutesLeft} phút nữa nhé.`;
  showCard(`heard.${id}`, { user, avatar, text, ms: 6000 });
}

// Tim của cả phòng dồn vào một thẻ, số tăng dần chừng nào còn người thả.
let likes = { names: new Set(), total: 0 };
function showLikes({ user, count }) {
  if (!cards.has('likes')) likes = { names: new Set(), total: 0 };
  likes.names.add(user);
  likes.total += count;
  const others = likes.names.size - 1;
  showCard('likes', {
    user: others ? `${user} và ${others} người nữa` : user, icon: '❤️', text: 'thả tim mài mực cho ông đồ', note: `+${likes.total}`
  });
  particles.spawnHearts(Math.min(24, 4 + Math.round(count / 3)));
  playLevel(soundCounter.like(user, count));
}

drawStaticGlyph($('jarGlyph'), han['祿'], 145, 179, 110, '#ffe08a');
// Đang viết dở thì bút vẫn viết tiếp trên giấy trong lúc ông đồ nhảy, để người đang xin chữ không phải chờ.
const dancer = new ElderDancer($('master'));
let jarDance; // điệu chọn ở trang quản trị
const giftDances = []; // mốc quà -> điệu chọn ở trang quản trị
let giftSounds; // bộ tiếng chọn ở trang quản trị
const soundCounter = new GiftSoundCounter();
const playLevel = (level) => level >= 0 && audio.playCue(levelSound(pickSet(giftSounds), level), { level });
const luckJar = new LuckJar({
  node: $('luckJar'), giver: $('jarGiver'), particles, audio,
  onShake: () => {
    danceTurns.stop();
    const dance = pickDance(jarDance, dancer.last);
    const url = dance ? danceSound(dance) : levelSound(pickSet(giftSounds), JAR_LEVEL);
    return { dance, playing: audio.playCue(url, { level: JAR_LEVEL, music: 0 }) };
  },
  onBurst: ({ dance }, giver) => {
    courtBow();
    dancer.dance(dance || NO_DANCE, [giver]);
  },
  onDone: () => danceTurns.next()
});
const danceTurns = new DanceTurns({
  busy: () => luckJar.running,
  start: (level, givers) => {
    const dance = pickDance(giftDances[level], dancer.last);
    dancer.dance(dance || NO_DANCE, givers);
    // Không có hũ rung trước, nên vào thẳng đoạn nhạc nhảy.
    if (dance && !audio.playCue(danceSound(dance), { level, music: 0, from: BURST_AT })) audio.playDrum(0.7);
  }
});

function showGift({ key, user, avatar, gift, coins, tier }) {
  showCard(`gift.${key}`, { user, avatar, text: `tặng ông đồ ${gift}`, note: `${coins} xu`, tier, ms: 4000 + tier * 1500 });
  const level = soundCounter.gift(key, coins);
  if (tier >= 4) return luckJar.add(key, { user, avatar });
  if (level > 0 && giftDances[level] !== NO_DANCE) {
    if (!danceTurns.add(level, [{ user, avatar }])) audio.playDrum(0.6 + tier * 0.1); // ông đồ đang nhảy, quà này đợi lượt sau
  } else if (level > 0 && !playLevel(level)) audio.playDrum(0.6 + tier * 0.1); // file tiếng chưa tải xong
  if (tier === 3) particles.spawnPetalRain();
}

function handleEvent(event) {
  switch (event?.type) {
    case 'calligraphy':
      enqueue(event);
      break;
    case 'announce':
    case 'thanks':
      if (event.kind === 'newYear') celebrateNewYear();
      if (event.kind === 'gift') {
        roomGiftTurn = { event, hope: event.hope };
        renderRoomClock();
      }
      if (event.kind === 'follow') {
        followTurn = event;
        renderFollowGoal();
      }
      enqueueRoom(event);
      break;
    case 'changeWork':
      changeWork(event);
      break;
    case 'grindInk':
      audio.playInkGrind(0.35);
      showLikes(event);
      if (event.full) {
        courtBow();
        showBanner('Nghiên đã đầy mực');
      }
      break;
    case 'beatDrum':
      audio.playDrum(1);
      setTimeout(() => audio.playDrum(0.8), 260);
      showCard(`drum.${event.user}`, { user: event.user, text: followCardText(event), icon: '🥁' });
      break;
  }
}

// ---------------------------------------------------------------------------
// 4. KẾT NỐI SERVER
// ---------------------------------------------------------------------------
let ws = null;
let rpcId = 0;
const replies = new Map();
let restored = false;

function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => {
    reported = ''; // server có thể vừa khởi động lại
    reportWaiting();
  };
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id !== undefined) {
      replies.get(message.id)?.(message);
      replies.delete(message.id);
      return;
    }
    const { method, params } = message;
    if (method === 'ongdo.state') {
      if (!restored || !params.recentWorks.length) {
        hung.splice(0, hung.length, ...params.recentWorks);
        renderHanging();
        restored = true;
      }
      updateState(params);
    } else if (method === 'ongdo.event') {
      updateState(params.state);
      handleEvent(params.event);
    } else if (method === 'ongdo.giftReceived') {
      showGift(params);
    } else if (method === 'ongdo.heard') {
      answerRepeat(params);
    } else if (method === 'ongdo.cheer') {
      showCard(`heard.${params.id}`, { ...params, ms: 9000 });
    } else if (method === 'ongdo.welcome') {
      showWelcome(params);
    } else if (method === 'ongdo.regular') {
      // Một thẻ dùng chung, để nhiều khách quen vào một lúc không che màn hình.
      showCard('heard.regular', { ...params, note: 'Khách quen', ms: 8000 });
    } else if (method === 'ongdo.greeting') {
      greetingSlot.hold(params);
      if (!performing) greetAloud();
    } else if (method === 'ongdo.quiz') {
      enqueueRoom(params);
    } else if (method === 'ongdo.quizHurry') {
      if (quiz?.id === params.id) quiz.until = performance.now() + params.leftMs;
    } else if (method === 'ongdo.quizEnd') {
      if (quiz?.id === params.id) quiz.end(params.winner);
    } else if (method === 'ongdo.quizGuess') {
      answerGuess(params);
    } else if (method === 'ongdo.askBack') {
      showCard(`heard.${params.user}`, { ...params, text: 'Con muốn xin chữ gì? Gõ tên con cũng được.', ms: 7000 });
    } else if (method === 'ongdo.viewerCount') {
      const label = $('liveStatusText');
      label.textContent = label.textContent.replace(/· .*$/, `· ${params.viewerCount.toLocaleString('vi-VN')} người xem`);
    } else if (method === 'ongdo.attention') {
      const note = el('div', 'attention');
      note.append(el('b', '', `${params.user}${params.uniqueId ? ` (@${params.uniqueId})` : ''}`), el('span', '', params.comment));
      $('attentionList').prepend(note);
      while ($('attentionList').childElementCount > 5) $('attentionList').lastChild.remove();
      $('attention').hidden = false;
    } else if (method === 'tts.status') {
      $('ttsStatus').textContent = params.ready ? '' : `Giọng đọc: ${params.status}.`;
      renderVoices(params, { ttsVoice: params.voice });
    } else if (method === 'tts.play' && params.url) {
      playManual(params);
    } else if (method === 'ongdo.control') {
      handleControl(params);
    }
  };
  ws.onclose = () => {
    for (const reply of replies.values()) reply({ error: { message: 'Mất kết nối tới server' } });
    replies.clear();
    setTimeout(connect, 2000);
  };
}

function callRpc(method, params = {}) {
  if (ws?.readyState !== WebSocket.OPEN) return Promise.resolve({ error: { message: 'Chưa kết nối được server' } });
  const id = ++rpcId;
  return new Promise((resolve) => {
    replies.set(id, resolve);
    ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
  });
}

// ---------------------------------------------------------------------------
// 5. BẢNG ĐIỀU KHIỂN
// ---------------------------------------------------------------------------
function unlockAudio() {
  audio.ensureContext();
  audio.loadCues([...DANCES.map(({ id }) => danceSound(id)), ...SOUND_SETS.flatMap(({ id }) => LEVELS.map((_, level) => levelSound(id, level)))]);
  $('btnUnlockAudio').textContent = 'Âm thanh đã bật';
  $('btnUnlockAudio').classList.remove('primary');
}
window.addEventListener('pointerdown', unlockAudio, { once: true });
if (document.body.classList.contains('obs-mode')) unlockAudio(); // OBS không có thao tác bấm chuột

function setSlider(kind, volume) {
  const percent = Math.round(volume * 100);
  if (document.activeElement !== $(`slider${kind}Vol`)) $(`slider${kind}Vol`).value = percent;
  $(`val${kind}Vol`).textContent = `${percent}%`;
  audio[`set${kind}Volume`](volume);
}
setSlider('Music', audio.bgBaseVolume);
setSlider('Tts', audio.ttsVolume);
setSlider('Sfx', audio.sfxVolume);
for (const kind of ['Music', 'Tts', 'Sfx']) {
  const slider = $(`slider${kind}Vol`);
  slider.addEventListener('input', () => setSlider(kind, slider.value / 100));
  if (kind !== 'Sfx') {
    slider.addEventListener('change', () => callRpc('ongdo.updateSettings', { [`${kind.toLowerCase()}Volume`]: slider.value / 100 }));
  }
}

function toggle(id, read, write) {
  const button = $(id);
  button.setAttribute('aria-pressed', String(read()));
  button.addEventListener('click', () => {
    write(!read());
    button.setAttribute('aria-pressed', String(read()));
  });
}
toggle('btnToggleTts', () => audio.ttsEnabled, (on) => { audio.ttsEnabled = on; });
toggle('btnToggleSfx', () => audio.sfxEnabled, (on) => audio.setSfxEnabled(on));
toggle('btnToggleMusic', () => audio.bgMusicEnabled, (on) => {
  audio.bgMusicEnabled = on;
  if (on) audio.startMusic();
  else audio.stopMusic();
});
$('selectVoice').addEventListener('change', (event) => callRpc('ongdo.updateSettings', { ttsVoice: event.target.value }));

$('btnConnectTikTok').addEventListener('click', async () => {
  const username = $('inputTikTokUser').value.trim();
  if (!username) return $('inputTikTokUser').focus();
  const reply = await callRpc('live.connect', { username });
  if (reply.error) $('connectHint').textContent = `Chưa nối được: ${reply.error.message}`;
});

const tester = () => {
  const user = $('inputName').value.trim() || 'Minh';
  return { user, uniqueId: `thu.${user}` };
};
$('btnAsk').addEventListener('click', async () => {
  // Mỗi lần thử là một người khác, để không vướng giới hạn một lượt trong 10 phút.
  const reply = await callRpc('ongdo.comment', {
    user: tester().user, uniqueId: `thu.${Date.now()}`, comment: $('inputComment').value
  });
  $('askHint').textContent = reply.error?.message ||
    reply.result?.refused || (reply.result ? `Ông đồ chọn chữ ${reply.result.event.work.name}.` : 'Câu này không phải lời xin chữ nên không chiếm lượt.');
});
$('btnClearAttention').addEventListener('click', () => {
  $('attentionList').replaceChildren();
  $('attention').hidden = true;
});
$('btnLike').addEventListener('click', () => callRpc('ongdo.grindInk', { ...tester(), count: 50 }));
$('btnJoin').addEventListener('click', () => callRpc('ongdo.join', { ...tester(), uniqueId: `thu.${Date.now()}` }));
$('btnFollow').addEventListener('click', () => callRpc('ongdo.beatDrum', tester()));
$('btnShare').addEventListener('click', () => callRpc('ongdo.beatDrum', { ...tester(), kind: 'share' }));
for (const button of document.querySelectorAll('[data-coins]')) {
  button.addEventListener('click', () => callRpc('ongdo.gift', {
    ...tester(), comment: $('inputComment').value, coins: Number(button.dataset.coins), giftName: 'Quà thử'
  }));
}
for (const button of document.querySelectorAll('[data-announce]')) {
  button.addEventListener('click', () => callRpc('ongdo.announce', { kind: button.dataset.announce }));
}
$('btnToggleAutoSim').addEventListener('click', (event) => {
  callRpc('live.setAutoSim', { enabled: event.currentTarget.getAttribute('aria-pressed') !== 'true' });
});

// ---------------------------------------------------------------------------
drawStaticGlyph(
  (() => {
    $('seal').innerHTML = '<rect x="4" y="4" width="92" height="92" rx="10" fill="#ffe3a1"/><rect x="12" y="12" width="76" height="76" rx="5" fill="none" stroke="#8f1710" stroke-width="4"/>';
    return $('seal');
  })(), han['吉'], 16, 16, 68, '#8f1710'
);
renderQueue();
scheduleIdlePractice();
connect();
