import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { DANCES } from '../public/js/elder-dance.js';
import { GiftSoundCounter, LEVELS, SOUND_SETS, danceSound, levelOf, levelSound, pickSet } from '../public/js/gift-sounds.js';

describe('tiếng tim và quà', () => {
  it('đủ file cho mọi bộ, mọi mốc và mọi điệu nhảy', () => {
    const urls = [...SOUND_SETS.flatMap(({ id }) => LEVELS.map((_, level) => levelSound(id, level))), ...DANCES.map(({ id }) => danceSound(id))];
    expect(urls.length).toBe(23);
    for (const url of urls) expect(existsSync(path.join(import.meta.dir, '../public', url))).toBe(true);
  });

  it('chọn đúng mốc theo số xu', () => {
    expect([1, 5, 9, 10, 19, 20, 99, 100, 5000].map((coins) => LEVELS[levelOf(coins)].id))
      .toEqual(['1-xu', '1-xu', '1-xu', '10-xu', '10-xu', '20-xu', '20-xu', 'no-hu', 'no-hu']);
  });

  it('một chuỗi quà chỉ có tiếng khi lên mốc mới', () => {
    const counter = new GiftSoundCounter();
    expect([1, 2, 9, 10, 15, 20, 100, 120].map((coins) => counter.gift('hoa', coins))).toEqual([1, -1, -1, 2, -1, 3, 4, -1]);
    expect(counter.gift('khác', 1)).toBe(1);
  });

  it('đếm tim riêng từng người, đủ 50 thì có tiếng rồi đếm lại', () => {
    const counter = new GiftSoundCounter();
    expect([15, 15, 15].map((count) => counter.like('An', count))).toEqual([-1, -1, -1]);
    expect(counter.like('Bình', 15)).toBe(-1);
    expect(counter.like('An', 15)).toBe(0);
    expect(counter.like('An', 39)).toBe(-1);
    expect(counter.like('An', 1)).toBe(0);
  });

  it('dùng đúng bộ đã chọn, còn lại thì ngẫu nhiên cả hai bộ', () => {
    for (const { id } of SOUND_SETS) expect(pickSet(id)).toBe(id);
    for (const setting of ['random', undefined, 'x']) expect([0, 0.99].map((value) => pickSet(setting, () => value))).toEqual(['a', 'b']);
  });
});
