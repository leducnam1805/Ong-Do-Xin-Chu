import { describe, expect, it } from 'bun:test';
import calligraphy from '../lib/calligraphy.cjs';
import examTalk from '../lib/exam-talk.cjs';

const { readWish, pickWork, pickBlessing, composeSpeech, WORKS } = calligraphy;
const { CHEERS, readExamTalk, isBareWorry } = examTalk;

describe('chuyện thi cử', () => {
  const told = {
    worry: ['Mai thi rồi mà lo quá ông ạ', 'con run quá mai thi toán', 'sợ rớt quá ông ơi', 'con sợ thi trượt', 'con học hoài không vào',
      'áp lực thi cử quá ông ơi', 'con chưa học bài mai thi rồi', 'mai thi roi ma lo qua'],
    soon: ['mai con thi', 'Con xin vía mai thi tốt', 'tuần sau con thi học kỳ', 'con sắp thi rồi ông ơi', 'Con xin câu thơ mai đi thi', 'xin chữ mai thi'],
    score: ['đi thi được 10', 'kỳ này thi được 10 điểm các môn', 'mai thi là toàn 10 điểm', 'cho em cố gắng lên đc lớp 8 ạ'],
    other: ['em trai con mai thi', 'con trai tôi mai thi']
  };
  for (const [kind, comments] of Object.entries(told)) {
    it(`nhận ra "${kind}" và động viên đúng chuyện`, () => {
      for (const comment of comments) {
        const wish = readWish(comment);
        expect({ comment, exam: wish?.exam, group: wish?.group }).toEqual({ comment, exam: kind, group: 'exam' });
        expect(CHEERS[kind]).toContain(pickBlessing(pickWork(wish, 0), wish));
      }
    });
  }

  it('người đã trượt được an ủi, người sợ trượt thì không bị coi là thi lại', () => {
    for (const comment of ['con thi trượt rồi', 'con rớt đại học rồi buồn quá']) expect(readWish(comment).audience.name).toBe('Thí sinh thi lại');
    expect(readWish('con sợ thi trượt').audience).toBeUndefined();
  });

  it('chuyện trò và chuyện khác thì không nhầm thành đi thi', () => {
    for (const comment of ['thôi con học đây', 'ông thi chưa', 'ông có đi thi không', 'con thi xong rồi', 'mai con đi thi về sẽ ghé', 'con không sợ thi', 'sợ rớt mạng quá',
      'con được lên lớp 8 rồi', 'đi thi được 10 năm rồi', 'thi đấu fc mobile đi', 'cuộc thi này hay', 'mai đi chơi', 'mai thi di choi', 'con lo cho gia đình', 'lo quá ông ơi']) {
      expect({ comment, exam: readExamTalk(comment), wish: readWish(comment) }).toEqual({ comment, exam: null, wish: null });
    }
    expect(readWish('Mai Thi ạ')).toMatchObject({ work: { name: 'Mai Thi' } });
    expect(readWish('Mai Thi ạ').exam).toBeUndefined();
  });

  it('lời tuyệt vọng vẫn được ưu tiên', () => {
    for (const comment of ['mai thi rồi con muốn chết', 'thi trượt rồi con không muốn sống']) expect(readWish(comment)).toBeNull();
    expect(readWish('mai thi rồi con muốn chết, cho con xin chữ').distress).toBe(true);
  });

  it('chữ xin đích danh vẫn giữ, chỉ lời tặng đổi theo chuyện thi', () => {
    const wish = readWish('mai thi rồi cho con xin chữ An');
    expect(wish.work.name).toBe('An');
    expect(wish.told).toBeUndefined();
    expect(CHEERS.soon).toContain(pickBlessing(wish.work, wish));
    expect(readWish('mai con thi').told).toBe(true);
  });

  it('thi lái xe không nhận lời nói chuyện phòng thi', () => {
    const wish = readWish('mai thi bằng lái xe');
    expect(Object.values(CHEERS).flat()).not.toContain(pickBlessing(pickWork(wish, 0), wish));
  });

  it('nhận ra lời than trống', () => {
    for (const comment of ['lo quá ông ơi', 'con run quá', 'hồi hộp ghê']) expect(isBareWorry(comment)).toBe(true);
    for (const comment of ['lo cho mẹ', 'sợ ma', 'con chào ông']) expect(isBareWorry(comment)).toBe(false);
  });

  it('lời động viên đọc gọn trong 160 ký tự và không hứa chắc đỗ', () => {
    for (const line of Object.values(CHEERS).flat()) {
      expect(line).not.toMatch(/linh thiêng|linh nghiệm|chắc chắn|ắt sẽ|đảm bảo|sẽ đỗ/i);
      for (const work of WORKS.filter(({ group }) => ['exam', 'peace', 'self'].includes(group))) {
        expect(composeSpeech('N'.repeat(26), work, line).length).toBeLessThanOrEqual(160);
      }
    }
  });
});
