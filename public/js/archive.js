/** Trang quản trị: mọi bình luận đã lưu, thống kê, câu ghim và bảng chính sách. */
// Bình luận là lời người lạ gõ, nên chỉ đưa vào trang bằng textContent.
const $ = (id) => document.getElementById(id);
const TIME = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
const timeOf = (at, extra) => new Date(at).toLocaleString('vi-VN', { ...TIME, ...extra });
function cell(text, { className = '', small = '' } = {}) {
  const node = document.createElement('td');
  node.className = className;
  node.textContent = text || '';
  if (small) node.append(Object.assign(document.createElement('small'), { textContent: small }));
  return node;
}
const rowOf = (cells) => { const row = document.createElement('tr'); row.append(...cells); return row; };
async function load(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function rpc(method, params) {
  const res = await fetch('/rpc', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params })
  });
  const { result, error } = await res.json();
  if (error) throw new Error(error.message);
  return result;
}
function button(text, label, onclick) {
  const node = Object.assign(document.createElement('button'), { className: 'small', textContent: text, onclick });
  node.setAttribute('aria-label', label);
  return node;
}
function actions(...buttons) {
  const node = cell('', { className: 'act' });
  node.append(...buttons);
  return node;
}

/** Hộp sửa dùng chung. fields: { name, label, type?, value?, options?, max? }[]; save nhận giá trị, ném lỗi thì hộp vẫn mở. */
let saveEditor = null;
function openEditor({ title, hint = '', fields, save, ready = () => {} }) {
  $('editorTitle').textContent = title;
  $('editorHint').textContent = hint;
  $('editorHint').hidden = !hint;
  $('editorNote').textContent = '';
  const inputs = {};
  $('editorFields').replaceChildren(...fields.map(({ name, label, type = 'text', value = '', options, max = 500 }) => {
    const wrap = document.createElement('label');
    const input = inputs[name] = document.createElement(options ? 'select' : type === 'long' ? 'textarea' : 'input');
    if (options) input.append(...options.map(([key, text]) => new Option(text, key)));
    if (type === 'check') {
      wrap.className = 'check';
      input.type = 'checkbox';
      input.checked = value;
      wrap.append(input, label);
    } else {
      input.value = value ?? '';
      if (!options) input.maxLength = max;
      wrap.append(label, input);
    }
    return wrap;
  }));
  saveEditor = () => save(Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, input.type === 'checkbox' ? input.checked : input.value])));
  ready(inputs);
  $('editor').showModal();
}
$('editorCancel').onclick = () => $('editor').close();
$('editorForm').onsubmit = async (event) => {
  event.preventDefault();
  $('editorSave').disabled = true;
  try {
    await saveEditor();
    $('editor').close();
  } catch (err) {
    $('editorNote').textContent = `Chưa lưu được: ${err.message}`;
  } finally {
    $('editorSave').disabled = false;
  }
};

// --- Bình luận ---
let sessions = new Map();
let intents = {};

/**
 * Bảng dài tải dần từng khúc. Trả về hàm tải: restart là tải lại từ đầu;
 * saved: vừa lưu xong một dòng thì tải lại đủ số dòng đang xem, để không bị đưa về đầu danh sách.
 */
function pagedTable({ rows, note, more, noun, url, draw }) {
  let next = null;
  let turn = 0; // đổi bộ lọc giữa chừng thì bỏ kết quả cũ
  return async (restart, saved = '') => {
    const wanted = saved ? Math.max(100, $(rows).childElementCount) : 100;
    const mine = restart ? ++turn : turn;
    if (restart) next = 0;
    $(more).disabled = true;
    $(note).textContent = 'Đang tìm...';
    const found = [];
    try {
      // Mỗi lần server chỉ dò một khúc; hỏi tiếp tới khi đủ một trang hoặc hết.
      do {
        const page = await load(url(next));
        if (mine !== turn) return;
        found.push(...page.rows);
        next = page.next;
      } while (next && found.length < wanted);
    } catch (err) {
      if (mine !== turn) return;
      $(note).textContent = `Chưa tải được: ${err.message}`;
      $(more).hidden = false;
      $(more).disabled = false;
      return;
    }
    if (restart) $(rows).replaceChildren();
    $(rows).append(...found.map(draw));
    const shown = $(rows).childElementCount;
    $(note).textContent = [saved, !shown ? `Không có ${noun} nào khớp.` : next ? `Đang hiện ${shown} ${noun} mới nhất.` : `Đủ ${shown} ${noun}.`].filter(Boolean).join(' ');
    $(more).hidden = !next;
    $(more).disabled = false;
  };
}

const EXCLUDED_PAGE = '#binh-luan/loai-tru';
const fetchComments = pagedTable({
  rows: 'commentRows', note: 'commentNote', more: 'more', noun: 'bình luận', draw: commentRow,
  // Mục Đã loại trừ dùng chung bảng này, chỉ lọc theo lý do.
  url: (before) => `/api/comments?${new URLSearchParams({
    session: $('session').value, q: $('query').value, before,
    ...(location.hash === EXCLUDED_PAGE ? { outcome: $('reason').value } : { outcome: $('outcome').value, status: $('status').value, review: $('review').value })
  })}`
});

const withWork = (intent, work) => `${intents[intent] ?? ''}${intent === 'word' && work ? `: ${work}` : ''}`;

function commentRow(item) {
  const verdict = item.right === null ? '' : item.right ? 'Live hiểu đúng' : 'Live hiểu sai';
  const about = item.comment.slice(0, 60);
  const onExcluded = location.hash === EXCLUDED_PAGE;
  const speak = item.speak ? [button('Thôi đọc', `Thôi dặn đọc "${about}"`, () => forgetSpeak(item))]
    : item.plan ? [Object.assign(button(speakLabel(item.plan), `Đúng, cho ông đồ đọc "${about}"`, () => approveSpeak(item)), { className: 'small gold' })] : [];
  const buttons = item.deleted ? [button('Khôi phục', `Khôi phục "${about}"`, () => change('restore', item, 'Đã khôi phục.'))] : [
    ...speak,
    ...(item.intent || onExcluded ? [] : [button('Hiểu đúng', `Live hiểu đúng "${about}"`, () => confirmRight(item))]),
    button('Sửa', `Sửa "${about}"`, () => editComment(item)),
    button('Xóa', `Xóa "${about}"`, () => change('remove', item, 'Đã xóa. Muốn lấy lại thì vào mục Đã loại trừ rồi bấm Khôi phục.'))
  ];
  return rowOf([
    cell(timeOf(item.at, { second: '2-digit' }), { className: 'time', small: item.session ? sessions.get(item.session) : 'câu tự thêm' }),
    cell(item.user || 'Không tên', { small: item.uniqueId && `@${item.uniqueId}` }),
    cell(item.fixed || item.comment, { className: 'main', small: item.fixed && `Câu gốc: ${item.comment}` }),
    cell(item.result, { small: [item.work && `Đã cho chữ ${item.work}`, item.reason].filter(Boolean).join('. ') }),
    cell(withWork(item.liveIntent, item.liveWork), { small: item.violation }),
    cell(item.intent ? withWork(item.intent, item.want) : 'Chưa duyệt', {
      className: item.right === null ? '' : item.right ? 'good' : 'bad', small: [item.speak && 'Đã dặn ông đồ đọc', verdict, item.note].filter(Boolean).join('. ')
    }),
    actions(...buttons)
  ]);
}

/** Câu chỉ đọc lên thì nói "đọc lên"; câu thành lượt viết chữ thì nói rõ chữ gì. */
const speakLabel = ({ intent, want }) => (intent === 'word' && want ? `Đúng, viết chữ ${want}` : 'Đúng, đọc lên');
function speakDone({ now, reason, intent, want }) {
  const what = intent === 'chat' ? 'đọc câu này lên' : intent === 'word' && want ? `đọc và viết chữ ${want}` : 'đọc và cho một chữ';
  return `${now ? `Ông đồ sẽ ${what} ngay khi tới lượt.` : `Chưa đọc ngay được vì ${reason}.`} Lần sau gặp câu này thì ông đồ tự ${what}.`;
}
async function approveSpeak(item) {
  try {
    await fetchComments(true, speakDone(await rpc('ongdo.review.approve', { key: item.key })));
  } catch (err) {
    $('commentNote').textContent = `Chưa làm được: ${err.message}`;
  }
}
async function forgetSpeak(item) {
  try {
    await rpc('ongdo.review.forget', { key: item.key });
    await fetchComments(true, 'Đã thôi dặn. Lần sau gặp câu này thì live xử lý như bình thường.');
  } catch (err) {
    $('commentNote').textContent = `Chưa làm được: ${err.message}`;
  }
}

async function change(method, item, done) {
  try {
    await rpc(`ongdo.review.${method}`, { key: item.key });
    await fetchComments(true, done);
  } catch (err) {
    $('commentNote').textContent = `Chưa làm được: ${err.message}`;
  }
}
const alsoSame = (same) => (same ? ` Ghi luôn cho ${same} câu giống hệt.` : '');
async function confirmRight(item) {
  try {
    const { same } = await rpc('ongdo.review.save', {
      key: item.key, comment: item.fixed || item.comment, nickname: item.user, intent: item.liveIntent, want: item.liveWork, note: item.note, same: true
    });
    await fetchComments(true, `Đã ghi là đúng.${alsoSame(same)}`);
  } catch (err) {
    $('commentNote').textContent = `Chưa làm được: ${err.message}`;
  }
}
function editComment(item) {
  const typed = !item || !item.session; // câu tự thêm
  openEditor({
    title: item ? 'Sửa bình luận' : 'Thêm bình luận',
    hint: typed ? 'Câu mẫu bạn tự thêm để kiểm tra live, không hiện trên live.'
      : `Câu gốc của người xem vẫn được giữ, và thống kê tính theo câu gốc: "${item.comment}"`,
    fields: [
      ...(typed ? [{ name: 'nickname', label: 'Tên người xem (không bắt buộc)', value: item?.user, max: 60 }] : []),
      { name: 'comment', label: 'Bình luận', type: 'long', value: item?.fixed || item?.comment },
      { name: 'intent', label: 'Ý đúng', options: [['', 'Chưa duyệt'], ...Object.entries(intents)], value: item?.intent || item?.liveIntent || '' },
      { name: 'want', label: 'Chữ đúng, ví dụ: Đạt', value: item?.want || (item?.intent ? '' : item?.liveWork), max: 60 },
      { name: 'note', label: 'Ghi chú', value: item?.note },
      ...(typed ? [] : [{ name: 'same', label: 'Ghi ý đúng cho cả những câu giống hệt chưa duyệt', type: 'check', value: true }]),
      ...(item?.plan || item?.speak ? [{
        name: 'speak', label: 'Đúng, cho ông đồ đọc câu này, cả khi gặp lại sau này', type: 'check', value: item.speak || location.hash === EXCLUDED_PAGE
      }] : [])
    ],
    ready: ({ intent, want }) => {
      const sync = () => { want.parentElement.hidden = intent.value !== 'word'; };
      intent.onchange = sync;
      sync();
    },
    save: async ({ speak, ...values }) => {
      const { key, same } = await rpc('ongdo.review.save', { key: item?.key, nickname: item?.user, ...values });
      if (!item) {
        $('session').value = '-1';
        $('query').value = $('status').value = $('review').value = $('outcome').value = '';
      }
      let done = '';
      if (speak) done = ` ${speakDone(await rpc('ongdo.review.approve', { key }))}`;
      else if (item?.speak) await rpc('ongdo.review.forget', { key });
      await fetchComments(true, `Đã lưu.${alsoSame(same)}${done}`);
    }
  });
}
$('addComment').onclick = () => editComment(null);
$('more').onclick = () => fetchComments(false);
for (const id of ['session', 'reason', 'outcome', 'status', 'review']) $(id).onchange = () => fetchComments(true);
$('refreshComments').onclick = () => fetchComments(true);
function onTyping(id, search) {
  let typing = 0;
  $(id).oninput = () => { clearTimeout(typing); typing = setTimeout(search, 300); };
}
onTyping('query', () => fetchComments(true));

// --- Đã nói ---
const fetchSpoken = pagedTable({
  rows: 'spokenRows', note: 'spokenAllNote', more: 'moreSpoken', noun: 'câu',
  url: (before) => `/api/spoken?${new URLSearchParams({
    session: $('spokenSession').value, q: $('spokenQuery').value, kind: $('spokenKind').value, result: $('spokenResult').value, before
  })}`,
  draw: (item) => rowOf([
    cell(timeOf(item.at, { second: '2-digit' }), { className: 'time', small: sessions.get(item.session) }),
    cell(item.user || 'Cả phòng'), cell(item.text, { className: 'main' }), cell(item.kind), cell(item.result, { className: item.read ? 'good' : 'bad' })
  ])
});
$('moreSpoken').onclick = () => fetchSpoken(false);
$('refreshSpoken').onclick = () => fetchSpoken(true);
for (const id of ['spokenSession', 'spokenKind', 'spokenResult']) $(id).onchange = () => fetchSpoken(true);
onTyping('spokenQuery', () => fetchSpoken(true));

/** Danh sách buổi live. Gọi lại mỗi lần mở mục này, vì buổi đang chạy có thêm bình luận. */
async function loadSessions() {
  const { saving, statuses, intents: labels, reasons, kinds, sessions: list } = await load('/api/comment-sessions');
  if (!saving) throw new Error('server không mở được nơi lưu bình luận, hãy xem cửa sổ chạy server');
  if (!reasons) throw new Error('server đang chạy bản cũ, hãy khởi động lại server');
  intents = labels;
  sessions = new Map(list.map((item) => [item.id, `@${item.username}`]));
  for (const id of ['session', 'statsSession', 'spokenSession']) {
    const chosen = $(id).value;
    $(id).replaceChildren(new Option('Mọi buổi live', 0), ...(id === 'spokenSession' ? [] : [new Option('Những câu tự thêm', -1)]), ...list.map((item) => (
      new Option(`${timeOf(item.startedAt)} · @${item.username} · ${item.comments.toLocaleString('vi-VN')} bình luận`, item.id))));
    $(id).value = chosen;
  }
  const options = (labels) => Object.entries(labels).map(([key, label]) => new Option(label, key));
  if ($('status').options.length > 2) return;
  $('status').append(...options(statuses));
  $('reason').append(...options(reasons));
  $('spokenKind').append(...options(kinds));
}

// --- Câu ghim ---
const PINNED_MAX = 150; // như MAX_LENGTH trong lib/pinned-lines.cjs
function drawPinned(lines, done = '') {
  $('pinnedRows').replaceChildren(...lines.map((line) => {
    const text = cell(line.text, { className: 'main', small: `${line.text.length} ký tự` });
    const copy = button('Chép', `Chép "${line.text}"`, () => copyPinned(line.text, text.firstChild));
    copy.classList.add('gold');
    return rowOf([text, actions(
      copy, button('Sửa', `Sửa "${line.text}"`, () => editPinned(line)), button('Xóa', `Xóa "${line.text}"`, () => removePinned(line))
    )]);
  }));
  $('pinnedNote').textContent = [done, lines.length ? `Có ${lines.length} câu.` : 'Chưa có câu nào.'].filter(Boolean).join(' ');
}
async function copyPinned(text, node) {
  try {
    await navigator.clipboard.writeText(text);
    $('pinnedNote').textContent = `Đã chép: "${text}"`;
  } catch {
    // Trình duyệt chỉ cho chép ở localhost hoặc https: bôi đen sẵn để người dùng bấm Ctrl+C.
    getSelection().setBaseAndExtent(node, 0, node, node.length);
    $('pinnedNote').textContent = 'Trình duyệt không cho chép tự động. Câu đã được bôi đen, hãy bấm Ctrl+C.';
  }
}
function editPinned(line) {
  openEditor({
    title: line ? 'Sửa câu ghim' : 'Thêm câu ghim',
    hint: `Tối đa ${PINNED_MAX} ký tự. Câu ngắn thì người xem đọc được hết khi ghim.`,
    fields: [{ name: 'text', label: 'Câu để ghim', type: 'long', value: line?.text, max: PINNED_MAX }],
    save: async ({ text }) => drawPinned(await rpc('ongdo.pinned.save', { id: line?.id, text }), 'Đã lưu.')
  });
}
async function removePinned(line) {
  if (!confirm(`Xóa câu "${line.text}"?`)) return;
  try {
    drawPinned(await rpc('ongdo.pinned.remove', { id: line.id }), 'Đã xóa.');
  } catch (err) {
    $('pinnedNote').textContent = `Chưa xóa được: ${err.message}`;
  }
}
$('addPinned').onclick = () => editPinned(null);
rpc('ongdo.pinned').then((lines) => drawPinned(lines)).catch((err) => { $('pinnedNote').textContent = `Chưa tải được: ${err.message}`; });

// --- Thống kê ---
const count = (value) => value.toLocaleString('vi-VN');
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '');
const fill = (id, rows, empty) => $(id).replaceChildren(...(rows.length ? rows : [rowOf([Object.assign(cell(empty), { colSpan: 3 })])]));
let statsTurn = 0;
async function showStats() {
  const mine = ++statsTurn;
  $('statsNote').textContent = 'Đang tính...';
  try {
    const { totals, outcomes, excluded, spoken, kinds, intents: tallies, mistakes, unclear } = await load(`/api/comment-stats?session=${$('statsSession').value}`);
    if (mine !== statsTurn) return;
    const session = $('statsSession').value;
    const openComments = (page, filter) => {
      for (const [id, value] of Object.entries({ session, query: '', status: '', review: '', outcome: '', ...filter })) $(id).value = value;
      location.hash = page;
    };
    $('outcomes').replaceChildren(...[
      [outcomes.all, 'tất cả bình luận', '#binh-luan/tat-ca', {}], [outcomes.read, 'đã nói (đọc lên live)', '#binh-luan/tat-ca', { outcome: 'read' }],
      [outcomes.excluded, 'đã loại trừ', EXCLUDED_PAGE, { reason: 'excluded' }], [outcomes.waiting, 'chưa tới lượt', '#binh-luan/tat-ca', { outcome: 'waiting' }],
      [outcomes.unrecorded, 'không có ghi chép', '#binh-luan/tat-ca', { outcome: 'unrecorded' }]
    ].map(([value, label, page, filter]) => {
      const node = document.createElement('div');
      node.append(
        Object.assign(document.createElement('b'), { textContent: count(value) }), Object.assign(document.createElement('div'), { textContent: label }),
        button('Xem', `Xem ${label}`, () => openComments(page, filter))
      );
      return node;
    }));
    $('totals').replaceChildren(...[
      [count(totals.comments), 'bình luận'], [count(totals.reviewed), 'đã duyệt'],
      [totals.reviewed ? percent(totals.right, totals.reviewed) : 'Chưa có', 'live hiểu đúng, trong số đã duyệt'], [count(totals.deleted), 'đã xóa, không tính']
    ].map(([value, label]) => {
      const node = document.createElement('div');
      node.append(Object.assign(document.createElement('b'), { textContent: value }), label);
      return node;
    }));
    const number = (value) => cell(typeof value === 'number' ? count(value) : value, { className: 'number' });
    fill('excluded', excluded.map((item) => rowOf([
      cell(item.reason), number(item.count), number(percent(item.count, outcomes.all)),
      actions(button('Xem', `Xem các câu bị loại: ${item.reason}`, () => openComments(EXCLUDED_PAGE, { reason: item.key })))
    ])), 'Chưa loại câu nào.');
    fill('spokenKinds', spoken.map((item) => rowOf([
      cell(item.label), number(item.read), number(item.dropped), actions(button('Xem', `Xem các câu đã nói: ${item.label}`, () => {
        for (const [id, value] of Object.entries({ spokenSession: session, spokenQuery: '', spokenKind: item.kind, spokenResult: '' })) $(id).value = value;
        location.hash = '#binh-luan/da-noi';
      }))
    ])), 'Chưa nói câu nào.');
    fill('mistakes', mistakes.map((item) => rowOf([cell(item.expected, { small: item.samples.join(' · ') }), cell(item.got), number(item.count)])),
      totals.reviewed ? 'Chưa thấy câu nào sai.' : 'Duyệt vài câu ở mục Tất cả bình luận thì ở đây mới có số.');
    fill('unclear', unclear.map((item) => rowOf([
      cell(item.comment, { small: item.kind }), number(item.count), actions(button('Duyệt', `Duyệt "${item.comment}"`, () => openComments('#binh-luan/tat-ca', { query: item.comment, review: 'todo' })))
    ])), 'Không còn câu nào.');
    fill('intents', tallies.map((item) => rowOf([cell(item.label), number(`${count(item.right)}/${count(item.total)}`), number(percent(item.right, item.total))])), 'Chưa duyệt câu nào.');
    fill('kinds', kinds.filter((item) => item.count).map((item) => rowOf([cell(item.label), number(item.count), number(percent(item.count, totals.comments))])), 'Chưa có bình luận.');
    $('statsNote').textContent = 'Tính bằng cách live hiểu hiện tại. Sau khi sửa tool, bấm Tính lại để xem tỉ lệ đúng có tăng không.';
  } catch (err) {
    if (mine === statsTurn) $('statsNote').textContent = `Chưa tính được: ${err.message}`;
  }
}
$('refreshStats').onclick = $('statsSession').onchange = showStats;
$('download').onclick = () => { location.href = '/api/reviewed.csv'; };

// --- Chính sách ---
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
let policy = { columns: [], rows: [] };
const POLICY_PAGE = 50;
let policyPage = 0;
const POLICY_FILTERS = { Loại: 'policyKind', Nhóm: 'policyGroup' };
const ofKind = (row) => !$('policyKind').value || row[policy.columns.indexOf('Loại')] === $('policyKind').value;

/** Các giá trị có trong những dòng này, kèm số dòng. Giá trị đang chọn không còn thì về "Mọi ...". */
function fillPolicyFilter(name, rows) {
  const select = $(POLICY_FILTERS[name]);
  const chosen = select.value;
  const counts = new Map();
  for (const row of rows) {
    const value = row[policy.columns.indexOf(name)];
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  select.replaceChildren(new Option(`Mọi ${name.toLowerCase()}`, ''), ...[...counts].map(([value, many]) => new Option(`${value} (${many})`, value)));
  select.value = counts.has(chosen) ? chosen : '';
}

function usePolicy(data) {
  policy = data;
  $('policySource').textContent = data.edited ? 'Đang dùng bản bạn đã sửa, lưu ở data/chinh-sach-tiktok.csv.' : 'Đang dùng bản gốc docs/CHINH-SACH-TIKTOK.csv.';
  $('policyHead').replaceChildren(...[...data.columns, 'Việc'].map((name) => Object.assign(document.createElement('th'), { textContent: name })));
  fillPolicyFilter('Loại', policy.rows);
  drawPolicy();
}
function drawPolicy(done = '') {
  const wanted = plain($('policyQuery').value.trim());
  fillPolicyFilter('Nhóm', policy.rows.filter(ofKind)); // chỉ những nhóm thuộc loại đang chọn
  const group = $('policyGroup').value;
  const shown = policy.rows.filter((row) => ofKind(row) && (!group || row[policy.columns.indexOf('Nhóm')] === group) && plain(row.join(' ')).includes(wanted));
  const pages = Math.max(1, Math.ceil(shown.length / POLICY_PAGE));
  policyPage = Math.min(policyPage, pages - 1); // xóa hết dòng của trang cuối thì lùi về trang trước
  const from = policyPage * POLICY_PAGE;
  const onPage = shown.slice(from, from + POLICY_PAGE);
  $('policyRows').replaceChildren(...onPage.map((row) => rowOf([
    ...row.map((text) => {
      const isLink = /^https:\/\//.test(text);
      const node = cell(isLink ? '' : text);
      if (isLink) node.append(Object.assign(document.createElement('a'), { href: text, target: '_blank', rel: 'noopener noreferrer', textContent: 'Mở nguồn' }));
      return node;
    }),
    actions(button('Sửa', `Sửa dòng ${row[0]}`, () => editPolicy(row)), button('Xóa', `Xóa dòng ${row[0]}`, () => removePolicy(row)))
  ])));
  $('policyNote').textContent = `${done ? `${done} ` : ''}${shown.length ? `Hiện dòng ${from + 1} đến ${from + onPage.length} trong ${shown.length}` : 'Không có dòng nào khớp'}${shown.length < policy.rows.length ? ` (cả bảng có ${policy.rows.length})` : ''}.`;
  $('policyPager').hidden = pages === 1;
  $('policyPage').textContent = `Trang ${policyPage + 1}/${pages}`;
  $('policyPrev').disabled = policyPage === 0;
  $('policyNext').disabled = policyPage === pages - 1;
}
function turnPolicyPage(step) {
  policyPage += step;
  drawPolicy();
  $('policy').scrollIntoView();
}
function editPolicy(row) {
  openEditor({
    title: row ? `Sửa dòng ${row[0]}` : 'Thêm dòng chính sách',
    fields: policy.columns.slice(1).map((name, at) => ({ name, label: name, value: row ? row[at + 1] : POLICY_FILTERS[name] ? $(POLICY_FILTERS[name]).value : '', max: 1000 })),
    save: async (values) => {
      usePolicy(await rpc('ongdo.policy.save', { id: row?.[0], values }));
      if (!row) policyPage = Infinity; // dòng mới nằm cuối bảng: mở trang cuối
      drawPolicy('Đã lưu.');
    }
  });
}
async function removePolicy(row) {
  if (!confirm(`Xóa dòng ${row[0]}: "${row[policy.columns.indexOf('Nội dung hoặc từ')] ?? row[1]}"?`)) return;
  try {
    usePolicy(await rpc('ongdo.policy.remove', { id: row[0] }));
    drawPolicy('Đã xóa.');
  } catch (err) {
    $('policyNote').textContent = `Chưa xóa được: ${err.message}`;
  }
}
$('addPolicy').onclick = () => editPolicy(null);
$('policyQuery').oninput = $('policyKind').onchange = $('policyGroup').onchange = () => {
  policyPage = 0;
  drawPolicy();
};
$('policyPrev').onclick = () => turnPolicyPage(-1);
$('policyNext').onclick = () => turnPolicyPage(1);
load('/api/policy').then(usePolicy).catch((err) => { $('policyNote').textContent = `Chưa tải được: ${err.message}`; });

// --- Mở mục nào thì tải mục đó ---
async function openSection() {
  const comments = ['commentNote', () => fetchComments(true)];
  const [note, show] = {
    '#binh-luan/tat-ca': comments, [EXCLUDED_PAGE]: comments, '#binh-luan/da-noi': ['spokenAllNote', () => fetchSpoken(true)], '#thong-ke': ['statsNote', showStats]
  }[location.hash] ?? [];
  if (!show) return;
  try {
    await loadSessions();
    await show();
  } catch (err) {
    $(note).textContent = `Chưa tải được: ${err.message}`;
  }
}
window.addEventListener('hashchange', openSection);
openSection();
