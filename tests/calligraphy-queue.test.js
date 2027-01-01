import { describe, expect, it } from 'bun:test';
import { TurnQueue, planTurn, QUICK_FROM, CROWDED_ABOVE } from '../public/js/calligraphy-queue.js';

const single = { id: 'dat', size: 1 };
const free = (user) => ({ type: 'calligraphy', user, tier: 0, work: single });
const gift = (user, tier) => ({ type: 'calligraphy', user, tier, work: single });
const drain = (queue) => {
  const order = [];
  for (let event = queue.next(); event; event = queue.next()) order.push(event.user);
  return order;
};

describe('hàng chờ xin chữ', () => {
  it('40 người xin cùng lúc thì quà vẫn lên trước, đúng thứ tự', () => {
    const queue = new TurnQueue();
    for (let i = 0; i < 40; i++) queue.add(free(`f${i}`));
    queue.add(gift('nho', 1));
    queue.add(gift('lon', 4));
    queue.add(gift('nho sau', 1));
    expect(queue.length).toBe(43);
    expect(drain(queue)).toEqual(['lon', 'nho', 'nho sau', ...Array.from({ length: 40 }, (_, i) => `f${i}`)]);
    expect(queue.length).toBe(0);
  });

  it('đầy hàng thì từ chối lượt miễn phí nhưng không bao giờ bỏ quà', () => {
    const queue = new TurnQueue({ maxFree: 1 });
    expect(queue.add(free('a'))).toBe(true);
    expect(queue.add(free('b'))).toBe(false);
    for (let i = 0; i < 60; i++) expect(queue.add(gift(`g${i}`, 1))).toBe(true);
    expect(queue.length).toBe(61);
  });

  it('đổi chữ của lượt đang chờ mà giữ nguyên chỗ, và đếm đúng số người trước', () => {
    const queue = new TurnQueue();
    for (const user of ['a', 'b', 'c']) queue.add({ ...free(user), id: user, points: 10 });
    queue.add({ type: 'announce', user: 'Cả Nhà' });
    queue.add({ ...gift('quà', 2), id: 'quà' });
    expect(queue.ahead('b')).toBe(2);
    expect(queue.change('b', { type: 'changeWork', id: 'moi', user: 'b', tier: 0, points: 0, work: { id: 'my', size: 1 } })).toBe(true);
    expect(queue.free[1]).toMatchObject({ id: 'b', type: 'calligraphy', points: 10, work: { id: 'my' } });
    expect(queue.change('quà', free('quà'))).toBe(false);
    expect(queue.ahead('không có')).toBe(-1);
    expect(drain(queue)).toEqual(['Cả Nhà', 'quà', 'a', 'b', 'c']);
  });

  it('viết nhanh rồi vẫn cảm ơn tim, chỉ bỏ khi thật đông', () => {
    const queue = new TurnQueue();
    const thanks = { type: 'thanks', user: 'Cả Nhà' };
    for (let i = 0; i < CROWDED_ABOVE; i++) queue.add(free(`f${i}`));
    expect(queue.add(thanks)).toBe(true);
    queue.next();
    queue.add(free('thêm'));
    expect(queue.add(thanks)).toBe(false);
  });

  it('lời với cả phòng đi trước quà và không tính là người chờ', () => {
    const queue = new TurnQueue();
    queue.add(gift('lon', 4));
    queue.add({ type: 'announce', user: 'Cả Nhà' });
    queue.add(free('a'));
    expect(queue.upcoming(5).map((event) => event.user)).toEqual(['lon', 'a']);
    expect(drain(queue)).toEqual(['Cả Nhà', 'lon', 'a']);
  });
});

describe('nhịp của lượt', () => {
  it('chỉ rút ngắn lượt miễn phí khi có từ hai người chờ', () => {
    expect(QUICK_FROM).toBe(2);
    expect(planTurn(free('a'), 1).mode).toBe('full');
    expect(planTurn(free('a'), 2).mode).toBe('quick');
    expect(planTurn({ tier: 0, work: { size: 4 } }, 2).mode).toBe('quick');
    expect(planTurn(gift('a', 1), 40).mode).toBe('full');
  });

  it('bức nhiều chữ có thời lượng riêng, xướng danh không viết chữ', () => {
    expect(planTurn({ tier: 3, work: { size: 2 } }).mode).toBe('pair');
    expect(planTurn({ tier: 4, work: { size: 4 } }).mode).toBe('grand');
    expect(planTurn({ tier: 4, work: { size: 1, kind: 'code' } }).mode).toBe('pair');
    expect(planTurn({ tier: 0, work: null }).mode).toBe('spoken');
    expect(planTurn(free('a')).end).toBe(18000);
  });

  it('các mốc luôn đi tới', () => {
    for (const event of [free('a'), { tier: 3, work: { size: 2 } }, { tier: 4, work: { size: 4 } }, { work: null }]) {
      const { prepare, write, give, hang, end } = planTurn(event, 0);
      expect([prepare, write, give, hang, end]).toEqual([prepare, write, give, hang, end].sort((a, b) => a - b));
    }
  });
});
