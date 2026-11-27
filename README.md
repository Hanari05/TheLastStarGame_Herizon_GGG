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

- Nút ⚙ Cài đặt nằm ở góc trên trái, có bật/tắt âm và thanh âm lượng; lựa chọn được lưu trên trình duyệt và áp dụng cả hiệu ứng lẫn video. Mở bảng khi đang chơi sẽ dừng lượt chơi; Tiếp tục/Escape đóng bảng và tiếp tục. Nếu đã tạm dừng trước đó, đóng bảng vẫn giữ tạm dừng.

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

Map 1 đặt đáy móng ban đầu ở y=680 thay vì y=784. Mốc dải cỏ ở dòng 3273 của PNG được căn tại y=640 qua `BACKGROUND_GROUND_SCREEN_Y`, để chân đế nằm trước dải cỏ và còn khoảng nền phía dưới như bản thiết kế. Cả nền, tháp và nhân vật tiếp tục dùng cùng tọa độ camera; map 2/3 giữ vị trí móng hiện tại.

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

6 ảnh nền/khối được đóng gói trong `assets/images`. Ảnh truyện còn thiếu được cấu hình `null` và hiển thị nội dung ký ức dự phòng. Nhạc nền dùng Gates of Heaven theo lựa chọn: menu track 1, map 1 track 8, map 2 track 5, map 3 track 3. Các bản MP3 có crossfade đầu/cuối 3 giây và lặp bằng Web Audio; đổi cảnh giảm nhạc cũ ngay trong 0,2 giây và dừng sau 0,22 giây, tải trước map đang chọn/map kế tiếp và giữ tối đa 2 bài đã giải mã, Chơi lại cùng map giữ vị trí nhạc. Hiệu ứng thả/thắng/thua dùng Kenney CC0, các cue tiếp đất/nhặt sao/trượt giữ âm tổng hợp. Nguồn và giấy phép nằm ở assets/audio. Xem assets/audio/README.txt để tạo lại nhạc.

Runtime hỗ trợ video intro/outro tùy chọn nếu `ASSETS.VIDEOS` và phần tử video được cung cấp (để tương thích bản Hanari05). Bản Hanari05 giữ cấu hình intro/outro gốc; video còn thiếu sẽ được bỏ qua an toàn. Video thiếu, lỗi tải, bị chặn autoplay hoặc được bỏ qua đều phải chuyển tiếp đúng một lần.

Module item đã sửa việc trừ đồ khi đổi lựa chọn, spawn lặp và nhặt xuyên frame. Item/ô nhiễm ánh sáng vẫn là phần mở rộng chưa được bật trong gameplay; bản vá này không bổ sung cơ chế ESG mới hoặc tự tạo nội dung truyện/video còn thiếu.
