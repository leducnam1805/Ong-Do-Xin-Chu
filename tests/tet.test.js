import { describe, expect, it } from 'bun:test';
import tet from '../lib/tet.cjs';
import roomGift from '../lib/room-gift.cjs';
import { countdownText, sceneOf } from '../public/js/tet-scene.js';

const { PHASES, TetClock, dayOf, numberWords, roomGifts, tetLines } = tet;
const vn = (text) => Date.parse(`${text}+07:00`);
const idOn = (text) => dayOf(vn(text))?.phase.id;

describe('ngày Tết', () => {
  it('đổi theo ngày, tính theo giờ Việt Nam', () => {
    expect(idOn('2026-12-01T12:00')).toBeUndefined();
    expect(idOn('2027-01-01T14:00')).toBe('gan-tet');
    expect(idOn('2027-01-08T00:00')).toBe('thang-chap');
    expect(idOn('2027-01-29T23:59')).toBe('thang-chap');
    expect(idOn('2027-01-30T00:00')).toBe('ong-tao');
    expect(idOn('2027-01-31T00:00')).toBe('giap-tet');
    expect(idOn('2027-02-05T23:59')).toBe('giao-thua');
    expect(idOn('2027-02-06T00:00')).toBe('mung-1');
    expect(idOn('2027-02-08T12:00')).toBe('mung-3');
    expect(idOn('2027-02-09T12:00')).toBe('du-xuan');
    expect(idOn('2027-02-20T12:00')).toBe('ram-gieng');
    expect(idOn('2027-02-21T00:00')).toBeUndefined();
    expect(idOn('2028-01-19T12:00')).toBe('ong-tao');
  });

  it('các ngày nối liền nhau, không hở không chồng', () => {
    for (let i = 1; i < PHASES.length; i++) expect(PHASES[i].from).toBe(PHASES[i - 1].to + 1);
  });

  it('viết số thành chữ', () => {
    expect([1, 5, 10, 15, 21, 24, 35, 36].map(numberWords))
      .toEqual(['một', 'năm', 'mười', 'mười lăm', 'hai mươi mốt', 'hai mươi bốn', 'ba mươi lăm', 'ba mươi sáu']);
  });

  it('mọi chữ có trong kho, câu đọc dưới 160 ký tự, có sẵn cho hôm nay và ngày mai', () => {
    for (const { gifts } of PHASES) for (const { work, hope } of gifts) {
      expect(work).toBeDefined();
      expect(hope.length).toBeLessThanOrEqual(15);
    }
    for (let day = vn('2026-12-08T12:00'); day < vn('2027-02-21T00:00'); day += 86400000) {
      for (const line of tetLines(day)) expect(line.length).toBeLessThanOrEqual(160);
    }
    const eve = tetLines(vn('2027-02-05T12:00'));
    expect(eve).toContain('Mùng một Tết! Lão mừng tuổi cả nhà một chữ.');
    expect(tetLines(vn('2027-01-01T12:00'))[0]).toBe('Còn ba mươi sáu ngày nữa là Tết! Lão viết tặng cả nhà một chữ.');
  });

  it('xen chữ ngày Tết với chữ thường ngày', () => {
    expect(roomGifts(null)).toBe(roomGift.GIFTS);
    const gifts = roomGifts(dayOf(vn('2027-01-30T12:00')));
    expect(gifts.map((gift) => Boolean(gift.intro)).slice(0, 4)).toEqual([true, false, true, false]);
    expect(gifts.filter((gift) => !gift.intro)).toEqual(roomGift.GIFTS);
  });
});

describe('đồng hồ Tết', () => {
  const start = (text) => {
    const world = { now: vn(text), years: 0, changes: 0 };
    world.clock = new TetClock({ now: () => world.now, newYear: () => { world.years += 1; }, changed: () => { world.changes += 1; } });
    return world;
  };

  it('đúng nửa đêm mừng năm mới một lần', () => {
    const world = start('2027-02-05T23:59:58');
    for (let i = 0; i < 6; i++, world.now += 1000) world.clock.tick(true);
    expect(world.years).toBe(1);
    expect(world.changes).toBe(2);
    expect(world.clock.view()).toMatchObject({ id: 'mung-1', big: 'Đinh Mùi', night: true });
  });

  it('bật lên sau giao thừa, hoặc đang tắt, thì không mừng', () => {
    const late = start('2027-02-06T00:00:05');
    late.clock.tick(true);
    const off = start('2027-02-05T23:59:59');
    off.clock.tick(false);
    off.now += 2000;
    off.clock.tick(true);
    expect([late.years, off.years]).toEqual([0, 0]);
  });

  it('xem thử giao thừa thì qua năm mới, ba phút sau về ngày thật', () => {
    const world = start('2027-01-01T14:00');
    world.clock.tick(true);
    expect(world.clock.view()).toMatchObject({ label: 'Tết Đinh Mùi còn', big: '36 ngày', preview: false });
    world.clock.preview('giao-thua');
    expect(countdownText(world.clock.view(), world.clock.view().leftMs)).toBe('00:00:30');
    for (let i = 0; i < 200; i++, world.now += 1000) world.clock.tick(true);
    expect(world.years).toBe(1);
    expect(world.clock.view()).toMatchObject({ id: 'gan-tet', preview: false });
    expect(() => world.clock.preview('la')).toThrow();
  });

  it('xem thử được cả khi đang tắt, và ngày nào cũng vẽ được', () => {
    const world = start('2027-06-01T12:00');
    world.clock.tick(false);
    expect(world.clock.view()).toBeNull();
    for (const { id } of PHASES) {
      world.clock.preview(id);
      expect(world.clock.view().id).toBe(id);
      if (id !== 'gan-tet') expect(sceneOf(world.clock.view())).toContain('<g');
    }
    world.clock.preview('');
    expect(world.clock.view()).toBeNull();
  });
});
