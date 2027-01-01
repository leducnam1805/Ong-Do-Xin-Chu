import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import calligraphy from '../lib/calligraphy.cjs';
import keywords from '../lib/audience-keywords.cjs';
import { layoutWork } from '../public/js/calligraphy-layout.js';

const { WORKS, GROUPS, BY_ID, readWish, isRaisingHand, paperTier, pickWork, composeSpeech, pickBlessing, isInDistress, AUDIENCES, CODE_WORKS } = calligraphy;
const load = (kind) => JSON.parse(readFileSync(new URL(`../public/assets/${kind}/strokes.json`, import.meta.url), 'utf8'));
const strokes = load('han');
const latin = load('latin');

describe('hiểu bình luận', () => {
  const wishes = [
    ['Con xin chữ thi đỗ đại học ạ', 'exam'],
    ['mong con vào lớp 10 trường công', 'exam'],
    ['cầu cho em thi đậu bằng lái', 'exam'],
    ['năm nay học giỏi hơn', 'exam'],
    ['xin chu thi do dai hoc', 'exam'],
    ['mong thi tot nghiep diem cao', 'exam'],
    ['Cầu bình an cho cả nhà', 'peace'],
    ['mong gia đình hạnh phúc', 'peace'],
    ['cau binh an', 'peace'],
    ['mong mưa thuận gió hoà', 'peace'],
    ['chúc cả nhà năm mới vui vẻ', 'peace'],
    ['cầu tài lộc đầu năm', 'work'],
    ['mong buôn bán đông khách', 'work'],
    ['xin chữ cho công việc', 'work'],
    ['cau tai loc', 'work'],
    ['mong lam an thuan hoa', 'work'],
    ['mong mẹ mau khoẻ', 'health'],
    ['cầu sức khỏe cho ông bà', 'health'],
    ['cau suc khoe cho me', 'health'],
    ['chúc bố mẹ sống lâu', 'health'],
    ['mong có người yêu', 'self'],
    ['cầu tình duyên', 'self'],
    ['mong co nguoi yeu', 'self']
  ];
  for (const [comment, group] of wishes) {
    it(`"${comment}" thuộc nhóm ${group}`, () => expect(readWish(comment)?.group).toBe(group));
  }

  const named = [
    ['xin chữ Nhẫn', 'nhan'], ['Cho con xin chữ Phúc ạ', 'phuc'], ['xin chu gi cung duoc', undefined], ['xin chữ Tâm', 'tam'], ['Viết cho em chữ Minh', 'minh'], ['xin chu my', 'my'],
    ['xin chu phuc', 'phuc'], ['ông đồ ơi cho cháu chữ Tài lộc', 'chu:Tài Lộc'], ['xin chữ Hoà', 'hoa'],
    ['xin chữ Đăng Khoa', 'dang-khoa'], ['xin ong chu an', 'an'], ['xin chữ Đỗ', 'chu:Đỗ']
  ];
  for (const [comment, id] of named) {
    it(`"${comment}" gọi chữ ${id}`, () => expect(readWish(comment)?.work?.id).toBe(id));
  }

  it('gọi đích danh một chữ lập trình thì được đúng chữ đó', () => {
    const asks = [
      ['Em code JavaScript, xin chữ let', 'JavaScript', 'let'], ['Em code C, xin chữ int', 'C', 'int'],
      ['Em code C#, xin chữ var', 'C#', 'var'], ['code java xin chữ int[] ạ', 'Java', 'int[ ]'],
      ['dev C++ xin chữ std::vector', 'C++', 'std::vector'], ['Em code R, xin chữ <-', 'R', '<-'],
      ['minh hoc lap trinh java, xin chu final', 'Java', 'final'], ['xin chữ "const" ạ', 'JavaScript', 'const'],
      ['xin chữ => ạ', 'JavaScript', '=>'], ['Em code CSS, xin chữ --', 'CSS', '--'],
      ['em code perl xin chu my', 'Perl', 'my']
    ];
    for (const [comment, lang, name] of asks) expect(readWish(comment)?.work).toMatchObject({ lang, name });
  });

  it('nêu ngôn ngữ hoặc loại khai báo thì chọn trong đúng phần đó', () => {
    const given = (comment) => Array.from({ length: 40 }, () => pickWork(readWish(comment), 0));
    for (const work of given('Em code Python, xin chữ')) expect(work.lang).toBe('Python');
    for (const work of given('Dev Java xin chữ khai báo hàm')) expect(work).toMatchObject({ lang: 'Java', type: 'Hàm, thủ tục' });
    for (const work of given('xin chữ khai báo biến')) expect(work.type).toBe('Biến');
  });

  it('không nhầm chữ thường, biểu cảm hay tên người thành chữ lập trình', () => {
    for (const comment of ['xin chữ :)', 'xin chữ =))', 'xin chữ long', 'em tên Julia xin chữ', 'ba xin chữ', 'Em code Java, xin chữ Lộc']) {
      expect(pickWork(readWish(comment), 0).kind).toBeUndefined();
    }
    for (const comment of ['java là gì vậy', 'chữ const là gì', 'js khó quá', 'do bang go dep']) expect(readWish(comment)).toBeNull();
  });

  it('điều mong nói rõ thắng nghề, người được xin hộ thắng người gõ', () => {
    const names = (comment) => new Set(Array.from({ length: 60 }, () => pickWork(readWish(comment), 0).name));
    expect(names('Em bán hàng online, cầu sức khỏe cho mẹ')).toEqual(new Set(['Thọ', 'Hiếu']));
    expect(names('Em làm kế toán, xin chữ cho mẹ')).toEqual(new Set(['Thọ', 'Hiếu']));
    expect(names('Dev Python xin chữ thi đỗ')).not.toContain('def');
  });

  it('người có tang không nhận lời chúc vui', () => {
    for (const comment of ['Bố em mới mất, xin chữ', 'Bố em mới mất, xin chữ bình an', 'bo em moi mat, xin chu']) {
      const wish = readWish(comment);
      const work = pickWork(wish, 0);
      expect(['An', 'Hiếu', 'Phúc', 'Bình An']).toContain(work.name);
      expect(work.blessings).not.toContain(pickBlessing(work, wish));
    }
  });

  it('nhận ra lời tuyệt vọng nhưng không nhầm câu đùa', () => {
    expect(isInDistress('Em mệt mỏi quá, không muốn cố nữa')).toBe(true);
    expect(isInDistress('em khong muon song nua')).toBe(true);
    expect(isInDistress('cười muốn chết')).toBe(false);
    expect(readWish('Em mệt mỏi quá, không muốn cố nữa')).toBeNull();
    expect(readWish('em không muốn sống nữa, xin chữ')).toMatchObject({ distress: true });
  });

  it('"cho con chữ ..." cũng là lời xin, còn hỏi về chữ thì không', () => {
    for (const comment of ['ông viết cho con chữ như ý đi ạ ông', 'ong viet cho con chu nhu y di a']) {
      expect(readWish(comment)?.work).toMatchObject({ name: 'Như Ý', han: '如意' });
    }
    expect(readWish('tặng em một chữ ạ')).toMatchObject({ kind: 'ask' });
    for (const comment of ['cho em hỏi chữ này là gì', 'cho con chữ này nghĩa là gì']) expect(readWish(comment)).toBeNull();
  });

  it('chỉ gõ đúng một chữ trong kho thì được chữ đó, câu chuyện trò thì không', () => {
    const asked = { 'thuận': 'thuan', 'Phúc': 'phuc', 'an': 'an', 'học': 'hoc', 'phúc ạ': 'phuc', 'loc': 'loc', 'dạ Nhẫn đi ông': 'nhan' };
    for (const [comment, id] of Object.entries(asked)) expect(readWish(comment)?.work?.id).toBe(id);
    for (const comment of ['em', 'tốt quá', 'yêu ông', 'không có tiền', 'anh', 'an cơm chưa', 'tin nhắn', 'chào thầy', 'ông ơi', 'cảm ơn ông', 'ông viết chữ đẹp quá']) {
      expect(readWish(comment)).toBeNull();
    }
    for (const comment of ['thì đỗ', 'thi giỏi']) expect(readWish(comment)).toMatchObject({ group: 'exam' });
  });

  it('chỉ gõ tên người cũng là xin chữ, câu chuyện trò và lời gọi nhau thì không', () => {
    const asked = {
      'My': ['My', '湄'], 'my đi ông': ['My', '湄'], 'xin chữ My': ['My', '湄'], 'chinh đi ạ': ['Chinh', ''], 'xin chữ Chinh': ['Chinh', ''], 'Thoa': ['Thoa', ''],
      'Thanh trúc': ['Thanh Trúc', '清竹'], 'Thuý': ['Thúy', '翠'], 'kim an': ['Kim An', '金安'], 'Kim Duyện': ['Kim Duyện', ''], 'Vy Vy': ['Vy Vy', ''],
      'Hồ Thị Kim ánh': ['Hồ Thị Kim Ánh', ''], 'chữ ngọc đi thầy ạ': ['Ngọc', '玉'], 'Cháu tên Thanh': ['Thanh', '清'], 'tên thức': ['Thức', ''],
      'Con khánh ly ạ': ['Khánh Ly', '慶璃'], 'Cát Lam đc kh ạ': ['Cát Lam', '吉藍']
    };
    for (const [comment, [name, han]] of Object.entries(asked)) {
      expect({ comment, ...readWish(comment)?.work }).toMatchObject({ comment, name, han });
    }
    for (const comment of ['hello', 'hay quá', 'Hùng ơi', 'Lan Anh ơi', 'đồng ý', 'sinh nhật', 'em học', 'con tin', 'thương ông', 'ông viết thơ', 'nam', 'là nữ',
      'vân vân', 'cao thế', 'tuyển nhân viên', 'yên tâm', 'con tên gì', 'tiến lên', 'nguyễn']) {
      expect({ comment, wish: readWish(comment) }).toEqual({ comment, wish: null });
    }
    expect(readWish('phát tài phát lộc')).toMatchObject({ kind: 'wish' });
  });

  it('xin đích danh chữ nào thì được đúng chữ đó: chữ Hán nếu có, không thì quốc ngữ', () => {
    const asked = {
      'Cho con xin chữ Tú ạ': ['Tú', '秀'], 'Tú đi ạ': ['Tú', '秀'], 'xin chu tu': ['Tú', '秀'], 'con tên Tú xin chữ ạ': ['Tú', '秀'],
      'xin chữ Tú cho con gái': ['Tú', '秀'], 'xin chữ Bảo Vy': ['Bảo Vy', '寶薇'], 'Nhã Tuệ': ['Nhã Tuệ', '雅慧'], 'Bình An ạ': ['Bình An', '平安'],
      'xin nisa': ['Nisa', ''], 'cho con xin nisa ạ': ['Nisa', ''], 'xin chữ nisa': ['Nisa', ''], 'xin chu nisa': ['Nisa', ''], 'xin Tú': ['Tú', '秀'], 'xin bình an': ['Bình An', '平安'],
      'xin chữ Kitty': ['Kitty', ''], 'xin chữ Nguyễn': ['Nguyễn', ''], 'xin chữ thi đỗ': ['Thi Đỗ', ''], 'xin chữ giàu': ['Giàu', ''],
      'xin chữ "thuận buồm xuôi gió" ạ': ['Thuận Buồm Xuôi Gió', ''], 'xin chữ mưa thuận gió hòa': ['Mưa Thuận Gió Hòa', '']
    };
    for (const [comment, [name, han]] of Object.entries(asked)) {
      expect({ comment, ...pickWork(readWish(comment), 0) }).toMatchObject({ comment, name, han });
    }
    // Quà lớn không đổi chữ người ta đã chọn sang chữ khác.
    for (const tier of [1, 2, 3, 4]) expect(pickWork(readWish('xin chữ Tú'), tier).name).toBe('Tú');
  });

  it('đọc đúng những câu hụt trong buổi live 28/12', () => {
    const asked = {
      'cho con xin chữ MY, con cảm ơn': ['My', '湄'], 'Con xin chữ bình an , mạnh khoẻ ạ': ['Bình An', '平安'], 'Hữu duyên tặng chữ con ạ': ['Hữu Duyên', '友緣'],
      'cho con xin chữ Diễm ạ,ông ơi trả lời con đi': ['Diễm', '艷'], 'xin chữ khánh ly vs bích hà': ['Khánh Ly, Bích Hà', '慶璃碧河'], 'xin chữ Phúc, Lộc, Thọ': ['Phúc Lộc Thọ', '福祿壽'],
      '福禄寿': ['Phúc Lộc Thọ', '福祿壽'], '万事如意': ['Vạn Sự Như Ý', '萬事如意'], '玉明 tên con': ['Ngọc Minh', '玉明'], 'Nhungg': ['Nhung', '絨'], 'Ngaan': ['Ngân', '銀'],
      'Xin chứ My': ['My', '湄'], 'dân thúy': ['Dân Thúy', ''], 'lộc đc k ạ': ['Lộc', '祿'], 'tốt': ['Tốt', ''], 'giỏi': ['Giỏi', '']
    };
    for (const [comment, [name, han]] of Object.entries(asked)) {
      expect({ comment, ...readWish(comment)?.work }).toMatchObject({ comment, name, han });
    }
    for (const [comment, group] of [['Tiền vào như nước', 'work'], ['điểm 10', 'exam'], ['Vạn sự', 'peace']]) expect(readWish(comment)).toMatchObject({ kind: 'wish', group });
    for (const comment of ['Xin chữ Xin chữ', 'cin chữ', 'con xin viết ạ', 'xin chư']) expect(readWish(comment)).toMatchObject({ kind: 'ask' });
    for (const comment of ['你好', 'xin chứ sao', 'hellooo']) expect(readWish(comment)).toBeNull();
  });

  it('đọc đúng những tên hụt trong buổi live 29/12', () => {
    const asked = {
      'kim em': 'Kim Em', 'kim em ạ': 'Kim Em', 'hằng ny': 'Hằng Ny', 'kiên binh': 'Kiên Binh', 'kiên binh aa': 'Kiên Binh', 'kiên binh ậ': 'Kiên Binh', 'chữ kiên binh ahaa': 'Kiên Binh',
      'Binh': 'Binh', 'Ben': 'Ben', 'Vt lại chữ linh ddi ạ': 'Linh', 'Hạnh phục ạ': 'Hạnh Phúc'
    };
    for (const [comment, name] of Object.entries(asked)) expect({ comment, name: readWish(comment)?.work?.name }).toEqual({ comment, name });
    expect(readWish('Xin 10 điểm')).toMatchObject({ kind: 'wish', group: 'exam' });
    for (const comment of ['anh em', 'thương em', 'yêu em', 'chị em', 'binh sĩ', 'viết lại đi', 'kim em coi trời']) expect({ comment, wish: readWish(comment) }).toEqual({ comment, wish: null });
  });

  it('gõ hụt chữ "chữ" thì vẫn là xin chữ, không viết ra "Chứ"', () => {
    for (const comment of ['xin chứ', 'xin chử', 'xin chư', 'Xin chữ chứ', 'xin chữ chữ', 'xin chuwx', 'cho con xin chứ ạ', 'cho em xin chữ chứ ông ơi', 'xin ông chứ', 'viết cho con chứ ạ', 'xin một chứ', 'xinchữ', 'xin chu chu']) {
      expect({ comment, ...readWish(comment) }).toMatchObject({ comment, kind: 'ask', work: null });
    }
    for (const comment of ['xin chứ sao', 'xin chưa', 'con xin chưa được', 'chứ']) expect(readWish(comment)).toBeNull();
    for (const comment of ['xin chứ Lộc', 'xin chữ chứ Lộc', 'xin chuwx Lộc']) expect(readWish(comment)?.work?.name).toBe('Lộc');
  });

  it('chúc ông đồ thì được cảm ơn và được chữ, chúc người khác thì không nhầm', () => {
    for (const comment of ['Con chúc ông mạnh khỏe', 'con chuc ong manh khoe', 'chúc lão hạnh phúc', 'chúc thầy vui vẻ ạ', 'Chúc ông đồ năm mới an khang', 'chúc ông luôn trẻ',
      'mong ông luôn khỏe', 'ông giữ gìn sức khỏe nhé', 'chúc mừng năm mới thầy ạ', 'chúc ông mau hết bệnh']) {
      const wish = readWish(comment);
      expect({ comment, greets: wish?.greets }).toEqual({ comment, greets: true });
      expect(pickWork(wish, 0).name).toBeTruthy();
    }
    expect(pickWork(readWish('Con chúc ông mạnh khỏe'), 0).name).toBe('Thọ');
    expect(readWish('chúc ông mạnh khỏe, cho con xin chữ My')).toMatchObject({ greets: true, work: { name: 'My' } });
    for (const comment of ['chúc ông bà con mạnh khỏe', 'chúc ông nội sống lâu', 'chúc thầy cô mạnh khỏe', 'xin chữ chúc ông mạnh khỏe', 'mong ông viết cho con chữ An',
      'chúc cả nhà năm mới vui vẻ', 'ông khỏe không', 'chúc ông mau chết', 'chúc ông ế khách', 'xin chữ An']) {
      expect({ comment, greets: readWish(comment)?.greets }).toEqual({ comment, greets: undefined });
    }
  });

  it('nhận ra người giơ tay mà chưa nói muốn chữ gì', () => {
    for (const comment of ['con', 'Em', 'me', 'Cháu đi ạ', 'cho con nữa', 'cho em xin', 'emmm', 'ông viết cho cháu với']) {
      expect({ comment, hand: isRaisingHand(comment), wish: readWish(comment) }).toEqual({ comment, hand: true, wish: null });
    }
    for (const comment of ['em nhớ thầy', 'con cảm ơn ạ', 'em học', 'anh', 'hello', '']) expect(isRaisingHand(comment)).toBe(false);
  });

  it('không viết từ tục, từ xúc phạm dù được xin đích danh', () => {
    for (const comment of ['xin chữ ngu', 'xin chữ lồn', 'cho con xin chữ "chó đẻ"', 'xin chữ Đĩ', 'xin chữ óc chó', 'xin chu lon']) {
      expect(readWish(comment)).toBeNull();
    }
  });

  it('"xin" chuyện khác thì không bị viết thành chữ', () => {
    for (const comment of ['xin chào', 'xin chào ông', 'xin lỗi', 'xin link', 'xin link ạ', 'xin chao', 'xin follow', 'xin info', 'xin cảm ơn ông', 'xin số zalo', 'xin tên nhạc',
      'xin đi chơi', 'xin phép về', 'xin ngu', 'xin 100k', 'xin vía']) {
      expect({ comment, wish: readWish(comment) }).toEqual({ comment, wish: null });
    }
    expect(readWish('con xin học giỏi')).toMatchObject({ kind: 'wish', group: 'exam' });
  });

  it('nói về chữ mà không nêu chữ nào thì không bị viết nhầm', () => {
    for (const comment of ['xin chữ gì cũng được', 'xin chữ hợp với em', 'xin chữ cho mẹ', 'xin chữ ạ', 'xin chữ ký ông đồ', 'xin chữ 123']) {
      expect(readWish(comment)?.exact).toBeUndefined();
    }
  });

  it('chữ xin đích danh nào cũng vẽ được và đọc gọn trong 160 ký tự', () => {
    const { NAME_WORDS, COMPOUND_WORDS } = require('../lib/name-words.cjs');
    for (const { name, han, meaning } of [...NAME_WORDS, ...COMPOUND_WORDS]) {
      expect(name.split(' ').length).toBe([...han].length);
      expect(meaning.length).toBeGreaterThan(0);
      for (const char of han) expect(strokes[char]?.strokes.length).toBeGreaterThan(0);
      const { work } = readWish(`xin chữ ${name}`);
      for (const line of work.blessings) expect(composeSpeech('N'.repeat(26), work, line).length).toBeLessThanOrEqual(160);
    }
    const letters = 'aăâeêioôơuưyđ'.split('').flatMap((base) => (base === 'đ' ? [''] : ['', '\u0300', '\u0301', '\u0303', '\u0309', '\u0323'])
      .map((tone) => (base + tone).normalize('NFC')));
    expect([...letters, ...letters.map((char) => char.toUpperCase())].filter((char) => !latin[char]?.strokes.length)).toEqual([]);
    for (const name of ['Ế', 'Quỵt', 'Nghiêng', 'Thuận Buồm Xuôi Gió']) {
      for (const { y, size } of layoutWork({ kind: 'latin', name }, { latin }, 2000, 760)) {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + size).toBeLessThanOrEqual(760.01);
      }
    }
  });

  it('chỉ nói "xin chữ" vẫn được cho chữ', () => {
    expect(readWish('con xin chữ ạ')).toMatchObject({ kind: 'ask', group: 'peace' });
    expect(readWish('xin chu')).toMatchObject({ kind: 'ask', group: 'peace' });
  });

  const chatter = [
    'minh quen nhau', 'xin chào cả nhà', 'xin chao ca nha', 'thì ra là vậy', 'thi ra la vay', 'ăn cơm chưa',
    'đẹp quá', 'hello', 'chủ kênh ở đâu', 'chu oi', 'bài này tên gì', 'xin tên nhạc nền', 'mẹ ơi xem này',
    'đi học về rồi', '', '123', 'xin lỗi mọi người', 'muốn hỏi bác sĩ chút',
    'cầu thủ đội nào vậy', 'em làm công nhân', 'xin số điện thoại shop'
  ];
  for (const comment of chatter) {
    it(`"${comment}" không chiếm lượt`, () => expect(readWish(comment)).toBeNull());
  }
});

describe('chữ và lời khớp điều người xem xin', () => {
  const turns = (comment) => Array.from({ length: 60 }, () => {
    const wish = readWish(comment);
    const work = pickWork(wish, 0);
    return { work, text: composeSpeech('An', work, pickBlessing(work, wish)) };
  });
  const names = (comment) => [...new Set(turns(comment).map(({ work }) => work.name))].sort();

  it('xin khai báo hàm thì được từ khóa khai báo hàm, và lời nói rõ điều đó', () => {
    const asks = ['xin chữ khai báo hàm', 'xin chu khai bao ham', 'xin chữ hàm', 'Dev Python xin chữ khai báo hàm',
      'xin chữ hàm trong C#', 'khai báo hàm trong C', 'xin chữ hàm trong go'];
    for (const comment of asks) {
      for (const { work, text } of turns(comment)) {
        expect(work.type).toBe('Hàm, thủ tục');
        expect(['return', '=>', '->', 'lambda']).not.toContain(work.name);
        expect(text).toContain('để khai báo hàm');
      }
    }
    expect(names('Dev Python xin chữ khai báo hàm')).toEqual(['async def', 'def']);
    expect(readWish('cách khai báo hàm trong python')).toBeNull();
    expect(readWish('khai báo hàm trong java thế nào')).toBeNull();
    expect(readWish('xin chữ hằng').work.name).toBe('Hằng'); // Hằng là tên người
  });

  it('xin vòng lặp, rẽ nhánh thì được đúng loại, và lời nói rõ công dụng', () => {
    expect(names('xin chữ vòng lặp trong python')).toEqual(['for', 'while']);
    expect(names('Dev Python xin chữ if else')).toEqual(['elif', 'else', 'if']);
    expect(names('xin chữ do while')).toEqual(['do...while']);
    expect(readWish('xin chữ vòng lặp for trong java').work).toMatchObject({ lang: 'Java', name: 'for' });
    expect(readWish('xin chữ câu lệnh if trong C#').work).toMatchObject({ lang: 'C#', name: 'if' });
    for (const { work, text } of turns('xin chu vong lap')) {
      expect(work.type).toBe('Vòng lặp');
      expect(['break', 'continue', 'goto']).not.toContain(work.name);
      expect(text).toMatch(/, để [^.]*lặp/);
    }
    for (const { work } of turns('xin chữ rẽ nhánh')) expect(work.type).toBe('Rẽ nhánh');
    // Chữ ngắn trùng tiếng Việt gõ không dấu thì phải kèm ngôn ngữ.
    expect(readWish('xin chu do dat')).toMatchObject({ work: { name: 'Đạt' } });
    expect(readWish('vòng lặp for là gì')).toBeNull();
  });

  it('ngôn ngữ nào có vòng lặp, rẽ nhánh cũng có chữ tương ứng', () => {
    const langs = (type) => new Set(CODE_WORKS.filter((work) => work.type === type).map((work) => work.lang));
    const all = new Set(CODE_WORKS.map((work) => work.lang));
    expect([...all].filter((lang) => !langs('Rẽ nhánh').has(lang))).toEqual([]);
    expect([...all].filter((lang) => !langs('Vòng lặp').has(lang))).toEqual(['CSS']);
  });

  it('điều mong có chữ đúng nghĩa thì được đúng chữ đó', () => {
    expect(names('mong con bình tĩnh')).toEqual(['Nhẫn', 'Tâm']);
    expect(names('mong con kiên trì')).toEqual(['Chí', 'Nhẫn']);
    expect(names('Cầu tình duyên năm mới')).toEqual(['Duyên']);
    expect(names('mong giàu')).toEqual(['Lộc']);
    expect(names('cầu sức khỏe')).toEqual(['Thọ']);
    expect(names('mong xinh đẹp')).toEqual(['Mỹ']);
  });

  it('lời chúc hợp hoàn cảnh của người xin', () => {
    const said = (comment) => turns(comment).map(({ text }) => text).join('\n');
    expect(said('em là lập trình viên xin chữ')).not.toMatch(/Thuận vợ|phòng thi|thi cử/);
    expect(said('xin chữ sức khỏe')).not.toMatch(/ông bà cha mẹ/);
    expect(said('mong mẹ khỏe')).not.toMatch(/Chúc con ăn ngon/);
    expect(said('xin chữ thi bằng lái xe')).not.toMatch(/Đường học|phòng thi/);
  });

  it('chữ nào cũng được giải nghĩa', () => {
    for (const work of WORKS) {
      expect(work.meaning.length).toBeGreaterThan(0);
      for (const line of work.blessings) expect(composeSpeech('An', work, line)).toMatch(/ là /i);
    }
    for (const work of CODE_WORKS) expect(composeSpeech('An', work, work.blessings[0])).toMatch(/, (?:để|là kiểu) [^.]+\./);
  });
});

describe('chọn chữ', () => {
  it('đổi xu thành khổ giấy', () => {
    expect([0, 1, 4, 5, 19, 20, 99, 100, 5000].map(paperTier)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('cho đúng chữ được gọi tên', () => {
    expect(pickWork(readWish('xin chữ Nhẫn'), 0).id).toBe('nhan');
    expect(pickWork(readWish('xin chữ Đăng Khoa'), 3).id).toBe('dang-khoa');
  });

  it('khổ giấy quyết định số chữ, nhóm điều mong được giữ', () => {
    for (const group of GROUPS) {
      for (const [tier, size] of [[0, 1], [1, 1], [2, 1], [3, 2], [4, 4]]) {
        const work = pickWork({ kind: 'wish', group, work: null }, tier);
        expect(work.size).toBe(size);
        if (size === 1) expect(work.group).toBe(group);
      }
    }
    expect(pickWork(readWish('xin chữ Đăng Khoa'), 0).name).toBe('Đăng Khoa');
    expect(pickWork(readWish('cầu duyên'), 4).id).toBe('phong-dieu');
  });

  it('tránh chữ đã nhận trong buổi, hết chữ mới thì lặp lại', () => {
    const wish = { kind: 'wish', group: 'health', work: null };
    for (let i = 0; i < 20; i++) expect(pickWork(wish, 0, ['tho']).id).toBe('hieu');
    expect(['tho', 'hieu']).toContain(pickWork(wish, 0, ['tho', 'hieu']).id);
  });

  it('quà chưa kèm điều mong thì cho chữ Phúc', () => {
    expect(pickWork(null, 1).id).toBe('phuc');
    expect(pickWork(null, 3).id).toBe('an-khang');
    expect(pickWork(null, 4).id).toBe('phong-dieu');
  });
});

describe('kho chữ', () => {
  it('mã chữ không trùng, mỗi chữ có ít nhất ba lời khác nhau', () => {
    expect(BY_ID.size).toBe(WORKS.length);
    for (const work of WORKS) {
      expect(work.blessings.length).toBeGreaterThanOrEqual(3);
      expect(new Set(work.blessings).size).toBe(work.blessings.length);
    }
  });

  it('tên riêng có khoảng 20 lời tặng khác nhau, không hứa hẹn', () => {
    const { blessings } = readWish('My').work;
    expect(new Set(blessings).size).toBeGreaterThanOrEqual(20);
    for (const line of blessings) expect(line).not.toMatch(/linh thiêng|linh nghiệm|chắc chắn|ắt sẽ|đảm bảo|sẽ đỗ|giải hạn|vận hạn|công đức|phật/i);
  });

  it('mọi lời đọc đều dưới 160 ký tự với tên dài nhất', () => {
    const name = 'N'.repeat(26);
    for (const work of WORKS) {
      for (const blessing of work.blessings) {
        expect(composeSpeech(name, work, blessing).length).toBeLessThanOrEqual(160);
      }
    }
  });

  it('lời chúc không hứa hẹn kết quả hay sự linh nghiệm', () => {
    const banned = /linh thiêng|linh nghiệm|chắc chắn|ắt sẽ|đảm bảo|sẽ đỗ|giải hạn|vận hạn|công đức|phật/i;
    for (const work of WORKS) for (const line of work.blessings) expect(line).not.toMatch(banned);
  });

  it('mọi chữ đều có dữ liệu nét để vẽ', () => {
    for (const work of WORKS) {
      expect([...work.han].length).toBe(work.size);
      for (const char of work.han) {
        expect(strokes[char]?.strokes.length).toBeGreaterThan(0);
        expect(strokes[char].medians.length).toBe(strokes[char].strokes.length);
      }
    }
  });
});

describe('danh sách đối tượng', () => {
  it('mỗi đối tượng có chữ trong kho và có cách nhận ra', () => {
    expect(AUDIENCES.length).toBeGreaterThan(0);
    for (const audience of AUDIENCES) {
      expect(audience.works.every(Boolean)).toBe(true);
      expect(Boolean(audience.lang || keywords[audience.name])).toBe(true);
    }
    const names = new Set(AUDIENCES.map((audience) => audience.name));
    expect(Object.keys(keywords).filter((name) => !names.has(name))).toEqual([]);
  });

  // Câu mẫu không cho chữ trong gợi ý, có lý do.
  const EXCEPTIONS = new Set([
    'Bảo vệ, lao công, giúp việc',               // câu mẫu xin rõ "sức khỏe"
    'Người có lời lẽ tuyệt vọng',                // báo người trực live, không tự cho chữ
    'Người vào xem, chưa biết xin gì',           // bốc chung trong nhóm Bình an
    'Người xin chữ theo tên mình hoặc tên con',  // chữ Minh nay đã có trong kho
    'Người tặng quà lớn, khách quen'             // bức bốn chữ cần quà, bình luận suông chỉ được một chữ
  ]);
  it('câu bình luận mẫu của từng đối tượng được chữ mà danh sách gợi ý', () => {
    for (const { name, sample, words, code = [] } of AUDIENCES) {
      if (EXCEPTIONS.has(name)) continue;
      const wish = readWish(sample);
      if (wish.exact) continue; // xin đích danh thì được đúng chữ đó, không theo gợi ý
      for (let i = 0; i < 20; i++) {
        expect({ name, fits: [...words, ...code].includes(pickWork(wish, 0).name) }).toEqual({ name, fits: true });
      }
    }
  });

  it('lời riêng của đối tượng đủ ngắn để đọc và không hứa hẹn', () => {
    for (const { lines = {} } of AUDIENCES) {
      for (const line of Object.values(lines).flat()) {
        expect(composeSpeech('N'.repeat(26), BY_ID.get('phong-dieu'), line).length).toBeLessThanOrEqual(160);
        expect(line).not.toMatch(/linh thiêng|linh nghiệm|chắc chắn|đảm bảo|sẽ đỗ|sẽ khỏi|công đức|phật/i);
      }
    }
  });
});

describe('chữ lập trình', () => {
  it('chữ nào cũng đọc được trong 160 ký tự và nằm gọn trong giấy', () => {
    for (const work of CODE_WORKS) {
      expect(composeSpeech('N'.repeat(26), work, work.blessings[0]).length).toBeLessThanOrEqual(160);
      expect([...work.name].filter((char) => !latin[char])).toEqual([]);
      const placed = layoutWork(work, { latin }, 2000, 760);
      expect(placed.length).toBe([...work.name].filter((char) => char !== ' ').length);
      for (const { data, x, y, size } of placed) {
        expect(x).toBeGreaterThanOrEqual(-0.01);
        expect(x + (data.width / 1024) * size).toBeLessThanOrEqual(2000.01);
        expect(y).toBeGreaterThanOrEqual(-0.01);
        expect(y + size).toBeLessThanOrEqual(760.01);
      }
    }
  });

  it('gọi đúng từng chữ kèm tên ngôn ngữ thì được chữ của ngôn ngữ đó', () => {
    const missed = AUDIENCES.filter((audience) => audience.lang).flatMap(({ lang, sample }) => {
      const intro = sample.split(',')[0];
      return CODE_WORKS.filter((work) => work.lang === lang)
        .filter((work) => readWish(`${intro}, xin chữ ${work.name}`)?.work !== work).map((work) => work.id);
    });
    expect(missed).toEqual([]);
  });

  it('giữ nguyên chữ trên mọi khổ giấy, và không lặp chữ đã nhận khi còn chữ mới', () => {
    const wish = readWish('Em code Java, xin chữ final');
    for (const tier of [0, 1, 2, 3, 4]) expect(pickWork(wish, tier).name).toBe('final');
    const given = [];
    for (let i = 0; i < 32; i++) given.push(pickWork(readWish('Em code Java, xin chữ'), 0, given).id);
    expect(new Set(given).size).toBe(32);
    const functions = readWish('Dev Python xin chữ khai báo hàm');
    expect(pickWork(functions, 0, functions.works.map((work) => work.id)).type).toBe('Hàm, thủ tục');
  });

  it('xin hai tên một lúc thì cả hai lên chung một bức', () => {
    for (const [comment, name, han] of [
      ['cho con xin chữ khánh ly vs bích hà ạ', 'Khánh Ly, Bích Hà', '慶璃碧河'], ['hà my và phúc hoàng', 'Hà My, Phúc Hoàng', '河湄福黃'],
      ['Tuyết Nhi, Đắc Thuận', 'Tuyết Nhi, Đắc Thuận', ''], ['đắc thuận & tuyết nhi ạ', 'Đắc Thuận, Tuyết Nhi', ''], ['tuyết nhi đắc thuận ạ', 'Tuyết Nhi, Đắc Thuận', ''],
      ['Thảo Ngọc với khang Em đi thầy', 'Thảo Ngọc, Khang', '草玉康'], ['cho con xin chữ cho Minh và An', 'Minh, An', '明安'], ['xin chữ Nisa và Ken ạ', 'Nisa, Ken', '']
    ]) {
      const { work, exact } = readWish(comment);
      expect(work).toMatchObject({ name, han, names: name.split(', ') });
      for (const tier of [0, 1, 2, 3, 4]) expect(pickWork({ work, exact }, tier)).toBe(work);
      for (const line of work.blessings) expect(composeSpeech('N'.repeat(26), work, line).length).toBeLessThanOrEqual(160);
      expect(composeSpeech('Minh', work, work.blessings[0])).toContain(work.names.join(' và '));
    }
    expect(readWish('Tuyết Nhi, Đắc Thuận').work.id).toBe(readWish('Đắc Thuận & Tuyết Nhi').work.id);
    expect(composeSpeech('Minh', readWish('xin chữ Phúc, Lộc').work, 'Chúc con vui.')).toBe('Lão đồ tặng Minh hai chữ Phúc và Lộc, nghĩa là điều lành và tài lộc. Chúc con vui.');
  });

  it('một tên, lời mong hay chuyện trò thì không tách thành hai tên', () => {
    for (const comment of ['Lê Trần Phương Trinh', 'Hà My Phúc Hoàng', 'xin chữ Vy, Minh cảm ơn ông', 'cho con xin chữ MY, con cảm ơn', 'Xin chữ My, chúc ông khỏe',
      'tấn tài tấn lộc', 'xin chữ an lành và bình yên', 'xin chữ Phúc cho con Vy và con An', 'Hà, Vy ơi', 'bố và mẹ', 'anh và em', 'xin chữ Thảo Ngọc với thầy ạ', 'Nam, Hà Nội ạ']) {
      expect([comment, readWish(comment)?.work?.names]).toEqual([comment, undefined]);
    }
  });

  it('bức hai tên: mỗi tên một dòng quốc ngữ, chữ Hán có khoảng hở giữa hai tên', () => {
    const rows = layoutWork({ kind: 'latin', name: 'Nisa, Ken', names: ['Nisa', 'Ken'] }, { latin: load('latin') }, 2000, 760);
    expect(new Set(rows.map(({ y }) => Math.round(y))).size).toBe(2);
    expect(rows).toHaveLength(7); // không có dấu phẩy
    const work = { han: '草玉康', names: ['Thảo Ngọc', 'Khang'] };
    const [a, b, c] = layoutWork(work, { han: load('han') }, 2000, 500);
    expect(c.x - b.x).toBeGreaterThan((b.x - a.x) * 1.2);
    expect(c.x + c.size).toBeLessThanOrEqual(2000);
  });

  it('đọc bằng phiên âm', () => {
    const work = readWish('Em code JavaScript, xin chữ const').work;
    expect(composeSpeech('Minh', work, work.blessings[0])).toBe(
      'Lão đồ tặng Minh chữ con-xờ, để khai báo hằng số trong gia-va xờ-cờ-ríp. con-xờ là không gán lại. Chúc con giữ chí trước sau như một.');
  });
});
