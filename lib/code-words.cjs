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

// Lập trình: loại khai báo đứng ngay trước "trong C", "bằng Go" cũng đủ rõ.
const KINDS = '(?:hàm|ham|function|biến|bien|vòng lặp(?: \\w+)?|vong lap(?: \\w+)?|rẽ nhánh|re nhanh|if else|hằng số|mảng|mang|chuỗi|chuoi|số nguyên|so nguyen|số thực|so thuc|class|lớp|kiểu dữ liệu|kieu du lieu|từ khóa|tu khoa)';
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const CONTEXT = '(?:' + KINDS + '\\s+(?:trong|của|cua|bằng|bang)(?:\\s+(?:ngôn ngữ|ngon ngu))?\\s+|(?:code|coder|coding|dev|developer|lập trình(?: viên)?|lap trinh(?: vien)?|ngôn ngữ|ngon ngu|khai báo|khai bao)' +
  '(?:\\s+(?:bằng|bang|trong|của|cua|với|voi|biến|bien|hàm|ham|hằng|hang|ngôn ngữ|ngon ngu))*\\s+)';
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
  'db', 'dw', 'dd', 'dq', 'dt', 'chữ hoa', 'any', 'time', 'real', 'fun',
  // vòng lặp, rẽ nhánh: "xin chữ do dat" là xin chữ đỗ đạt
  'do', 'last', 'next', 'when', 'case', 'match', 'select', 'default', 'exit', 'leave', 'until', 'then', 'of', 'rep', 'test', 'map', 'each', 'times', 'cycle',
  'loop', 'cond', 'require', 'jl', 'je', 'jg', 'jz', '&&', '<-']);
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
// Phần tử thứ ba, nếu có, chỉ giữ các chữ khớp với cụm người xem nói.
const TYPES = [
  [['vòng for', 'vòng lặp for', 'lặp for'], ['Vòng lặp'], /^for(?!all)/i],
  [['vòng while', 'vòng lặp while', 'lặp while'], ['Vòng lặp'], /while/i],
  [['do while'], ['Vòng lặp'], /^do\.\.\.while$/],
  [['vòng lặp', 'lặp', 'loop'], ['Vòng lặp']],
  [['switch case', 'nhiều nhánh'], ['Rẽ nhánh'], /^(?:switch|match|case of|select case|when|evaluate|cond)$/i],
  [['if else', 'nếu thì'], ['Rẽ nhánh'], /^(?:@?if|@?else|@?else ?if|elif|elsif|elseif)$/i],
  [['rẽ nhánh', 'điều kiện'], ['Rẽ nhánh']],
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
const DECLARING = ['vòng lặp', 'vòng for', 'vòng while', 'rẽ nhánh', 'if else', 'switch case', 'do while', 'câu lệnh điều kiện', 'khai báo', 'từ khóa', 'kiểu dữ liệu', 'lập trình'];
const POPULAR = ['JavaScript', 'Python', 'Java', 'C', 'C++', 'C#'];

// Từ khóa thật sự khai báo hàm. Xin "khai báo hàm" thì chỉ cho các chữ này, không cho "return" hay "=>".
const DECLARES_FUNCTION = new Set(['function', 'async function', 'function*', 'def', 'async def', 'func', 'fn', 'async fn', 'pub fn',
  'static func', 'fun', 'suspend fun', 'void', 'CREATE FUNCTION', 'CREATE PROCEDURE', 'FUNCTION', 'PROCEDURE', 'local function', 'sub',
  'Function', 'Sub', 'procedure', '- (void)', '+ (void)', 'def ( )', 'let ( )', 'let rec', 'defp', 'defn', 'subroutine',
  'PROCEDURE DIVISION', 'proc', 'FORM', 'METHODS', '@function', '( ) =', '( )']);
const NAMELESS = new Set(['F#:fun', 'Erlang:fun', 'PHP:fn', 'Elixir:fn', 'Clojure:fn', 'Ruby:proc']);
const RETURN_TYPE = new Set(['Rust', 'Swift', 'Haskell']); // "->" ghi kiểu trả về; ở ngôn ngữ khác nó viết hàm ngắn
const declaresFunction = (work) => DECLARES_FUNCTION.has(work.text) && !NAMELESS.has(`${work.lang}:${work.text}`);
const EMPTY = new Set(['undefined', 'null', 'None', 'nil', 'NULL', 'NA', '$null', 'undef', 'nothing', 'Unit', 'unit', 'void', '( )']);

const OTHER_FUNCTION = {
  return: 'để trả kết quả của hàm', ret: 'để trả kết quả của hàm', inline: 'để chèn thẳng hàm vào chỗ gọi',
  template: 'để viết khuôn mẫu cho hàm', param: 'để khai báo tham số của hàm', Future: 'để hẹn kết quả của hàm',
  macro: 'để khai báo macro', defmacro: 'để khai báo macro', '@mixin': 'để khai báo khối dùng lại',
  modifier: 'để đặt điều kiện cho hàm', constructor: 'để khai báo hàm khởi tạo', iterator: 'để khai báo hàm lặp'
};
const TYPE_PURPOSES = {
  'Biến': 'để khai báo biến', 'Hằng': 'để khai báo hằng số', 'Phạm vi, cách giữ biến': 'để định cách giữ biến',
  'Kiểu số (nguyên và thực)': 'là kiểu số', 'Kiểu số nguyên': 'là kiểu số nguyên', 'Kiểu số thực': 'là kiểu số thực',
  'Kiểu chuỗi, dữ liệu thô': 'là kiểu chuỗi', 'Kiểu ký tự': 'là kiểu ký tự', 'Kiểu đúng sai': 'là kiểu đúng sai',
  'Kiểu dãy, danh sách': 'là kiểu danh sách', 'Kiểu tập hợp, từ điển, bảng': 'là kiểu tập hợp',
  'Kiểu ngày giờ, mã định danh': 'là kiểu ngày giờ', 'Kiểu tự đặt': 'để tự đặt kiểu mới', 'Kiểu đặc biệt, rỗng, con trỏ': 'là kiểu đặc biệt'
};
// Vòng lặp và rẽ nhánh: [vai, công dụng, mẫu chữ], dòng khớp trước thắng.
const FLOW_TYPES = new Set(['Vòng lặp', 'Rẽ nhánh']);
const FLOW = {
  'Vòng lặp': [
    ['break', 'để thoát khỏi vòng lặp', /^(?:break|last|leave|exit(?: for| when| perform)?)$/i],
    ['continue', 'để sang lượt lặp kế tiếp', /^(?:continue(?: for)?|next|iterate|cycle)$/i],
    ['jump', 'để nhảy tới chỗ khác trong mã', /^(?:goto|jmp)$/i],
    ['recur', 'để gọi lại vòng lặp với giá trị mới', /^recur$/i],
    ['dowhile', 'để lặp ít nhất một lần', /^do(?:\.\.\.while| while| until)$/],
    ['until', 'để lặp tới khi đạt điều kiện', /until$/i],
    ['while', 'để lặp khi điều kiện còn đúng', /while/i],
    ['each', 'để lặp qua từng phần tử', /each|of$|in$|\( : \)|range|loop at|sapply|iter|map|foldr|<-|doseq|forall/i],
    ['repeat', 'để lặp đi lặp lại', /^(?:loop|repeat|times|do|dotimes|rep|perform)$/i],
    ['for', 'để viết vòng lặp', /./]
  ],
  'Rẽ nhánh': [
    ['case', 'để ghi từng nhánh lựa chọn', /^(?:case|when|of)$/i],
    ['default', 'để lo các trường hợp còn lại', /^(?:default|case _|case else|case default|otherwise|when others?|:else)$/i],
    ['fallthrough', 'để đi tiếp sang nhánh sau', /^fallthrough$/],
    ['switch', 'để chọn một trong nhiều nhánh', /^(?:switch|match|select(?: case)?|case of|evaluate|cond|decode)$/i],
    ['elif', 'để xét thêm điều kiện khác', /^(?:@?else ?if|elif|elsif)$/i],
    ['else', 'để rẽ nhánh khi điều kiện sai', /^(?:@?else|unless)$/i],
    ['if', 'để rẽ nhánh khi hai bên khác nhau', /^jne$/],
    ['then', 'để mở phần làm khi điều kiện đúng', /^(?:then|&&)$/i],
    ['guard', 'để chặn sớm khi điều kiện sai', /^(?:guard|require)$/],
    ['compare', 'để so sánh trước khi rẽ nhánh', /^(?:cmp|test)$/],
    ['fallback', 'để lấy giá trị thay khi còn trống', /^(?:orelse|\?:)$/],
    ['ternary', 'để chọn nhanh một trong hai', /^(?:\? :|ifelse|iif|if\( \))$/i],
    ['style', 'để áp dụng kiểu theo điều kiện', /^@(?:media|supports|container)$/],
    ['if', 'để rẽ nhánh theo điều kiện', /./]
  ]
};
// Xin chung "vòng lặp", "rẽ nhánh" thì cho các chữ này; "break", "case", "then" chỉ cho khi gọi đích danh.
const FLOW_MAIN = new Set(['dowhile', 'until', 'while', 'each', 'repeat', 'for', 'switch', 'elif', 'else', 'if', 'ternary', 'style']);
/** "case" của Ruby, Bash, SQL và "when" của Kotlin mở cả khối chọn nhánh; ở ngôn ngữ khác chỉ là một nhánh. */
const OPENS_CHOICE = /^(?:(?:Ruby|Bash|Elixir|Clojure|Nim|ABAP|SQL .*):case|Kotlin:when)$/i;
const WHEN_IS_GUARD = new Set(['F#', 'Erlang', 'Elixir']);
const OPENS_IF = /^(?:Clojure|Nim):when$/;
function flowOf({ lang, text, type }) {
  const rows = FLOW[type];
  if (text === 'when' && WHEN_IS_GUARD.has(lang)) return ['guard', 'để thêm điều kiện cho một nhánh'];
  if (lang === 'Fortran' && text === 'do while') return rows.find((row) => row[0] === 'while'); // xét điều kiện trước rồi mới lặp
  const role = OPENS_CHOICE.test(`${lang}:${text}`) ? 'switch' : OPENS_IF.test(`${lang}:${text}`) ? 'if' : null;
  return role ? rows.find((row) => row[0] === role) : rows.find((row) => row[2].test(text));
}

function purposeOf(work) {
  const { lang, text, type } = work;
  if (FLOW_TYPES.has(type)) return flowOf(work)[1];
  if (type === 'Hàm, thủ tục') {
    if (/^(?:void|[-+] \(void\))$/.test(text)) return 'để khai báo hàm không trả kết quả';
    if (/procedure|^sub$|^form$|subroutine/i.test(text) && lang !== 'Perl') return 'để khai báo thủ tục';
    if (declaresFunction(work)) return 'để khai báo hàm';
    if (text === '->' && RETURN_TYPE.has(lang)) return 'để ghi kiểu trả về của hàm';
    if (text === '->' && lang === 'Erlang') return 'để mở phần thân của hàm';
    return OTHER_FUNCTION[text] || 'để viết hàm ngắn không tên';
  }
  if (type === 'Kiểu ngày giờ, mã định danh' && /^(?:guid|uuid|uniqueidentifier)$/i.test(text)) return 'là kiểu mã định danh';
  if (type === 'Kiểu đặc biệt, rỗng, con trỏ' && EMPTY.has(text)) return 'để chỉ giá trị rỗng';
  return TYPE_PURPOSES[type];
}

// Giọng đọc bỏ mất ký hiệu và đọc sai tên tiếng Anh, nên tên ngôn ngữ cũng cần phiên âm.
const SPOKEN_LANG = {
  JavaScript: 'gia-va xờ-cờ-ríp', TypeScript: 'thai xờ-cờ-ríp', Python: 'pai-thần', Java: 'gia-va', C: 'xê', 'C++': 'xê cộng cộng',
  'C#': 'xê sáp', Go: 'gâu', Rust: 'rớt', PHP: 'pi hát pi', Ruby: 'ru-bi', Swift: 'xờ-uýp', Kotlin: 'cót-lin', Dart: 'đát',
  Scala: 'xờ-ca-la', R: 'rờ', 'SQL (SQL Server)': 'ét-quy-eo xơ-vờ', 'SQL (MySQL)': 'mai ét-quy-eo', 'SQL (PostgreSQL)': 'pốt-gờ-rét',
  'SQL (Oracle PL/SQL)': 'o-ra-cồ', Bash: 'bát', PowerShell: 'pao-ờ seo', Lua: 'lu-a', Perl: 'pơn', 'Visual Basic': 'vi-du-ồ bây-xích',
  Pascal: 'pát-can', 'Objective-C': 'óp-chếch-típ xê', Groovy: 'gờ-ru-vi', 'F#': 'ép sáp', Haskell: 'hát-keo', Elixir: 'i-lích-xờ',
  Erlang: 'ơ-lang', Clojure: 'cờ-lâu-dờ', Julia: 'du-li-a', MATLAB: 'mát-láp', Fortran: 'pho-tran', COBOL: 'cô-bôn',
  'Assembly (NASM x86)': 'át-xem-bờ-li', Solidity: 'xô-li-đi-ti', Zig: 'dích', Nim: 'nim', GDScript: 'gi đi xờ-cờ-ríp', ABAP: 'a-báp',
  CSS: 'xi ét ét', SCSS: 'ét xi ét ét'
};
const WRITTEN_LANG = { 'SQL (SQL Server)': 'SQL Server', 'SQL (MySQL)': 'MySQL', 'SQL (PostgreSQL)': 'PostgreSQL',
  'SQL (Oracle PL/SQL)': 'Oracle', 'Assembly (NASM x86)': 'Assembly' };

/** Từ khóa dùng để làm gì: written để hiện lên màn hình, spoken để đọc, purpose là phần không kèm ngôn ngữ. */
function codeMeaning(work) {
  const purpose = purposeOf(work);
  return { purpose, written: `${purpose} trong ${WRITTEN_LANG[work.lang] || work.lang}`, spoken: `${purpose} trong ${SPOKEN_LANG[work.lang]}` };
}

// "xin chữ hàm", "xin chữ số nguyên": loại khai báo đứng ngay sau "chữ" cũng là lời xin chữ lập trình.
const DIRECT_KINDS = ['hàm', 'biến', 'hằng số', 'số nguyên', 'số thực', 'mảng', 'kiểu dữ liệu', 'thủ tục'];
const ASKING_HOW = ['cách', 'là gì', 'làm sao', 'sao', 'thế nào', 'như nào', 'kiểu gì', 'tại sao', 'khó', 'lỗi'];

/**
 * @param {string} raw bình luận còn nguyên ký hiệu
 * @param {ReturnType<import('./comment-text.cjs').createMatcher>} match
 * declared: chỉ nêu loại khai báo ("khai báo hàm trong Python") mà không hỏi gì thì cũng là lời xin.
 * @returns {{lang:string|null, work:object|null, works:object[], rest?:object[], declared?:boolean, stated?:boolean}|null} stated: người xem nêu đúng ngôn ngữ của chữ
 */
function readCode(raw, match) {
  const lang = detectLanguage(raw);
  const text = String(raw || '').normalize('NFC');
  const asked = text.match(/(?:^|\s)(?:chữ|chu|từ khóa|tu khoa)\s*[:"'“‘`]*\s+["'“‘`]?(.+)$/iu)?.[1] ??
    text.match(/(?:^|\s)(?:chữ|chu)\s*:?\s*["'“‘`](.+)$/iu)?.[1];
  // "xin chữ vòng lặp for": chữ cần tìm đứng sau tên loại.
  const tail = asked && compact(asked).replace(/^(?:vòng lặp|vong lap|vòng|vong|câu lệnh|cau lenh|lệnh|lenh)\s+/iu, '');
  const pairAsked = /^(?:if else|switch case)(?:\s|$)/i.test(tail || '') ||
    (/^do while(?:\s|$)/i.test(tail || '') && !BY_LANG.get(lang)?.some((item) => item.text.toLowerCase() === 'do while'));
  const work = tail && !pairAsked ? findWord(tail, lang) : null;
  if (work) return { lang: work.lang, work, works: [work], stated: lang === work.lang };

  const words = match.plain ? stripMarks : (phrase) => phrase;
  const mentions = (phrase) => ` ${match.words} `.includes(` ${words(phrase)} `);
  const direct = DIRECT_KINDS.some((kind) => new RegExp(`(?:^| )${words('chữ')} ${words(kind)}(?: |$)`).test(match.words));
  const declaring = direct || DECLARING.some(mentions);
  if (!lang && !declaring) return null;
  const [, named, only] = TYPES.find(([phrases]) => phrases.some(mentions)) ?? [];
  const types = named ?? (mentions('khai báo') ? ['Biến', 'Hằng', 'Hàm, thủ tục'] : null);
  if (!lang && !types) return null;
  const pool = lang ? BY_LANG.get(lang) : POPULAR.flatMap((name) => BY_LANG.get(name));
  const ofType = types ? pool.filter((item) => types.includes(item.type)) : [];
  const exact = only ? ofType.filter((item) => only.test(item.text)) : [];
  const typed = exact.length ? exact : ofType;
  // Chưa nêu ngôn ngữ thì bỏ qua "void": nghe "void" ít người nghĩ ngay tới khai báo hàm.
  const declarers = typed.filter((item) => item.type !== 'Hàm, thủ tục' || (declaresFunction(item) && (lang || item.text !== 'void')))
    .filter((item) => !FLOW_TYPES.has(item.type) || FLOW_MAIN.has(flowOf(item)[0]));
  return {
    lang, work: null,
    works: declarers.length ? declarers : typed,
    rest: typed.length ? [] : pool,
    declared: Boolean(types) && mentions('khai báo') && !ASKING_HOW.some(mentions) && !/\?/.test(text)
  };
}

// Từ tiếng Anh dễ trùng tiếng Việt gõ không dấu nên để nguyên khi đọc bình luận.
const KEEP_AS_IS = new Set(['in', 'on', 'to', 'an', 'the', 'data', 'object', 'date', 'time', 'file', 'text', 'list', 'xin', 'cho', 'con', 'em']);
const SAY_WORD = new Map(CODE_WORKS.filter((work) => /^[a-z]{2,}$/i.test(work.text))
  .map((work) => [work.text.toLowerCase(), work.say]).reverse()); // chữ đứng trước trong file thắng

/** Bình luận xin chữ lập trình, viết lại theo phiên âm để giọng tiếng Việt đọc được "C++", "const". */
function sayCodeComment(comment, work) {
  let text = String(comment);
  // Đổi chính chữ được xin trước, vì "=>" hay "std::string" không còn nhận ra được sau khi bỏ ký hiệu.
  const at = work ? text.toLowerCase().lastIndexOf(work.text.toLowerCase()) : -1;
  if (at > 0 && !/[\p{L}\p{N}_]/u.test(text[at - 1]) && !/^[\p{L}\p{N}_]/u.test(text.slice(at + work.text.length))) {
    text = `${text.slice(0, at)}${work.say}${text.slice(at + work.text.length)}`;
  }
  const lang = detectLanguage(text);
  const hit = lang && NAMES.find((item) => item.lang === lang && item.pattern.test(text.toLowerCase()));
  if (hit) {
    const found = text.toLowerCase().match(hit.pattern);
    const start = found.index + found[0].length - hit.name.length;
    text = `${text.slice(0, start)}${SPOKEN_LANG[lang]}${text.slice(start + hit.name.length)}`;
  }
  return text.replace(/(?<![\p{L}\p{N}_-])[a-z]{2,}(?![\p{L}\p{N}_-])/giu, (word) => {
    const key = word.toLowerCase();
    return NEEDS_LANGUAGE.has(key) || KEEP_AS_IS.has(key) ? word : SAY_WORD.get(key) ?? word;
  });
}

module.exports = { CODE_WORKS, BY_LANG, detectLanguage, readCode, codeMeaning, flowOf, sayCodeComment };
