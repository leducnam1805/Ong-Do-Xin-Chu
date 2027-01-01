import { describe, expect, it } from 'bun:test';
import greeterLib from '../lib/greeter.cjs';
import { BUSY_GAP_MS, GreetingSlot, QUIET_GAP_MS } from '../public/js/greeting-slot.js';

const { GREETING_LINES, Greeter, composeNamedLine, composeWelcome } = greeterLib;

describe('trợ lý chào khách', () => {
  it('gọi tên vài người, còn lại đếm số', () => {
    expect(composeWelcome(['Lan'], 1)).toBe('Em chào Lan!');
    expect(composeWelcome(['Lan', 'tuan_kiet', 'Hà', 'Vy'], 6)).toBe('Em chào Lan, tuan kiet và 4 bạn nữa!');
    expect(composeWelcome([], 1)).toBe('Em chào bạn mới vào!');
    expect(composeWelcome([], 4)).toBe('Em chào 4 bạn mới vào!');
  });

  it('câu chào đủ ngắn để máy đọc trọn', () => {
    const longest = composeNamedLine(['N'.repeat(26), 'M'.repeat(26), 'Lan']);
    for (const line of [...GREETING_LINES, longest]) expect(line.length).toBeLessThanOrEqual(160);
    expect(longest).not.toContain('Lan');
    expect(composeNamedLine([])).toBe('');
  });

  it('gộp người vào gần nhau, người vừa vào được gọi trước, 10 phút không chào lại', () => {
    let now = 1000;
    const groups = [];
    const greeter = new Greeter({ greet: (group) => groups.push(group), now: () => now });
    expect(greeter.arrive({ key: 'a', name: 'Lan' })).toBe(true);
    greeter.arrive({ key: 'b', name: '' });
    greeter.arrive({ key: 'c', name: 'Hà' });
    expect(greeter.arrive({ key: 'a', name: 'Lan' })).toBe(false);
    expect(groups).toHaveLength(0);
    greeter.flush();
    expect(groups).toEqual([{ names: ['Hà', 'Lan'], total: 3, line: GREETING_LINES[0] }]);
    now += 9 * 60000;
    expect(greeter.arrive({ key: 'a', name: 'Lan' })).toBe(false);
    now += 2 * 60000;
    expect(greeter.arrive({ key: 'a', name: 'Lan' })).toBe(true);
    greeter.clear();
  });
});

describe('khe cho lời chào', () => {
  const make = () => {
    const clock = { now: 0 };
    return { clock, slot: new GreetingSlot(() => clock.now) };
  };

  it('lúc vắng đọc ngay, câu sau cách một quãng', () => {
    const { clock, slot } = make();
    slot.hold({ text: 'một' });
    expect(slot.take({ busy: false }).text).toBe('một');
    expect(slot.take({ busy: false })).toBeNull();
    slot.hold({ text: 'hai' });
    expect(slot.take({ busy: false })).toBeNull();
    clock.now = QUIET_GAP_MS;
    expect(slot.take({ busy: false }).text).toBe('hai');
  });

  it('lời chào chung không đẩy lời chào khách quen ra, trừ khi câu đó đã để lâu', () => {
    const { clock, slot } = make();
    slot.hold({ text: 'quen', regular: true });
    slot.hold({ text: 'chung' });
    expect(slot.take({ busy: true }).text).toBe('quen');
    clock.now = BUSY_GAP_MS;
    slot.hold({ text: 'quen', regular: true });
    clock.now += 31000;
    slot.hold({ text: 'chung' });
    expect(slot.take({ busy: true }).text).toBe('chung');
  });

  it('lúc đông thưa hơn, bỏ câu có tên và câu để lâu', () => {
    const { clock, slot } = make();
    slot.hold({ text: 'Em chào Lan!', named: true });
    expect(slot.take({ busy: true })).toBeNull();
    expect(slot.take({ busy: false })).toBeNull();
    slot.hold({ text: 'một' });
    expect(slot.take({ busy: true }).text).toBe('một');
    clock.now = BUSY_GAP_MS - 1;
    slot.hold({ text: 'hai' });
    expect(slot.take({ busy: true })).toBeNull();
    clock.now += 31000;
    expect(slot.take({ busy: true })).toBeNull();
  });
});
