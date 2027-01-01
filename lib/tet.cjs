'use strict';

const { BY_ID } = require('./calligraphy.cjs');
const { GIFTS, speechOf } = require('./room-gift.cjs');

/**
 * Không khí Tết: đếm ngược tới mùng 1, cảnh và lời chúc đổi theo ngày âm lịch.
 * Ngày tính theo giờ Việt Nam. Trước Tết 60 ngày và sau rằm tháng Giêng thì nghỉ.
 */
// Mùng 1 Tết theo lịch Việt Nam. Năm sau thì thêm một dòng.
const NEW_YEARS = [
  { date: '2027-02-06', name: 'Đinh Mùi' },
  { date: '2028-01-26', name: 'Mậu Thân' }
];
const HOUR = 3600000;
const DAY = 24 * HOUR;
const PREVIEW_MS = 3 * 60000;
const startOf = ({ date }) => Date.parse(`${date}T00:00:00+07:00`);

// hope hiện trên đồng hồ tặng chữ, tối đa 15 ký tự để nằm một dòng.
const gift = (work, hope, blessing) => ({ work: BY_ID.get(work), hope, blessing });

// from, to: ngày so với mùng 1 (0 là mùng 1, -7 là 23 tháng Chạp khi tháng đó có 29 ngày).
// Lời không có tên ai và ngắn dưới 160 ký tự, để giọng được tạo sẵn.
const PHASES = [
  {
    id: 'gan-tet', from: -60, to: -30, title: 'Sắp Tết rồi',
    invite: 'Sắp Tết rồi. Gõ tên hoặc chữ mình muốn, lão viết tặng đón xuân.',
    gifts: [
      gift('thanh', 'xong việc năm', 'Thành là việc tới nơi tới chốn. Chúc cả nhà xong việc cuối năm, thảnh thơi đón Tết.'),
      gift('tin', 'năm mới tốt', 'Tín là giữ lời. Chúc cả nhà khép năm cũ trọn vẹn, mở năm mới hanh thông.')
    ]
  },
  {
    id: 'thang-chap', from: -29, to: -8, title: 'Tháng Chạp đón Tết',
    invite: 'Tháng Chạp rồi. Gõ tên hoặc chữ mình muốn, lão viết tặng về treo Tết.',
    gifts: [
      gift('can', 'làm ăn cuối năm', 'Cần là siêng năng. Chúc ai còn bận rộn cuối năm đều được đền công xứng đáng.'),
      gift('hoa', 'Tết đủ đầy', 'Hòa là êm ấm. Chúc cả nhà gác chuyện cũ, vui vẻ sắm Tết.'),
      gift('thuan', 'đường về quê', 'Thuận là xuôi chèo mát mái. Chúc ai sắp về quê đi đường bình an.')
    ]
  },
  {
    id: 'ong-tao', from: -7, to: -7, title: 'Tiễn ông Táo về trời', label: 'Hôm nay', big: 'Ông Táo',
    intro: 'Hôm nay tiễn ông Táo về trời! Lão viết tặng cả nhà một chữ.',
    invite: 'Hôm nay tiễn ông Táo về trời. Gõ điều mình mong, lão viết chữ gửi theo.',
    gifts: [
      gift('hoa', 'bếp nhà ấm êm', 'Hòa là êm ấm. Chúc bếp nhà nào cũng đỏ lửa, cơm lành canh ngọt.'),
      gift('thien', 'chuyện lành', 'Thiện là điều lành. Chúc ông Táo mang toàn chuyện lành của cả nhà về trời.'),
      gift('phuc', 'nhà có phúc', 'Phúc là điều lành. Chúc cả nhà tiễn điều cũ đi, đón phúc mới về.')
    ]
  },
  {
    id: 'giap-tet', from: -6, to: -2, title: 'Giáp Tết',
    invite: 'Giáp Tết rồi. Gõ tên hoặc chữ mình muốn, lão viết tặng về treo đầu năm.',
    gifts: [
      gift('an', 'về nhà bình an', 'An là nhà yên cửa ấm. Chúc ai đang trên đường về quê đi tới nơi, về tới chốn.'),
      gift('hieu', 'ông bà cha mẹ', 'Hiếu là nhớ ơn cha mẹ. Chúc cả nhà Tết này sum họp bên mâm cơm.'),
      gift('loc', 'nhà đủ đầy', 'Lộc là hoa trái của công sức. Chúc bánh chưng xanh, nhà nhà no ấm.')
    ]
  },
  {
    id: 'giao-thua', from: -1, to: -1, title: 'Đón giao thừa', label: 'Giao thừa còn',
    intro: 'Ngày cuối năm rồi! Lão viết tặng cả nhà một chữ đón giao thừa.',
    invite: 'Ngày cuối năm rồi. Gõ tên hoặc chữ mình muốn, lão viết tặng đón giao thừa.',
    gifts: [
      gift('an', 'đêm bình an', 'An là nhà yên cửa ấm. Chúc cả nhà khép năm cũ nhẹ lòng, đón năm mới bình an.'),
      gift('tam', 'lòng nhẹ nhàng', 'Tâm là tấm lòng. Chúc chuyện buồn ở lại năm cũ, niềm vui theo sang năm mới.'),
      gift('hy', 'năm mới vui', 'Hỷ là niềm vui. Chúc cả nhà quây quần, cười thật tươi đón giao thừa.')
    ]
  },
  {
    id: 'mung-1', from: 0, to: 0, title: 'Mừng tuổi đầu năm', label: 'Mùng 1 Tết',
    intro: 'Mùng một Tết! Lão mừng tuổi cả nhà một chữ.',
    invite: 'Chúc mừng năm mới! Gõ tên hoặc chữ mình muốn, lão mừng tuổi một chữ.',
    gifts: [
      gift('phuc', 'phúc đầu năm', 'Phúc là điều lành. Năm mới chúc cả nhà phúc tới đầy sân.'),
      gift('loc', 'lộc đầu năm', 'Lộc là hoa trái của công sức. Năm mới chúc cả nhà làm đâu được đó.'),
      gift('tho', 'ông bà khỏe', 'Thọ là khỏe mạnh, sống lâu. Năm mới chúc ông bà cha mẹ thêm tuổi, thêm khỏe.')
    ]
  },
  {
    id: 'mung-2', from: 1, to: 1, title: 'Mừng tuổi mùng hai', label: 'Mùng 2 Tết',
    intro: 'Mùng một Tết cha, mùng hai Tết mẹ! Lão mừng cả nhà một chữ.',
    invite: 'Mùng hai Tết mẹ. Gõ tên mẹ hoặc chữ mình muốn, lão viết tặng.',
    gifts: [
      gift('hieu', 'cha mẹ vui khỏe', 'Hiếu là nhớ ơn cha mẹ. Chúc mẹ nào cũng khỏe, con cháu về đủ mặt.'),
      gift('duyen', 'duyên lành', 'Duyên là gặp được người hiểu mình. Năm mới chúc cả nhà duyên lành.'),
      gift('hoa', 'nhà hòa thuận', 'Hòa là êm ấm. Năm mới chúc trong nhà trên thuận dưới hòa.')
    ]
  },
  {
    id: 'mung-3', from: 2, to: 2, title: 'Mùng ba Tết thầy', label: 'Mùng 3 Tết',
    intro: 'Mùng ba Tết thầy! Lão viết tặng cả nhà một chữ.',
    invite: 'Mùng ba Tết thầy. Gõ tên thầy cô hoặc chữ mình muốn, lão viết tặng.',
    gifts: [
      gift('hoc', 'học tấn tới', 'Học là mở mang mỗi ngày. Năm mới chúc ai đang đi học đều tấn tới.'),
      gift('dat', 'thi đâu đỗ đó', 'Đạt là tới nơi mình hằng mong. Năm mới chúc sĩ tử vững tay bút.'),
      gift('duc', 'ơn thầy cô', 'Đức là nếp sống đẹp. Chúc thầy cô khỏe mạnh, học trò nên người.')
    ]
  },
  {
    id: 'du-xuan', from: 3, to: 13, title: 'Du xuân xin chữ', label: 'Du xuân',
    intro: 'Đầu xuân ghé thăm lão! Lão viết tặng cả nhà một chữ.',
    invite: 'Đầu xuân ghé xin chữ. Gõ tên hoặc chữ mình muốn, lão viết tặng lấy may.',
    gifts: [
      gift('thuan', 'khai xuân tốt', 'Thuận là xuôi chèo mát mái. Chúc cả nhà đi làm, mở hàng đều hanh thông.'),
      gift('tai', 'công việc tốt', 'Tài là khả năng của mình. Năm mới chúc ai cũng có chỗ trổ tài.'),
      gift('chi', 'giữ lời hứa', 'Chí là lòng quyết tâm. Chúc điều gì đầu năm đã hứa, cuối năm làm xong.')
    ]
  },
  {
    id: 'ram-gieng', from: 14, to: 14, title: 'Rằm tháng Giêng', label: 'Tháng Giêng', big: 'Ngày rằm',
    intro: 'Hôm nay rằm tháng Giêng! Lão viết tặng cả nhà một chữ.',
    invite: 'Hôm nay rằm tháng Giêng. Gõ điều mình mong cả năm, lão viết chữ tặng.',
    gifts: [
      gift('an', 'cả năm bình an', 'An là nhà yên cửa ấm. Rằm đầu năm chúc cả nhà quanh năm bình an.'),
      gift('minh', 'lòng sáng tỏ', 'Minh là sáng. Chúc lòng mình sáng như trăng rằm, việc gì cũng tỏ.'),
      gift('phuc', 'phúc cả năm', 'Phúc là điều lành. Rằm đầu năm chúc cả nhà đón nhiều phúc lành.')
    ]
  }
];

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
/** Số từ 1 đến 99 viết thành chữ, để giọng đọc chắc chắn đúng. */
function numberWords(n) {
  const [tens, unit] = [Math.floor(n / 10), n % 10];
  if (!tens) return DIGITS[unit];
  const last = !unit ? '' : unit === 5 ? ' lăm' : unit === 1 && tens > 1 ? ' mốt' : ` ${DIGITS[unit]}`;
  return `${tens === 1 ? 'mười' : `${DIGITS[tens]} mươi`}${last}`;
}

/** Hôm đó là ngày nào của mùa Tết, hoặc null khi ngoài mùa. */
function dayOf(at) {
  for (const year of NEW_YEARS) {
    const newYear = startOf(year);
    const day = Math.floor((at - newYear) / DAY);
    const phase = PHASES.find(({ from, to }) => day >= from && day <= to);
    if (phase) return { phase, day, newYear, year: year.name, hour: Math.floor((((at - newYear) % DAY) + DAY) % DAY / HOUR) };
  }
  return null;
}

const introOf = ({ phase, day }) => phase.intro ?? `Còn ${numberWords(-day)} ngày nữa là Tết! Lão viết tặng cả nhà một chữ.`;
const tetGifts = (today) => today.phase.gifts.map((item) => ({ ...item, title: today.phase.title, intro: introOf(today) }));

/** Chữ tặng cả phòng: một chữ của ngày Tết, rồi một chữ thường ngày, lần lượt. */
function roomGifts(today) {
  if (!today) return GIFTS;
  const tet = tetGifts(today);
  return GIFTS.flatMap((item, index) => [tet[index % tet.length], item]);
}

/** Câu cần có giọng sẵn cho hôm nay và ngày mai, vì qua nửa đêm là đổi lời. */
function tetLines(at) {
  return [dayOf(at), dayOf(at + DAY)].filter(Boolean)
    .flatMap((today) => [introOf(today), ...tetGifts(today).map(speechOf)]);
}

const isNight = ({ phase, hour }) => (['giao-thua', 'ram-gieng'].includes(phase.id) && hour >= 18) || (phase.id === 'mung-1' && hour < 5);

class TetClock {
  /** @param {{changed:() => void, newYear:() => void, now?:() => number}} options */
  constructor({ changed, newYear, now = Date.now }) {
    this.changed = changed;
    this.newYear = newYear;
    this.now = now;
    this.on = false;
    this.shown = '';
    this.last = null;
    this.trial = null; // đang xem thử: { id, offset, until }
  }

  get at() { return this.now() + (this.trial?.offset ?? 0); }

  get today() { return this.on || this.trial ? dayOf(this.at) : null; }

  /** Xem thử một ngày trong ba phút rồi tự về ngày thật. Giao thừa thì bắt đầu lúc còn 30 giây. Để trống là thôi xem. */
  preview(id) {
    const phase = PHASES.find((item) => item.id === id);
    if (id && !phase) throw new Error('Không có ngày Tết này');
    this.last = null;
    if (!phase) this.trial = null;
    else {
      const year = NEW_YEARS.find((item) => startOf(item) + 15 * DAY > this.now()) ?? NEW_YEARS.at(-1);
      const moment = startOf(year) + phase.to * DAY
        + (id === 'giao-thua' ? DAY - 30000 : id === 'ram-gieng' ? 19 * HOUR : 9 * HOUR);
      this.trial = { id, offset: moment - this.now(), until: this.now() + PREVIEW_MS };
    }
    this.refresh();
  }

  /** Gọi đều mỗi giây. */
  tick(on) {
    this.on = on;
    if (this.trial && this.now() >= this.trial.until) {
      this.trial = null;
      this.last = null;
    }
    const today = this.today;
    // Chỉ mừng khi chính mắt thấy đồng hồ qua nửa đêm; bật server sau giao thừa thì thôi.
    const crossed = today && this.last !== null && this.last < today.newYear && this.at >= today.newYear;
    this.last = today ? this.at : null;
    this.refresh();
    if (crossed) this.newYear();
  }

  refresh() {
    const { leftMs, ...rest } = this.view() ?? {};
    const shown = JSON.stringify(rest);
    if (shown === this.shown) return;
    this.shown = shown;
    this.changed();
  }

  /** Cho màn hình live. leftMs chỉ có ở ngày giao thừa; gửi số còn lại thay vì giờ, phòng khi hai máy lệch giờ. */
  view() {
    const today = this.today;
    if (!today) return null;
    const { phase, day, year, newYear } = today;
    return {
      id: phase.id,
      label: phase.label ?? `Tết ${year} còn`,
      big: phase.big ?? (day >= 0 ? year : `${-day} ngày`),
      invite: phase.invite,
      night: isNight(today),
      preview: Boolean(this.trial),
      ...(day === -1 && { leftMs: newYear - this.at })
    };
  }
}

module.exports = { NEW_YEARS, PHASES, TetClock, dayOf, numberWords, roomGifts, tetLines };
