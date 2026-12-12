# Visual Novel Studio

Mở **dist/index.html** bằng Chrome hoặc Edge. Studio, game visual novel và minigame đã xuất có thể chạy ngoại tuyến. **Projects** cho phép tạo, đổi và mở lại project trên cùng trình duyệt. Tên project ở thanh trên cùng có thể bấm để đổi. Dùng **Xuất → Project JSON** để sao lưu hoặc chuyển máy.

## Thử project mẫu

Project **Chìa khóa phòng tập** có hai nhân vật Mai và Minh. Bấm **Chơi thử truyện** để đọc lời thoại và chọn đường đi. Nhánh **Bắt đầu buổi tập** mở võ đài. Nhánh **Mang chìa khóa đến phòng trực** mở màn có vùng bấm trên cửa, sau đó đưa người chơi vào một phòng Blender với góc máy cố định. Chạm hai lần **Tương tác** để trả chìa khóa. Khi hoàn thành game scene, người chơi trở lại truyện.

Để mở project mẫu từ bản lưu hiện tại, vào **Projects → Tạo project**, chọn **Truyện mẫu và võ đài**. Các project Cảnh Studio cũ vẫn mở được bằng **Nhập JSON**.

## Chơi thử và tạo mẫu Game Scene

Trong tab **Game scene**, chọn thẻ cảnh rồi bấm **Chơi thử scene**. Studio mở thẳng cảnh đó. **Về biên tập** đưa bạn về đúng thẻ đã chọn. Thanh cuộn dưới chuỗi scene cho phép kéo tới các thẻ ở xa.

Bấm **Hoàn tác** cạnh tên scene hoặc nhấn **⌘Z** (Mac), **Ctrl+Z** (Windows) để lùi một lần chỉnh. **Làm lại** dùng **⌘⇧Z** hoặc **Ctrl+Shift+Z**. Ví dụ, nếu vừa kéo tay nhân vật sai vị trí, bấm Hoàn tác một lần để trở về tư thế trước khi kéo. Studio tự lưu kết quả sau mỗi lần hoàn tác hoặc làm lại.

Lịch sử giữ tối đa 60 lần chỉnh trong phiên. Mở lại project hoặc sửa dữ liệu ở tab kịch bản sẽ bắt đầu lịch sử scene mới. Khi chơi thử ở chế độ **Chơi & sửa**, các nút nằm ở thanh trên. Trong cửa sổ chỉnh tư thế hoặc timeline, các nút tác động lên bản nháp đang mở. Sau khi bấm Lưu và trở về scene, một lần hoàn tác sẽ lùi toàn bộ lần lưu đó.

**＋ Thêm scene** mở thư viện mẫu. Chọn **Giữ bối cảnh 3D và góc máy hiện tại** nếu muốn dùng lại căn phòng đang dựng. Sau khi tạo, vào **Luật scene → Chỉnh mẫu tương tác** để sửa nội dung.

- **Hội thoại dẫn sang scene** tạo ba cảnh liên kết sẵn. Nhận lời sẽ mở cảnh xếp đồ. Hẹn dịp khác mở cuộc trò chuyện thứ hai, nơi người chơi có thể ghi lời nhắc và quay lại lời mời để mở một lựa chọn mới. Mỗi lựa chọn có thể yêu cầu điểm thiện cảm hoặc mã nhiệm vụ, cấp phần thưởng và mở cảnh đích. Dùng cùng mã nhiệm vụ ở cảnh trao thưởng và lựa chọn cần mở.
- **Năm vòng hoạt ảnh** mở từng vòng theo thứ tự. Chọn vòng để chạy clip lặp, theo dõi tiến độ và nghỉ để hạ độ nhạy. Mỗi vòng có thể dùng clip, thời lượng, nhãn, biểu tượng hoặc ảnh riêng.
- **Xếp vật theo thứ tự** cho phép đổi danh sách vật, thứ tự đúng và nhiệm vụ nhận được.
- **Quan sát và ghi nhớ** cho phép đổi manh mối, thời gian quan sát, câu hỏi và đáp án.

Trong **Chơi & sửa**, kéo trực tiếp nhân vật hoặc asset theo chiều ngang và chiều cao. Chọn **Kéo trên sàn** để đổi độ sâu hoặc **Chỉ độ cao** để giữ nguyên vị trí trên sàn. Giữ **Shift** khi bắt đầu kéo cũng chọn trục độ cao. Chọn **Kéo ngang để xoay** hoặc **Kéo dọc đổi kích thước**, rồi kéo trực tiếp trên asset. Kéo lên để phóng to.

Khi gắn Game Scene vào lựa chọn của NPC, bạn có thể đặt riêng đích **thành công** và **thất bại**. Hai kết quả có thể quay lại bước vừa chọn, mở hội thoại hoặc chạy một Game Scene khác. Với truyện tuyến tính, chỉnh hai đích trên màn gọi Game Scene. Dùng **Chơi & sửa** từ tab **Kịch bản** để thử cả điều kiện thiện cảm và đường trở về trong mạch truyện.

## Phím tắt và thao tác nhanh

Trong tab **Game scene** (khi không chơi thử):

| Phím | Tác dụng |
| --- | --- |
| **Q / W / E / R** | Chọn · Di chuyển · Xoay · Đổi tỷ lệ |
| **T** | Công cụ **Tạo dáng & điểm tiếp xúc** (kéo tay, chân nhân vật có rig) |
| **F** | Cận cảnh đối tượng đang chọn |
| **← → ↑ ↓** | Dịch đối tượng 0,1 m trên sàn (giữ **Shift**: 1 m). Các lần nhấn liên tiếp gộp thành một bước hoàn tác |
| **Delete / Backspace** | Xóa đối tượng đang chọn (có hộp xác nhận) |
| **Ctrl/⌘ + D** | Nhân bản đối tượng đang chọn (bản sao lệch 0,5 m) |
| **Ctrl/⌘ + Z**, **Ctrl/⌘ + Shift + Z** | Hoàn tác, làm lại |
| **Esc** | Thoát **Chơi thử scene**, trở về đúng thẻ đang chỉnh |

- Nút **＋ Nhân bản đối tượng** nằm cạnh **Xóa đối tượng** trong tab **Đối tượng**.
- Ô **Tìm asset theo tên** trên thư viện lọc theo từng từ, không cần gõ dấu (gõ “den ban” sẽ ra “Đèn để bàn”). Tên nhóm cũng tìm được.
- Nút **▦ / ☰** cạnh các nhóm chuyển thư viện giữa dạng lưới và dạng danh sách. Dạng danh sách hiện nhóm, rig và số clip của từng asset.
- Các nút nhóm (**Nhân vật, Nội thất, Đạo cụ, Tranh & ảnh**, cùng các nhóm bạn tự tạo) lọc thư viện. Để phân loại một asset, **kéo asset thả lên nút nhóm** hoặc bấm chuột phải rồi chọn **Nhóm**. Nút **＋** tạo nhóm mới. Asset chưa phân loại được xếp nhóm tự động.
- Bấm chuột phải lên một asset để đổi nhóm, xóa khỏi thư viện, hoặc mở **Asset editor** (với GLB). Studio chỉ cho xóa khi asset không còn được dùng trong scene, vai hoặc phòng nào.
- Trong hộp thoại có ô nhập (đặt tên, thêm màn, tạo project…), nhấn **Enter** để xác nhận.

Trong tab **Kịch bản**, màn mới được chèn ngay sau màn đang chọn và danh sách tự cuộn tới màn đó. **Nhân đôi màn** sao chép lời thoại, lựa chọn và điểm tương tác của màn hiện tại.

Trong **Projects**, mỗi project có nút **Nhân bản** (tạo bản sao độc lập) và **Xóa** (xóa khỏi trình duyệt, không hoàn tác được; hãy xuất Project JSON trước). Project đang mở không xóa được. Nếu trình duyệt không lưu được project, Studio sẽ hỏi lại trước khi bạn đóng tab.

## Khoá đối tượng

Rê chuột lên một dòng trong **Cây đối tượng** rồi bấm biểu tượng ổ khoá. Đối tượng bị khoá sẽ:

- không chọn được khi bấm trong khung nhìn (cú bấm đi xuyên qua đối tượng phía sau),
- không kéo, xoay hay đổi tỷ lệ được,
- không xoá được bằng **Delete**, và các phím mũi tên không dịch chuyển nó.

Bạn vẫn chọn được đối tượng đã khoá từ cây đối tượng để xem thuộc tính. Bấm lại ổ khoá, hoặc **Mở khoá** trong tab **Đối tượng**, để chỉnh tiếp. Nên khoá sàn, tường và đồ nội thất lớn sau khi đã bố trí xong.

## Tạo dáng & điểm tiếp xúc

Áp dụng cho nhân vật có rig (GLB có xương, hoặc đã tự động rig trong Asset editor).

1. Chọn nhân vật, nhấn **T** (hoặc nút thứ năm trên thanh công cụ trái, hoặc **Bật công cụ Tạo dáng** trong tab **Đối tượng**). Các chấm điều khiển hiện lên trên cơ thể:
   - **xanh ngọc**: bàn tay, bàn chân (IK hai đoạn);
   - **trắng**: xoay hướng một đoạn xương (đầu, cột sống…);
   - **vàng**: hông, để dời cả thân.
2. Kéo chấm tới chỗ muốn đặt. Khi thả lên bề mặt một đối tượng khác (bàn, giường, vai một nhân vật khác…), chi sẽ **bám vào đối tượng đó**. Điểm bám đi theo cả đối tượng đang chạy animation, ví dụ hai nhân vật nắm tay nhau khi cùng đi. Giữ **Alt** khi kéo để đặt tự do, không bám bề mặt.
3. Điểm tiếp xúc giữ nguyên khi animation chạy: clip vẫn điều khiển phần còn lại của cơ thể, chỉ chi được ghim là bị kéo về điểm đặt. Chấm cam là chi đã ghim; nhấp đúp vào chấm cam để bỏ ghim.
4. Giữ **Ctrl/⌘** khi kéo chấm trắng để chỉnh khớp vĩnh viễn trên nền animation (ví dụ cúi đầu thấp hơn trong suốt clip).
5. Danh sách điểm tiếp xúc trong tab **Đối tượng** cho phép tắt tạm hoặc xoá từng điểm. **Xoá mọi điểm tiếp xúc** và **Đặt lại khớp** đưa nhân vật về đúng animation gốc.

**Tương tác hai nhân vật.** Đặt hai nhân vật có rig trong cùng scene. Chọn nhân vật thứ nhất, mở **Đối tượng → Tương tác với**, chọn người thứ hai và bấm **Nắm tay** hoặc **Đặt tay lên vai**. Bỏ chọn **Tự đưa nhân vật đang chọn lại gần** để giữ vị trí đã dàn dựng. Nếu tay không với tới, đưa hai người lại gần hơn. Khi nhân đôi cả scene, các điểm ghim trỏ tới đúng cặp mới.

**Chỉnh hình dạng.** Trong cửa sổ chỉnh bộ phận, chọn **Theo trọng số xương**, rồi bấm lên tay hoặc chân. Xem tên xương và vùng được tô trước khi uốn. Dùng **Khoanh vùng nhỏ** cho chi tiết cần chỉnh riêng hoặc mô hình chưa có rig.

## Asset editor: kích thước, rig, animation

Mở bằng cách bấm chuột phải lên asset trong thư viện → **Mở Asset editor**, hoặc nút **Asset editor** trong tab **Đối tượng**. Trình chỉnh có thước đo chiều cao và mũi tên hướng mặt. Nó còn có **asset tham chiếu**: người mẫu chuẩn (chỉnh được chiều cao) hoặc một nhân vật khác trong project, đặt cạnh hoặc chồng lên để so tỷ lệ và vị trí khớp.

- **Kích thước**: nhập chiều cao mong muốn (m) hoặc tỷ lệ, xoay để nhân vật quay mặt theo mũi tên, đặt chân chạm sàn. Mô hình xuất từ phần mềm khác thường sai đơn vị (quá to hoặc quá nhỏ). Studio cảnh báo khi kích thước bất thường. Bấm **Khớp với tham chiếu** để đưa mô hình về cùng chiều cao với asset tham chiếu, rồi chỉnh lại nếu cần.
- **Rig → Tô trọng số theo xương** dùng sau khi gắn xương hoặc với GLB đã có rig. Chọn xương, cỡ cọ và trọng số, bấm lên bề mặt để chỉnh. Xanh đậm tương ứng 0%, đỏ tương ứng 100%. Studio tự phân bổ phần còn lại cho các xương khác. Dùng **Hoàn tác nét** nếu tô nhầm. Tắt chế độ tô và phát một clip có gập khớp để kiểm tra trước khi lưu.
- **Rig**, với mô hình tĩnh:
  1. Bấm **Tự động rig**. Studio ước lượng vị trí các khớp (cổ, vai, khuỷu, cổ tay, hông, gối, cổ chân) từ hình dáng mô hình. Chế độ này chỉ dành cho nhân vật dạng người.
  2. Kéo các chấm khớp để chỉnh cho khớp thật với cơ thể. Bật **Đối xứng trái/phải** để chỉnh một bên là bên kia chạy theo. So với người mẫu tham chiếu để biết vị trí đúng.
  3. Bấm **Gắn xương**. Studio phát thử động tác vẫy tay để kiểm tra.
     - Giảm **Độ mềm khớp** nếu chỗ gập bị gãy; tăng nếu thịt bị kéo dính sang phần bên cạnh.
     - **Độ mượt da** làm mượt trọng số dọc bề mặt, để khớp gập theo một dải da thay vì gãy thành đường.
  4. **Cách biến dạng da**:
     - **Giữ khối khớp** (mặc định, kiểu dual quaternion) giữ khuỷu tay, đầu gối, vai tròn đầy khi gập mạnh và tránh cổ tay xoắn như giấy kẹo.
     - **Tuyến tính** cho kết quả giống đa số phần mềm 3D khác. GLB mở ở phần mềm khác luôn dùng kiểu tuyến tính.
- **Rig**, với mô hình đã có xương: bảng **Ánh xạ xương** tự nhận Mixamo, Unreal, Blender và rig đặt tên số. Sửa ô nào nhận sai. **Sửa vị trí khớp** cho phép dời khớp của rig sẵn có.
- **Chép rig** (tab Rig, với mô hình tĩnh): chọn một nhân vật đã có rig trong project. Studio đặt khung xương của nhân vật đó vào mô hình (co theo chiều cao, căn chân và tâm) và chép trọng số da từ bề mặt gần nhất. Bật **Chép kèm animation** để chép luôn các clip. Cách này hợp nhất khi hai nhân vật cùng dáng người (ví dụ bản Meshy của cùng một nhân vật). **Bỏ rig đã chép** đưa mô hình về như cũ.
- **Ghép đầu** (tab Rig, với nhân vật đã có rig): chọn một nhân vật khác có đầu biết cử động mặt (blend shape, xương mắt, hàm, tóc). Studio cắt đầu của asset đang sửa, gắn đầu kia vào xương Đầu, nắn cổ hai bên cho khớp bề rộng và chép các clip mặt sang.
  - Các thanh **Vị trí cắt cổ**, **Phần cổ chồng vào**, **Tỉ lệ đầu**, **Dời lên / xuống** và **Dời trước / sau** chỉnh mối nối; bấm **Ghép lại** sau khi chỉnh. **Bỏ ghép đầu** trả lại đầu cũ.
  - Studio dùng màu da ở cổ để bỏ cổ áo của đầu nguồn và cắt sạch cằm của asset đích. Tóc dài rủ dưới đường cắt được giữ lại.
  - **Chép clip khuôn mặt** chép các clip biểu cảm. **Trích cả phần mặt / tóc trong clip thân** tách phần mặt của clip toàn thân thành clip "… · mặt".
  - Trong scene, chọn clip ở mục **Biểu cảm khuôn mặt** của đối tượng để phát biểu cảm chồng lên động tác thân.
- **Tạo dáng**: chỉnh tay chân trực tiếp rồi biến các dáng thành animation tại chỗ.
  - **Kéo điểm**: bấm chấm lớn (tay, chân, hông, đầu) rồi kéo, cả người tự theo. Studio học dáng từ các clip của chính asset để đề xuất cả thân cho tự nhiên (thanh **Độ tự nhiên**; 0% = chỉ IK), rồi dùng IK để tay chân tới đúng điểm. Tay với xa thì lưng tự cúi theo.
  - **Ghim** tay/chân (chấm đỏ) để giữ chúng đứng yên khi kéo chỗ khác. Ví dụ ghim hai chân rồi kéo hông xuống là ngồi xổm.
  - **Xoay khớp**: bấm một chấm rồi xoay riêng khớp đó.
  - **Về dáng gốc** đưa về tư thế rest. **Lấy dáng** chép dáng của một clip tại giây bất kỳ để chỉnh tiếp.
  - **Thư viện dáng** lưu từng dáng theo asset. Bấm **Lưu dáng hiện tại**, đặt tên, rồi tạo thêm dáng khác hoặc **Lưu dáng đối xứng**. Ví dụ lấy dáng từ clip đi bộ ở giây 0,32 rồi lưu thêm dáng đổi bên.
  - **Chuỗi animation** dùng lại dáng theo thứ tự bạn chọn. Chọn dáng, bấm **Thêm dáng đã chọn vào chuỗi**, làm tương tự cho dáng tiếp theo, chỉnh mốc giây và thứ tự. Cần ít nhất hai dáng khác nhau. Lưu asset sau khi tạo clip để dùng ở các scene khác.
  - **Tạo animation tại chỗ**: chọn cách chuyển (**Êm**, **Liền mạch**, **Đều**), **Lặp lại** để quay về pose 1, **Tại chỗ** để hông không trôi ngang (vẫn lên xuống được). **Xem thử** rồi **Tạo clip**.
- **Cắt clip**: nút ✂ cạnh mỗi clip cắt một đoạn (từ giây … đến giây …) thành clip mới, kể cả clip mặt.
- **Animation**: thêm động tác từ **Thư viện animation**, gồm các động tác có sẵn (đứng thở, đi bộ, vẫy tay, gật đầu, vỗ tay, reo, ngồi, chỉ tay), clip của các nhân vật có rig khác trong project, và tệp GLB animation nhập thêm (ví dụ tải từ Mixamo). Studio chuyển động tác giữa các rig khác kích thước và khác tư thế gốc (T-pose/A-pose), giữ cả hướng hông và ngực. Nhờ vậy động tác nằm, lăn hay quay người vẫn đúng.
  - Bấm **Xem thử trên asset** trước khi **Thêm vào asset**. Asset tham chiếu tự đổi thành asset nguồn của động tác (hoặc người mẫu chuẩn với động tác có sẵn) và phát cùng lúc, để bạn so nguồn với kết quả.
  - **Giữ điểm chạm** (bật sẵn) dùng IK để bàn chân bám sàn, hai tay vỗ vào nhau, tay chạm đầu hoặc chống hông vẫn chạm đúng chỗ, kể cả khi nhân vật đích có vai rộng hay chân tay dài ngắn khác nguồn.
  - Khi tay của nhân vật nguồn đặt sát sàn (nằm, quỳ, chống tay), tay của nhân vật đích giữ đúng khoảng cách đó so với sàn, không lún xuống.
  - Clip chỉ đổi biểu cảm khuôn mặt (ví dụ `Face_Blink`) hiện mờ kèm chữ "chỉ khuôn mặt", vì không có chuyển động xương để chuyển sang asset khác. Trong scene, asset gốc vẫn phát các clip này bình thường.
  - **Video → chuyển động**: chọn một video quay một người cả thân, máy đứng yên, rồi bấm **Phân tích & tạo clip**. Studio nhận dạng tư thế từng khung bằng MediaPipe Pose ngay trong trình duyệt (video không gửi đi đâu; lần đầu cần mạng để tải mô hình), làm mượt rồi chuyển sang rig của asset. Độ nhún, nhảy của hông lấy từ hình ảnh, chân tự bám sàn.
    - **Chính xác**: Nhanh / Vừa / Cao (chậm hơn). **Khung/giây**, **Từ giây … đến giây** để chỉ lấy một đoạn.
    - **Làm mượt** bớt rung; **Tạo lại** dùng lại kết quả phân tích với độ mượt hoặc tuỳ chọn **Tại chỗ** khác, không cần phân tích lại.
  - **Nhập BVH**: cho kết quả motion capture chạy ngoài như FlowHMR, GVHMR, WHAM (xuất sang BVH), hoặc BVH của Mixamo, CMU. Tên khớp kiểu SMPL (`Pelvis`, `L_Hip`, `L_Shoulder`…) được nhận tự động.
  - Nếu một clip không điều khiển được xương nào của asset nguồn (tên xương trong animation không khớp mô hình), Studio báo lỗi thay vì âm thầm để nhân vật đứng yên. Clip trong asset đổi tên hoặc xoá được.
- **Lưu vào asset này** cập nhật mọi đối tượng đang dùng asset trong các scene (clip đổi tên được tự sửa theo). **Lưu thành asset mới** giữ nguyên bản gốc.

Giới hạn hiện tại:

- Tự động rig chỉ dành cho nhân vật dạng người, đứng thẳng.
- Animation dạng node cũ của mô hình tĩnh (ví dụ "Sinh hoạt" chỉ xoay đầu) không giữ lại sau khi tự động rig. Thư viện animation chỉ liệt kê clip của các asset có xương.
- Quần áo rộng sát vai có thể co giãn nhẹ.
- Công cụ Tạo dáng dùng trong tab **Game scene**, chưa có trong **Chơi & sửa**.
- "Độ tự nhiên" khi kéo điểm là mô hình láng giềng gần nhất học từ clip của asset, không phải mạng nơ-ron huấn luyện sẵn như Animatica. Asset chưa có clip chỉ dùng IK.
- Video → chuyển động chỉ lấy một người, không có ngón tay và biểu cảm mặt. Từ một camera, chuyển động tiến/lùi về phía máy ước lượng kém. FlowHMR (mô hình 0,46 tỷ tham số) không chạy được trong trình duyệt: chạy nó ngoài rồi nhập BVH.
- Ghép đầu hợp nhất khi hai nhân vật cùng phong cách. Đầu có trọng số da lạ có thể cần chỉnh vị trí cắt.

## Đàn hồi da, vải, tóc và mẫu Chạm & tương tác

**Asset editor → tab Đàn hồi** đánh dấu vùng sẽ nảy, đung đưa và kéo được bằng tay khi nhân vật chạy animation, trong mọi scene dùng asset đó.

1. Bấm **＋ Da**, **＋ Vải** hoặc **＋ Tóc**, rồi kéo cọ trực tiếp trên bề mặt. Bật **Hiện vùng chọn**, chỉnh **Cỡ cọ**, dùng **Tô thêm**, **Tẩy** hoặc **Hoàn tác nét** để sửa. Dùng **Xoay góc nhìn** để tô cả phía sau.
2. **Gợi ý vùng** tạo vùng dạng hộp cho nhân vật đứng. Chỉnh tâm và kích thước hộp để giới hạn vùng tác động. Nếu có nhiều lớp chồng nhau, thử tạo vùng bằng cọ.
3. Mở **Thông số chuyển động** để chỉnh độ cứng, giảm chấn, trọng lực và biên độ. Với tóc hoặc vải, kiểm tra cả phần mép trên khi nhân vật đổi hướng.
4. Bấm **Thử kéo** rồi kéo trên mô hình, hoặc **Lắc thử**. Chọn một clip ở **Phát animation để xem** để kiểm tra theo chuyển động.
5. **Lưu vào asset này**.

Da và vải nảy khi cơ thể chuyển động hoặc dừng đột ngột. Vải và tóc được ghim ở mép trên, phần dưới đung đưa. Cách giải dựa trên ý tưởng của [NeDO](https://github.com/zhojyu/nedo): mỗi khung hình tìm vị trí cân bằng giữa quán tính, độ đàn hồi và lực kéo về cơ thể. Studio chỉ mô phỏng vài chục điểm điều khiển mỗi vùng để chạy mượt trên điện thoại.

**＋ Thêm scene → Chạm & tương tác nhân vật** tạo một Game scene có ba vùng chạm trên nhân vật: **Tóc** và **Vạt áo** (giữ và kéo bằng tay), **Vai** (chạm nhẹ). Khi chơi, ngón tay hoặc chuột hiện biểu tượng bàn tay, vùng được kéo co giãn rồi bật về chỗ cũ, và nhân vật phát animation của vùng đó. Chạm đủ mọi vùng thì scene hoàn thành. Các nút bên dưới khung hình làm thay thao tác chạm, dùng được bằng bàn phím.

Trong **Luật scene → Chỉnh mẫu tương tác**, mỗi vùng chạm có tên, cách tương tác, hiệu ứng đàn hồi (da, vải, tóc hoặc không), animation, số lần chạm cần và lời phản hồi. Vị trí tính theo khung bao của nhân vật (0 đến 1), nên mẫu hợp với nhiều nhân vật. Nếu asset đã có vùng đàn hồi riêng, chọn **Dùng vùng đàn hồi của asset**.

Giới hạn:

- Model AI (Meshy, Tripo…) thường dính da và quần áo thành một khối. Lọc theo màu tách được phần lớn, nhưng mép váy sát đùi có thể kéo nhẹ cả da.
- Bóng đổ vẫn theo dáng gốc, chưa theo vùng đang đung đưa. Vải chưa va chạm với chân.

## Camera vào cảnh và chỉnh bộ phận GLB

Trong **Game scene**, chọn một đối tượng trong cây hoặc khung 3D. Mục **Chuyển động khi vào Game scene** cho phép chọn sáu mẫu camera, mục tiêu và thời lượng. Mẫu chớp máy ảnh có thêm số lần chớp. Bấm **Xem thử camera** để xem bố cục hoặc **Chơi thử scene** để thử lúc vào cảnh.

Để thử chỉnh hình, bấm **＋ Người tuyết mẫu**, chọn **Chỉnh hình bộ phận** rồi chọn **Carrot Nose**. Thử **Góc uốn** 55° hoặc **Hệ số chiều dài** 1,4 trong lúc đầu đang lắc. Dùng **Cận bộ phận** để nhìn rõ kết quả. Có thể chọn bộ phận bằng cách bấm vào mô hình. Với mesh gộp, dùng **Quanh điểm chọn** để giới hạn vùng tác động. **Lưu bộ phận** ghi thay đổi vào riêng đối tượng đang chọn.

Trong **Chơi & sửa**, bấm vào nhân vật trên màn hình, hoặc dùng **Asset & camera → Chỉnh đối tượng** nếu nhân vật bị che. Chọn **Camera vào cảnh** để đặt góc quay, hoặc **Chỉnh hình bộ phận** để sửa GLB ngay lúc chơi. Với nhân vật dùng mô hình base, chọn GLB ở **Mô hình trong phòng** rồi **Lưu dàn cảnh** trước. Các chỉnh sửa trong Game Scene được lưu vào scene đó. Trong phòng của game mùa hè, chỉnh sửa NPC được lưu theo nhân vật và phòng. **Đang sửa · Chơi tiếp** đưa bạn về thao tác chơi ở buổi hiện tại. Bản HTML xuất từ Studio sử dụng camera và hình đã lưu.

## Viết truyện và nối game scene

Tab **Kịch bản** chứa danh sách màn bên trái, khung xem ở giữa và thuộc tính bên phải. Bấm **Thêm màn** để tạo hội thoại, lựa chọn, điểm tương tác, game scene hoặc kết thúc. Chọn **Đặt làm mở đầu** để thay điểm bắt đầu của game.

- **Hội thoại** cho phép chọn người nói, hai nhân vật và bối cảnh 3D. Ở **Bối cảnh 3D**, chọn một trong 18 phòng Blender hoặc một game scene bạn đã dựng. Phòng mẫu có ba góc máy cố định. Khi chọn game scene, màn truyện dùng bố cục và camera của scene đó. Trong **Bố trí** dưới tên nhân vật, chỉnh X, Y, Z theo mét, hướng quay và tỉ lệ. **Sau màn này** là đích của nút **Tiếp tục**.
- **Lựa chọn** có một câu hỏi và nhiều nút. Mỗi nút có nhãn và đích riêng.
- **Điểm tương tác** đặt điểm bấm trong không gian 3D, chẳng hạn trên tay nắm cửa. Chọn **Đặt điểm lên vật thể 3D** rồi bấm vào bề mặt trong khung xem. Bạn cũng có thể kéo điểm sang vật khác. Tâm vùng bấm bám vào tọa độ 3D khi đổi góc máy. Hai ô phần trăm điều chỉnh kích thước vùng nhận bấm. Chọn đích cho từng vùng.
- **Game scene** gọi một scene hoặc một đoạn liên tiếp trong danh sách scene. Chọn cùng một scene ở cả hai ô để chỉ chơi một scene. **Chỉnh game scene** mở trình biên tập 3D. **Sau màn này** quyết định người chơi đi đâu sau khi hoàn thành.
- **Kết thúc** hiển thị màn cuối rồi cho chơi lại. Chọn đích **Kết thúc game** ở các màn khác cũng có thể kết thúc nhánh trực tiếp.

**Chơi từ màn này** thử riêng một đoạn kịch bản. **Xuất → Game visual novel HTML** tạo game đầy đủ. **Xuất → Minigame HTML** tạo bản chỉ chạy chuỗi scene 3D.

## Thay tranh của họa sĩ

Mai và Minh là nhân vật 3D có chuyển động chờ và cử động đầu khi nói. Vào **Kịch bản → Tranh base** và chọn một vai. Để dùng nhân vật GLB, nhập tệp vào thư viện ở tab **Game scene**, rồi chọn mô hình và animation lặp tại **Nhân vật trong màn 3D**. Chọn tệp PNG, JPEG hoặc WebP tại **Thay tranh cho toàn project**. Dùng PNG/WebP có alpha cho nhân vật. Thay ảnh cho một vai sẽ hiển thị tranh đứng tại vị trí 3D của vai đó. Với phông nền, tranh được treo trong căn phòng đã chọn. Các màn tham chiếu cùng mục sẽ dùng ảnh mới. **Dùng lại tranh base** gỡ ảnh thay thế để dùng lại nhân vật mặc định hoặc tranh mẫu. **Thêm mục base** tạo vai hoặc bối cảnh độc lập.

Trong **Game scene**, chọn **＋ Tranh base** để đặt nhân vật minh họa hoặc phông vẽ vào không gian và chỉnh vị trí, kích thước. Nhân vật 2D luôn hướng về máy quay. Tranh này cũng dùng chung thư viện của project. Các nhân vật GLB vẫn dùng mesh, rig và clip của mô hình.

## Làm việc cùng Codex theo project

1. Trong studio, dựng hoặc nhân đôi các **Game scene** bạn muốn tự chỉnh.
2. Mở **Kịch bản cho Codex → Bộ project cho Codex (.zip)**, giải nén và mở thư mục đó làm project trong Codex. Bộ tệp gồm **project.json** để mở trong studio, **story.json** để viết truyện, thư mục **art** cho tranh và **AGENTS.md** mô tả cấu trúc.
3. Ví dụ yêu cầu cho Codex: “Trong story.json, thêm một cuộc trò chuyện giữa Mai và Minh. Cho người chơi chọn vào phòng trực hoặc đi tập. Dùng các scene có sẵn và tiếp tục truyện sau khi chơi xong.”
4. Chọn **Kịch bản cho Codex → Nạp kịch bản đã chỉnh**, chọn **story.json** và bấm **Áp dụng kịch bản**. Studio kiểm tra mã project và đích đến trước khi áp dụng. Các game scene bạn chỉnh và tranh đã thay vẫn được giữ. Khi thêm scene hoặc vai mới trong studio, xuất lại kịch bản để Codex có mã mới.

## Dựng scene

1. Chọn **Nhập GLB** để đưa mô hình vào thư viện. Kéo thẻ asset đến vị trí muốn đặt trong khung nhìn. Bạn cũng có thể kéo tệp GLB trực tiếp từ máy lên mặt võ đài hoặc sàn. Dùng GLB có sẵn geometry, buffer và texture bên trong. Bộ nạp hỗ trợ GLB tiêu chuẩn và meshopt. Với tệp dùng Draco hoặc KTX2, hãy xuất lại với mesh và texture thông thường.
2. Chọn asset trong cây đối tượng hoặc bấm vào asset trong khung nhìn. Kéo trong khung nhìn để xoay quanh asset, cuộn hoặc chụm hai ngón để thu phóng. Bấm **Khóa khi chơi** để lưu góc hiện tại và cố định camera khi vào game scene. Bạn vẫn chỉnh được góc trong trình biên tập. Bấm **Lưu góc** để cập nhật cảnh quay đã chốt, hoặc bấm lại **Khóa khi chơi** để cho người chơi tự xoay camera. Các phím **W / E / R** chuyển giữa di chuyển, xoay và đổi tỷ lệ đối tượng. **Q** chuyển sang công cụ chọn, **F** lấy cận cảnh. Trong **Biến đổi**, chọn trục X, Y hoặc Z rồi kéo thanh **Xoay quanh trục**. Hai nút cạnh thanh xoay mỗi lần 15°. Thanh **Kích thước đồng đều** phóng hoặc thu cả ba trục theo cùng tỷ lệ. Bạn vẫn có thể nhập từng trục trong các ô X/Y/Z.
3. Chọn clip trong **Hoạt ảnh** của từng nhân vật, bật **Lặp hoạt ảnh**, đặt tốc độ. Mỗi instance có trạng thái phát riêng. Các clip nhập từ tệp được giữ cùng mô hình gốc. Dùng nút tạm dừng dưới khung nhìn để căn tư thế.
4. Chọn **Nhân đôi** ở hàng **Chuỗi scene** để sao chép bố cục, góc máy, hoạt ảnh, giao diện, âm thanh, lời thoại và luật. Đổi tốc độ hoặc clip của nhân vật trong bản sao để tạo nhịp mới. Các scene dùng chung tệp media gốc và lưu thiết lập phát riêng.
5. Chọn **Mẫu phòng** bên dưới khung nhìn để thêm một scene nội thất sau scene hiện tại. Thư viện có phòng ngủ trong nhà, phòng khách sạn, phòng khách, nhà tắm, phòng làm việc và phòng ăn. Mỗi nhóm có ba bố cục theo phong cách Mộc Nhật, Loft đương đại và Art déco. Các mẫu phòng dùng GLB dựng qua Blender MCP, có sàn, trần, bốn tường và cửa ra vào. Camera di chuyển bên trong phòng khi biên tập và mặc định khóa góc đã lưu khi chơi. Chọn từng món đồ trong cây đối tượng để chỉnh hoặc xóa. Phòng mẫu cũ giữ nguyên góc máy tùy chỉnh của người dựng. Các mẫu cũ còn nhận diện được cấu trúc và góc nhìn gốc sẽ được nâng cấp khi nạp.

## Dàn dựng giao diện

Trong tab **Dàn dựng → Giao diện**, chọn mẫu rồi bấm nút thêm hoặc kéo mẫu thanh trực tiếp vào khung nhìn. Kéo trực tiếp lớp trong khung nhìn. Kéo góc dưới bên phải của lớp đang chọn để đổi kích thước. Bạn cũng có thể nhập tọa độ và kích thước theo phần trăm để giữ bố cục khi thay đổi cửa sổ.

- **Thanh ngang, thanh phân đoạn, vòng tiến độ, nhiệt kế và dải nhiệt** có thể theo dõi tiến trình của một scene hoặc độ nhạy dùng chung. Đổi tên, biểu tượng và màu, rồi chọn scene liên kết để xác định lúc lớp bị khóa hoặc mở. Ví dụ, đặt một thanh trong scene 1 và liên kết với scene 2 để thanh đổi từ mờ sang phát sáng khi scene 2 được mở. Các con số trong trình biên tập là giá trị minh họa. **Chơi thử** hiển thị giá trị thực.
- **Lớp ảnh PNG** dùng cho ảnh trang trí, khung hoặc biểu tượng. **Lớp HTML5** nhận tệp HTML đơn có CSS, JavaScript và tài nguyên nhúng. Dùng **Sửa HTML** để đổi mã cho lớp đang chọn. **Nâng lớp** và **Hạ lớp** chỉnh thứ tự chồng hình.
- HTML5 chạy trong iframe sandbox. Nhúng ảnh, font và âm thanh dưới dạng data URL để chạy ngoại tuyến. Một nút tùy biến có thể gọi `parent.postMessage({source: 'canh-ui', action: 'hit'}, '*')`. Các hành động hỗ trợ là `hit` để tương tác, `next` để sang scene đã mở và `rest` để nghỉ hoặc tiếp tục. Các nút này hoạt động trong **Chơi thử** và bản HTML xuất ra.

## Chỉnh vùng và tư thế nhân vật

Chọn GLB rồi mở **Chỉnh hình bộ phận**. Trong **Bộ phận**, bấm chọn mesh và đổi **Phạm vi tác động** sang **Quanh điểm chọn**. Phần tô sáng cho biết vùng chịu tác động. Kéo tay nắm giữa để dời vùng hoặc kéo X, Y, Z để đổi kích thước theo trục.

Trong **Tư thế**, chọn **Khớp xương** nếu GLB có rig. Với nhân vật có clip quỳ, chọn clip đó, dừng ở dáng muốn sửa rồi tăng nhẹ **Mở hai gối**. Có thể chỉnh thêm **Nâng hông**, **Dạng chân** và **Nâng cánh tay** khi Studio nhận diện được các xương tương ứng. Với GLB liền khối, dùng **Vùng mesh**, bấm lên phần cơ thể, **Thêm vùng** và chọn tâm xoay. Dùng **Lưu bộ phận** để lưu tư thế cho riêng asset đó trong scene.

## Cắt ghép hoạt ảnh, âm thanh và thoại

1. Bấm **Timeline** dưới khung 3D. Mỗi asset có hoạt ảnh nằm trên một hàng. Chọn một đoạn và kéo hai đầu để cắt, kéo phần giữa để dời thời điểm bắt đầu. Ví dụ, lấy đoạn từ giây 1,5 đến 2,5 của nhân vật A, rồi kéo clip của B đến đúng lúc B cần đáp lại. Nút **+** trên mỗi hàng thêm clip. Có thể đặt tốc độ và số lần lặp cho từng đoạn. Bật **Lặp cả sequence** để cả hai nhân vật bắt đầu lại cùng nhau.
2. Tua thanh thời gian đến vị trí muốn thêm nội dung. Tại **Dàn dựng → Âm thanh**, nhập tệp âm thanh mà trình duyệt giải mã được, chẳng hạn WAV hoặc MP3. Đặt thời điểm bắt đầu trên timeline, phần đầu/cuối muốn lấy từ tệp, âm lượng và chế độ lặp. Bấm **Bật âm** để nghe. Có thể đặt nhiều đoạn âm thanh chồng nhau.
3. Tại **Dàn dựng → Hội thoại**, nhập tên người nói, nội dung, chân dung PNG, vị trí trên/dưới và khoảng thời gian hiển thị. Chọn **Hiện từng chữ**, **Hiện dần** hoặc **Hiện ngay**. Khi hai lời thoại trùng thời gian, lời có mốc bắt đầu muộn hơn được hiển thị.
4. Bấm lên thước thời gian để xem tất cả nhân vật ở cùng một thời điểm. Trong **Chơi & sửa** của Game scene, chọn một asset có hoạt ảnh, mở **Timeline đa asset**, dùng **Phát thử** rồi chọn **Lưu timeline** hoặc **Hủy**. Khi đóng, bạn vẫn ở cảnh đang chơi.

## Keyframe tư thế và clip dùng lại

1. Trong **Game scene**, đặt Orange Pearl từ thư viện vào cảnh, chọn **Serenity Kneel** và mở **Timeline**. Nhập **1** ở **Con trỏ (s)** rồi nhấn Enter.
2. Bấm **+** trên hàng **Tư thế · Orange Pearl**, kéo tay nắm hông lên trong khung 3D và bấm **Lưu keyframe**. Tại giây **2**, thêm một key nữa, kéo tay nắm đầu gối ra ngoài rồi lưu. Các ô **Nâng hông** và **Mở hai gối** cũng cho phép nhập thông số. Studio chuyển mượt giữa các mốc. Tua đến giây **1,5** để xem tư thế ở giữa. Kéo dấu trên hàng tư thế để đổi thời điểm hoặc chọn dấu để sửa hay xóa.
3. Mở **Thư viện tư thế** trên timeline, nhập tên và bấm **Lưu clip**. Tùy chọn **Kèm hoạt ảnh nền** giữ cả hoạt ảnh quỳ đang dùng. Tắt tùy chọn này khi muốn phối các key với hoạt ảnh nền khác.
4. Trong một scene khác của cùng project, chọn lại cùng asset GLB từ thư viện, đặt con trỏ ở thời điểm bắt đầu, chọn clip đã lưu rồi bấm **Áp dụng tại con trỏ**. Khi có chuyển động hoặc key trùng khoảng, Studio cho xem khoảng sẽ thay trước khi áp dụng. Các key trong scene đích có thể chỉnh độc lập. Trong **Chơi & sửa**, bấm **Lưu timeline** để ghi các thay đổi vào project.

## Thiết lập minigame

Trong **Luật scene**, bật **Tự phát hoạt ảnh** và đặt **Tiến trình tự tăng (%/s)**. Ví dụ, scene 1 tự tăng 10% mỗi giây sẽ mở khóa scene 2 sau 10 giây chơi. Người chơi chọn thời điểm chuyển sang scene 2. Đặt **Độ nhạy tự tăng (%/s)** của scene 2 bằng 6 để độ nhạy tăng ngay khi vào scene, kể cả khi chưa bấm tương tác. Trong chế độ bấm, mỗi lần tương tác cũng chạy timeline một nhịp. Dự án phiên bản 1 giữ luật bấm khi mở bằng phiên bản 2.

Độ nhạy được giữ khi chuyển scene. Ở scene có mức tự tăng bằng 0, độ nhạy giảm theo **Giảm mỗi giây**. Nút **Nghỉ** dừng timeline, dừng tăng tiến trình và hạ độ nhạy. Đặt cả hai mức tăng độ nhạy bằng 0 để tắt kiểm tra thất bại trong scene đó. Chạm ngưỡng sẽ xử lý thất bại trước khi cộng điểm. Hoàn thành scene cuối sẽ kết thúc minigame.

- **Dừng để hạ nhiệt** giữ tiến trình. Người chơi chờ đến khi độ nhạy còn tối đa 65% ngưỡng, hoặc chủ động quay lại một scene đã mở.
- **Lùi một scene và làm lại** đặt lại tiến trình của scene hiện tại và scene trước, khóa các scene phía sau cho đến khi đạt điều kiện lần nữa. Tại scene đầu, người chơi chờ hạ nhiệt.

Dùng **Chơi thử** để chạy từ scene đầu và **Về biên tập** để tiếp tục chỉnh sửa.

## Lưu và dùng trong game khác

Trong tab **Game scene**, chọn thẻ scene rồi chọn **Xuất → Scene đang chọn · HTML** để chơi từ chính scene đó. Bản này đi theo các nhánh hội thoại có đích cụ thể. Muốn chơi liên tiếp theo thứ tự các thẻ, hãy xuất cả chuỗi. Bản HTML giữ clip đã tạo. Để chỉnh tiếp thư viện dáng, hãy giữ cả bản JSON.

**Xuất → Project JSON** tạo bản sao chỉnh sửa được, gồm GLB, chuỗi clip, đối tượng, UI, media, thoại và quy tắc. Dùng **Mở dự án** để nạp lại. Bản tự lưu dùng IndexedDB của trình duyệt. Hãy xuất JSON khi cần chuyển máy hoặc sao lưu.

### Bản online và bản trên máy

Bản online (https://closedkites.github.io/visual-novel-generator/) và tệp **dist/index.html** mở trên máy dùng chung mã, nhưng mỗi nơi có kho lưu riêng: project tạo ở bản online không tự xuất hiện ở bản trên máy, và ngược lại. Hãy dùng **Xuất → Project JSON** rồi **Nhập JSON** để chuyển.

- Project nhiều model lớn (ví dụ 5 model 100–190 MB, khoảng 800 MB) vẫn xuất và nhập JSON được.
- Lần nhập GLB đầu tiên, Studio xin trình duyệt giữ dữ liệu lâu dài. Không có quyền này, Safari có thể xoá dữ liệu của trang sau 7 ngày không mở, Chrome và Firefox có thể xoá khi ổ đĩa đầy. Vẫn nên xuất JSON định kỳ.
- Trước khi nhập, Studio báo nếu bộ nhớ trình duyệt không đủ chỗ.
- Studio tách các tệp lớn khi nhúng vào HTML. Game hàng trăm MB vẫn có thể vượt bộ nhớ trình duyệt. Hãy thử trên thiết bị đích và giảm dung lượng model trước khi phát hành.
- Video → chuyển động cần mạng ở lần đầu để tải MediaPipe, ở cả hai bản.

### Dùng trên điện thoại

- Trên màn hình hẹp, trang xếp thành một cột: khung 3D, thuộc tính đối tượng, cây đối tượng, rồi thư viện asset. Cây đối tượng và thư viện cuộn trong khung riêng.
- **Nhấn giữ** một asset trong thư viện để mở menu (Asset editor, nhóm, xoá), thay cho chuột phải.
- Chấm khớp khi tạo dáng và mũi tên di chuyển/xoay được phóng to để chạm bằng ngón tay.
- Model nặng trên 60 MB dễ làm trình duyệt điện thoại tải lại trang vì thiếu RAM. Studio cảnh báo trước khi nhập. Nên dùng bản nhẹ hơn (ít blend shape, texture 2K) khi làm trên điện thoại.

**Xuất → Minigame HTML** tạo một tệp gồm trình phát và toàn bộ dữ liệu. Đặt tệp trên máy chủ của game, ví dụ tại /minigames/vo-dai.html. Trong game web, nhúng bằng iframe và lắng nghe sự kiện hoàn thành.

```html
<iframe id="vo-dai" src="/minigames/vo-dai.html"
  title="Minigame võ đài" width="960" height="640"></iframe>
<script>
  const frame = document.getElementById('vo-dai');
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.source === 'canh-studio' && event.data.type === 'complete') {
      frame.hidden = true;
      // Tiếp tục nhiệm vụ hoặc cộng thưởng trong game chính tại đây.
    }
  });
</script>
```

Các sự kiện gồm start, scenechange, unlock, failure và complete. Mỗi sự kiện mang sceneIndex (đếm từ 0) và sceneName. unlock có thêm unlockedIndex, failure có thêm failedSceneIndex. Bản xuất cũng phát CustomEvent với tên canh:complete và các tên tương ứng trong chính cửa sổ trình phát.

Unity, Unreal và ứng dụng native có thể mở HTML qua WebView hỗ trợ WebGL 2. Nếu game cần GameObject, prefab hoặc Actor native, cần viết bộ nạp riêng cho JSON và GLB. Các asset mẫu dựng bằng mã trong trình phát.

## Sửa mã nguồn

Mã nằm trong thư mục src. Để dựng lại HTML sau khi sửa, chạy `npm install` rồi `npm run build` từ thư mục SceneStudio. `npm test` chạy bộ kiểm thử trong thư mục tests. Mô hình võ đài nằm trong src/art.js; các GLB nội thất Blender và cách bố trí phòng nằm trong src/interior-kit.json và src/interiors.js. Tranh base của truyện nằm trong src/vn-art.

## Kỳ nghỉ hè đáng nhớ

Mở **Projects → Kỳ nghỉ hè đáng nhớ**. Studio cài sẵn project trong thư viện trên máy. Bản nguồn nằm ở **projects/Ky-nghi-he-dang-nho/project.json**. Bạn cũng có thể tạo một bản riêng từ mẫu trong **Tạo project**. **Chơi kỳ nghỉ hè** mở bản đồ và lịch ba tháng. Chế độ chơi thử và game HTML xuất ra có tiến độ riêng trên trình duyệt. **Chơi từ màn này** dùng để kiểm tra riêng bố cục của một màn hoặc một minigame.

- Trong **Lịch sinh hoạt & hội thoại**, chọn thứ, nhân vật và buổi để đặt phòng hoặc đánh dấu vắng nhà. Khi viết hội thoại cho một lượt gặp, chọn nhân vật, phòng, thứ và buổi. Mỗi lựa chọn có thể có ngưỡng thiện cảm, lời đáp, số điểm thực nhận, game scene và hội thoại tiếp theo. Ví dụ, mở lịch chiều thứ Năm của Yui ở bếp để sửa cuộc trò chuyện về nước soda.
- Với cảnh quan sát, chọn phòng, thời điểm, xác suất và scene 3D phát khi Ren bước vào. Điền câu hỏi và các nhánh như ở lại nghe hoặc rời đi. Nếu có cả game scene và hội thoại tiếp theo, hội thoại nối sau khi người chơi hoàn thành scene.
- Trong **Game scene → Luật scene → Biên tập các bước tương tác**, sửa câu hỏi, lựa chọn và đáp án. Ở cảnh đàn của Haruka, mỗi phím có một tần số để phát khi bật âm thanh. Cảnh Haruka ngân nga có một đoạn âm thanh lặp trên timeline.
- Bản đồ hai tầng hiện cả trước cửa phòng. Mỗi ô phòng liệt kê người đang có mặt trong buổi đó. Chỉ bản đồ có nút sang buổi và sang ngày. Bấm vào người trong phòng 3D hoặc chọn tên họ để trò chuyện. Các thanh thiện cảm hiển thị điểm hiện có. Lời đáp và số điểm thay đổi xuất hiện sau lựa chọn.
- Đến phòng ngủ hoặc phòng tắm, chọn **Mở cửa** để thử tay nắm hoặc **Rời đi** để trở lại phòng trước. Lịch khóa cửa và quy tắc xuất hiện được chỉnh riêng trong **Lịch sinh hoạt**.
- Mùa hè bắt đầu ngày 1/6 và kết thúc sau đêm 31/8. Kết thúc sớm xuất hiện ngay khi cả Akiko, Haruka và Yui cùng đạt thiện cảm tối đa. Các cuộc gặp phụ thuộc vào phòng, thời điểm và lịch có mặt hoặc vắng nhà của nhân vật. Ba hoạt động định kỳ có thể lặp lịch sau ngày bắt đầu; cuộc gặp xem TV diễn ra riêng vào chiều 15/6. Thời gian chỉ chuyển sang buổi hoặc ngày kế tiếp.
- **Kịch bản cho Codex** xuất cả dữ liệu mùa hè qua trường **summer** của **story.json**. Tệp **project.json** giữ đủ mô hình, hoạt ảnh, dàn cảnh và các bước của từng minigame. Chọn **Xuất → Game visual novel HTML** để đóng gói toàn bộ game ngoại tuyến.

## Chơi và sửa tại chỗ

Chọn **Chơi & sửa** rồi **New Game** hoặc **Load Game**. Nút **Đang sửa · Chơi tiếp** chuyển về thao tác chơi thường. Bấm **Sửa tại chỗ** để sửa tiếp ngay tại buổi và phòng đang đứng.

- **Hội thoại.** Trong chế độ chơi, bấm NPC để nói chuyện. Bật sửa, bấm lời đáp hoặc **Sửa hội thoại và scene** để đổi lời mở đầu, nhãn, kết quả, điều kiện và nhánh tiếp nối. Bạn có thể gắn scene có sẵn hoặc tạo scene từ phòng hiện tại. Chọn nhiều thứ, buổi và phòng, hoặc chọn **Cả tuần** và **Cả ngày**.
- **Lịch phòng.** Bấm một phòng trên bản đồ khi đang sửa. Chọn các buổi, ngày và nhân vật cần chuyển vào phòng. Mỗi nhân vật có một địa điểm ở mỗi ô lịch, kể cả khi vắng nhà. Khi muốn đi đến phòng, chuyển sang chế độ chơi.
- **Cửa.** Tại cửa chọn **Sửa chu kỳ và điều kiện cửa**. Có thể giữ quy tắc mặc định, đặt mở hoặc khóa theo buổi và thêm điều kiện thiện cảm hay sự có mặt của nhân vật.
- **Nhân vật 3D.** Kéo nhân vật để đặt lại vị trí trên sàn. Bấm nhân vật để chọn mô hình, hoạt ảnh, tốc độ, hướng xoay và tỉ lệ. Dàn nhân vật theo phòng được giữ cho các lượt ghé sau. Trong một game scene, thay đổi được lưu vào chính đối tượng của scene.
- **Bản dịch.** Dùng **Bản dịch** để rà soát, tìm theo nội dung và điền bản còn thiếu đối với lời thoại mới. Nhãn, câu thoại và kết quả là các trường riêng. Bản tiếng Anh và tiếng Việt có thể dùng chung một tiến độ.

## Màn hình đầu và bản phát hành

Trong **Màn hình đầu**, chọn ngôn ngữ mặc định, ngôn ngữ cho phép phát hành, ảnh bìa và nội dung Policy. Bật câu hỏi điều kiện để hiện hộp xác nhận trước khi chơi mới hoặc tải tiến độ. Nội dung câu hỏi và hai nút có thể viết riêng bằng tiếng Anh và tiếng Việt.

Bản chơi có **New Game**, **Load Game**, **Settings** và **Policy**. **Menu** trong khi chơi cho phép tiếp tục hoặc đổi cài đặt. Tiến độ được lưu trên trình duyệt và thiết bị đang dùng. Studio giữ bản tiếng Việt để biên tập khi tác giả tắt tiếng Việt trong bản phát hành. Xuất **Project JSON** hoặc bộ project để giữ bản nguồn có thể sửa.
