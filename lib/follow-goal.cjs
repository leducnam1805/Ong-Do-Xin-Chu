'use strict';

/** Đủ số follow mới thì ông đồ viết bức bốn chữ tặng cả phòng. Chữ và thơ ở mục follow của announcements.cjs. */
const FOLLOW_GOALS = [0, 5, 10, 20, 30, 50]; // 0 là tắt

/** Mỗi buổi một bản, lưu cùng trạng thái buổi live nên khởi động lại server không mất tiến độ. */
const newFollowGoal = () => ({ count: 0, seen: [] });

/** Bỏ follow rồi follow lại thì không tính thêm. key trống là follow thử, lần nào cũng tính. */
function addFollow(progress, key) {
  if (key) {
    if (progress.seen.includes(key)) return false;
    progress.seen.push(key);
  }
  progress.count += 1;
  return true;
}

/** Đủ thì trừ đi và trả về true. Follow dồn dập qua nhiều mốc một lúc cũng chỉ viết một bức. */
function takeGoal(progress, goal) {
  if (!goal || progress.count < goal) return false;
  progress.count %= goal;
  return true;
}

const viewGoal = (progress, goal) => (goal ? { goal, count: Math.min(goal, progress.count) } : null);

module.exports = { FOLLOW_GOALS, newFollowGoal, addFollow, takeGoal, viewGoal };
