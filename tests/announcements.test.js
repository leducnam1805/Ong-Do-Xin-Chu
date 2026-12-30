import { describe, expect, it } from 'bun:test';
import announcements from '../lib/announcements.cjs';
import calligraphy from '../lib/calligraphy.cjs';

const { ANNOUNCEMENTS, composeAnnouncement } = announcements;
const top = ['Trạng nguyên', 'Bảng nhãn', 'Thám hoa'].map((title) => ({ title, name: 'N'.repeat(26) }));
const verses = Object.values(ANNOUNCEMENTS).flatMap((item) => item.verses);

// Thanh bằng là không dấu hoặc dấu huyền.
const isLevel = (word) => !/[\u0301\u0303\u0309\u0323]/.test(word.normalize('NFD'));
const words = (line) => line.match(/[\p{L}\p{M}]+/gu);

describe('lời với cả phòng', () => {
  it('câu nào cũng đủ ngắn để đọc trọn, kể cả khi ba người đầu bảng tên dài', () => {
    for (const kind of Object.keys(ANNOUNCEMENTS)) {
      for (let turn = 0; turn < 6; turn++) {
        const { text, giftText, verse, work } = composeAnnouncement(kind, top, turn);
        expect(text.length).toBeLessThanOrEqual(160);
        expect(giftText.length).toBeLessThanOrEqual(160);
        expect(giftText).toStartWith('Lão đồ tặng cả nhà ');
        expect(giftText).toContain(verse.replace('\n', ' '));
        expect(calligraphy.WORKS).toContain(work);
      }
    }
  });

  it('thơ đúng thể lục bát: sáu tám chữ, đúng luật bằng trắc', () => {
    expect(new Set(verses).size).toBe(verses.length);
    for (const verse of verses) {
      const [six, eight] = verse.split('\n').map(words);
      expect([six.length, eight.length]).toEqual([6, 8]);
      expect([1, 3, 5].map((i) => isLevel(six[i]))).toEqual([true, false, true]);
      expect([1, 3, 5, 7].map((i) => isLevel(eight[i]))).toEqual([true, false, true, true]);
    }
  });

  it('bảng vàng còn trống thì mời người xem ghi tên, và vẫn tặng chữ', () => {
    const { text, work } = composeAnnouncement('honors', [], 0);
    expect(text).toContain('còn trống');
    expect(work.name).toBe('Đăng Khoa');
  });
});
