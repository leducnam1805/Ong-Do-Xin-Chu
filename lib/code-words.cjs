'use strict';

/**
 * Chữ lập trình (từ khóa, kiểu dữ liệu, cách khai báo) và cách đọc bình luận xin các chữ đó.
 * Danh sách nằm ở lib/code-words.json, tạo từ file Excel bằng scripts/build-audiences.mjs.
 */
const { stripMarks } = require('./comment-text.cjs');

const CODE_WORKS = require('./code-words.json').map((word) => ({
  ...word, id: `code:${word.lang}:${word.text}`, kind: 'code', group: 'code', size: 1,
  han: '', name: word.text, blessings: [word.blessing]
}));
const BY_LANG = Map.groupBy(CODE_WORKS, (work) => work.lang);

// Tên đủ riêng để nhận ra ở bất cứ đâu trong câu.
const CLEAR_NAMES = {
  JavaScript: ['javascript', 'java script', 'js', 'nodejs', 'node.js', 'reactjs'],
  TypeScript: ['typescript', 'type script'],
  Python: ['python', 'django'],
  Java: ['java'],
  'C++': ['c++', 'cpp', 'c plus plus'],
  'C#': ['c#', 'csharp', 'c sharp', '.net', 'dotnet', 'unity'],
  Go: ['golang'],
  Rust: ['rustlang'],
  PHP: ['php', 'laravel', 'wordpress'],
  Ruby: ['ruby on rails'],
  Swift: ['swiftui'],
  Kotlin: ['kotlin'],
  Dart: ['flutter'],
  Scala: ['scala'],
  'SQL (SQL Server)': ['sql server', 'sql', 't-sql', 'mssql'],
  'SQL (MySQL)': ['mysql', 'mariadb'],
  'SQL (PostgreSQL)': ['postgresql', 'postgres'],
  'SQL (Oracle PL/SQL)': ['oracle', 'pl/sql', 'plsql'],
  Bash: ['bash', 'shell script'],
  PowerShell: ['powershell'],
  Lua: ['lua', 'roblox'],
  Perl: ['perl'],
  'Visual Basic': ['visual basic', 'vb.net', 'vba', 'vb'],
  Pascal: ['pascal', 'delphi'],
  'Objective-C': ['objective-c', 'objective c', 'objc'],
  Groovy: ['groovy', 'gradle'],
  'F#': ['f#', 'fsharp'],
  Haskell: ['haskell'],
  Elixir: ['elixir'],
  Erlang: ['erlang'],
  Clojure: ['clojure'],
  MATLAB: ['matlab'],
  Fortran: ['fortran'],
  COBOL: ['cobol'],
  'Assembly (NASM x86)': ['assembly', 'nasm', 'hợp ngữ'],
  Solidity: ['solidity'],
  GDScript: ['gdscript', 'godot'],
  ABAP: ['abap'],
  CSS: ['css'],
  SCSS: ['scss', 'sass']
};
// Tên trùng từ thường, tên người hoặc chỉ một chữ cái: phải đứng sau "code", "lập trình"...
const VAGUE_NAMES = {
  C: ['c'], R: ['r'], Go: ['go'], Rust: ['rust'], Ruby: ['ruby'], Swift: ['swift'], Dart: ['dart'],
  Julia: ['julia'], Zig: ['zig'], Nim: ['nim'], TypeScript: ['ts'], 'Assembly (NASM x86)': ['asm']
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const CONTEXT = '(?:code|coder|coding|dev|developer|lập trình(?: viên)?|lap trinh(?: vien)?|ngôn ngữ|ngon ngu|khai báo|khai bao)' +
  '(?:\\s+(?:bằng|bang|trong|của|cua|với|voi|biến|bien|hàm|ham|hằng|hang|ngôn ngữ|ngon ngu))*\\s+';
const END = '(?![\\p{L}\\p{N}_+#])';
const NAMES = [
  ...Object.entries(CLEAR_NAMES).flatMap(([lang, names]) => names.map((name) => ({
    lang, name, pattern: new RegExp(`(?<![\\p{L}\\p{N}_])${escape(name)}${END}`, 'u') }))),
  ...Object.entries(VAGUE_NAMES).flatMap(([lang, names]) => names.map((name) => ({
    lang, name, pattern: new RegExp(`(?<![\\p{L}\\p{N}_])${CONTEXT}${escape(name)}${END}`, 'u') })))
].sort((a, b) => b.name.length - a.name.length);

const detectLanguage = (raw) => {
  const text = String(raw || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  return NAMES.find(({ pattern }) => pattern.test(text))?.lang ?? null;
};

/** "int [ ]" và "int[]" là một: bỏ dấu cách quanh ký hiệu. */
const compact = (text) => text.replace(/\s+/g, ' ').replace(/ ?([^\p{L}\p{N}_ ]) ?/gu, '$1').trim();
for (const work of CODE_WORKS) Object.defineProperty(work, 'compact', { value: compact(work.text) });
const longestFirst = (works) => [...works].sort((a, b) => b.compact.length - a.compact.length);
const LONGEST_ALL = longestFirst(CODE_WORKS); // sort giữ thứ tự: cùng một chữ thì ngôn ngữ đứng trước trong file thắng
const LONGEST_BY_LANG = new Map([...BY_LANG].map(([lang, works]) => [lang, longestFirst(works)]));

// Khi không nêu ngôn ngữ, các chữ này dễ là tiếng Việt gõ không dấu, tên người hoặc viết tắt.
const NEEDS_LANGUAGE = new Set(['my', 'long', 'dim', 'c', 'na', 'io', 'id', 'bit', 'num', 'chan', 'sub', 'ret',
  'db', 'dw', 'dd', 'dq', 'dt', 'chữ hoa', 'any', 'time', 'real', 'fun']);
const POLITE_END = /^[\s.,!?"'”’`)]*(?:$|(?:ạ|a|nhé|nhe|nha|với|voi|đi|di|cho|trong|của|cua|bằng|ông|ong|thầy|thay|lão|cụ|để|de|em|con|cháu|chau|mình)(?=[\s.,!?]|$))/u;

function startsWithWord(tail, work, exact) {
  const word = work.compact;
  const head = tail.slice(0, word.length);
  if (exact ? head !== word : head.toLowerCase() !== word.toLowerCase()) return false;
  const next = tail.slice(word.length);
  if (/[\p{L}\p{N}_]$/u.test(word)) return !/^[\p{L}\p{N}_]/u.test(next);
  return !/^[^\p{L}\p{N}\s.,!?"'”’`]/u.test(next); // ":)" không phải là chữ ":"
}

function findWord(tail, lang) {
  if (lang) {
    for (const exact of [true, false]) {
      const found = LONGEST_BY_LANG.get(lang).find((work) => startsWithWord(tail, work, exact));
      if (found) return found;
    }
  }
  for (const exact of [true, false]) {
    const found = LONGEST_ALL.find((work) => work.compact.length > 1 && !/^\d+$/.test(work.compact) &&
      !NEEDS_LANGUAGE.has(work.compact.toLowerCase()) && startsWithWord(tail, work, exact) &&
      POLITE_END.test(tail.slice(work.compact.length)));
    if (found) return found;
  }
  return null;
}

// Loại khai báo người xem nhắc tới. Thứ tự: cụm cụ thể trước.
const TYPES = [
  [['số nguyên'], ['Kiểu số nguyên', 'Kiểu số (nguyên và thực)']],
  [['số thực', 'số thập phân'], ['Kiểu số thực', 'Kiểu số (nguyên và thực)']],
  [['kiểu số'], ['Kiểu số nguyên', 'Kiểu số thực', 'Kiểu số (nguyên và thực)']],
  [['chuỗi'], ['Kiểu chuỗi, dữ liệu thô']],
  [['ký tự', 'kí tự'], ['Kiểu ký tự']],
  [['đúng sai', 'boolean'], ['Kiểu đúng sai']],
  [['danh sách', 'mảng'], ['Kiểu dãy, danh sách']],
  [['từ điển', 'tập hợp'], ['Kiểu tập hợp, từ điển, bảng']],
  [['ngày giờ', 'ngày tháng'], ['Kiểu ngày giờ, mã định danh']],
  [['kiểu lớp', 'class'], ['Kiểu tự đặt']],
  [['hằng số', 'hằng'], ['Hằng']],
  [['hàm', 'function', 'thủ tục'], ['Hàm, thủ tục']],
  [['biến'], ['Biến']]
];
const DECLARING = ['khai báo', 'từ khóa', 'kiểu dữ liệu', 'lập trình'];
const POPULAR = ['JavaScript', 'Python', 'Java', 'C', 'C++', 'C#'];

/**
 * @param {string} raw bình luận còn nguyên ký hiệu
 * @param {ReturnType<import('./comment-text.cjs').createMatcher>} match
 * @returns {{lang:string|null, work:object|null, works:object[], stated?:boolean}|null} stated: người xem nêu đúng ngôn ngữ của chữ
 */
function readCode(raw, match) {
  const lang = detectLanguage(raw);
  const text = String(raw || '').normalize('NFC');
  const asked = text.match(/(?:^|\s)(?:chữ|chu|từ khóa|tu khoa)\s*[:"'“‘`]*\s+["'“‘`]?(.+)$/iu)?.[1] ??
    text.match(/(?:^|\s)(?:chữ|chu)\s*:?\s*["'“‘`](.+)$/iu)?.[1];
  const work = asked ? findWord(compact(asked), lang) : null;
  if (work) return { lang: work.lang, work, works: [work], stated: lang === work.lang };

  const words = match.plain ? stripMarks : (phrase) => phrase;
  const mentions = (phrase) => ` ${match.words} `.includes(` ${words(phrase)} `);
  const declaring = DECLARING.some(mentions);
  if (!lang && !declaring) return null;
  const types = TYPES.find(([phrases]) => phrases.some(mentions))?.[1] ??
    (mentions('khai báo') ? ['Biến', 'Hằng', 'Hàm, thủ tục'] : null);
  if (!lang && !types) return null;
  const pool = lang ? BY_LANG.get(lang) : POPULAR.flatMap((name) => BY_LANG.get(name));
  const typed = types ? pool.filter((item) => types.includes(item.type)) : [];
  return { lang, work: null, works: typed, all: pool };
}

module.exports = { CODE_WORKS, BY_LANG, detectLanguage, readCode };
