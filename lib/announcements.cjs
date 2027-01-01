'use strict';

const { BY_ID, composeSpeech, explainWork } = require('./calligraphy.cjs');

/**
 * Lời ông đồ nói với cả phòng: một câu mở, rồi tặng chung một bức chữ kèm câu thơ.
 * Thơ lục bát viết riêng cho live này. Mỗi câu nói (cả câu tặng) phải dưới 160 ký tự.
 */
const ANNOUNCEMENTS = {
  opening: {
    title: 'Khai bút', works: ['an-khang', 'tam-duong'],
    text: () => 'Hôm nay lão khai bút. Ai muốn xin chữ thì gõ tên hoặc chữ mình muốn.',
    verses: [
      'Đầu xuân khai bút đón hoa,\nMực thơm giấy đỏ, nhà nhà bình an.',
      'Tay mài mực, nét đưa thanh,\nChúc người trăm việc an lành quanh năm.',
      'Mai vàng đào thắm gọi xuân,\nChữ này lão gửi xa gần niềm vui.'
    ]
  },
  honors: {
    title: 'Xướng danh bảng vàng', works: ['dang-khoa', 'kim-bang'],
    text: (top) => (top.length
      ? `${top.map((s) => `${s.title} ${s.name.replace(/[._-]+/g, ' ')}`).join(', ')}. Lão chúc mừng các vị.`
      : 'Bảng vàng còn trống. Mời các vị xin chữ để ghi tên.'),
    verses: [
      'Bảng vàng ghi những tên hay,\nCông phu đèn sách có ngày nở hoa.',
      'Có công mài sắt thành kim,\nĐường dài chân bước, con tim vững vàng.',
      'Tên ai sáng giữa bảng vàng,\nLão mừng một chén, cả làng cùng vui.'
    ]
  },
  ink: {
    title: 'Nghiên đã đầy mực', works: ['phong-dieu', 'an-khang'],
    text: () => 'Mực đã đầy nghiên, cảm ơn cả nhà. Lão viết một bức tặng chung mọi người.',
    verses: [
      'Nghìn tay góp mực đầy nghiên,\nMột câu chúc phúc trao duyên cả nhà.',
      'Mưa hòa gió thuận quanh năm,\nĐồng xanh lúa tốt, trăng rằm sáng sân.',
      'Mỗi người góp một chút lòng,\nMực đầy chữ thắm, đèn lồng sáng soi.'
    ]
  },
  follow: {
    title: 'Đủ mục tiêu follow', works: ['tam-duong', 'phong-dieu'],
    text: () => 'Đủ người theo dõi mới rồi, lão cảm ơn. Lão viết bức bốn chữ tặng chung cả nhà.',
    verses: [
      'Thêm người thêm ấm sân này,\nLão trao nét chữ, mừng ngày gặp nhau.',
      'Bạn bè tụ hội đông vui,\nChữ hồng mực thắm, nụ cười nở hoa.',
      'Quen nhau từ một sân đình,\nChữ trao là nghĩa, là tình gửi theo.'
    ]
  },
  // Tự đọc đúng lúc giao thừa (lib/tet.cjs).
  newYear: {
    title: 'Chúc mừng năm mới', works: ['an-khang', 'tam-duong'],
    text: () => 'Giao thừa rồi, năm mới đã sang! Lão chúc cả nhà năm mới bình an, sum vầy.',
    verses: [
      'Giao thừa pháo nở đầy trời,\nChúc người thêm tuổi, thêm lời yêu thương.',
      'Năm qua gió bụi xếp rồi,\nNăm nay lộc biếc đâm chồi khắp sân.',
      'Cùng nhau đón phút sang xuân,\nNhà nhà sum họp, người thân đủ đầy.'
    ]
  },
  closing: {
    title: 'Khép buổi', works: ['phong-dieu', 'an-khang'],
    text: () => 'Lão xin gác bút. Cảm ơn cả nhà đã ghé, hẹn gặp lại buổi sau.',
    verses: [
      'Đêm nay gác bút ra về,\nCâu thương câu nhớ vẹn bề trước sau.',
      'Chia tay hẹn buổi chợ sau,\nGiữ câu chúc phúc cho nhau ấm lòng.',
      'Đèn khuya lão gác bút lông,\nMong người ngủ ấm, trong lòng thảnh thơi.'
    ]
  }
};

/**
 * Soạn một lời với cả phòng. turn tăng dần để chữ và thơ đổi luân phiên, bấm lại không nghe trùng.
 * @param {string} kind opening, honors, ink, newYear, follow hoặc closing; giá trị lạ thì coi là opening
 * @param {{title:string, name:string}[]} top ba người đầu bảng vàng
 */
function composeAnnouncement(kind, top = [], turn = 0) {
  const known = Object.hasOwn(ANNOUNCEMENTS, kind) ? kind : 'opening';
  const { title, works, verses, text } = ANNOUNCEMENTS[known];
  const work = BY_ID.get(works[turn % works.length]);
  const verse = verses[turn % verses.length];
  return {
    kind: known, title, work, verse,
    text: text(top),
    meaning: explainWork(work, verse),
    giftText: composeSpeech('cả nhà', work, verse.replace('\n', ' '))
  };
}

module.exports = { ANNOUNCEMENTS, composeAnnouncement };
