import { describe, expect, it } from 'bun:test';
import followGoal from '../lib/follow-goal.cjs';

const { addFollow, newFollowGoal, takeGoal, viewGoal } = followGoal;

describe('mục tiêu follow', () => {
  it('mỗi người một lần mỗi buổi, follow thử thì lần nào cũng tính', () => {
    const progress = newFollowGoal();
    expect([addFollow(progress, 'lan'), addFollow(progress, 'lan'), addFollow(progress, 'tu')]).toEqual([true, false, true]);
    addFollow(progress, '');
    addFollow(progress, '');
    expect(viewGoal(progress, 10)).toEqual({ goal: 10, count: 4 });
  });

  it('đủ thì tặng một lần rồi đếm tiếp phần dư', () => {
    const progress = { count: 4, seen: [] };
    expect(takeGoal(progress, 5)).toBe(false);
    progress.count = 12;
    expect(viewGoal(progress, 5)).toEqual({ goal: 5, count: 5 });
    expect(takeGoal(progress, 5)).toBe(true);
    expect(takeGoal(progress, 5)).toBe(false);
    expect(viewGoal(progress, 5)).toEqual({ goal: 5, count: 2 });
  });

  it('tắt thì không tặng, không hiện', () => {
    const progress = { count: 99, seen: [] };
    expect(takeGoal(progress, 0)).toBe(false);
    expect(viewGoal(progress, 0)).toBeNull();
  });
});
