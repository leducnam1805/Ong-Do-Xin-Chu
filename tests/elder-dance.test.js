import { describe, expect, it, jest } from 'bun:test';
import { DANCES, DanceTurns, GIFT_DANCES, pickDance } from '../public/js/elder-dance.js';
import { ElderBody } from '../public/js/elder-body.js';
import { MOVES, through } from '../public/js/elder-moves.js';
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

  it('điệu nào cũng có động tác, và chuyển động liền mạch suốt 6 giây', () => {
    for (const id of ids) {
      const body = new ElderBody(MOVES[id]);
      let before = null, farthest = 0;
      for (let frame = 0; frame <= 360; frame++) {
        const shape = body.advance(frame / 60).draw();
        expect(JSON.stringify(shape)).not.toMatch(/NaN|Infinity/);
        const { at } = body;
        const now = [...shape.left.at, ...shape.right.at, ...shape.legs.flatMap(({ foot }) => foot.slice(0, 2)), at.X, at.Y];
        // Quay đầu thì tay chân vốn đi rất nhanh; cú đấm nhanh nhất khoảng 61 mỗi khung hình, hơn nữa là nhảy cóc.
        if (before && id !== 'quaydau') farthest = Math.max(farthest, ...now.map((x, i) => Math.abs(x - before[i])));
        before = now;
      }
      expect({ id, smooth: farthest < 65 }).toEqual({ id, smooth: true });
    }
  });

  it('máy vẽ nhanh hay chậm thì tới cùng lúc vẫn ra cùng một dáng', () => {
    const fast = new ElderBody(MOVES.lac), slow = new ElderBody(MOVES.lac);
    for (let i = 1; i <= 180; i++) fast.advance(i / 60);
    for (let i = 1; i <= 45; i++) slow.advance(i / 15);
    expect(slow.draw()).toEqual(fast.draw());
  });

  it('lộn nhào và đấm bốc hướng ra người xem, không đổ sang bên', () => {
    const roll = new ElderBody(MOVES.lon), punch = new ElderBody(MOVES.damboc);
    let turned = 0, tilted = 0, back = false, under = false;
    const fists = new Set();
    for (let frame = 0; frame <= 360; frame++) {
      const shape = roll.advance(frame / 60).draw();
      turned = Math.max(turned, roll.at.pit);
      tilted = Math.max(tilted, Math.abs(roll.at.rot));
      back ||= Boolean(shape.ball?.hair); // giữa vòng thì thấy lưng
      under ||= Boolean(shape.under); // cuối vòng thì hai chân hướng ra màn hình
      const { left, right } = punch.advance(frame / 60).draw();
      if (left.fist) fists.add('trái');
      if (right.fist) fists.add('phải');
    }
    expect({ turned: Math.round(turned), tilted, back, under, fists: fists.size }).toEqual({ turned: 360, tilted: 0, back: true, under: true, fists: 2 });
  });

  it('đổi tư thế không đi vọt quá mốc', () => {
    for (let beat = 0; beat <= 3; beat += 0.05) {
      const value = through(beat, [[0, 0], [1, 1], [2, 1], [3, 0]]);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
