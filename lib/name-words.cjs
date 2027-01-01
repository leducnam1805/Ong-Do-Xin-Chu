'use strict';

/**
 * Chữ người xem hay xin đích danh: tên người và những từ đi với nhau.
 * Một âm quốc ngữ có thể ứng với nhiều chữ Hán (Tú là 秀 hay 繡). Mỗi âm ở đây chọn một chữ thường
 * dùng đặt tên; muốn đổi thì sửa chữ Hán và nghĩa trong dòng đó rồi chạy scripts/build-strokes.mjs.
 * Âm không có ở đây vẫn được viết, bằng quốc ngữ.
 */
const SINGLES = `
Ái 愛 thương yêu|An 安 bình yên|Anh 英 tinh hoa|Ánh 映 ánh sáng|Ân 恩 ơn nghĩa|Ấn 印 dấu ấn|Bá 伯 bậc đàn anh|Bách 柏 cây bách xanh bền
Bạch 白 trong trắng|Bảo 寶 quý báu|Bằng 鵬 chim bằng bay xa|Bắc 北 phương bắc|Bích 碧 ngọc xanh biếc|Bình 平 yên ổn, công bằng|Cát 吉 tốt lành
Cẩm 錦 gấm vóc|Cảnh 景 cảnh đẹp|Cao 高 cao xa|Châu 珠 hạt ngọc|Chấn 振 vang dội|Chiến 戰 chiến đấu|Chiêu 昭 sáng tỏ|Công 公 công bằng
Cúc 菊 hoa cúc|Cường 強 mạnh mẽ|Danh 名 tiếng thơm|Di 怡 vui hòa|Diễm 艷 đẹp rực rỡ|Diệp 葉 lá xanh|Diệu 妙 kỳ diệu|Du 遊 đi đó đi đây
Duy 維 gìn giữ|Dương 陽 ánh mặt trời|Đại 大 lớn lao|Đan 丹 sắc đỏ son|Đào 桃 hoa đào|Đăng 登 bước lên cao|Điền 田 ruộng đồng|Đình 庭 sân nhà
Định 定 vững vàng|Đoan 端 ngay ngắn|Đông 東 phương đông|Đồng 同 cùng nhau|Gia 家 mái nhà|Giang 江 sông lớn|Hà 河 dòng sông|Hạ 夏 mùa hè
Hạc 鶴 chim hạc|Hải 海 biển cả|Hạnh 幸 may mắn, hạnh phúc|Hào 豪 hào hiệp|Hảo 好 tốt đẹp|Hằng 恆 bền lâu|Hân 欣 hân hoan|Hậu 厚 đôn hậu
Hiên 軒 hiên nhà|Hiền 賢 hiền tài|Hiển 顯 rạng rỡ|Hiệp 俠 nghĩa hiệp|Hoa 花 bông hoa|Hoài 懷 nhớ mong|Hoan 歡 vui mừng|Hoàn 完 trọn vẹn
Hoàng 黃 sắc vàng|Hồng 紅 sắc đỏ hồng|Huân 勳 công lao|Huệ 惠 ơn lành|Hùng 雄 mạnh mẽ|Huy 輝 rực rỡ|Huyền 玄 sâu xa|Hưng 興 hưng thịnh
Hương 香 hương thơm|Hữu 友 bạn bè|Khả 可 làm được|Khải 凱 thắng trận trở về|Khang 康 khỏe mạnh|Khánh 慶 vui mừng|Khiêm 謙 khiêm nhường|Khoa 科 khoa bảng
Khôi 魁 đứng đầu|Khuê 奎 sao Khuê|Kiên 堅 bền vững|Kiệt 傑 tài giỏi hơn người|Kiều 嬌 yêu kiều|Kim 金 vàng|Kỳ 琪 ngọc quý|Lam 藍 màu xanh lam
Lan 蘭 hoa lan|Lâm 林 rừng cây|Lê 梨 hoa lê|Lệ 麗 đẹp đẽ|Liên 蓮 hoa sen|Liễu 柳 cây liễu|Linh 玲 trong trẻo như tiếng ngọc|Loan 鸞 chim loan
Long 龍 rồng|Lợi 利 thuận lợi|Luân 倫 luân thường|Lực 力 sức mạnh|Lương 良 lương thiện|Lưu 留 lưu lại|Ly 璃 ngọc lưu ly|Lý 李 cây mận
Mai 梅 hoa mai|Mạnh 孟 đứng đầu|Mẫn 敏 nhanh nhẹn|Miên 綿 liền mạch, bền lâu|Mộc 木 cây gỗ|My 湄 bến nước xanh cây cỏ|Mộng 夢 giấc mộng|Nam 南 phương nam|Nga 娥 người đẹp
Ngân 銀 bạc trắng|Nghi 儀 dáng vẻ đoan trang|Nghị 毅 kiên nghị|Nghĩa 義 việc nghĩa|Nghiêm 嚴 nghiêm trang|Ngọc 玉 viên ngọc|Ngôn 言 lời nói
Nguyên 元 khởi đầu|Nguyện 願 ước nguyện|Nguyệt 月 ánh trăng|Nhã 雅 thanh nhã|Nhi 兒 trẻ thơ|Nhiên 然 tự nhiên|Nhật 日 mặt trời|Nhung 絨 nhung lụa
Như 如 như ý|Ninh 寧 yên ổn|Niệm 念 nhớ nghĩ|Oanh 鶯 chim oanh|Phát 發 phát lên|Phi 飛 bay cao|Phong 風 gió|Phú 富 giàu có|Phụng 鳳 chim phượng
Phước 福 điều lành|Phương 芳 thơm thảo|Phượng 鳳 chim phượng|Quang 光 ánh sáng|Quân 君 bậc quân tử|Quế 桂 cây quế|Quốc 國 đất nước|Quý 貴 quý trọng
Quyên 鵑 chim đỗ quyên|Quyền 權 quyền hạn|Quyết 決 quyết tâm|Quỳnh 瓊 ngọc quỳnh|Sinh 生 sự sống|Sơn 山 núi|Sương 霜 sương sớm|Tân 新 mới mẻ
Tây 西 phương tây|Tấn 晉 tiến lên|Thạch 石 đá vững|Thái 泰 thái bình|Thanh 清 trong trẻo|Thảo 草 cỏ xanh|Thắng 勝 chiến thắng
Thế 世 cuộc đời|Thi 詩 thơ ca|Thiên 天 bầu trời|Thịnh 盛 hưng thịnh|Thông 通 thông suốt|Thu 秋 mùa thu|Thục 淑 hiền thục
Thùy 垂 nhẹ rủ như cành liễu|Thúy 翠 xanh biếc|Thủy 水 dòng nước|Thư 書 sách vở|Thường 常 lâu bền|Tiên 仙 tiên cảnh|Tiến 進 đi tới|Tinh 星 ngôi sao
Tịnh 淨 thanh tịnh|Toàn 全 vẹn toàn|Tố 素 mộc mạc|Trà 茶 chén trà|Trang 莊 đoan trang|Trâm 簪 trâm cài tóc|Trân 珍 trân quý|Triết 哲 sáng trí
Trinh 貞 trinh trong|Trọng 重 quý trọng|Trúc 竹 cây trúc|Trường 長 lâu dài|Tú 秀 đẹp đẽ, nổi trội|Tuấn 俊 tuấn tú|Tuệ 慧 trí tuệ|Tùng 松 cây tùng
Tuyền 泉 suối nguồn|Tuyết 雪 tuyết trắng|Từ 慈 hiền từ|Tường 祥 điềm lành|Uy 威 uy nghi|Uyên 淵 sâu rộng|Vạn 萬 muôn vàn|Văn 文 văn chương
Vân 雲 áng mây|Vi 薇 hoa tường vi|Vĩ 偉 lớn lao|Viên 圓 tròn đầy|Viễn 遠 xa rộng|Việt 越 đất Việt|Vinh 榮 vinh hiển|Vĩnh 永 mãi mãi
Võ 武 võ nghệ|Vũ 武 võ nghệ|Vương 王 bậc vua|Vượng 旺 hưng vượng|Vy 薇 hoa tường vi|Vỹ 偉 lớn lao|Xuân 春 mùa xuân|Xương 昌 hưng thịnh
Ý 意 ý nguyện|Yên 安 bình yên|Yến 燕 chim yến`;

// Từ có chữ Hán riêng, không ghép được từ các âm lẻ ở trên.
const COMPOUNDS = `
An Khang 安康 bình yên và khỏe mạnh|An Nhiên 安然 thư thái|An Tâm 安心 yên lòng|Bình An 平安 bình yên|Bình Tĩnh 平靜 lòng không xao động
Cát Tường 吉祥 điềm lành|Công Danh 功名 sự nghiệp và tiếng thơm|Đại Cát 大吉 rất tốt lành|Đại Học 大學 bậc học lớn|Đăng Khoa 登科 thi đỗ, ghi tên bảng vàng
Đoàn Viên 團圓 sum họp|Dũng Cảm 勇敢 gan dạ|Gia Đạo 家道 nếp nhà|Gia Đình 家庭 mái ấm|Hạnh Phúc 幸福 điều lành trọn vẹn|Hòa Bình 和平 yên ấm, không tranh giành
Hòa Thuận 和順 trên dưới một lòng|Hưng Thịnh 興盛 phát triển đi lên|Khai Tâm 開心 mở lòng|Kiên Cường 堅強 vững vàng|Kiên Nhẫn 堅忍 bền lòng chịu khó
Kiên Trì 堅持 giữ vững tới cùng|Nghị Lực 毅力 sức bền của ý chí|Nhân Duyên 姻緣 duyên phận|Nhân Nghĩa 仁義 thương người, trọng nghĩa|Nhẫn Nại 忍耐 chịu khó bền lòng
Như Ý 如意 đúng như lòng mong|Phát Đạt 發達 đi lên|Phát Lộc 發祿 thêm lộc|Phát Tài 發財 thêm của cải|Phú Quý 富貴 giàu sang|Quyết Tâm 決心 một lòng làm tới
Tài Lộc 財祿 của cải, lộc lá|Tài Năng 才能 giỏi giang|Thái Bình 太平 yên vui|Thành Công 成功 làm nên việc|Thành Đạt 成達 nên người, nên việc|Thiện Lương 善良 hiền lành
Thịnh Vượng 盛旺 hưng thịnh|Thông Minh 聰明 sáng dạ|Thuận Lợi 順利 suôn sẻ|Tình Duyên 情緣 duyên tình|Trí Tuệ 智慧 hiểu biết sáng suốt|Trường Thọ 長壽 sống lâu
Từ Bi 慈悲 thương xót mọi người|Tự Do 自由 thong dong|Tự Tin 自信 tin ở mình|Vinh Hoa 榮華 vẻ vang|Ý Chí 意志 lòng quyết tâm
Tiền Tài 錢財 của cải|Tiền 錢 của cải|Tĩnh 靜 yên lặng|Gia Đình Hạnh Phúc 家庭幸福 nhà ấm êm|Vạn Sự Như Ý 萬事如意 mọi việc như lòng mong|An Khang Thịnh Vượng 安康盛旺 yên vui, đi lên
Cung Hỷ Phát Tài 恭喜發財 chúc mừng thêm của|Phúc Lộc Thọ 福祿壽 ba điều lành đủ cả|Thủy Đáo Cừ Thành 水到渠成 nước tới thì thành dòng|Mã Đáo Thành Công 馬到成功 tới nơi là nên việc`;

// Tên người chưa có chữ Hán ở trên: ông đồ viết quốc ngữ. Gõ trơn một tiếng cũng nhận.
const GIVEN = `chinh thoa thơ thương tình duyện hường khuyên hiến huyên luyến lụa nương thy thắm thêu tiệp toản trung
binh mãnh nhựt bin ben ken
thuyên xuyến điệp đoàn sĩ sỹ quyến thuần thụy khuyến tuyến nhàn nhạn hiệu khôi vỹ thức`.split(/\s+/);
// Họ, tên đệm và những tiếng đứng một mình thì dễ là chuyện trò: chỉ nhận khi đi cùng tiếng khác.
const NAME_PARTS = `nguyễn trần phạm phan huỳnh đặng bùi đỗ hồ ngô phùng lã trịnh mạc tạ đinh đoàn lương lưu tô cù doãn triệu tống quách
thị dân nữ diệu bé sen sang sáng vang tâm tiền thành trực tuyển hòa nhân ngà đắc`.split(/\s+/);
// Ghép từ những tiếng hay đặt tên, nhưng là chuyện trò.
const NOT_NAMES = new Set(['đồng ý', 'binh sĩ', 'binh đoàn', 'quân binh', 'công an', 'sinh nhật', 'sinh viên', 'học sinh', 'nam sinh', 'nữ sinh', 'yên tâm', 'bình thường', 'thường thường',
  'thông tin', 'tin học', 'tình hình', 'tình thương', 'thương tâm', 'tâm thần', 'thân thương', 'thi học', 'học thi', 'thi công', 'thi hành', 'công thành', 'anh thương', 'anh tình',
  'trung bình', 'trung học', 'trung thu', 'trung tâm', 'hoa hồng', 'nhân viên', 'công nhân', 'công viên', 'công thức', 'thức đi', 'nhật bản', 'phương pháp', 'hiến kế', 'nữ công', 'việt nam',
  'thiên nhiên', 'thương hiệu', 'hiệu trưởng', 'nam nữ', 'thị trường', 'thị thực', 'sang trọng', 'sáng mai', 'sáng nhất', 'đại lý', 'thư viện', 'văn thư', 'văn học', 'toàn văn', 'quốc gia', 'quốc tế',
  'nguyên nhân', 'nhân danh', 'cao cường', 'anh nam', 'đông vui', 'như thế', 'thế như', 'thành như', 'từ từ', 'tiền công', 'công tiền', 'tiền thu', 'thu tiền', 'tiền học',
  'mai thi', 'trường học', 'trung quốc', 'minh tinh', 'liên quân', 'bạch kim', 'thái lan', 'đại việt', 'toàn quốc', 'phong cảnh', 'quang cảnh', 'công bằng', 'quyết định', 'quyết chiến',
  'lưu ý', 'từ thiện', 'khánh thành', 'bảo trọng', 'tân trang', 'phi lý', 'tâm linh', 'thiên tài', 'thương ông', 'thương thầy']);

const read = (table) => table.trim().split(/[|\n]/).map((row) => {
  const [, name, han, meaning] = row.trim().match(/^([^\p{Script=Han}]+) (\p{Script=Han}+) (.+)$/u);
  return { name, han, meaning };
});

module.exports = { NAME_WORDS: read(SINGLES), COMPOUND_WORDS: read(COMPOUNDS), GIVEN: new Set(GIVEN), NAME_PARTS: new Set(NAME_PARTS), NOT_NAMES };
