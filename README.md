# TheLastStarGame_Herizon_GGG — Hanari05

Tích hợp runtime và 6 ảnh nền/khối từ [Lanne-0402](https://github.com/Lanne-0402/TheLastStarGame_Herizon_GGG),
bao gồm bản sửa `73ef252` cho sang map, nền, sao, hạng S và tiến trình. Giữ khả năng phát video của bản Hanari05.

Link demo dưới đây thuộc bản Lanne đang phát hành; nhánh sửa lỗi cần được đưa vào nhánh phát hành để cập nhật demo.

## Link Demo Game
- [The Last Star ver0.8](https://lanne-0402.github.io/TheLastStarGame_Herizon_GGG/)

## Chạy trên máy

Game dùng HTML/CSS/JavaScript ES modules, không cần cài thư viện. Từ thư mục repo:

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Mở `http://127.0.0.1:8765`. Cần chạy bằng HTTP server; không mở `index.html` bằng `file://`.

## Luật chơi và lưu tiến trình

- Luồng mở game: Intro → 5 khung truyện (có Quay lại/Bỏ qua) → menu chọn map → Chơi. Có thể xem lại truyện từ menu. Mũi tên xem trước cả map đang khóa; chỉ map đã mở mới chơi được.
- UI dùng asset gốc xuất từ trang UI của Figma: logo nhóm `9441029`, nút và icon từ vector `Button 2`, khung giấy/ribbon từ `Window 1`. Các thành phần ở `assets/images/ui`; `sources.json` ghi nguồn và SHA-256. Khung/nút dùng border-image chia 9 phần để giữ các góc khi đổi kích thước, chữ vẫn là HTML cho tiếng Việt và nội dung điểm số. Cốt truyện dùng 5 PNG gốc rộng 2070 px ở `assets/images/story`; Intro dùng tranh gốc khung 5 với logo PNG tách riêng. Các SVG screenshot cũ chỉ giữ làm tham chiếu. Khung truyện giữ tỉ lệ tự nhiên từng PNG.
- Nhân vật ngôi sao dùng ảnh `Character EXPORT 2` từ Figma, đứng trên mặt đỡ của khối và nhảy lên khối vừa đáp thành công. Có lấy đà, vòng cung, nảy nhẹ khi tiếp đất và nhịp thở khi đứng. Khối trượt không tăng lượt nhảy; mở cài đặt/tạm dừng sẽ dừng cả nhân vật. Chơi lại hoặc chuyển map đặt lại vị trí. Animation chỉ để hiển thị, không tham gia va chạm hay tính điểm/nhặt sao. Tùy chọn giảm chuyển động của hệ điều hành sẽ chuyển nhân vật thẳng lên mặt khối.
- Popup hết tim chờ chọn Chơi lại hoặc Về menu, không tự khởi động lại. Khi đang chơi hoặc tạm dừng, cài đặt có ba nút theo thứ tự Tiếp tục → Chơi lại → Về menu. Chơi lại đặt lại lượt hiện tại trên đúng map, giữ kỷ lục, map đã mở và lựa chọn âm thanh. Cài đặt ở trang chủ chỉ giữ phần âm thanh và nút Tiếp tục; không hiện Cách chơi, Chơi lại hay Về menu.

- Nút ⚙ Cài đặt nằm ở góc trên trái, có hai thanh Sound (hiệu ứng) và Music (nhạc nền), từ 0–100%; kéo về 0% để tắt riêng từng phần. Hai mức được lưu riêng trên trình duyệt; Music cũng điều khiển âm lượng video tùy chọn. Thiết lập âm lượng cũ được chuyển sang cả hai thanh. Mở bảng khi đang chơi sẽ dừng lượt chơi; Tiếp tục/Escape đóng bảng và tiếp tục. Nếu đã tạm dừng trước đó, đóng bảng vẫn giữ tạm dừng.

- Chạm vào Canvas hoặc nhấn Space để thả khối. Nhấn ⚙ ở góc trên trái để mở cài đặt và tạm dừng; Xong/Escape để đóng và tiếp tục. Chuyển tab tự động tạm dừng.
- Ba map cần 15/20/30 tầng. Thu đủ 3 sao để mở map sau; hạng S (ít nhất 95% điểm) được ghi nhận riêng là hoàn thành map.
- Điểm căn khối dùng `overlap / min(width khối rơi, width đế)` để mọi cặp kích thước đều có thể nhận 10 điểm. Khối vẫn trượt nếu phần được đỡ dưới 25% chiều rộng của nó.
- Sao được kiểm tra trên cả quãng đường rơi, có xét kích thước và vị trí đang hiển thị; không nhặt xuyên qua mặt đỡ.
- Continue/chọn map dùng dữ liệu `localStorage` trên trình duyệt hiện tại. Kỷ lục và map đã mở được giữ khi chơi lại. Không có đồng bộ giữa thiết bị hoặc GitHub Pages của các chủ repo khác nhau.
- Tổng điểm lượt chơi là tổng kết quả các map đã đi trong phiên này; chơi lại một map thay thế kết quả map đó, không cộng trùng.
- `CONFIG.DEBUG` mặc định `false`. Chỉ bật khi cần kiểm thử phím 1/2/3 bỏ qua khóa map.

## Kiểm thử

### Khoảng cách và hình học hiển thị

`js/block-sprites.js` chứa crop thân chính, đường viền trên/dưới đo từ alpha PNG theo 64 cột và điểm móc dây của mỗi asset. Va chạm tiếp đất dùng chung các đường viền này; các ngọn cỏ nhô lên không được xem là cột chịu lực. Chiều cao khối trong gameplay được tính từ tỉ lệ crop để giữ đúng tỉ lệ ảnh. Khi thay PNG cần đo lại profile và điểm móc tương ứng.

Điểm neo dây nằm 8 px phía trên viewport và được đồng bộ sau bước camera. `DROP_GAP` là khoảng trống thả ở giữa nhịp lắc; `SWING_REACH` giới hạn biên độ ngang khi dây dài/ngắn khác nhau. Sao sinh một lần tại mốc tầng thực, lấy vị trí từ đỉnh tháp hiện tại.

Map 1 đặt đáy móng ban đầu ở y=680 thay vì y=784. Mốc dải cỏ ở dòng 3273 của PNG được căn tại y=640 qua `BACKGROUND_GROUND_SCREEN_Y`, để chân đế nằm trước dải cỏ và còn khoảng nền phía dưới như bản thiết kế. Map 3 cũng đặt đáy móng ở y=680 và nâng nền tiếp xúc lên y=640; lớp mặt trăng trong `js/moon-surface.js` phủ phần đất vàng, có mảng loang và hố lớn/nhỏ cố định, đi cùng camera và vẫn có khi ảnh nền chưa tải. Map 2 giữ đáy móng y=784.

Khi chạy HTTP server, mở `/tests/visual-spacing.html` để xem cạnh nhau 3 map với PNG và code vẽ thật. Trang này không ghi tiến trình. Nền Map 3 dùng mốc `BACKGROUND_GROUND_Y` để đặt ranh giới đất vàng sát chân móng thay vì ngang giữa cảnh.

Cần Node.js 24 trở lên; không cần `npm install`:

```sh
npm test
```

Bộ test kiểm tra chuyển map/ký ức, lưu dữ liệu lỗi hoặc bị chặn, va chạm sao ở 30–144 FPS và frame trễ 100 ms, nền/camera, chấm điểm tất cả cặp kích thước, Intro/truyện, menu khóa map, cài đặt/xác nhận thoát, popup thua/chơi lại, kết thúc và một lượt mô phỏng đủ 3 map. DOM/Canvas/video được giả lập; cần kiểm tra trực quan thêm trên thiết bị thực tế.

Mở `/tests/visual-ui.html` khi chạy HTTP server để kiểm tra Intro, truyện, menu, cài đặt, thắng/thua và HUD cả 3 map ở khung 320/450 px. Chọn Map 1/2/3 rồi bấm Thả chuẩn để xem nhân vật leo khối; gió/chim bị tắt riêng trong trang kiểm tra này. Trang dùng bản sao tiến trình trong bộ nhớ và không ghi kết quả hay cài đặt vào localStorage.

Mở `/tests/visual-audio.html` để kiểm tra nhạc menu/3 map, cài đặt âm thanh, hiệu ứng và render đoạn nối của 4 bài bằng OfflineAudioContext. Trang này cũng không ghi tiến trình. Nhạc bắt đầu sau thao tác đầu tiên theo quy tắc autoplay của trình duyệt.

Va chạm mặt khối tính đồng thời tọa độ ngang do gió/chim và thời điểm tiếp xúc trong frame, tránh khối bị giữ treo phía trên mặt đá mà không được ghi nhận đã đáp (đã tái hiện ở map 3, tầng 10). Bộ test chạy đủ các tầng với hazards bật ở 30/60/144 FPS. Mở `/tests/visual-gameplay.html` để kiểm tra lại tình huống này và chạy đủ 3 map trên Canvas thật; trang dùng bản sao tiến trình, không ghi localStorage.

## Tài nguyên và phạm vi

6 ảnh nền/khối được đóng gói trong `assets/images`. Tranh intro, hai ký ức và hai nền outro được đóng gói trong `assets/images/story`; lỗi tải ảnh ký ức vẫn có nội dung dự phòng. Nhạc nền dùng Gates of Heaven theo lựa chọn: menu track 1, map 1 track 8, map 2 track 5, map 3 track 3. Các bản MP3 có crossfade đầu/cuối 3 giây và lặp bằng Web Audio; đổi cảnh giảm nhạc cũ ngay trong 0,2 giây và dừng sau 0,22 giây, tải trước map đang chọn/map kế tiếp và giữ tối đa 2 bài đã giải mã, Chơi lại cùng map giữ vị trí nhạc. Hiệu ứng thả/thắng/thua dùng Kenney CC0, các cue tiếp đất/nhặt sao/trượt giữ âm tổng hợp. Nguồn và giấy phép nằm ở assets/audio. Xem assets/audio/README.txt để tạo lại nhạc.

Outro chính được dựng bằng Canvas trong `js/outro.js`: 5 nhịp, tổng 24,4 giây, giữ nhạc map 3 và âm lượng hiện tại. Hoàn thành map 3 + đủ 3 sao → Xem kết thúc → outro → tổng kết. Có nút Tiếp/Kết thúc và Bỏ qua; Space/Enter/mũi tên phải chuyển nhịp, Escape bỏ qua. Chuyển tab dừng đồng hồ outro; reduced-motion giữ tư thế tĩnh. Kết thúc/bỏ qua chỉ mở tổng kết một lần. Trình phát video tùy chọn vẫn hỗ trợ luồng intro cũ.

Module item đã sửa việc trừ đồ khi đổi lựa chọn, spawn lặp và nhặt xuyên frame. Item/ô nhiễm ánh sáng vẫn là phần mở rộng chưa được bật trong gameplay; các cơ chế ESG mở rộng vẫn chưa được bật trong luồng chơi.

Chỉ báo gió map 2 nằm ở hàng riêng dưới tên map trong HUD: ←/→ là hướng khối bị đẩy, kèm NHẸ/VỪA/MẠNH theo ba phần bằng nhau của cường độ tối đa; khi gần 0 (dưới 3%) dùng ↔ GIÓ NHẸ. Không hiển thị km/h vì mô phỏng dùng độ dịch chuyển theo pixel/giây. Chỉ báo theo gió thực tế đang tác động, dừng cùng gameplay khi mở cài đặt/tạm dừng và reset khi chơi lại. Trang `/tests/visual-ui.html` có các nút thử hai hướng, ba mức và gần lặng ở khung 320/450 px. Gió ngang đã chuyển từ map 3 sang map 2; không đưa hiệu ứng mưa sang map 2.

Rà soát cơ chế lệch khối/dây: ngoài gió ngang map 2 (đổi mục tiêu mỗi 2,5–4,5 giây, chuyển dần), có 3 cơ chế gây nhiễu đang bật:
- Hải âu map 2: mỗi con chỉ đẩy khối đang rơi một lần, 35 px theo hướng bay; xuất hiện mỗi 3,5–5 giây.
- Lực hút thiên thể map 3 (cơ chế xoáy hút chuyển từ map 2): di chuyển qua lại, hút ngang khối đang rơi về tâm trong bán kính 90 px; lực giảm dần theo khoảng cách, tối đa 95 px/giây. Giữ nguyên kiểu vòng ảnh hưởng và phản hồi mũi tên, đổi nhãn thành “LỰC HÚT”. Map 2 không còn vùng hút; map 3 không có gió ngang hay hải âu.
- Bất ổn tích lũy cả 3 map: mỗi lần đáp có overlap dưới 95% làm tăng tốc độ và tầm lắc của các khối tiếp theo; reset khi bắt đầu/chơi lại map. Không trực tiếp đẩy khối đang rơi.

Hai quy tắc hỗ trợ hình học cũng có thể làm vị trí thay đổi: overlap từ 95% tự căn khối vào giữa đế khi đáp; chiều dài dây được tính lại theo đỉnh tháp/camera và kích thước khối để giữ khoảng rơi, còn điểm neo dọc đi cùng camera. Khối mỗi lượt được chọn ngẫu nhiên từ 3 kích thước của map, nên cảm giác lắc và dung sai đỡ khác nhau. Sao băng nhỏ, nền và nhân vật chỉ vẽ/di chuyển hình ảnh, không tạo thêm lực lên khối. Luồng gameplay hiện không gọi ItemManager/ô nhiễm để thay đổi dây hay lực.

Phản hồi map 2: hải âu có viền tối, thân/cánh sáng và được vẽ trước mặt khối; va chạm hiện vòng sáng ngắn cùng mũi tên “HẢI ÂU ĐẨY”. Gió vừa/mạnh có 4 vệt cong mờ xuất hiện khoảng 1 giây, nghỉ khoảng 6–8 giây; gió nhẹ không vẽ vệt. Phản hồi lực hút map 3 dùng lõi đen, vành sáng nghiêng và các điểm quay quanh như hố đen; vòng ranh giới bán kính hút thật vẫn được giữ mờ và nhãn “LỰC HÚT” hiện khi tác động. Hướng mũi tên là hướng khối dịch chuyển. Hai âm phản hồi ngắn, nhỏ đều qua Sound; âm hút chỉ phát một lần cho mỗi khối, không lặp từng frame. Bảng nhắc dưới tên map xuất hiện 8 giây đầu mỗi lượt map 2/3 với nội dung tương ứng, dừng cùng game khi mở cài đặt. Giữ nguyên lực, kích thước va chạm và tốc độ của gió/hải âu/lực hút. Không thêm bộ hẹn giờ/RAF hay tài nguyên âm thanh tải ngoài. Trang `/tests/visual-hazards.html` kiểm tra va chạm/gió/hút và 3 nhịp sao băng lớn bằng chính bộ vật lý, giữ hình để xem rõ và có chế độ chơi thật; không ghi tiến trình/cài đặt.

Hiệu ứng mưa map 3 được thay bằng `MeteorShower`: 36 đốm sao nhỏ có đầu sáng bốn cánh và đuôi ngắn, rơi chéo nhẹ, tái sử dụng khi ra khỏi màn hình. Chạy trong vòng lặp game hiện có, không có va chạm hay lực và không liên quan đến sao ký ức có thể thu thập. Map 1/2 không vẽ hiệu ứng này; tạm dừng/cài đặt cũng dừng chuyển động sao băng.

Sao băng lớn map 3 (`js/meteor-impact.js`): bắt đầu tính nhịp khi xếp đủ 6 khối (không tính móng). Mỗi 5–10 giây chơi có một đợt: báo trước 1 giây → rơi cạnh tháp 0,8 giây → rung chấn 2,4 giây rồi giảm hết. Chỉ có một sao băng lớn/đợt. Khi rung chấn, dây treo tăng tốc tối đa 0,8 rad/giây và tầm lắc thêm tối đa 18 px, có giới hạn tránh chạm viền và tăng/giảm dần; khối đã thả không bị dịch ngang đột ngột bởi cơ chế này. Tháp và nhân vật rung hình ảnh dưới 1,6 px nhưng collider/mặt tiếp xúc khối đã xếp giữ nguyên; reduced-motion bỏ rung hình ảnh. Sao băng không làm mất tim trực tiếp, không cộng điểm và không lấy sao ký ức. Âm báo/rung nhỏ đều thuộc Sound. Tạm dừng/cài đặt dừng cả đồng hồ, chơi lại/đổi map reset toàn bộ. Các thông số nằm trong `CONFIG.METEOR_IMPACT` để điều chỉnh sau khi chơi thử.

Nút Cài đặt ẩn và bị chặn trong intro, truyện mở đầu, video và outro; xuất hiện từ menu chính. `/tests/visual-ui.html` có Kết map 3/Outro để kiểm tra luồng thật, cùng Xem giữa nhịp để giữ khung hình riêng trong trang kiểm tra.
