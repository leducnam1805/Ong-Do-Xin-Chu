import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DANCES, pickDance } from '../public/js/elder-dance.js';

const ids = DANCES.map(({ id }) => id);

describe('ông đồ nhảy khi nổ hũ', () => {
  it('nhảy đúng điệu đã chọn, tắt thì không nhảy', () => {
    for (const id of ids) expect(pickDance(id, id)).toBe(id);
    expect(pickDance('off')).toBe('');
  });

  it('ngẫu nhiên thì đủ ba điệu và không lặp điệu vừa nhảy; chưa có cài đặt hay mã lạ cũng vậy', () => {
    for (const setting of ['random', undefined, 'khong_co']) {
      expect(new Set([0, 0.5, 0.99].map((value) => pickDance(setting, '', () => value)))).toEqual(new Set(ids));
      for (const last of ids) for (const value of [0, 0.99]) expect(pickDance(setting, last, () => value)).not.toBe(last);
    }
  });

  it('điệu nào cũng có chuyển động trong file hình', () => {
    const svg = readFileSync(path.join(import.meta.dir, '../public/assets/ong-do/ong-do-nhay.svg'), 'utf8');
    for (const id of ids) expect(svg).toContain(`[data-dance="${id}"]`);
  });
});
