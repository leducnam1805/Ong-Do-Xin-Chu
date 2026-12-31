/**
 * Tiếng báo tim và quà: hai bộ A, B, mỗi bộ năm mốc. Trang live và trang quản trị dùng chung.
 * File do scripts/build-tieng-qua.mjs dựng.
 */
export const SOUND_SETS = [
  { id: 'a', name: 'Bộ A, kiểu Tết' },
  { id: 'b', name: 'Bộ B, kiểu đại tiệc' }
];
export const RANDOM_SET = 'random';
export const LEVELS = [
  { id: '50-tim', name: '50 tim' },
  { id: '1-xu', name: '1 xu', coins: 1 },
  { id: '10-xu', name: '10 xu', coins: 10 },
  { id: '20-xu', name: '20 xu', coins: 20 },
  { id: 'no-hu', name: 'Nổ hũ', coins: 100 }
];
export const JAR_LEVEL = LEVELS.length - 1;
export const LIKES_PER_SOUND = 50;
/** Nhạc trong file bắt đầu dồn từ 0 giây, hũ vỡ ở giây này. */
export const BURST_AT = 1.9;

export const levelSound = (set, level) => `/assets/nhac/qua/${set}-${LEVELS[level].id}.mp3`;
export const danceSound = (dance) => `/assets/nhac/nhay/${dance}.mp3`;

export function pickSet(setting, random = Math.random) {
  if (SOUND_SETS.some(({ id }) => id === setting)) return setting;
  return SOUND_SETS[Math.floor(random() * SOUND_SETS.length)].id;
}

/** Mốc cao nhất mà số xu đạt tới, từ 1 tới JAR_LEVEL. */
export const levelOf = (coins) => Math.max(1, LEVELS.findLastIndex((level) => coins >= level.coins));

const remember = (map, key, value) => {
  map.delete(key);
  map.set(key, value);
  if (map.size > 500) map.delete(map.keys().next().value);
};

/** Quyết định lúc nào có tiếng mới, trả về số thứ tự mốc hoặc -1. */
export class GiftSoundCounter {
  constructor() {
    this.streaks = new Map();
    this.likes = new Map();
  }

  /** Một chuỗi quà cập nhật nhiều lần: chỉ có tiếng khi lên mốc mới. */
  gift(key, coins) {
    const level = levelOf(coins);
    if (level <= (this.streaks.get(key) ?? 0)) return -1;
    remember(this.streaks, key, level);
    return level;
  }

  /** Mỗi người thả đủ 50 tim thì có tiếng một lần, rồi đếm lại. */
  like(user, count) {
    const total = (this.likes.get(user) ?? 0) + count;
    remember(this.likes, user, total % LIKES_PER_SOUND);
    return total >= LIKES_PER_SOUND ? 0 : -1;
  }
}
