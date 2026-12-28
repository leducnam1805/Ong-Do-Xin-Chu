import { describe, expect, it } from 'bun:test';
import thanks from '../lib/thanks.cjs';
import { TurnQueue, planTurn } from '../public/js/calligraphy-queue.js';

const { giftLabel, composeGiftThanks, composeLikeThanks } = thanks;

describe('lời cảm ơn', () => {
  it('gọi tên quà bằng tiếng Việt, quà lạ thì gọi chung', () => {
    expect(giftLabel('Rose')).toBe('bông hồng');
    expect(giftLabel('10x Rose')).toBe('10 bông hồng');
    expect(giftLabel('Quà thử')).toBe('quà thử');
    expect(giftLabel('2x GG')).toBe('2 món quà');
    expect(giftLabel('')).toBe('món quà');
  });

  it('quà càng lớn lời càng trọng, câu nào cũng đủ ngắn để đọc', () => {
    const lines = [1, 2, 3, 4].map((tier) => composeGiftThanks('N'.repeat(26), '999x Finger Heart', tier));
    expect(new Set(lines).size).toBe(4);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(160);
    expect(composeGiftThanks('Minh', 'Rose', 4)).toBe('Nổ hũ lộc rồi! Lão xin vái tạ Minh đã tặng bông hồng. Chúc Minh quanh năm lộc đầy nhà.');
    expect(composeGiftThanks('Minh', 'Rose', 1)).toBe('Lão cảm ơn Minh đã tặng bông hồng.');
  });

  it('tim được gộp lại, kể tên người thả nhiều nhất', () => {
    expect(composeLikeThanks(new Map([['Minh', 50]]))).toBe('Lão cảm ơn Minh đã thả 50 tim, mực thêm đậm rồi.');
    expect(composeLikeThanks(new Map([['An', 5], ['Hoa', 30], ['Vy', 15], ['Nam', 1]]))).toBe('Lão cảm ơn Hoa, Vy và 2 người nữa đã thả 51 tim, mực thêm đậm rồi.');
  });

  it('lời cảm ơn tim đi sau quà, trước lượt miễn phí, và bỏ qua khi đông người chờ', () => {
    const queue = new TurnQueue();
    const free = (user) => ({ type: 'calligraphy', user, tier: 0 });
    queue.add(free('a'));
    queue.add({ type: 'thanks', user: 'tim' });
    expect(queue.add({ type: 'thanks', user: 'tim nữa' })).toBe(false);
    queue.add({ type: 'calligraphy', user: 'quà', tier: 1 });
    expect(queue.upcoming(5).map((event) => event.user)).toEqual(['quà', 'a']);
    expect([queue.next(), queue.next(), queue.next()].map((event) => event.user)).toEqual(['quà', 'tim', 'a']);
    for (let i = 0; i < 8; i++) queue.add(free(`f${i}`));
    expect(queue.add({ type: 'thanks', user: 'tim' })).toBe(false);
    expect(planTurn({ type: 'thanks' }).mode).toBe('thanks');
  });
});
