import { describe, expect, it, jest } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DANCES, DanceTurns, GIFT_DANCES, pickDance } from '../public/js/elder-dance.js';
import { LEVELS } from '../public/js/gift-sounds.js';

const ids = DANCES.map(({ id }) => id);
const shared = ids.filter((id) => id !== 'lon'); // điệu hôn gió không nằm trong phần ngẫu nhiên

describe('ông đồ nhảy khi nổ hũ', () => {
  it('nhảy đúng điệu đã chọn, tắt thì không nhảy', () => {
    for (const id of ids) expect(pickDance(id, id)).toBe(id);
    expect(pickDance('off')).toBe('');
  });

  it('ngẫu nhiên thì đủ mọi điệu chung và không lặp điệu vừa nhảy; chưa có cài đặt hay mã lạ cũng vậy', () => {
    for (const setting of ['random', undefined, 'khong_co']) {
      expect(new Set(shared.map((_, i) => pickDance(setting, '', () => i / shared.length)))).toEqual(new Set(shared));
      for (const last of ids) for (const value of [0, 0.99]) expect(pickDance(setting, last, () => value)).not.toBe(last);
    }
  });

  it('quà 1, 10, 20 xu có điệu riêng', () => {
    expect(GIFT_DANCES.map(({ key, level, dance }) => [key, LEVELS[level].coins, dance]))
      .toEqual([['roseDance', 1, 'lon'], ['dance10', 10, 'lac'], ['dance20', 20, 'quay']]);
  });

  it('quà dồn dập: mốc cao đổi ngay, còn lại gộp một lượt, nhường hũ lộc', () => {
    jest.useFakeTimers();
    try {
      const danced = [];
      let jar = false;
      const turns = new DanceTurns({ start: (level) => danced.push(level), busy: () => jar });
      expect(turns.add(1)).toBe(true);
      for (let i = 0; i < 5; i++) expect(turns.add(1)).toBe(false);
      jest.advanceTimersByTime(7000);
      expect(danced).toEqual([1, 1]);
      jest.advanceTimersByTime(7000);
      expect(danced).toEqual([1, 1]);

      turns.add(1);
      turns.add(2); // cùng một chuỗi quà lên mốc
      turns.add(3);
      turns.add(1);
      turns.add(2);
      jest.advanceTimersByTime(20000);
      expect(danced).toEqual([1, 1, 1, 2, 3, 2]);

      turns.add(1);
      jar = true;
      turns.stop();
      turns.add(3);
      jest.advanceTimersByTime(20000);
      expect(danced).toHaveLength(7);
      jar = false;
      turns.next();
      expect(danced.at(-1)).toBe(3);
      turns.stop();
    } finally {
      jest.useRealTimers();
    }
  });

  it('người tặng trong lúc đang nhảy đều được nhớ cho lượt sau, không trùng tên', () => {
    jest.useFakeTimers();
    try {
      const kissed = [];
      const turns = new DanceTurns({ start: (level, givers) => kissed.push(givers.map(({ user }) => user)), busy: () => false });
      for (const user of ['Lan', 'Minh', 'Tú', 'Minh']) turns.add(1, [{ user }]);
      jest.advanceTimersByTime(20000);
      expect(kissed).toEqual([['Lan'], ['Minh', 'Tú']]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('điệu nào cũng có chuyển động trong file hình', () => {
    const svg = readFileSync(path.join(import.meta.dir, '../public/assets/ong-do/ong-do-nhay.svg'), 'utf8');
    for (const id of ids) expect(svg).toContain(`[data-dance="${id}"]`);
  });
});
