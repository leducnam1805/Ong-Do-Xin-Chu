import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import calligraphy from '../lib/calligraphy.cjs';

const { WORKS, GROUPS, BY_ID, readWish, paperTier, pickWork, composeSpeech } = calligraphy;
const strokes = JSON.parse(readFileSync(new URL('../public/assets/han/strokes.json', import.meta.url), 'utf8'));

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
    ['xin chữ Nhẫn', 'nhan'], ['Cho con xin chữ Phúc ạ', 'phuc'], ['xin chu tam gi cung duoc', undefined],
    ['xin chu phuc', 'phuc'], ['ông đồ ơi cho cháu chữ Tài lộc', 'loc'], ['xin chữ Hoà', 'hoa'],
    ['xin chữ Đăng Khoa', 'dang-khoa'], ['xin ong chu an', 'an'], ['xin chữ Đỗ', 'dat']
  ];
  for (const [comment, id] of named) {
    it(`"${comment}" gọi chữ ${id}`, () => expect(readWish(comment)?.work?.id).toBe(id));
  }

  it('chỉ nói "xin chữ" vẫn được cho chữ', () => {
    expect(readWish('con xin chữ ạ')).toMatchObject({ kind: 'ask', group: 'peace' });
    expect(readWish('xin chu')).toMatchObject({ kind: 'ask', group: 'peace' });
  });

  const chatter = [
    'minh quen nhau', 'xin chào cả nhà', 'xin chao ca nha', 'thì ra là vậy', 'thi ra la vay', 'ăn cơm chưa',
    'đẹp quá', 'hello', 'chủ kênh ở đâu', 'chu oi', 'bài này tên gì', 'xin tên nhạc nền', 'mẹ ơi xem này',
    'đi học về rồi', '', '123', 'xin lỗi mọi người'
  ];
  for (const comment of chatter) {
    it(`"${comment}" không chiếm lượt`, () => expect(readWish(comment)).toBeNull());
  }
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
    expect(pickWork(readWish('xin chữ Đăng Khoa'), 0)).toMatchObject({ size: 1, group: 'exam' });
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
  it('mã chữ không trùng, mỗi chữ có ba lời khác nhau', () => {
    expect(BY_ID.size).toBe(WORKS.length);
    for (const work of WORKS) expect(new Set(work.blessings).size).toBe(3);
  });

  it('mọi lời đọc đều dưới 160 ký tự với tên dài nhất', () => {
    const name = 'N'.repeat(26);
    for (const work of WORKS) {
      for (const blessing of work.blessings) {
        expect(composeSpeech(name, work, blessing).full.length).toBeLessThanOrEqual(160);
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
