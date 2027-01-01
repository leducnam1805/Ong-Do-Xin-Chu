import { describe, expect, it } from 'bun:test';
import stock from '../lib/stock-voices.cjs';
import { composeAnnouncement } from '../lib/announcements.cjs';
import thanks from '../lib/thanks.cjs';

const { stockLines, createStockVoices } = stock;

describe('giọng tạo sẵn', () => {
  it('có đủ lời cảm ơn tim và mọi lượt của lời với cả phòng, câu nào cũng đủ ngắn', () => {
    const lines = stockLines();
    for (const line of thanks.LIKE_THANKS) expect(lines).toContain(line);
    for (const kind of ['opening', 'ink', 'closing', 'honors']) {
      for (let turn = 0; turn < 20; turn++) {
        const { text, giftText } = composeAnnouncement(kind, [], turn);
        expect(lines).toContain(text);
        expect(lines).toContain(giftText);
      }
    }
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(160);
  });

  it('tạo từng câu khi máy rảnh, lỗi thì thử lại, đổi giọng thì làm lại', async () => {
    let idle = false;
    let voice = 'a';
    const made = [];
    const voices = createStockVoices({
      lines: ['một', 'hỏng', 'hai'], isIdle: () => idle, voiceKey: () => voice,
      prepare: async (text) => { made.push(`${voice}:${text}`); return { ok: text !== 'hỏng' }; }
    });
    await voices.tick();
    expect(made).toEqual([]);
    idle = true;
    for (let i = 0; i < 8; i++) await voices.tick();
    expect(made).toEqual(['a:một', 'a:hỏng', 'a:hai', 'a:hỏng', 'a:hỏng']);
    voice = 'b';
    await Promise.all([voices.tick(), voices.tick()]);
    expect(made.slice(5)).toEqual(['b:một']);
  });

  it('câu có giọng riêng thì tạo bằng giọng đó', async () => {
    const made = [];
    const voices = createStockVoices({
      lines: ['trơn', { text: 'chào', voice: 'hamy', pace: 1 }], isIdle: () => true, voiceKey: () => 'a',
      prepare: async (...line) => { made.push(line); return { ok: true }; }
    });
    for (let i = 0; i < 3; i++) await voices.tick();
    expect(made).toEqual([['trơn', undefined, undefined], ['chào', 'hamy', 1]]);
  });
});
