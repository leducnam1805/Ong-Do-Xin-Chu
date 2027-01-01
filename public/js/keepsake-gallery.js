/** Trang quản trị, mục Ảnh bức chữ: tìm bức đã tặng, tải hoặc chép ảnh. */
import { drawKeepsake, fileNameOf } from './keepsake.js';

const $ = (id) => document.getElementById(id);
const HASH = '#anh-buc-chu';
const NEWEST = '-1'; // mấy bức mới nhất trên dây treo, có cả lời thử
let next = 0;
let turn = 0; // đổi bộ lọc giữa chừng thì bỏ kết quả cũ
let shown = [];

const named = () => $('keepsakeNamed').checked;
const say = (text) => { $('keepsakeNote').textContent = text; };
const make = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

async function pngOf(item) {
  const canvas = await drawKeepsake(item, { named: named() });
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('trình duyệt không tạo được ảnh');
  return blob;
}

async function download(item) {
  const url = URL.createObjectURL(await pngOf(item));
  make('a', { href: url, download: fileNameOf(item, named()) }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Chạy một việc, lỗi thì nói rõ ra thay vì im lặng. */
const attempt = (work) => async () => {
  try {
    await work();
  } catch (err) {
    say(`Chưa làm được: ${err.message}`);
  }
};

async function copy(item) {
  if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error('trình duyệt này không cho chép ảnh, hãy bấm Tải ảnh');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(item) })]);
  say(`Đã chép ảnh chữ ${item.work.name}. Dán vào tin nhắn bằng Ctrl+V.`);
}

async function cardOf(item) {
  const canvas = await drawKeepsake(item, { scale: 0.3, named: named() });
  const label = `chữ ${item.work.name} tặng ${item.user}`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Ảnh ${label}`);
  const action = (text, className, work) => {
    const node = make('button', { className, textContent: text, onclick: attempt(work) });
    node.setAttribute('aria-label', `${text} ${label}`);
    return node;
  };
  const time = new Date(item.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return make('figure', {},
    canvas,
    make('figcaption', {}, make('b', { textContent: item.user }), make('small', { textContent: `${item.work.name} · ${time}${item.rebuilt ? ' · dựng lại từ tên chữ' : ''}` })),
    make('div', { className: 'buttons' },
      action('Tải ảnh', 'small gold', async () => { await download(item); say(`Đã tải ảnh chữ ${item.work.name}.`); }),
      action('Chép ảnh', 'small', () => copy(item))));
}

async function show(restart) {
  const mine = ++turn;
  if (restart) next = 0;
  $('moreKeepsakes').hidden = true;
  say('Đang tải...');
  try {
    const params = new URLSearchParams({ session: $('keepsakeSession').value, q: $('keepsakeQuery').value, before: next });
    const res = await fetch(`/api/keepsakes?${params}`);
    const page = await res.json().catch(() => null);
    if (!page) throw new Error('server đang chạy bản cũ, hãy khởi động lại server');
    if (!res.ok) throw new Error(page.error);
    const cards = await Promise.all(page.rows.map(cardOf));
    if (mine !== turn) return;
    if (restart) {
      shown = [];
      $('keepsakes').replaceChildren();
    }
    shown.push(...page.rows);
    $('keepsakes').append(...cards);
    next = page.next;
    $('moreKeepsakes').hidden = !next;
    $('allKeepsakes').disabled = !shown.length;
    say(shown.length ? `Đang hiện ${shown.length} bức${next ? ' mới nhất' : ''}.` : 'Chưa có bức nào khớp.');
  } catch (err) {
    if (mine === turn) say(`Chưa tải được: ${err.message}`);
  }
}

async function open() {
  if (location.hash !== HASH) return;
  try {
    const [{ sessions }, { settings }] = await Promise.all(['/api/comment-sessions', '/api/state'].map((url) => fetch(url).then((res) => res.json())));
    const select = $('keepsakeSession');
    const chosen = select.value;
    select.replaceChildren(new Option('Mọi buổi live', '0'), new Option('Mấy bức mới nhất, cả lời thử', NEWEST), ...sessions.map((item) => (
      new Option(`${new Date(item.startedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })} · @${item.username}`, item.id))));
    select.value = [...select.options].some((option) => option.value === chosen) ? chosen : '0';
    $('keepHint').checked = settings.keepHint;
  } catch (err) {
    return say(`Chưa tải được: ${err.message}`);
  }
  await show(true);
}

let typing = 0;
$('keepsakeQuery').oninput = () => { clearTimeout(typing); typing = setTimeout(() => show(true), 300); };
$('keepsakeSession').onchange = $('keepsakeNamed').onchange = $('refreshKeepsakes').onclick = () => show(true);
$('moreKeepsakes').onclick = () => show(false);
$('allKeepsakes').onclick = attempt(async () => {
  const items = [...shown];
  $('allKeepsakes').disabled = true;
  try {
    for (const [at, item] of items.entries()) {
      say(`Đang tải ảnh ${at + 1}/${items.length}. Trình duyệt hỏi cho tải nhiều file thì bấm Cho phép.`);
      await download(item);
      await new Promise((done) => setTimeout(done, 250)); // tải dồn quá thì trình duyệt bỏ bớt file
    }
    say(`Đã tải ${items.length} ảnh vào thư mục Tải xuống.`);
  } finally {
    $('allKeepsakes').disabled = false;
  }
});
$('keepHint').onchange = attempt(async () => {
  const res = await fetch('/rpc', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'ongdo.updateSettings', params: { keepHint: $('keepHint').checked } })
  });
  const { error } = await res.json();
  if (error) throw new Error(error.message);
  say($('keepHint').checked ? 'Live sẽ nhắc khách chụp màn hình.' : 'Live thôi nhắc khách chụp màn hình.');
});
window.addEventListener('hashchange', open);
open();
