import { describe, expect, it } from 'bun:test';
import readAloud from '../lib/read-aloud.cjs';
import calligraphy from '../lib/calligraphy.cjs';

const { composeReading } = readAloud;
const read = (comment, name = 'Minh') => {
  const wish = calligraphy.readWish(comment);
  return composeReading(name, comment, { wish, work: calligraphy.pickWork(wish, 0) });
};

describe('đọc bình luận của người xin', () => {
  it('đọc tên rồi đọc đúng lời họ viết', () => {
    expect(read('Cầu cho bố mẹ luôn mạnh khỏe')).toBe('Minh nhắn lão, Cầu cho bố mẹ luôn mạnh khỏe.');
    expect(read('XIN CHỮ THI ĐỖ')).toBe('Minh nhắn lão, xin chữ thi đỗ.');
    expect(composeReading('Minh', '')).toBe('');
  });

  it('phiên âm tên ngôn ngữ và từ khóa', () => {
    expect(read('Em code JavaScript, xin chữ const')).toBe('Minh nhắn lão, Em code gia-va xờ-cờ-ríp, xin chữ con-xờ.');
    expect(read('Em code C++, xin chữ std::string')).toContain('xê cộng cộng, xin chữ ét-ti-đi xờ-trinh');
    expect(read('xin chữ if else trong C#')).toBe('Minh nhắn lão, xin chữ íp eo-xờ trong xê sáp.');
    expect(read('Em code CSS, xin chữ @media')).toContain('mi-đi-a');
  });

  it('không đọc link, số liên hệ và lời tục', () => {
    for (const comment of ['xin chữ, zalo 0912345678', 'xin chữ, gọi 0 9 1 2 3 4 5 6 7 8', 'xin chữ, vào shop.vn', 'xin chữ https://a.xyz',
      'xin chữ đcm', 'xin chữ cho thằng ngu', 'em không muốn sống nữa, xin chữ']) {
      expect({ comment, said: read(comment) }).toEqual({ comment, said: '' });
    }
    expect(read('xin chữ 100 điểm')).not.toBe('');
    expect(read('Xin chữ mừng thọ ông nội 80 tuổi')).not.toBe('');
  });

  it('câu mẫu của mọi đối tượng đều đọc được trong 160 ký tự', () => {
    for (const { name, sample } of calligraphy.AUDIENCES) {
      if (name === 'Người có lời lẽ tuyệt vọng') continue;
      const said = read(sample, 'N'.repeat(26));
      expect({ name, ok: said.length > 0 && said.length <= 160 }).toEqual({ name, ok: true });
    }
    expect(read(`mong ${'gia đình bình an, '.repeat(6)}`, 'N'.repeat(26)).length).toBeLessThanOrEqual(160);
  });
});
