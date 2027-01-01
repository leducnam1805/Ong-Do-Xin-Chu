import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { TurnQueue } from '../public/js/calligraphy-queue.js';
import quizModule from '../lib/quiz.cjs';
import textModule from '../lib/comment-text.cjs';

const { GUESS_MS, HURRY_MS, PUZZLES, QUIZ_LINES, Quiz, guessIn } = quizModule;
const strokes = JSON.parse(readFileSync(new URL('../public/assets/han/strokes.json', import.meta.url), 'utf8'));

function setup() {
  const clock = { now: 0 };
  const offered = [];
  const ended = [];
  const hurried = [];
  const quiz = new Quiz({ offer: (q) => offered.push(q), ended: (q) => ended.push(q), hurried: (q) => hurried.push(q), now: () => clock.now, first: 0 });
  const tick = (now, options = {}) => {
    clock.now = now;
    quiz.tick({ minutes: 3, watched: true, quiet: true, ...options });
  };
  return { clock, offered, ended, hurried, quiz, tick };
}

describe('đố chữ', () => {
  it('câu đố viết được, gợi ý không lộ đáp án, lời đủ ngắn để đọc', () => {
    for (const { work, riddle } of PUZZLES) {
      expect(strokes[work.han]).toBeDefined();
      expect(textModule.normalizeWords(riddle).split(' ')).not.toContain(textModule.normalizeWords(work.name));
      expect(riddle.length).toBeLessThan(70);
    }
    for (const line of QUIZ_LINES) expect(line.length).toBeLessThanOrEqual(160);
  });

  it('nhận câu đoán có lời đệm, không nhầm với lời xin chữ hay xưng tên', () => {
    for (const comment of ['Phúc', 'phúc ạ', 'chữ Phúc', 'là chữ phúc ông ơi', 'con đoán chữ phúc', 'đáp án là phúc', 'Phúccc!!!']) expect(guessIn(comment)).toBe('phúc');
    for (const comment of ['xin chữ Phúc', 'con là Phúc', 'con tên Phúc', 'phúc lộc thọ', '']) expect(guessIn(comment)).toBe('');
  });

  it('tới giờ mà còn người chờ thì đợi; chỉ nhận câu đoán từ lúc bắt đầu viết', () => {
    const { offered, quiz, tick } = setup();
    tick(0);
    tick(180000, { quiet: false });
    expect(offered).toHaveLength(0);
    tick(181000);
    expect(offered).toHaveLength(1);
    expect(quiz.guess('phúc')).toBeNull();
    expect(quiz.open(offered[0].id)).toEqual({ leftMs: GUESS_MS });
    expect(quiz.guess('lộc')).toMatchObject({ result: 'wrong' });
    expect(quiz.guess('Khánh Ly')).toBeNull();
    expect(quiz.guess('Lộc', 'Tấn Lộc')).toBeNull();
    expect(quiz.guess('phuc')).toMatchObject({ result: 'right' });
    expect(quiz.guess('phúc')).toMatchObject({ result: 'late' });
    tick(181000 + 16000);
    expect(quiz.guess('phúc')).toBeNull();
    tick(181000 + 180000);
    expect(offered).toHaveLength(2);
    expect(offered[1].work.id).not.toBe(offered[0].work.id);
  });

  it('có người xin chữ thì khép sớm; hết giờ thì báo chưa ai đúng', () => {
    const { clock, offered, ended, hurried, quiz, tick } = setup();
    quiz.start(true);
    quiz.open(offered[0].id);
    clock.now = 5000;
    quiz.hurry();
    quiz.hurry();
    expect(hurried).toEqual([{ id: offered[0].id, leftMs: HURRY_MS }]);
    tick(14999);
    expect(ended).toHaveLength(0);
    tick(15000);
    expect(ended).toHaveLength(1);
  });

  it('tắt thì bỏ câu chưa kịp đố; màn hình không nhận thì câu đó hết hạn', () => {
    const { offered, quiz, tick } = setup();
    tick(0);
    tick(180000);
    tick(181000, { minutes: 0 });
    expect(quiz.open(offered[0].id)).toBeNull();
    quiz.start(true);
    tick(182000, { minutes: 0 });
    expect(quiz.start(true)).toBe(false);
    tick(272000, { minutes: 0 });
    expect(quiz.open(offered[1].id)).toBeNull();
  });

  it('trong hàng thì câu đố nhường mọi lượt khác và không tính là người chờ', () => {
    const queue = new TurnQueue();
    queue.add({ id: 'do', type: 'quiz' });
    queue.add({ id: 'a', type: 'calligraphy', tier: 0 });
    expect(queue.length).toBe(1);
    expect([queue.next().id, queue.next().id, queue.next()]).toEqual(['a', 'do', null]);
  });
});
