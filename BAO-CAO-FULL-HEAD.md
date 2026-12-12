# Kiểm tra biên tập 3D và xuất game ngày 12/12/2026

Bản đối chiếu là commit `c3211a3` trên main. Bản nâng cấp được kiểm tra bằng `npm test` (79/79 đạt), `npm run build` và Google Chrome trên máy tính với hồ sơ tạm, dựng hình bằng SwiftShader. Các tệp Full-Head gốc được giữ nguyên.

## Nên chọn công cụ nào?

- Với 28 mô hình đã có xương, ưu tiên giữ rig gốc. Nếu một khớp kéo theo bề mặt lân cận, mở **Asset editor → Rig → Tô trọng số theo xương**, sửa từng vùng nhỏ, sau đó kiểm tra bằng clip gập khớp. Lưu thành bản mới để tiện so sánh.
- Với mô hình tĩnh hình người, ưu tiên dáng đứng chữ A hoặc T. Kiểm tra vị trí vai, cổ tay, hông và gối trước khi gắn xương. Nếu đã có cùng thân ở cùng tư thế, thử **Chép rig từ asset khác**.
- Với mặt riêng, ghép vào thân trước khi kiểm tra chuyển động toàn thân. Với tóc và vải nằm sát da, tô trực tiếp từng lớp và xem thử khi nhân vật quay đầu, bước đi và dừng.
- Để kiểm tra hai nhân vật, dùng **Tương tác với → Nắm tay**. Đổi sang clip khác rồi kiểm tra cả đầu và cuối chu kỳ. Nếu vai cách nhau quá tầm với, chỉnh khoảng cách giữa hai người.

## Độ chính xác của auto rig

Trên bốn mẫu có rig, lấy hình học ở tư thế gốc, bỏ liên kết xương khi ước lượng rồi so vị trí 16 khớp với rig gốc. Hai cột sai số là khoảng cách trung bình chia cho chiều cao mô hình. Cột cuối đo tỷ lệ chiều dài cạnh lưới sau khi gập so với ban đầu ở phân vị 99% trên lưới thân đã gắn rig mới. Tỷ lệ càng gần 1 càng ít giãn.

| Mẫu | Sai số cũ | Sai số mới | Độ giãn sau khi gập, P99 |
| --- | ---: | ---: | ---: |
| Orange-Pearl-T-Pose | 7,37% | 1,50% | 1,27 lần |
| Spy-Original | 5,09% | 2,01% | 1,40 lần |
| Black-Beach-Original | 3,97% | 1,31% | 1,28 lần |
| Anatomical-Warrior | 5,03% | 1,71% | 4,29 lần |

Phép thử gập đồng thời tay, chân và xoay đầu bằng Three.js trên CPU. Anatomical-Warrior vẫn có cạnh giãn tới 9,76 lần ở tư thế này. Với mẫu này nên giữ rig gốc và rà lại trọng số trước khi dùng tư thế gập sâu. Kết quả đo hình học không đánh giá được toàn bộ chất lượng hình ảnh khi phát.

## Các bước đã thử

1. Đọc 34 GLB, phát lấy mẫu ở mốc 37% của 483 clip. Cả 28 mô hình có lưới gắn xương đều nhận đủ nhóm khớp chính. Tất cả 300.660 vị trí đỉnh được lấy mẫu đều hữu hạn. Bước này bỏ qua giải mã texture và chỉ kiểm tra một mốc mỗi clip.
2. Trong Chrome, nhập Spy-Original, tô 117 đỉnh cẳng tay rồi hoàn tác. Lấy dáng Walk ở giây 0,32, lưu thêm dáng đối xứng, tạo clip Pair 01 dài 1,60 giây. Lưu ba vùng đàn hồi, chọn vùng theo xương, uốn 8 độ, nhân đôi nhân vật, nối hai bàn tay rồi nhân đôi scene.
3. Xuất JSON, kiểm tra liên kết ghim của bản sao. Nhập lại vào hồ sơ trình duyệt mới và tải lại trang. Hai dáng, Pair 01 và ba vùng đàn hồi vẫn có trong Asset editor.
4. Mở các bản HTML độc lập qua file cục bộ. Bản scene riêng bắt đầu đúng ở bản sao, đạt 100% rồi chơi lại được. Bản minigame bắt đầu tại scene đầu và tăng tiến độ. Bản visual novel khởi động được. Game Kỳ nghỉ hè đáng nhớ vào được phòng Ren sáng 1/6.

Chưa kiểm tra hết các nhánh truyện, điện thoại thực, Safari hoặc dự án hàng trăm MB. Trước khi phát hành, nên chơi trọn các nhánh thành công và thất bại trên thiết bị đích, thử lưu và tải tại điểm chuyển scene. Giữ Project JSON để chỉnh sửa tiếp.
