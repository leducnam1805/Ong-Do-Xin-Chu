import { describe, expect, it } from 'bun:test';
import regulars from '../lib/regulars.cjs';

const { REGULAR_LINES, composeDoorCard, composeDoorName } = regulars;

describe('lời với khách quen', () => {
  it('nhắc chữ lần trước, trừ chữ quá dài hoặc không có', () => {
    expect(composeDoorCard('An')).toContain('Lần trước lão tặng con chữ An.');
    for (const work of ['', 'x'.repeat(25), 'địt mẹ']) expect(composeDoorCard(work)).not.toContain('Lần trước');
  });

  it('câu đọc đủ ngắn để máy đọc trọn', () => {
    for (const line of [...REGULAR_LINES, composeDoorName('N'.repeat(26))]) expect(line.length).toBeLessThanOrEqual(160);
    expect(composeDoorName('lan_anh')).toStartWith('lan anh lại tới');
    expect(composeDoorName('')).toBe('');
  });
});
