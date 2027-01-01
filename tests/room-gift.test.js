import { describe, expect, it } from 'bun:test';
import roomGift from '../lib/room-gift.cjs';
import stock from '../lib/stock-voices.cjs';

const { GIFTS, ROOM_GIFT_LINES, RoomGiftClock, speechOf } = roomGift;
const MINUTE = 60000;

describe('đồng hồ tặng chữ cả phòng', () => {
  it('chữ một ô, lời đủ ngắn và đều được tạo giọng sẵn', () => {
    for (const gift of GIFTS) {
      expect(gift.work.size).toBe(1);
      expect(speechOf(gift)).toContain(gift.blessing);
    }
    for (const line of ROOM_GIFT_LINES) {
      expect(line.length).toBeLessThanOrEqual(160);
      expect(stock.stockLines()).toContain(line);
    }
  });

  it('tới giờ thì tặng, báo trước điều sẽ cầu, rồi đếm lại', () => {
    let now = 0;
    const given = [];
    const clock = new RoomGiftClock({ give: (gift) => given.push(gift.hope), now: () => now });
    const tick = () => clock.tick({ minutes: 2, watched: true });
    tick();
    expect(clock.view()).toEqual({ leftMs: 2 * MINUTE, hope: GIFTS[0].hope });
    now = 2 * MINUTE - 1;
    tick();
    expect(given).toEqual([]);
    now += 1;
    tick();
    tick();
    expect(given).toEqual([GIFTS[0].hope]);
    expect(clock.view()).toEqual({ leftMs: 2 * MINUTE, hope: GIFTS[1].hope });
  });

  it('tắt, hoặc không có màn hình nào mở, thì nghỉ; mở lại thì đếm từ đầu', () => {
    let now = 0;
    const given = [];
    const clock = new RoomGiftClock({ give: (gift) => given.push(gift), now: () => now });
    clock.tick({ minutes: 1, watched: true });
    now = 50000;
    clock.tick({ minutes: 1, watched: false });
    expect(clock.view()).toBeNull();
    now = 2 * MINUTE;
    clock.tick({ minutes: 0, watched: true });
    clock.tick({ minutes: 1, watched: true });
    expect(clock.view().leftMs).toBe(MINUTE);
    expect(given).toEqual([]);
  });
});
