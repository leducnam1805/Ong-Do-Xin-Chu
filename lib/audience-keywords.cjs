'use strict';

/**
 * Cách nhận ra từng đối tượng trong lib/audiences.json. Khóa là tên đối tượng trong file Excel.
 * who: nghề hoặc vai của người xin. Nếu họ nói rõ điều mong ("cầu sức khỏe cho mẹ") thì điều mong thắng.
 * whom: người được xin hộ ('cho mẹ'), thắng nghề của người gõ.
 * when: hoàn cảnh cụ thể, thắng cả điều mong chung.
 * lines: lời tặng riêng, dùng khi lời chung của chữ không hợp hoàn cảnh. '*' là cho mọi chữ.
 * Cụm khớp dài nhất thắng. Bình luận gõ không dấu chỉ khớp cụm từ hai chữ trở lên.
 */
const CHILD = { '*': [
  'Chúc bé nhà con hay ăn chóng lớn, ngủ ngoan, cười nhiều.',
  'Chúc bé khỏe, bé ngoan, cả nhà con ấm áp quanh bé.'] };
const PUPIL = { '*': [
  'Chúc bé nhà con ham học, ham hỏi, tới lớp vui như đi hội.',
  'Uốn cây từ thuở còn non. Chúc bé nhà con chăm ngoan, viết chữ thật đẹp.'] };
const CHARM = { Duyên: [
  'Duyên là được người mến. Chúc con đi đâu cũng gặp người quý.',
  'Khéo tay, khéo lời, ấy là duyên. Chúc con được nhiều người thương.'] };
const COUPLE = { Duyên: [
  'Duyên đã gặp thì vun. Chúc hai con thương nhau bền lâu.',
  'Có duyên mới về chung một lối. Chúc hai con nắm tay nhau thật chặt.'] };

module.exports = {
  // Theo độ tuổi
  'Trẻ mầm non (bố mẹ xin hộ)': { whom: ['bé nhà em', 'bé nhà mình', 'cháu mầm non', 'cho bé', 'con nhỏ'], when: ['hay ăn chóng lớn'], lines: CHILD },
  'Trẻ sắp vào lớp 1': { when: ['vào lớp 1', 'lên lớp 1', 'vào lớp một', 'lên lớp một'], lines: PUPIL },
  'Học sinh tiểu học': { whom: ['tiểu học', 'cho con học giỏi', 'cho bé học giỏi', 'lớp 2', 'lớp 3', 'lớp 4', 'lớp 5'], lines: PUPIL },
  'Thiếu niên': { who: ['học hành tấn tới', 'cấp 2', 'cấp hai', 'thcs', 'lớp 6', 'lớp 7', 'lớp 8', 'lớp 9', 'bớt ham chơi'] },
  'Thanh niên mới lớn': { when: ['lập thân', 'vững chí', 'tìm hướng đi', 'chọn nghề', 'chọn ngành'] },
  'Người trẻ lập nghiệp': { who: ['sự nghiệp ổn định', 'công việc ổn định', 'lập nghiệp'] },
  'Trung niên': { who: ['con cái ngoan', 'gia đình yên ấm', 'gia đình êm ấm'] },
  'Người sắp nghỉ hưu': { when: ['về hưu', 'nghỉ hưu'] },
  'Người cao tuổi': { when: ['tuổi già', 'tuổi cao', 'người già'], lines: { '*': [
    'Lão với bạn cùng tuổi xế chiều. Chúc bạn khỏe chân, sáng mắt, con cháu sum vầy.',
    'Già như tùng bách, càng già càng xanh. Lão chúc bạn già ăn ngon, ngủ yên.'] } },
  'Cụ thượng thọ (con cháu xin hộ)': { when: ['mừng thọ', 'thượng thọ', 'đại thọ'], lines: { '*': [
    'Lão mừng cụ thêm tuổi. Chúc cụ khỏe, con cháu quây quần đủ đầy.',
    'Nhà có cụ già như nhà có gốc. Chúc cụ ăn ngon, ngủ yên, minh mẫn.'] } },

  // Học hành, thi cử
  'Học sinh thi vào lớp 10': { who: ['vào lớp 10', 'thi vào 10', 'thi lớp 10', 'vào 10', 'lên lớp 10'] },
  'Học sinh thi trường chuyên': { who: ['trường chuyên', 'thi chuyên', 'lớp chuyên', 'đỗ chuyên'] },
  'Học sinh lớp 12 thi tốt nghiệp, đại học': { who: ['đỗ đại học', 'đậu đại học', 'thi đại học', 'vào đại học', 'thi tốt nghiệp', 'nguyện vọng 1', 'lớp 12', 'sĩ tử'] },
  'Thí sinh thi lại': { when: ['thi lại', 'con trượt', 'em trượt', 'thi trượt', 'ngoái trượt', 'thi rớt'], lines: { '*': [
    'Chúc con giữ lòng bền, lần này đèn sách vững hơn, tay bút chắc hơn.',
    'Nước chảy đá mòn. Chúc con vào phòng thi lòng tĩnh, làm hết sức mình.'] } },
  'Học sinh thi học sinh giỏi, olympic': { who: ['thi học sinh giỏi', 'học sinh giỏi', 'olympic', 'đội tuyển'] },
  'Học sinh năng khiếu nghệ thuật, thể thao': { who: ['trường múa', 'trường nhạc', 'trường mỹ thuật', 'năng khiếu', 'nhạc viện'] },
  'Sinh viên đại học, cao đẳng': { who: ['qua môn', 'sinh viên', 'cuối kỳ', 'cao đẳng', 'ra trường đúng hạn'] },
  'Sinh viên làm khóa luận, sắp ra trường': { when: ['đồ án', 'khóa luận', 'sắp ra trường'] },
  'Học viên cao học, nghiên cứu sinh': { when: ['luận án', 'luận văn', 'cao học', 'tiến sĩ', 'thạc sĩ', 'nghiên cứu sinh'] },
  'Người săn học bổng, du học sinh sắp đi': { who: ['học bổng', 'đậu visa', 'đỗ visa', 'xin visa', 'sắp đi du học'] },
  'Người thi chứng chỉ ngoại ngữ': { who: ['ielts', 'toeic', 'toefl', 'hsk', 'jlpt', 'topik', 'tiếng anh', 'ngoại ngữ', 'thi tiếng'] },
  'Người thi bằng lái xe': { who: ['bằng lái', 'sát hạch lái xe', 'thi lái xe'] },
  'Người thi công chức, viên chức': { who: ['thi công chức', 'đỗ công chức', 'thi viên chức', 'biên chế'] },
  'Người thi chứng chỉ hành nghề': { who: ['chứng chỉ hành nghề', 'chứng chỉ kế toán', 'thi chứng chỉ', 'hành nghề'] },
  'Người lớn đi học lại, học tại chức': { who: ['mới đi học lại', 'đi học lại', 'tại chức', 'vừa học vừa làm'] },
  'Người học chữ Hán, thư pháp': { who: ['học thư pháp', 'học chữ hán', 'luyện chữ', 'học chữ nho'] },
  'Bố mẹ có con đi thi': { whom: ['cho con gái thi', 'cho con trai thi', 'con gái thi', 'con trai thi', 'con tôi thi', 'con em thi', 'cho con thi', 'con đi thi'], lines: { '*': [
    'Chúc cháu vào phòng thi bình tĩnh, chúc bố mẹ cháu ở nhà yên lòng.',
    'Con đi thi, cha mẹ thức cùng. Chúc cháu vững tay bút, cả nhà vui.'] } },

  // Nhà nước, lực lượng, pháp luật
  'Công chức, viên chức': { who: ['công danh', 'công chức', 'viên chức', 'cơ quan nhà nước'] },
  'Cán bộ xã, phường, tổ dân phố': { who: ['tổ trưởng dân phố', 'tổ dân phố', 'trưởng thôn', 'cán bộ xã', 'cán bộ phường', 'ủy ban xã', 'trưởng bản'] },
  'Bộ đội, sĩ quan': { who: ['bộ đội', 'nghĩa vụ quân sự', 'nhập ngũ', 'sĩ quan', 'quân đội', 'biên phòng'] },
  'Công an, cảnh sát giao thông': { who: ['công an', 'cảnh sát'] },
  'Lính cứu hỏa, cứu hộ': { who: ['cứu hỏa', 'cứu hộ', 'chữa cháy', 'cứu nạn'] },
  'Luật sư, thẩm phán, công chứng viên': { who: ['luật sư', 'thẩm phán', 'công chứng', 'tòa án', 'ngành luật'] },

  // Giáo dục, y tế
  'Giáo viên mầm non, phổ thông': { who: ['giáo viên', 'cô giáo', 'thầy giáo', 'dạy học', 'nghề giáo', 'cô nuôi dạy trẻ'] },
  'Giảng viên, nhà nghiên cứu': { who: ['giảng viên', 'đề tài nghiên cứu', 'nhà nghiên cứu', 'nghiên cứu khoa học', 'viện nghiên cứu'] },
  'Gia sư, chủ trung tâm dạy học': { who: ['gia sư', 'trung tâm em', 'trung tâm dạy', 'dạy thêm', 'đông học sinh', 'đông học viên'] },
  'Bác sĩ': { who: ['bác sĩ', 'bác sỹ', 'nha sĩ', 'ngành y', 'học y'] },
  'Điều dưỡng, hộ sinh': { who: ['điều dưỡng', 'hộ sinh', 'y tá', 'nữ hộ sinh', 'hay trực đêm'] },
  'Dược sĩ, chủ nhà thuốc': { who: ['dược sĩ', 'dược sỹ', 'nhà thuốc', 'hiệu thuốc', 'quầy thuốc'] },
  'Thầy thuốc đông y': { who: ['thuốc nam', 'thuốc bắc', 'đông y', 'bốc thuốc', 'lương y'] },

  // Kinh doanh, văn phòng
  'Chủ doanh nghiệp': { who: ['cho công ty', 'công ty em', 'công ty tôi', 'công ty mình', 'doanh nghiệp', 'giám đốc'] },
  'Người khởi nghiệp': { who: ['khởi nghiệp', 'startup', 'mở công ty'] },
  'Tiểu thương ở chợ': { who: ['mua may bán đắt', 'bán ở chợ', 'sạp hàng', 'tiểu thương', 'bán ngoài chợ'] },
  'Người bán hàng online, livestream': { who: ['nổ đơn', 'shop em', 'shop mình', 'bán hàng online', 'bán online', 'bán hàng livestream', 'chủ shop'] },
  'Chủ quán ăn, quán cà phê': { who: ['quán em', 'quán mình', 'quán tôi', 'quán ăn', 'quán cà phê', 'quán cafe', 'quán nhậu', 'mở quán', 'nhà hàng', 'quán phở'] },
  'Chủ cửa hàng, tạp hóa': { who: ['buôn bán nhỏ', 'tạp hóa', 'cửa hàng', 'đại lý'] },
  'Nhân viên kinh doanh, tư vấn bảo hiểm': { who: ['làm sale', 'làm sales', 'nhân viên kinh doanh', 'bảo hiểm', 'chốt nhiều đơn', 'chốt đơn', 'doanh số'] },
  'Môi giới bất động sản': { who: ['bất động sản', 'môi giới', 'nhà đất', 'bán đất'] },
  'Nhà đầu tư chứng khoán, tiền số': { who: ['chứng khoán', 'cổ phiếu', 'tiền số', 'tiền ảo', 'crypto', 'bitcoin', 'coin', 'đầu tư'], lines: { '*': [
    'Chúc con giữ cái đầu lạnh, lòng không nóng vội theo người.',
    'Biết đủ thì lòng yên. Chúc con nghĩ kỹ trước mỗi việc.'] } },
  'Kế toán, kiểm toán': { who: ['kế toán', 'kiểm toán', 'sổ sách'], when: ['mùa quyết toán'] },
  'Nhân viên ngân hàng': { who: ['ngân hàng'] },
  'Nhân viên văn phòng, hành chính': { who: ['tăng lương', 'văn phòng', 'hành chính', 'công sở'] },
  'Nhân sự, trợ lý, thư ký': { who: ['nhân sự', 'trợ lý', 'thư ký', 'tuyển dụng'] },
  'Quản lý, trưởng phòng': { who: ['lên quản lý', 'làm quản lý', 'trưởng phòng', 'lên sếp', 'trưởng nhóm'] },
  'Người đang tìm việc, vừa mất việc': { who: ['cầu xin việc', 'đang xin việc', 'tìm việc', 'thất nghiệp', 'mất việc', 'có việc làm', 'phỏng vấn'], lines: { '*': [
    'Chúc con vững lòng, sớm gặp chỗ hợp tay hợp ý.',
    'Đường nào cũng có lối rẽ. Chúc con bình tâm, người cần mình sẽ gặp mình.'] } },

  // Kỹ thuật, thiết kế, thợ lành nghề
  'Thiết kế đồ họa, làm phim, dựng video': { who: ['thiết kế', 'đồ họa', 'làm phim', 'dựng phim', 'dựng video', 'designer', 'nhiếp ảnh', 'chụp ảnh'] },
  'Kỹ sư cơ khí, điện, điện tử': { who: ['kỹ sư', 'kỹ sư điện', 'cơ khí', 'điện tử', 'kỹ sư cơ khí'] },
  'Kiến trúc sư, kỹ sư xây dựng': { who: ['xây dựng', 'kiến trúc sư', 'kỹ sư xây dựng', 'nhiều công trình', 'cầu đường'] },
  'Thợ xây, thợ hồ': { who: ['thợ xây', 'thợ hồ', 'phụ hồ', 'làm hồ'] },
  'Thợ điện nước, sửa xe, thợ máy': { who: ['sửa xe', 'điện nước', 'thợ máy', 'thợ điện', 'sửa chữa', 'gara'] },
  'Thợ mộc, thợ rèn, nghề thủ công': { who: ['nghề mộc', 'thợ mộc', 'thợ rèn', 'thủ công', 'làng nghề', 'đồ gỗ', 'thợ may', 'làm gốm'] },

  // IT, không nêu ngôn ngữ
  'Lập trình viên nói chung': { who: ['dev', 'coder', 'developer', 'lập trình viên', 'lập trình', 'dân it', 'làm it', 'ngành it', 'làm phần mềm', 'viết phần mềm', 'không bug', 'hết bug', 'ít bug', 'đỡ bug', 'fix bug', 'code không lỗi', 'vòng lặp', 'if else', 'câu lệnh'] },
  'Học sinh, sinh viên ngành IT': { who: ['công nghệ thông tin', 'học lập trình', 'học it', 'sinh viên it', 'khoa học máy tính', 'học cntt', 'học code'] },
  'Lập trình viên mới ra trường': { who: ['xin việc lập trình', 'dev mới ra trường', 'fresher', 'intern', 'thực tập sinh it'], when: ['mới ra trường'] },
  'Lập trình viên giao diện (front-end)': { who: ['front end', 'frontend', 'dev front end', 'lập trình viên giao diện'] },
  'Lập trình viên máy chủ (back-end)': { who: ['back end', 'backend', 'dev back end', 'server không sập'] },
  'Lập trình viên toàn phần (full-stack)': { who: ['full stack', 'fullstack', 'dev full stack'] },
  'Lập trình viên di động': { who: ['app điện thoại', 'làm app', 'viết app', 'lập trình di động', 'dev mobile', 'ứng dụng di động'] },
  'Lập trình viên game': { who: ['làm game', 'viết game', 'lập trình game', 'dev game', 'game dev'] },
  'Lập trình viên nhúng, IoT': { who: ['làm nhúng', 'lập trình nhúng', 'dev nhúng', 'iot', 'vi điều khiển'] },
  'Kỹ sư AI, học máy': { who: ['làm ai xin', 'kỹ sư ai', 'dev ai', 'học máy', 'trí tuệ nhân tạo', 'machine learning', 'model hội tụ', 'train model'] },
  'Kỹ sư dữ liệu, phân tích dữ liệu': { who: ['làm data', 'kỹ sư dữ liệu', 'phân tích dữ liệu', 'data engineer', 'data analyst', 'khoa học dữ liệu'] },
  'Kiểm thử phần mềm (tester, QA)': { who: ['tester', 'kiểm thử', 'bắt hết bug', 'làm qa', 'làm qc'] },
  'DevOps, SRE, kỹ sư đám mây': { who: ['devops', 'làm sre', 'kỹ sư đám mây', 'làm cloud', 'kỹ sư cloud'] },
  'Quản trị mạng, hệ thống': { who: ['quản trị mạng', 'quản trị hệ thống', 'sysadmin', 'kỹ sư mạng'] },
  'Chuyên viên an toàn thông tin': { who: ['bảo mật', 'an toàn thông tin', 'an ninh mạng', 'pentest', 'pentester'] },
  'Quản trị cơ sở dữ liệu': { who: ['dba', 'cơ sở dữ liệu', 'làm dba', 'quản trị cơ sở dữ liệu'] },
  'Phân tích nghiệp vụ (BA)': { who: ['phân tích nghiệp vụ', 'business analyst', 'bớt đổi yêu cầu', 'đổi yêu cầu'] },
  'Quản lý dự án, sản phẩm (PM, PO)': { who: ['quản lý dự án', 'dự án đúng hạn', 'làm pm', 'pm xin', 'làm po', 'product owner', 'scrum master'] },
  'Trưởng nhóm, kiến trúc sư phần mềm': { who: ['tech lead', 'techlead', 'team lead', 'leader', 'kiến trúc sư phần mềm'] },
  'Thiết kế trải nghiệm (UI/UX)': { who: ['ui ux', 'uiux', 'thiết kế ui', 'thiết kế trải nghiệm', 'thiết kế giao diện'], lines: CHARM },
  'Hỗ trợ kỹ thuật, trực tổng đài IT': { who: ['helpdesk', 'help desk', 'it support', 'hỗ trợ kỹ thuật', 'tổng đài'] },
  'Lập trình viên tự do (freelancer)': { who: ['freelance', 'freelancer', 'nhiều dự án', 'làm tự do'] },
  'Kỹ sư cầu nối (BrSE), làm với khách Nhật': { who: ['kỹ sư cầu nối', 'brse', 'khách nhật'] },
  'Giảng viên, người dạy lập trình': { who: ['dạy lập trình', 'dạy code', 'dạy tin học', 'dạy tin'] },
  'Người trái ngành học lập trình': { who: ['chuyển ngành sang it', 'chuyển sang it', 'trái ngành', 'chuyển ngành'] },

  // Lao động phổ thông, vận tải, dịch vụ
  'Công nhân nhà máy, khu công nghiệp': { who: ['công nhân', 'khu công nghiệp', 'nhà máy', 'xưởng may', 'tăng ca'] },
  'Tài xế xe tải, xe khách': { who: ['xe đường dài', 'xe tải', 'xe khách', 'tài xế', 'lái xe', 'xe container'] },
  'Tài xế công nghệ, shipper': { who: ['shipper', 'xe ôm', 'chạy grab', 'tài xế công nghệ', 'xe công nghệ', 'giao hàng', 'chạy ship'] },
  'Phi công, tiếp viên hàng không': { who: ['tiếp viên', 'phi công', 'hàng không', 'tiếp viên hàng không'] },
  'Thủy thủ, thuyền viên': { who: ['tàu biển', 'thủy thủ', 'thuyền viên', 'đi tàu'] },
  'Bảo vệ, lao công, giúp việc': { who: ['giúp việc', 'lao công', 'làm bảo vệ', 'tạp vụ', 'quét rác', 'vệ sinh môi trường'] },
  'Đầu bếp, phục vụ, pha chế': { who: ['đầu bếp', 'phụ bếp', 'phục vụ bàn', 'pha chế', 'làm bếp', 'làm bánh'] },
  'Thợ tóc, làm móng, trang điểm, spa': { who: ['tiệm nail', 'làm nail', 'tiệm tóc', 'thợ tóc', 'làm tóc', 'cắt tóc', 'trang điểm', 'make up', 'spa', 'làm móng'], lines: CHARM },
  'Hướng dẫn viên, nhân viên khách sạn': { who: ['hướng dẫn viên', 'khách sạn', 'homestay', 'du lịch', 'lễ tân'], lines: CHARM },
  'Người buôn ve chai, bán hàng rong, vé số': { who: ['vé số', 've chai', 'hàng rong', 'đồng nát'], when: ['bán vé số'] },

  // Nông, ngư nghiệp
  'Nông dân trồng lúa, hoa màu': { who: ['nông dân', 'được mùa', 'trồng lúa', 'làm ruộng', 'làm nông', 'trồng rau', 'mùa màng'] },
  'Người trồng cây ăn quả, cà phê, hoa Tết': { who: ['trồng đào', 'trồng mai', 'trồng hoa', 'trồng quất', 'cà phê được giá', 'trồng cà phê', 'được giá', 'sầu riêng', 'trồng cây', 'làm vườn'] },
  'Người chăn nuôi': { who: ['trại heo', 'trại lợn', 'trại gà', 'chăn nuôi', 'nuôi heo', 'nuôi lợn', 'nuôi gà', 'nuôi bò', 'nuôi vịt'] },
  'Ngư dân, người nuôi trồng thủy sản': { who: ['đi biển', 'yên biển lặng', 'ngư dân', 'nuôi tôm', 'nuôi cá', 'đánh cá', 'tàu cá', 'thủy sản'] },
  'Người trồng rừng, kiểm lâm': { who: ['kiểm lâm', 'trồng rừng', 'giữ rừng'] },

  // Nghệ thuật, nội dung, thể thao
  'Ca sĩ, nhạc sĩ, diễn viên': { who: ['đi hát', 'ca sĩ', 'ca sỹ', 'nhạc sĩ', 'diễn viên', 'nghệ sĩ', 'ca hát'], lines: CHARM },
  'Họa sĩ, nhà văn, nhà thơ': { who: ['họa sĩ', 'viết văn', 'nhà văn', 'nhà thơ', 'làm thơ', 'vẽ tranh', 'viết sách'] },
  'Nhà báo, biên tập viên': { who: ['làm báo', 'nhà báo', 'phóng viên', 'biên tập'] },
  'TikToker, streamer, người làm nội dung': { who: ['tiktoker', 'streamer', 'youtuber', 'lên xu hướng', 'kênh em', 'làm nội dung', 'sáng tạo nội dung', 'nhiều người xem'], lines: CHARM },
  'Game thủ, vận động viên esports': { who: ['leo rank', 'game thủ', 'esports', 'lên rank', 'chơi game'] },
  'Vận động viên, huấn luyện viên': { who: ['đá giải', 'vận động viên', 'huấn luyện viên', 'đá bóng', 'thi đấu', 'huy chương', 'chạy bộ', 'marathon'] },
  'Tăng ni, phật tử, người hành thiện': { who: ['thanh thản', 'phật tử', 'làm từ thiện', 'thiện nguyện', 'hành thiện', 'tu tập'] },

  // Gia đình
  'Bố mẹ xin cho con cái': { whom: ['con cái ngoan ngoãn', 'con ngoan', 'con cái khỏe', 'cho các con', 'cho con trai', 'cho con gái', 'cho con em'], when: ['con cái ngoan ngoãn'], lines: { '*': [
    'Chúc các cháu nhà con khỏe, ngoan, lớn lên nên người.',
    'Cha mẹ vun, con cái nở hoa. Chúc nhà con êm ấm.'] } },
  'Con cái xin cho bố mẹ': { whom: ['bố mẹ sống lâu', 'cho bố mẹ', 'cho ba mẹ', 'cho cha mẹ', 'tặng bố mẹ', 'tặng ba mẹ', 'tặng mẹ', 'tặng bố', 'cho mẹ', 'cho bố', 'cho ba'] },
  'Cháu xin cho ông bà': { whom: ['tặng ông bà', 'cho ông bà', 'tặng bà', 'cho bà ngoại', 'cho bà nội', 'cho ông nội', 'cho ông ngoại'], lines: { Hiếu: [
    'Hiếu là siêng về thăm ông bà. Chúc ông bà con khỏe, nhà con vui.',
    'Lão mừng vì con nhớ tới ông bà. Chúc cả nhà con sum vầy.'] } },
  'Vợ chồng mới cưới': { when: ['mới cưới', 'sắp cưới', 'đám cưới', 'tân hôn', 'cưới vợ', 'cưới chồng'] },
  'Vợ chồng đang bất hòa': { when: ['vợ chồng hòa thuận', 'vợ chồng cãi nhau', 'hòa thuận trở lại', 'giận chồng', 'giận vợ', 'vợ giận', 'chồng giận'], lines: { '*': [
    'Chúc hai con nói với nhau lời êm, nghe nhau cho hết câu.',
    'Bát đũa còn có lúc xô. Chúc nhà con ấm lại, hiểu nhau hơn.'] } },
  'Người mong có con': { when: ['mong có em bé', 'có em bé', 'mong có con', 'có tin vui', 'sớm có con', 'chữ có con', 'xin có con', 'cầu có con', 'cầu con', 'có bầu'], lines: { '*': [
    'Chúc hai vợ chồng con an lòng, thương nhau, ngày nào cũng ấm.',
    'Nhà êm là đất lành. Chúc hai con khỏe, lòng nhẹ, tay trong tay.'] } },
  'Phụ nữ mang thai': { when: ['mẹ tròn con vuông', 'sắp sinh', 'mang thai', 'mang bầu', 'bà bầu', 'đang bầu'], lines: { '*': [
    'Chúc mẹ khỏe, bé khỏe, cả nhà quây quần bên con.',
    'Chúc con ăn ngon, ngủ yên, lòng thảnh thơi đón bé.'] } },
  'Gia đình mới sinh em bé': { when: ['đầy tháng', 'mới sinh', 'thôi nôi', 'mới đẻ', 'sơ sinh'], lines: CHILD },
  'Bố, mẹ đơn thân': { when: ['một mình nuôi con', 'mẹ đơn thân', 'bố đơn thân', 'làm mẹ đơn thân'], lines: { '*': [
    'Con vững thì nhà vững. Chúc nhà con ngày nào cũng ấm.',
    'Lão quý tấm lòng của con. Chúc con khỏe, cháu ngoan, nhà yên.'] } },
  'Gia đình đông thế hệ, trưởng họ': { who: ['nhà thờ họ', 'trưởng họ', 'dòng họ', 'từ đường', 'giỗ họ'] },
  'Anh chị em, họ hàng có xích mích': { when: ['anh em trong nhà', 'anh chị em hòa thuận', 'anh em hòa thuận', 'chị em hòa thuận', 'họ hàng hòa thuận'] },

  // Tình duyên, bạn bè
  'Người độc thân tìm người yêu': { who: ['thoát ế', 'có người yêu', 'hết ế', 'độc thân', 'có bồ', 'có gấu'] },
  'Người bị giục cưới': { who: ['giục lấy chồng', 'giục lấy vợ', 'giục cưới', 'bị giục'] },
  'Các cặp đang yêu': { who: ['em và người yêu', 'anh và người yêu', 'và người yêu', 'và bạn gái', 'và bạn trai', 'cho hai đứa', 'bọn em yêu nhau'], lines: COUPLE },
  'Người yêu xa': { when: ['yêu xa'], lines: COUPLE },
  'Người thất tình, vừa chia tay, ly hôn': { when: ['chia tay', 'thất tình', 'ly hôn', 'ly dị', 'người yêu cũ'], lines: { '*': [
    'Chuyện cũ để gió mang đi. Chúc con nhẹ lòng, ngủ ngon.',
    'Mưa rồi cũng tạnh. Chúc con thương lấy mình trước đã.'] } },
  'Bạn bè tặng chữ cho nhau': { whom: ['bạn thân', 'tặng bạn', 'cho bạn em', 'tình bạn'] },

  // Sức khỏe, lúc khó khăn
  'Người đang ốm, chữa bệnh dài ngày': { when: ['khỏi bệnh', 'hết bệnh', 'chữa bệnh', 'đang ốm', 'bị bệnh', 'ung thư', 'phẫu thuật', 'sắp mổ', 'mau khỏi ốm'], lines: { '*': [
    'Chúc người bệnh mỗi ngày một nhẹ, có người thương ở cạnh.',
    'Chúc nhà con vững lòng, thuốc thang đều đặn, đêm ngủ được yên.'] } },
  'Người chăm người ốm': { when: ['nằm viện', 'chăm bố', 'chăm mẹ', 'chăm người ốm', 'ở viện', 'trong viện'], lines: { '*': [
    'Chúc người nhà con đỡ đau. Con chăm người, nhớ chăm cả mình.',
    'Lão quý tấm lòng con. Chúc cả người ốm lẫn người chăm đều khỏe.'] } },
  'Người khuyết tật': { who: ['xe lăn', 'khuyết tật', 'khiếm thị', 'khiếm thính'] },
  'Người mất ngủ, căng thẳng': { when: ['mất ngủ', 'khó ngủ', 'căng thẳng', 'stress', 'áp lực', 'ngủ ngon'] },
  // Xem isInDistress trong calligraphy.cjs: người trực live được báo ngay.
  'Người có lời lẽ tuyệt vọng': { when: ['không muốn sống', 'muốn chết', 'không muốn cố nữa', 'không muốn tồn tại', 'muốn tự tử', 'tự tử', 'tự sát',
    'chán sống', 'muốn biến mất', 'không thiết sống', 'kết thúc cuộc đời', 'không còn muốn sống', 'sống không nổi'], lines: { '*': [
    'Lão nghe con rồi. Con ở lại với lão một chút, và gọi cho người con tin nhé.'] } },
  'Người có tang, nhớ người đã mất': { when: ['nhà em vắng bố', 'nhà em vắng mẹ', 'vắng bố', 'vắng mẹ', 'mới mất', 'vừa mất', 'đã mất', 'qua đời', 'có tang', 'bố mất', 'mẹ mất', 'ba mất',
    'bà mất', 'ông mất', 'giỗ đầu', 'người đã khuất'], lines: { '*': [
    'Người đi xa vẫn ở trong lòng người ở lại. Chúc con đêm nay ngủ yên.',
    'Lão chia buồn cùng nhà con. Thương nhớ rồi sẽ hóa thành ấm áp.'] } },
  'Người đang mang nợ, làm ăn thất bại': { when: ['trả hết nợ', 'trả nợ', 'hết nợ', 'nợ nần', 'mang nợ', 'phá sản', 'làm ăn thất bại', 'thua lỗ'], lines: { '*': [
    'Từng bước một rồi cũng tới. Chúc con vững lòng, sức bền.',
    'Còn sức còn làm lại được. Chúc con ngủ yên, sáng mai thêm việc tốt.'] } },
  'Người nóng tính muốn sửa mình': { who: ['nóng tính', 'nóng nảy', 'bớt nóng', 'hay cáu'] },
  'Người cai rượu, thuốc lá, cờ bạc': { when: ['bỏ thuốc lá', 'bỏ thuốc', 'cai thuốc', 'bỏ rượu', 'cai rượu', 'bỏ cờ bạc', 'cai nghiện', 'bỏ bài bạc'] },
  'Người vùng bão lũ, thiên tai': { when: ['vừa lũ', 'bão lũ', 'lũ lụt', 'ngập lụt', 'sạt lở', 'thiên tai', 'sau bão', 'mùa bão'], lines: { '*': [
    'Chúc quê con sớm khô ráo, nhà nhà đỡ đần nhau dựng lại.',
    'Nước rút rồi đồng lại xanh. Chúc cả nhà con bình yên.'] } },

  // Theo dịp, mốc
  'Người khai bút, mở hàng đầu năm': { who: ['khai xuân', 'mở hàng', 'khai bút', 'đầu xuân'] },
  'Người khai trương': { who: ['khai trương'] },
  'Người mua nhà, về nhà mới, động thổ': { who: ['tân gia', 'nhà mới', 'động thổ', 'mua nhà', 'xây nhà', 'nhập trạch', 'cất nhà'] },
  'Người mới mua xe': { who: ['mua xe', 'xe mới', 'mua ô tô'] },
  'Người tuổi Mùi, năm tuổi': { who: ['năm tuổi', 'tuổi mùi'] },
  'Người mừng sinh nhật': { who: ['sinh nhật'] },
  'Người sắp đi xa, chuyển chỗ ở': { who: ['sắp đi xa', 'vào nam', 'ra bắc', 'chuyển nhà', 'vào sài gòn', 'ra hà nội', 'vào nam lập nghiệp', 'chuyển trọ'] },

  // Xa quê, nước ngoài
  'Người đi xuất khẩu lao động': { who: ['xuất khẩu lao động', 'bên nhật', 'bên hàn', 'bên đài loan', 'làm bên', 'xklđ'] },
  'Du học sinh đang ở nước ngoài': { who: ['du học sinh', 'đang du học', 'du học'] },
  'Kiều bào': { who: ['từ mỹ', 'ở mỹ', 'việt kiều', 'kiều bào', 'từ úc', 'từ đức', 'từ pháp', 'từ canada', 'ở nước ngoài', 'ở châu âu'] },
  'Người tỉnh xa lên phố làm ăn': { who: ['xa quê', 'xa quê lập nghiệp', 'lên thành phố', 'xa nhà', 'ở trọ'] },
  'Người nước ngoài tò mò văn hóa Việt': { who: ['calligraphy', 'can i have', 'write for me', 'please write'] },

  // Người xem đặc biệt
  'Người vào xem, chưa biết xin gì': { who: ['chữ gì cũng được', 'chữ nào cũng được', 'chưa biết xin gì', 'không biết xin gì'] },
  'Người xin chữ theo tên mình hoặc tên con': { who: ['chữ tên em', 'tên em', 'tên con', 'tên mình', 'theo tên', 'tên bé'] },
  'Người muốn treo chữ trong nhà': { who: ['treo phòng khách', 'treo nhà', 'treo trong nhà', 'phòng khách', 'phòng thờ'] },
  'Người sưu tầm, yêu thư pháp': { who: ['yêu thư pháp', 'mê thư pháp', 'sưu tầm'] },
  'Người tặng quà lớn, khách quen': { who: ['bức bốn chữ', 'bức đại tự', 'bức to'] },
  'Người xin số, cầu trúng số': { when: ['đánh đề', 'trúng số', 'số đề', 'trúng lô', 'xổ số', 'xin con số', 'xin số may mắn', 'con lô'], lines: { '*': [
    'Lão chỉ có chữ, không có số. Chúc con chăm tay hay làm, lộc tới bền lâu.',
    'Số thì lão chịu. Lão chúc con siêng năng, đồng tiền làm ra ấm tay.'] } },
  'Người trêu đùa, thử ông đồ': { who: ['mà lười', 'lười biếng', 'không làm mà có ăn', 'ngồi chơi', 'cho vui'], lines: { '*': [
    'Lão cũng muốn thế lắm, mà mực còn phải mài. Chúc con cười cả ngày.',
    'Con đùa khéo, lão cười rung cả râu. Chúc con vui khỏe.'] } },
  'Nhóm, lớp học, công ty xin chung': { who: ['cả lớp', 'cả nhóm', 'cả công ty', 'cả đội', 'cả team', 'lớp em', 'cho lớp'], lines: { '*': [
    'Một cây làm chẳng nên non. Chúc tất cả đồng lòng, cùng vui cùng tiến.',
    'Đông tay thì vỗ nên kêu. Chúc cả nhóm hòa thuận, giúp nhau.'] } }
};
