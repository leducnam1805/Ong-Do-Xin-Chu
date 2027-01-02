# Sân chữ ông đồ cho TikTok Live

Màn hình live dọc 9:16 (`1080×1920`) cho OBS hoặc TikTok Live Studio. Người xem bình luận điều mình mong, ông đồ chọn một chữ hợp, viết từng nét trên giấy đỏ, đọc lời chúc rồi treo chữ lên dây. Chữ viết là chữ Hán, kèm tên quốc ngữ bên dưới. Lập trình viên thì xin được cả chữ khai báo như `const`, `def`, `=>`.

| Viết chữ | Bức đại tự | Đông người chờ |
| :---: | :---: | :---: |
| ![Ông đồ viết chữ](docs/demo/viet-chu.png) | ![Bức đại tự bốn chữ](docs/demo/dai-tu.png) | ![Nhiều người chờ xin chữ](docs/demo/xep-hang.png) |

## Cài đặt và chạy

### Cần những gì

| Phần mềm | Để làm gì | Tải ở đâu |
| :--- | :--- | :--- |
| [Git](https://git-scm.com/install/windows) | Tải mã nguồn và cập nhật bản mới | Trang bên, hoặc lệnh `winget` ở bước 1 |
| [Bun](https://bun.com/docs/installation) từ 1.1 | Chạy server và cài thư viện JavaScript | Lệnh PowerShell ở bước 1 |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) | Tạo môi trường Python và cài thư viện giọng đọc | Lệnh PowerShell ở bước 1 |
| Python 3.12 | Chạy giọng đọc ZeroTTS | uv tự tải ở bước 3, không cần tải riêng |

Bun cần Windows 10 bản 1809 trở lên. Lần chạy đầu cần mạng để tải mô hình giọng đọc, khoảng 870 MB.

Không cần giọng đọc thì bỏ qua uv, Python và bước 3. Live vẫn chạy, lời ông đồ hiện thành chữ.

Chỉ làm theo **một** phần đúng với máy của bạn: [Cài trên Windows](#cài-trên-windows) hoặc [Cài trên macOS, Linux](#cài-trên-macos-linux). Lệnh hai bên khác nhau, đừng chép lẫn:

| | Windows | macOS, Linux |
| :--- | :--- | :--- |
| Python trong `.venv` | `.venv\Scripts\python.exe` | `.venv/bin/python` |
| Đặt biến môi trường | `$env:TEN = "giá trị"` (PowerShell) | `export TEN="giá trị"` |

### Cài trên Windows

Mọi lệnh trong phần này chạy trong **PowerShell**, không phải Command Prompt (cmd). Nhìn đầu dòng để phân biệt: PowerShell là `PS C:\...>`, cmd là `C:\...>` không có chữ `PS`.

**Bước 1. Cài Git, Bun và uv.** Bấm phím Windows, gõ `PowerShell`, mở lên rồi chạy lần lượt từng lệnh:

```powershell
winget install --id Git.Git -e --source winget
powershell -c "irm bun.sh/install.ps1|iex"
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

**Đóng PowerShell rồi mở lại** để máy nhận các lệnh mới, sau đó kiểm tra. Mỗi lệnh phải in ra số phiên bản:

```powershell
git --version
bun --version
uv --version
```

**Bước 2. Tải mã nguồn và cài thư viện JavaScript.** `cd` tới nơi muốn đặt dự án trước, rồi chạy:

```powershell
git clone https://github.com/leducnam1805/Ong-Do-Xin-Chu.git
cd Ong-Do-Xin-Chu
bun install
```

Đã có sẵn thư mục dự án thì chỉ cần `cd` vào đó và chạy `bun install`.

**Bước 3. Cài Python và giọng đọc.** Vẫn đứng trong thư mục dự án:

```powershell
uv python install 3.12
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
```

Ba lệnh này lần lượt tải Python 3.12, tạo môi trường riêng trong thư mục `.venv`, rồi cài thư viện giọng đọc vào đó.

Không cần kích hoạt `.venv`, server tự tìm Python trong đó. Muốn tự cài Python thì tải bản **Windows installer (64-bit)** ở [python.org](https://www.python.org/downloads/windows/), chọn từ 3.11 đến 3.14. Bản 3.15 chưa dùng được trên Windows vì thư viện `onnxruntime` chưa hỗ trợ.

**Bước 4. Chạy lần đầu.** Chạy cả hai dòng trong cùng một cửa sổ PowerShell:

```powershell
$env:HF_HUB_DISABLE_XET = "1"
bun start
```

Dòng đầu tránh lỗi tải mô hình giọng đọc bị treo ở 0 byte trên một số máy. Chạy xong nó không in ra gì, như vậy là đúng. Nó chỉ có tác dụng trong cửa sổ đang mở, đóng cửa sổ là hết.

Đợi tới khi cửa sổ hiện `[ZeroTTS] Sẵn sàng` là ông đồ đọc được.

**Những lần sau.** Mô hình đã tải xong thì không cần dòng `$env:` nữa. Mở PowerShell, `cd` vào thư mục dự án rồi chạy:

```powershell
bun start
```

Giữ cửa sổ PowerShell mở trong lúc live. Bấm `Ctrl + C` để dừng.

Nếu đang dùng cmd thì lệnh `$env:...` báo lỗi. Thay bước 4 bằng:

```bat
set HF_HUB_DISABLE_XET=1
bun start
```

### Cài trên macOS, Linux

Linux cần có sẵn `git`, `curl` và `unzip`.

```bash
curl -fsSL https://bun.com/install | bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Mở lại terminal rồi chạy tiếp:

```bash
git clone https://github.com/leducnam1805/Ong-Do-Xin-Chu.git
cd Ong-Do-Xin-Chu
bun install
uv python install 3.12
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
bun start
```

### Mở trang

| Trang | Địa chỉ |
| :--- | :--- |
| Màn hình live và bảng điều khiển | http://localhost:3000 |
| Nguồn cho OBS (Browser Source `1080 × 1920`) | http://localhost:3000/?obs=1 |
| Quản trị và thử lệnh RPC | http://localhost:3000/admin |

### Lỗi hay gặp khi cài

| Hiện tượng | Cách xử lý |
| :--- | :--- |
| `bun`, `uv` hoặc `git` "is not recognized" | Đóng hết cửa sổ PowerShell rồi mở lại. Riêng Bun, chạy thử `& "$env:USERPROFILE\.bun\bin\bun" --version`; nếu ra số phiên bản thì thêm `%USERPROFILE%\.bun\bin` vào biến `Path` của Windows |
| Không có lệnh `winget` | Tải Git ở [git-scm.com](https://git-scm.com/install/windows) |
| Cài giọng đọc báo lỗi ở `onnxruntime` | `.venv` đang dùng Python 3.15 trở lên. Xóa thư mục `.venv` rồi làm lại bước 3 |
| Màn hình live chạy nhưng không có tiếng, cửa sổ báo `Worker thoát` hoặc `Không chạy được` | Thư viện giọng đọc chưa cài xong. Chạy lại lệnh `uv pip install` ở bước 3 rồi `bun start` |
| `uv pip install` báo không tìm thấy `.venv/bin/python` | Đó là lệnh của macOS, Linux. Trên Windows dùng `.venv\Scripts\python.exe` như ở bước 3 |
| Lệnh `$env:...` báo lỗi | Đang ở cmd chứ không phải PowerShell. Mở PowerShell, hoặc dùng `set HF_HUB_DISABLE_XET=1` |
| Tải mô hình giọng đọc đứng yên ở 0% | Bấm `Ctrl + C`, chạy lại đủ hai dòng ở bước 4 |
| Cổng 3000 đang bị dùng | Tắt cửa sổ server cũ, hoặc đổi cổng: `$env:PORT = "3001"` rồi `bun start`, và mở `http://localhost:3001` |

### Giọng ông đồ

Giọng mặc định là `huuduc` (Hữu Đức: nam, lớn tuổi, trầm, điềm đạm), đọc chậm lại một chút cho ra dáng ông cụ ngoài bảy mươi. Đổi giọng, nhịp đọc và âm lượng ở trang quản trị, mục **Giọng ông đồ**: nghe thử trước, ưng thì bấm lưu; trang live dùng từ lượt kế tiếp và lần chạy sau vẫn giữ.

Chỉ mở một màn hình live tại một thời điểm, vì mỗi trang tự xếp hàng và tự phát tiếng.

Các biến dưới đây đều không bắt buộc. Đặt biến trước khi chạy `bun start`, trong cùng cửa sổ, ví dụ với PowerShell: `$env:PORT = "3001"`.

| Biến môi trường | Tác dụng |
| :--- | :--- |
| `TIKTOK_USER` | Tự kết nối kênh này khi khởi động |
| `DISABLE_TIKTOK_AUTOCONNECT=1` | Không tự kết nối |
| `DISABLE_ZEROTTS_WORKER=1` | Chạy không có giọng đọc, lời ông đồ vẫn hiện thành chữ |
| `ELDER_PACE` | Nhịp đọc mặc định, `0.8` đến `1.1`, không đặt thì là `0.94`; số nhỏ hơn thì chậm và trầm hơn, `1` là giữ nguyên. Nhịp đã lưu ở trang quản trị được ưu tiên hơn |
| `TTS_CACHE_MB` | Dung lượng tối đa của giọng đã tạo trong `data/tts-cache/`, mặc định `1024`. Lúc khởi động, vượt mức thì xóa những câu lâu không dùng nhất; cần lại thì tự tạo lại |
| `PORT` | Cổng, mặc định `3000` |
| `DATA_DIR` | Nơi lưu dữ liệu, mặc định `data/` |

## Người xem làm gì, sân chữ đáp lại thế nào

| Sự kiện | Kết quả | Điểm bút |
| :--- | :--- | :---: |
| Bình luận điều mong, ví dụ "xin chữ thi đỗ", "cầu bình an", "xin chữ Nhẫn" | Một chữ trên giấy đỏ trơn. Mỗi người một lượt miễn phí trong 10 phút; còn từ 2 người chờ trở xuống thì được xin thêm chữ khác, không còn ai chờ thì sau 2 phút được xin lại chữ cũ | `+10` |
| Bình luận xin đích danh một chữ, ví dụ "xin chữ Tú", "xin chữ Bình An", "xin chữ Nguyễn", "xin nisa", hoặc chỉ gõ tên: "Tú ạ", "My", "Thanh trúc" | Đúng chữ đó: chữ Hán nếu có trong kho (`lib/name-words.cjs`), không thì chữ quốc ngữ. Tên gõ trơn chỉ nhận khi mọi tiếng đều hay dùng đặt tên; tên bị bỏ sót thì thêm vào `GIVEN`, câu chuyện trò bị nhầm thành tên thì thêm vào `NOT_NAMES` trong cùng file. Từ tục và từ xúc phạm không được viết | `+10` |
| Bình luận xin chữ lập trình, ví dụ "Em code Java, xin chữ final", "Dev Python xin chữ khai báo hàm", "xin chữ vòng lặp for", "xin chữ if else" | Chữ lập trình của ngôn ngữ đó, tính như một lượt miễn phí | `+10` |
| Quà từ 1 xu | Chữ trên giấy viền vàng, được viết trước lượt miễn phí | `+20` / xu |
| Quà từ 5 xu | Giấy rắc vàng | `+20` / xu, từ 10 xu là `+30` / xu |
| Quà từ 20 xu | Bức hai chữ | `+30` / xu |
| Quà từ 100 xu | Bức đại tự bốn chữ, cả sân vái | `+50` / xu |
| Thả tim | Mài mực. Đủ 1.000 tim thì đầy nghiên và ông đồ viết tặng cả phòng một bức | `+1` / tim |
| Follow, chia sẻ | Gióng trống. Đủ 10 follow mới thì ông đồ viết bức bốn chữ tặng cả phòng | `+10` |

- Xin chữ mà chưa tới lượt thì hiện thẻ "Lão nghe rồi" kèm chữ sẽ viết và số người còn chờ. Xin lại trong 10 phút thì thẻ nhắc đang chờ, đang viết hay đã tặng.
- Chưa tới lượt mà xin sang chữ khác thì chữ được đổi, giữ nguyên chỗ trong hàng và vẫn là một lượt. Đang viết hoặc đã viết xong thì không đổi nữa.
- Chúc chính ông đồ ("Con chúc ông mạnh khỏe") thì ông đồ cảm ơn trước rồi tặng một chữ hợp với lời chúc. Chúc ông bà, thầy cô hay người nhà thì vẫn là xin chữ như thường.
- Kể chuyện thi cử ("Mai thi rồi mà lo quá ông ạ", "đi thi được 10", "con thi trượt rồi") thì cũng được một chữ, kèm lời động viên đúng chuyện đó. Đang có lượt rồi thì giữ nguyên chữ cũ và hiện thẻ động viên, không đọc thành tiếng. Sửa lời và cách nhận ra câu trong `lib/exam-talk.cjs`.
- Chỉ gõ "con", "em", "cho con với" thì hiện thẻ hỏi "Con muốn xin chữ gì? Gõ tên con cũng được.", mỗi người nhiều nhất một lần mỗi phút. Gõ chữ Hán (福禄寿) cũng được nếu các chữ đó có trong kho.
- Một chuỗi quà liên tiếp chỉ tính là một lượt, theo tổng số xu.
- Chữ lập trình không có bản hai hay bốn chữ. Quà từ 20 xu thì tờ giấy có thêm một dòng ví dụ khai báo.
- Người xem cho biết mình là ai ("em làm kế toán", "xin chữ cho mẹ") thì ông đồ chọn trong các chữ mà danh sách đối tượng gợi ý. Nếu họ nói rõ điều mong thì điều mong được ưu tiên.
- Khi có lời tuyệt vọng, bảng điều khiển hiện khung báo cho người trực live. Khung này không có ở nguồn OBS.
- Người tặng quà được viết đúng điều mong đã bình luận gần nhất.
- Ngay khi có từ 2 người chờ lượt miễn phí, ông đồ viết nhanh hơn nhưng vẫn đọc đủ ý nghĩa của chữ, mỗi lượt khoảng 12 đến 17 giây.
- Xin hai tên một lúc ("xin chữ Khánh Ly và Bích Hà", "Tuyết Nhi, Đắc Thuận", "Đắc Thuận & Tuyết Nhi") thì cả hai tên lên chung một bức: chữ Hán nếu cả hai tên đều có, không thì mỗi tên một dòng quốc ngữ. Xin từ ba tên trở lên thì chưa viết chung.
- Chữ được chọn theo đúng điều người xem xin, và lời đọc luôn nói chữ đó nghĩa là gì. Với chữ lập trình, lời đọc nói từ khóa dùng để làm gì và của ngôn ngữ nào, ví dụ "để khai báo hàm trong Python".
- Cứ 2 phút ông đồ tặng cả phòng một chữ: bình an, tài lộc, thi đỗ, sức khỏe, tình duyên, may mắn, lần lượt. Đồng hồ bên phải bàn đếm ngược tới lúc đó, để người không bình luận cũng có cái chờ. Đổi số phút hoặc tắt ở trang quản trị, mục **Lời với cả phòng**. Chữ và lời nằm trong `lib/room-gift.cjs`.
- Mục tiêu follow: thanh ở góc trên bên phải tờ giấy đếm follow mới trong buổi, đủ thì ông đồ viết bức bốn chữ tặng cả phòng rồi đếm lại. Mỗi người chỉ tính một lần mỗi buổi; bỏ follow rồi follow lại không tính thêm. Đổi số follow hoặc tắt ở trang quản trị, mục **Lời với cả phòng**. Chữ và thơ nằm ở mục `follow` trong `lib/announcements.cjs`.
- Không khí Tết: ô bên trái đếm ngược tới mùng 1, ngày giao thừa thì đếm từng giây. Cảnh, lời mời và chữ tặng cả phòng đổi theo ngày: tháng Chạp, tiễn ông Táo, giáp Tết, giao thừa, mùng 1, 2, 3, du xuân, rằm tháng Giêng; xen giữa là các chữ thường ngày. Tối giao thừa, khuya mùng 1 và tối rằm là cảnh đêm. Đúng 0 giờ mùng 1 thì bắn pháo hoa và ông đồ chúc năm mới, server phải đang chạy lúc đó. Tắt, hoặc xem thử từng ngày ở trang quản trị, mục **Không khí Tết**. Ngày và lời nằm trong `lib/tet.cjs`, hình trong `public/js/tet-scene.js`. Ngày Tết đã ghi sẵn cho 2027 và 2028; năm sau nữa thì thêm một dòng vào `NEW_YEARS`.
- Đố chữ: cứ 3 phút, vào lúc không ai chờ, ông đồ viết chậm một chữ Hán kèm câu gợi ý và số chữ cái; 15 giây cuối mở chữ cái đầu. Khách có 40 giây để gõ tên chữ, không dấu cũng được. Ai đúng đầu tiên được xướng tên, cộng 30 điểm bút và treo chữ lên dây; không tốn lượt xin chữ. Có người xin chữ hay tặng quà thì câu đố khép lại sau nhiều nhất 10 giây. Trong lúc đố và 15 giây sau đó, gõ trơn một chữ có trong kho đố ("Lộc") là câu đoán, trừ khi trùng tên người gõ; "xin chữ Lộc" và tên khác vẫn là xin chữ. Đổi số phút, tắt, hoặc đố ngay ở trang quản trị, mục **Lời với cả phòng**. Câu đố nằm trong `lib/quiz.cjs`.
- Có người vào phòng thì trợ lý đứng bên trái vẫy tay, hiện lời chào kèm tên họ và cách xin chữ (gộp vài giây một lần, mỗi người chào một lần trong 10 phút). Giọng chào là câu cố định tạo sẵn, đọc ở khe giữa hai lượt viết, cách nhau ít nhất 45 giây; lúc vắng thì 20 giây và gọi cả tên. Bật tắt và đổi giọng ở trang quản trị, mục **Trợ lý chào khách**. Câu chào nằm trong `lib/greeter.cjs`.
- Khách quen là người đã xin chữ ở một buổi live trước, nhận ra theo tên tài khoản trong `data/live-history.sqlite`; phòng mở lại trong vòng 1 giờ vẫn tính là buổi cũ. Họ vào phòng hoặc trò chuyện thì ông đồ chào riêng bằng thẻ có tên và chữ đã tặng lần trước; tới lượt đầu tiên trong buổi thì ông đồ nói thêm một câu mừng gặp lại. Mỗi buổi chào một lần mỗi chỗ. Bật tắt và thử ở trang quản trị, mục **Khách quen**. Câu chào nằm trong `lib/regulars.cjs`.
- Quà, tim và lượt theo dõi hiện thẻ báo ngay khi tới, không đợi tới lượt viết. Quà càng lớn thẻ càng nổi, từ 20 xu có mưa hoa, từ 100 xu thì hũ lộc rung lên rồi vỡ, tiền đồng và lì xì bay khắp màn hình (`public/js/luck-jar.js`, chỉ là hình và tiếng, không quay thưởng). Một chuỗi quà chỉ nổ một hũ. Có quà thì ông đồ đứng lên bàn nhảy 6 giây, đang viết dở thì bút vẫn viết tiếp: từ 1 xu lộn nhào tới trước, về phía người xem, rồi hôn gió người tặng, có ảnh và tên họ, từ 10 xu lắc hông, từ 20 xu quẩy tưng bừng, hũ vỡ thì ngẫu nhiên một trong 12 điệu: múa quạt, lắc hông, quẩy và chín điệu lấy tên từ game Audition (moonwalk, người máy, trồng chuối, quay đầu, đấm bốc, thả tim, đá bay, con vịt, tạo dáng; động tác và nhạc tự làm, không lấy từ game). Quà tới lúc đang nhảy mà lên mốc cao hơn thì đổi điệu ngay, còn lại gộp thành một điệu nhảy sau đó. Đổi điệu hoặc tắt từng mốc ở trang quản trị, mục **Ông đồ nhảy khi có quà**. Động tác từng điệu nằm trong `public/js/elder-moves.js`, cách vẽ thân người mềm (lưng uốn, gối gập, tà áo và râu đung đưa theo đà) trong `public/js/elder-body.js`, màu và hiệu ứng trong `public/assets/ong-do/ong-do-nhay.svg`. Ông đồ cảm ơn từng người tặng quà; tim thì gộp lại, cảm ơn nhiều nhất 90 giây một lần và bỏ qua khi hơn 5 người chờ. Tên quà tiếng Việt nằm trong `lib/thanks.cjs`.
- Bình luận được đọc bằng giọng của người xem: tên nữ được chọn ngẫu nhiên một giọng nữ, tên nam một giọng nam, giữ nguyên cả buổi và không trùng giọng ông đồ. Tắt, bỏ bớt giọng hoặc nghe thử ở trang quản trị, mục **Giọng người xem**. Đoán theo tên bằng danh sách trong `lib/viewer-voice.cjs`; tên dùng cho cả hai giới, biệt danh, tên shop thì ông đồ đọc hộ.
- Tới lượt ai thì ông đồ đọc bình luận của người đó trong lúc viết, rồi mới đọc lời tặng. Bình luận có link, số điện thoại, lời tục hoặc lời tuyệt vọng thì không đọc; danh sách từ không đọc nằm trong `lib/read-aloud.cjs`.
- Lời với cả phòng và lời cảm ơn tim đợi có giọng rồi mới chen vào hàng, trong lúc đó người khác vẫn được viết. Những câu cố định này (`lib/stock-voices.cjs`) được tạo giọng sẵn từ lúc bật server, chỉ khi máy rảnh. Lần đầu nên bật server trước buổi live khoảng 20 phút; các lần sau dùng lại giọng đã lưu. Lời cảm ơn tim hiện tên bằng chữ, còn câu đọc thì cảm ơn chung cả nhà.
- Vắng khách 40 giây thì ông đồ tự luyện một chữ và giảng nghĩa, không gắn tên người xem nào.
- Ba người nhiều điểm bút nhất mang danh hiệu Trạng nguyên, Bảng nhãn, Thám hoa. Sang phòng live mới thì bảng tính lại từ đầu.

### Can thiệp lúc đang live

Menu **Bình luận**, mục **Đang live** ở trang quản trị có ba danh sách, tự cập nhật mỗi 1,5 giây:

- **Bình luận**: ai nhắn gì và ông đồ xử lý ra sao. Lọc **Cần xem lại** để thấy người đang xin mà ông đồ không hiểu, hàng đầy, hoặc giọng không kịp.
- **Sắp nói** (có cả mục riêng): các câu sẽ đọc tiếp, gom theo từng lượt, lượt sắp tới ở trên cùng. Màn hình live giữ hàng chờ này và báo sang.
- **Ông đồ đã nói**: câu đang đọc và mọi câu đã đọc hoặc phải bỏ.

| Nút | Việc |
| :--- | :--- |
| Cho chữ, Đổi chữ | Gõ chữ muốn cho; để trống thì ông đồ tự chọn theo bình luận. Người đang chờ thì đổi chữ, không thêm lượt |
| Đúng, đọc lên | Câu bị bỏ qua mà bạn thấy hợp lý: ông đồ đọc câu đó, và lần sau gặp lại thì tự đọc |
| Trả lời | Ông đồ đọc câu bạn gõ, màn hình live hiện thẻ có tên người đó |
| Lên trước | Đưa lên trước cả quà, chỉ sau lời với cả phòng |
| Bỏ qua | Bỏ lượt đang chờ; người đó xin lại được |
| Khóa nick | Khóa người đó và bỏ lượt họ đang chờ |
| Ngừng đọc | Ngừng câu đang đọc và các câu còn lại của lượt đó, chữ vẫn viết tiếp |
| Đọc lại, Đọc câu này | Đọc câu đó lên live lần nữa |

Lượt đã bắt đầu viết thì không đổi hay bỏ được nữa. Mỗi danh sách giữ 300 dòng mới nhất và trống lại khi khởi động server hoặc sang phòng live khác; bản lưu đầy đủ ở các mục bên dưới và các file trong `data/binh-luan`.

### Sửa danh sách đối tượng và chữ lập trình

Danh sách nằm ở `docs/DANH-SACH-DOI-TUONG-XIN-CHU.xlsx`. Sửa xong thì chạy:

```bash
bun install --no-save read-excel-file@9.3.32
node scripts/build-audiences.mjs
bun test
```

Đối tượng mới cần thêm từ khóa nhận ra trong `lib/audience-keywords.cjs`; ngôn ngữ mới cần thêm tên gọi trong `lib/code-words.cjs`. `bun test` báo tên mục còn thiếu.

### Sửa chữ Hán

Muốn đổi chữ, lời chúc hoặc từ khóa điều mong, sửa `lib/calligraphy.cjs`. Nếu thêm chữ Hán mới thì chạy `bun install --no-save hanzi-writer-data@2.0.1` rồi `node scripts/build-strokes.mjs` để lấy dữ liệu nét.

### Nhạc nền

Nhạc nền là `public/assets/nhac/nhac-tet.mp3`, bản nhạc Tết không lời do dự án tự soạn bằng `scripts/build-nhac-tet.mjs`, không lấy từ bài hát hay bản thu nào. Sửa giai điệu trong script rồi chạy `node scripts/build-nhac-tet.mjs` (cần `ffmpeg`).

Muốn dùng bài khác thì chép file mp3 đè lên file đó rồi tải lại trang. Chỉ dùng bài mà bạn có quyền phát trên live, vì TikTok có thể tắt tiếng buổi live dùng nhạc có bản quyền.

### Tiếng tim và quà, nhạc nổ hũ

- **Mốc nhỏ:** mỗi người thả đủ 50 tim, hoặc tặng quà tới mốc 1, 10, 20 xu thì có tiếng riêng, mốc càng cao càng to và dài. Một chuỗi quà chỉ có tiếng khi lên mốc mới. Mốc quà nào có điệu nhảy thì phát nhạc của điệu đó từ giây 1,9 thay cho tiếng này.
- **Hai bộ:** A kiểu Tết, B kiểu đại tiệc. Chọn hoặc nghe thử ở trang quản trị, mục **Tiếng tim và quà**; mặc định ngẫu nhiên.
- **Nổ hũ, từ 100 xu:** mỗi điệu nhảy có một đoạn vinahouse riêng, 140 phách một phút, dồn lên lúc hũ rung và vào nhạc lúc hũ vỡ. Tắt nhảy thì phát tiếng nổ hũ của bộ A hoặc B.
- Nhạc nền nhỏ lại, riêng lúc nổ hũ thì ngưng hẳn. Tiếng quà nhỏ lại khi có giọng đọc, và theo nút **Hiệu ứng**.

File nằm trong `public/assets/nhac/qua` và `public/assets/nhac/nhay`, dựng bằng `node scripts/build-tieng-qua.mjs` (cần `ffmpeg`). Giai điệu do dự án tự soạn, bản thu có giấy phép CC0, nguồn ở `scripts/nguon-tieng/NGUON.md`. Muốn thay nhạc nhảy thì giữ hũ vỡ ở giây 1,9 và nhịp 140.

### Khách giữ ảnh bức chữ

Server chỉ chạy trên máy này nên khách không tự vào lấy ảnh được. Có hai cách, không cách nào tự đưa ảnh lên mạng:

- **Khách tự chụp màn hình:** chữ viết xong, đóng dấu thì trên khung giấy hiện "Chụp màn hình giữ chữ nhé!" cho tới lúc treo lên dây, khoảng 5 giây. Lượt viết không dài thêm. Tắt được ở menu **Ảnh bức chữ**.
- **Bạn gửi cho khách:** menu **Ảnh bức chữ** ở trang quản trị, tìm tên khách rồi bấm **Chép ảnh** để dán vào tin nhắn, hoặc **Tải ảnh** (PNG 1080 × 1440) để đăng. **Tải các ảnh đang hiện** thì tải cả loạt. Đăng công khai thì bỏ chọn **Ghi tên người xin lên ảnh**.

Các bức của buổi live cũ được dựng lại từ tên chữ, nên không có lời chúc, chữ Hán có thể khác bức đã viết, và không có chữ lập trình. Chữ tặng cả phòng và chữ đố không nằm trong danh sách. Lời thử không được lưu; xem bằng mục **Mấy bức mới nhất, cả lời thử**. Cách vẽ nằm trong `public/js/keepsake.js`.

### Câu ghim của chủ phòng

Menu **Câu ghim** giữ sẵn những câu hướng dẫn người xem. Bấm **Chép**, dán vào ô bình luận của phòng live bằng tài khoản đang phát, gửi đi, rồi chạm vào bình luận đó và chọn ghim. Phần mềm không tự đăng, không tự ghim.

- Thêm, sửa, xóa được; danh sách lưu ở `data/cau-ghim.json`. Câu mẫu ban đầu nằm trong `lib/pinned-lines.cjs`.
- Chủ kênh đăng một câu trong danh sách thì ông đồ bỏ qua, không viết chữ và không đọc, dù câu có "xin chữ". Khác hoa thường, dấu câu, biểu tượng vẫn nhận ra; đổi chữ thì không. Bình luận khác của chủ kênh vẫn được xử lý như người xem.

## Lọc bình luận và khóa nick

Bình luận được lọc theo [Nguyên tắc cộng đồng của TikTok](https://www.tiktok.com/community-guidelines), vì người phát live chịu trách nhiệm cả về những gì công cụ hiện và đọc lên. Danh sách từ nằm trong `lib/moderation.cjs`.

| Loại | Xử lý |
| :--- | :--- |
| Lời tục, tình dục; chửi bới, xúc phạm; thù ghét, kỳ thị; đe dọa | Không viết, không đọc, và khóa nick ngay từ lần đầu |
| Quảng cáo cờ bạc, hàng cấm, lừa đảo; từ có nhiều nghĩa như "vl" | Bỏ qua bình luận, không khóa. "Xin chữ cho chồng bỏ lô đề" vẫn được chữ |
| Link, số điện thoại | Vẫn cho chữ nhưng không hiện, không đọc bình luận |
| Lời tuyệt vọng, kể cả khi kèm lời tục | Không khóa, báo người trực live |

- Nick bị khóa thì bình luận, tim, follow không còn tác dụng và tên không lên bảng vàng. Quà của họ vẫn được cảm ơn và viết một chữ chung, vì họ đã trả tiền.
- Xem, khóa tay và mở khóa ở trang quản trị, menu **Nick bị khóa**; khóa nhanh người vừa bình luận ở mục **Bình luận**. Danh sách lưu trong `data/nick-bi-khoa.json`, giữ qua các buổi live.
- Chủ kênh không bị khóa. Lời thử ở trang quản trị chỉ báo kết quả, không khóa ai.
- Phần mềm chỉ đọc được phòng live, không đuổi được người khỏi phòng. Việc đó làm trong ứng dụng TikTok: bấm vào bình luận hoặc tên người đó rồi chọn **Chặn**, hoặc thêm từ khóa trong **Cài đặt bình luận** của phòng live.

## Bình luận, thống kê và chính sách trong trang quản trị

Trang `/admin` có thanh menu bên trái: **Cài đặt**, **Bình luận** (gồm **Đang live**, **Tất cả bình luận**, **Sắp nói**, **Đã nói**, **Đã loại trừ**), **Ảnh bức chữ**, **Thống kê**, **Câu ghim**, **Nick bị khóa** và **Chính sách TikTok**.

- **Tất cả bình luận**: gộp mọi buổi live, tìm theo tên hoặc nội dung (gõ không dấu cũng được), lọc theo buổi, theo cách live hiểu và theo việc duyệt. Bấm **Đúng** nếu live hiểu đúng, **Sửa** để ghi ý đúng, chữ đúng, ghi chú; ý đúng được ghi luôn cho những câu giống hệt chưa duyệt. **Xóa** là giấu đi và không tính vào thống kê, khôi phục được. **Thêm bình luận** để thêm câu mẫu.
- **Đã nói**: mọi câu đã phát trên live qua từng buổi, lọc theo loại câu; đổi bộ lọc để xem cả câu phải bỏ.
- **Đã loại trừ**: bình luận ông đồ không đọc lên, kèm lý do (trò chuyện, gõ lại, bị lọc, không hiểu, nhãn dán, người trực xóa...). Buổi live cũ chưa ghi lý do thì suy từ cách hiểu câu; không suy được thì tính là "Không có ghi chép", không tính là loại trừ.
- **Dặn ông đồ đọc**: ở **Đã loại trừ** (hay **Đang live**), bấm **Đúng, đọc lên** hoặc **Đúng, viết chữ ...**. Câu thuộc buổi đang live thì được đưa vào ngay; câu của buổi cũ thì chỉ nhớ. Lần sau ai gõ câu đó (không kể hoa thường, dấu câu, lời đệm như "ạ", "đi") thì live tự làm theo, kể cả sau khi bật lại server. Muốn đổi chữ sẽ viết thì bấm **Sửa**; muốn bỏ thì bấm **Thôi đọc**. Lời vi phạm, lời cần quan tâm, số điện thoại và link thì không đọc được. Một người gõ đi gõ lại cùng một câu thì vẫn chỉ tính một lần.
- **Thống kê**: có bao nhiêu bình luận, đã nói, đã loại trừ và vì sao, bấm **Xem** để mở đúng danh sách đó. Bên dưới là live hiểu đúng bao nhiêu phần trăm số câu đã duyệt, sai ở đâu, và những câu nên duyệt trước. Tính bằng bộ hiểu đang chạy, nên sửa `lib/calligraphy.cjs` xong là so được. Các câu đã duyệt tải về được thành CSV.
- **Chính sách TikTok**: lọc theo loại, theo nhóm, tìm kiếm; thêm, sửa, xóa từng dòng. Bản đã sửa lưu ở `data/chinh-sach-tiktok.csv`, bản gốc trong `docs` giữ nguyên; xóa file trong `data` là về bản gốc. Bảng này không đổi từ mà live lọc, từ đó nằm trong `lib/moderation.cjs`.

Phần duyệt nằm trong bảng `reviews` của `data/live-history.sqlite`. Bình luận gốc của người xem và các file trong `data/binh-luan` không bị sửa.

## JSON-RPC 2.0 (`POST /rpc`, `ws://localhost:3000/ws`)

```bash
curl -X POST http://localhost:3000/rpc \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"ongdo.comment","params":{"user":"Minh","comment":"xin chữ thi đỗ"}}'
```

- `ongdo.getState`: trạng thái sân chữ.
- `ongdo.comment`: như một bình luận của người xem (`user`, `uniqueId`, `comment`).
- `ongdo.gift`: như một món quà (`user`, `coins`, `giftName`, `comment`).
- `ongdo.requestCalligraphy`: cho chữ ngay, không tính giới hạn 10 phút (`user`, `comment`, `coins`).
- `ongdo.grindInk` (`user`, `count`), `ongdo.beatDrum` (`user`, `kind`: `follow` hoặc `share`), `ongdo.join` (`user`, `uniqueId`): như một người vừa vào phòng, trợ lý sẽ chào. `ongdo.regular.test` (`user`): thử lời chào khách quen.
- `ongdo.announce`: lời với cả phòng (`kind`: `opening`, `honors`, `ink`, `newYear`, `follow`, `closing`). Lời nào cũng tặng cả phòng một bức chữ kèm nghĩa và một câu thơ lục bát, đổi luân phiên; sửa thơ trong `lib/announcements.cjs`.
- `ongdo.quiz.now`: đố ngay một chữ, kể cả khi đang tắt đố tự động.
- `ongdo.tet.preview` (`id` là mã ngày trong `lib/tet.cjs`, để trống là thôi): xem thử một ngày Tết trong 3 phút.
- `ongdo.newSession`: xóa bảng vàng, dây treo chữ, nghiên mực và số follow đang đếm để bắt đầu buổi mới.
- `ongdo.updateSettings` (`musicVolume`, `ttsVolume`, `ttsVoice`, `ttsPace`, `viewerVoiceOn`, `viewerVoicesOff`, `roseDance`, `dance10`, `dance20`, `jarDance`: `random`, `off` hoặc mã điệu trong `public/js/elder-dance.js`; `giftSounds`: `random`, `a`, `b`; `greeterOn`, `greeterVoice`, `regularsOn`; `roomGiftMinutes`: 0 là tắt, 1, 2, 3, 5; `followGoal`: 0 là tắt, 5, 10, 20, 30, 50; `quizMinutes`: 0 là tắt, 2, 3, 5, 10; `tetOn`; `keepHint`), `ongdo.speak` (`text`, `voice`, `pace`, `broadcast`), `ongdo.ttsStatus`.
- `ongdo.blockedUsers`, `ongdo.lockUser` (`uniqueId`), `ongdo.unlockUser` (`uniqueId`): xem, khóa, mở khóa nick.
- `ongdo.pinned`, `ongdo.pinned.save` (`id`, `text`; không có `id` là thêm), `ongdo.pinned.remove` (`id`): câu ghim của chủ phòng.
- `live.connect` (`username`), `live.disconnect`, `live.setAutoSim` (`enabled`).

## File bình luận theo buổi (`data/binh-luan/`)

Mỗi buổi live có một file mở được bằng Excel, đặt theo giờ Việt Nam lúc live bắt đầu kết nối, ví dụ `data/binh-luan/2026/12/2026-12-28_20h05.csv`. Bình luận được ghi vào file sau khoảng 2 giây. Bình luận thử và giả lập không được ghi.

| Cột | Nội dung |
| :--- | :--- |
| Thời gian, Tên người xem, ID TikTok, Bình luận | Bình luận nguyên văn |
| Live hiểu | `Hiểu rõ`; `Chỉ nói xin chữ`; `Không rõ xin chữ gì` (xin chữ kèm điều live chưa hiểu); `Bỏ qua, có vẻ đang xin`; `Giơ tay, chưa nói chữ gì`; `Trò chuyện`; `Cần quan tâm` (lời tuyệt vọng); `Bị lọc` |
| Điều mong, Đối tượng | Live xếp người xin vào nhóm nào |
| Chữ đã cho, Ghi chú | Chữ miễn phí ông đồ đã tặng cho bình luận đó, hoặc lý do chưa cho |

Muốn cải thiện live thì lọc cột **Live hiểu** lấy `Không rõ xin chữ gì` và `Bỏ qua, có vẻ đang xin`, rồi thêm từ khóa trong `lib/calligraphy.cjs` hoặc `lib/audience-keywords.cjs`.

### Ông đồ đã đọc gì (`..._ong-do-da-doc.csv`) và bảng đối chiếu (`..._doi-chieu.csv`)

Hai file nằm cạnh file bình luận của cùng buổi, được viết lại mỗi 10 giây khi có thay đổi.

- `..._ong-do-da-doc.csv`: mọi câu live đã đọc, theo thứ tự đọc: giờ, loại câu, đọc cho ai, nguyên văn, đã đọc hay phải bỏ và vì sao. Lưu trong bảng `spoken` của `live-history.sqlite`.
- `..._doi-chieu.csv`: mỗi bình luận một dòng. **Kết quả** là `Đã đọc`, `Chưa đọc`, `Đang chờ` hay `Không tính`, kèm **Nguyên nhân**, giờ đọc và câu đã đọc lên.

Kết quả do màn hình live báo về khi câu phát hết. Buổi live trước khi có tính năng này thì không có hai file.

Đang live mà mở file bằng Excel thì file bị khóa; đóng Excel lại, server tự ghi bù những dòng còn thiếu. File có tên người xem nên nằm trong `data/`, không lên git.

## Lịch sử live (`data/live-history.sqlite`)

Đang live mà rớt kết nối TikTok thì server tự nối lại sau 2 giây, rồi thưa dần tới mỗi phút, trong 30 phút. Buổi live kết thúc hoặc bấm **Ngắt** thì không nối lại.

Lần nối đầu chưa được (kênh vừa phát, TikTok chưa trả thông tin phòng, mạng chập chờn) thì server tự thử thêm 5 lần, thưa dần trong khoảng 5 phút; trang admin ghi giờ thử lại. Bấm **Ngắt** để dừng. TikTok báo nối quá nhiều lần thì server không tự thử.

Khi đã kết nối một phòng live, server tự ghi mọi sự kiện vào SQLite để phân tích sau. Dữ liệu giả lập và lệnh gọi qua RPC không được ghi.

- `sessions`: mỗi dòng là một phiên live (`room_id`, `username`, `started_at`, `ended_at`). Kết nối lại cùng phiên thì ghi tiếp vào dòng cũ. `ended_at` trống nếu server tắt khi live chưa kết thúc.
- `events`: mỗi dòng là một sự kiện, cột `type` gồm `comment`, `gift`, `like`, `follow`, `share`, `join`, `viewers`. Một chuỗi combo quà là một dòng. `quantity` là số quà, số tim hoặc số người xem; `coins` là tổng xu.
- Mọi bình luận của người xem nằm ở các dòng `type = 'comment'`, kể cả câu bị lọc và câu ông đồ không đáp. Câu hỏi gửi qua mục Hỏi đáp lưu nguyên văn; nhãn dán lưu là `[nhãn dán]`. Cơ sở dữ liệu đang bị khóa thì server giữ bình luận lại và ghi bù. Lúc mất kết nối, TikTok chỉ gửi lại vài câu gần nhất nên có thể sót.
- Khi chép cơ sở dữ liệu đi nơi khác, tắt server rồi chép cả ba file `live-history.sqlite`, `-wal` và `-shm`; dữ liệu mới nhất có thể còn nằm trong `-wal`.
- `calligraphy`: mỗi dòng là một bức chữ đã cho trong buổi live (`unique_id`, `nickname`, `comment` là điều mong, `wish_group` là nhóm điều mong, riêng chữ lập trình là `code`, `work` là mã bức chữ, `tier` là hạng giấy, `coins`, `event_id` là bình luận được chữ, trống nếu là quà, `started_at` và `written_at` là lúc bắt đầu lượt và lúc viết xong; trừ `created_at` là ra thời gian khách chờ).
- Thời gian là mili giây UTC (Unix epoch).

```sql
-- Người tặng nhiều xu nhất trong từng phiên
SELECT session_id, nickname, SUM(coins) AS coins
FROM events WHERE type = 'gift'
GROUP BY session_id, COALESCE(user_id, unique_id) ORDER BY coins DESC;

-- Người xem mong điều gì nhiều nhất
SELECT wish_group, COUNT(*) AS so_luot FROM calligraphy GROUP BY wish_group ORDER BY so_luot DESC;
```

---

## Cấu trúc

```text
├── server.js                     # HTTP, WebSocket, JSON-RPC và kết nối TikTok Live
├── tts_worker.py                 # Tiến trình giọng đọc ZeroTTS
├── requirements.txt              # Thư viện Python của giọng đọc
├── lib/
│   ├── calligraphy.cjs           # Kho chữ, lời chúc, từ khóa, hạng giấy
│   ├── exam-talk.cjs             # Chuyện thi cử: nhận ra câu lo thi, lời động viên
│   ├── name-words.cjs            # Tên người và từ ghép: chữ Hán, từ dễ nhầm với tên
│   ├── read-aloud.cjs            # Đọc bình luận: phiên âm và lọc trước khi đọc to
│   ├── moderation.cjs            # Lời nào bị lọc, lời nào khóa nick
│   ├── block-list.cjs            # Danh sách nick bị khóa
│   ├── pinned-lines.cjs          # Câu ghim của chủ phòng
│   ├── viewer-voice.cjs          # Chọn giọng nữ, nam theo tên người xem
│   ├── tts-cache.cjs             # Dọn giọng đã tạo khi quá dung lượng
│   ├── tiktok-gift-payload.cjs   # Đọc tin quà của TikTok, tính chuỗi quà
│   ├── thanks.cjs                # Lời cảm ơn quà và tim, tên quà tiếng Việt
│   ├── room-gift.cjs            # Đồng hồ tặng chữ cả phòng
│   ├── quiz.cjs                 # Đố chữ: câu đố, nhận câu đoán, giữ giờ
│   ├── greeter.cjs              # Trợ lý chào khách mới vào: câu chào, gộp người vào gần nhau
│   ├── regulars.cjs             # Lời ông đồ nói với khách quen quay lại
│   ├── announcements.cjs         # Lời với cả phòng: chữ tặng chung và thơ lục bát
│   ├── audience-keywords.cjs     # Từ khóa nhận ra từng đối tượng và lời tặng riêng
│   ├── code-words.cjs            # Đọc bình luận xin chữ lập trình
│   ├── comment-text.cjs          # Chuẩn hóa và so khớp bình luận
│   ├── audiences.json, code-words.json  # Tạo từ file Excel, không sửa tay
│   ├── comment-files.cjs         # Ghi bình luận ra file CSV theo buổi
│   ├── comment-archive.cjs       # Tìm, duyệt và thống kê bình luận mọi buổi
│   ├── csv.cjs, policy-file.cjs  # Đọc, ghi CSV và bảng chính sách
│   ├── live-desk.cjs             # Danh sách bình luận và câu đã đọc cho trang quản trị
│   └── live-history.cjs          # Ghi lịch sử live vào SQLite
├── public/
│   ├── index.html, admin.html
│   ├── css/ong-do.css
│   ├── js/live.js                # Diễn từng lượt xin chữ
│   ├── js/calligraphy-queue.js   # Thứ tự lượt và nhịp thời gian
│   ├── js/calligraphy-layout.js  # Xếp chữ lên tờ giấy
│   ├── js/calligraphy-stage.js   # Vẽ chữ theo từng nét
│   ├── js/luck-jar.js            # Hũ lộc cho quà từ 100 xu
│   ├── js/gift-sounds.js         # Mốc tim, quà và bộ tiếng của từng mốc
│   ├── js/elder-dance.js         # Ông đồ nhảy khi có quà, chọn điệu ở trang quản trị
│   ├── js/elder-moves.js         # Động tác của từng điệu theo phách
│   ├── js/elder-body.js          # Vẽ thân ông đồ mềm mại từ số đo các khớp
│   ├── js/archive.js             # Trang quản trị: mọi bình luận, thống kê, chính sách
│   ├── js/audio.js, particles.js
│   └── assets/ong-do/, assets/han/, assets/latin/, assets/nhac/
├── docs/                         # File Excel danh sách, chính sách TikTok, ảnh minh họa
├── scripts/build-strokes.mjs     # Lấy dữ liệu nét cho các chữ Hán trong kho
├── scripts/build-latin.mjs       # Dựng nét bút lông cho chữ Latin và ký hiệu
├── scripts/build-audiences.mjs   # Đọc file Excel danh sách đối tượng
├── scripts/build-nhac-tet.mjs    # Soạn bản nhạc Tết làm nhạc nền
├── scripts/build-tieng-qua.mjs   # Dựng tiếng tim, quà và nhạc nổ hũ
└── data/                         # Lịch sử live, trạng thái buổi, bộ đệm giọng đọc
```

Dữ liệu nét chữ lấy từ [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data), theo giấy phép Arphic Public License kèm tại `public/assets/han/ARPHICPL.TXT`. Nét chữ Latin dựng từ bộ chữ Hershey (dữ liệu phạm vi công cộng trong gói [hersheytext](https://github.com/techninja/hersheytextjs)).
