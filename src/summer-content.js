// Mỗi ngày gồm sáng, chiều, tối và đêm; mỗi việc có phòng, lựa chọn, kết quả và lời mở đầu.
// Thứ tự các ngày trong tuần bắt đầu từ thứ Hai.
const routines = {
  akiko: [
    [
      [
        "kitchen",
        "Vo gạo",
        "Akiko chỉ Ren cách đong nước bằng một đốt ngón tay.",
        "Ren, cháu vo giúp cô hai cốc gạo nhé? Cô đang rửa nồi.",
      ],
      ["away"],
      [
        "bath",
        "Treo khăn sạch",
        "Akiko dành chiếc móc thấp nhất cho khăn của Ren.",
        "Cháu phơi giúp cô mấy chiếc khăn này lên giá được không?",
      ],
      [
        "living",
        "Xem dự báo thời tiết",
        "Akiko khoanh ngày có mưa để cả nhà nhớ mang ô.",
        "Lại sắp mưa rồi. Cháu xem giúp cô họ nói mấy giờ bắt đầu nhé?",
      ],
    ],
    [
      [
        "bath",
        "Giặt khăn tay",
        "Akiko đưa Ren chiếc kẹp xanh để khỏi lẫn khăn của hai người.",
        "Mấy chiếc khăn này giống hệt nhau. Cháu giữ hộ cô cái kẹp xanh nhé.",
      ],
      [
        "kitchen",
        "Rót trà lúa mạch",
        "Akiko rót thử một cốc mugi-cha rồi đưa bình cho Ren.",
        "Bình trà vừa nguội. Cháu lấy cốc trong ngăn bên trái giúp cô.",
      ],
      [
        "akiko",
        "Xem ảnh ngày xưa",
        "Akiko chỉ vào cô bạn đang cười cạnh mình. Đó là mẹ Ren.",
        "Cháu có nhận ra ai trong tấm ảnh cô chụp ở nhà ga không?",
      ],
      [
        "dining",
        "Chia dưa hấu",
        "Akiko để phần sát vỏ cho mình vì Ren thích miếng giữa.",
        "Cô bổ quả dưa rồi đấy. Cháu muốn chia thành mấy đĩa?",
      ],
    ],
    [
      [
        "dining",
        "Gấp khăn ăn",
        "Akiko gấp chiếc cuối cùng theo kiểu Ren vừa nghĩ ra.",
        "Còn mấy chiếc khăn nữa thôi. Cháu gấp cùng cô nhé?",
      ],
      [
        "living",
        "Sắp lại giỏ đồ khâu",
        "Akiko tìm được chiếc cúc Ren đánh rơi tuần trước.",
        "Cái kim cô hay dùng lại rơi dưới đáy giỏ rồi.",
      ],
      [
        "kitchen",
        "Gọt mơ xanh",
        "Mùi mơ thơm khắp bếp khi Akiko mở lọ đường phèn.",
        "Cháu có ngửi thấy mùi quả mơ không? Cô vừa lấy lọ đường ra.",
      ],
      [
        "akiko",
        "Viết lời hỏi thăm",
        "Akiko nhờ Ren thêm vào thư gửi mẹ một dòng về kỳ nghỉ.",
        "Cô đang viết cho mẹ cháu. Cháu muốn thêm lời nhắn nào không?",
      ],
    ],
    [
      [
        "kitchen",
        "Nạo củ cải",
        "Akiko nói món cá nướng tối nay sẽ nhờ phần củ cải của Ren.",
        "Tối nay ăn cá nướng. Cháu nạo thêm ít củ cải được không?",
      ],
      [
        "bath",
        "Hỏi chỗ treo thảm chân",
        "Akiko chỉ chiếc sào cạnh cửa sổ rồi cầm giúp Ren một đầu thảm.",
        "Thảm vẫn còn ẩm. Cô nghĩ trên sào cạnh cửa sổ có chỗ.",
      ],
      [
        "living",
        "Dán lại gáy sách",
        "Akiko giữ hai bìa sách để Ren ép cho keo khô.",
        "Cuốn này sắp rời bìa rồi. Cháu giữ nó giúp cô một lát nhé.",
      ],
      [
        "dining",
        "Pha trà gạo rang",
        "Akiko để Ren chọn tách và chờ cậu rót mẻ đầu tiên.",
        "Hôm nay cô lấy trà gạo rang. Cháu chọn giúp cô mấy chiếc tách.",
      ],
    ],
    [
      [
        "akiko",
        "Xem lại sổ chi tiêu",
        "Akiko kể cách cô tập cân đối tiền khi vừa đi làm.",
        "Cháu có đang để dành tiền cho buổi đi phỏng vấn đầu tiên không?",
      ],
      [
        "dining",
        "Đổi lọ hoa",
        "Akiko xén cành. Ren chọn chỗ để lọ tránh nắng chiều.",
        "Hoa mới cắt xong rồi. Cháu thấy để lọ ở đâu thì đỡ héo?",
      ],
      [
        "kitchen",
        "Rửa hộp cơm",
        "Akiko bất ngờ vì Ren đã nhớ để riêng nắp hộp còn ướt.",
        "Hộp cơm trên bồn rửa còn cả nắp. Cháu lau giúp cô nhé.",
      ],
      [
        "living",
        "Nghe bản tin khu phố",
        "Akiko ghi giờ xe buýt tăng chuyến cho đêm lễ hội.",
        "Họ đang đọc giờ xe buýt cho đêm hội. Cháu nghe cùng cô nào.",
      ],
    ],
    [
      [
        "kitchen",
        "Xếp rau lên khay",
        "Akiko giữ lại quả cà chua méo vì nó chín ngọt nhất.",
        "Cháu xếp giúp cô cà chua ra khay. Quả méo để riêng cho cô nhé.",
      ],
      [
        "kitchen",
        "Nhặt lá húng cho bữa tối",
        "Ren bỏ những lá héo còn Akiko để phần lá non lên chiếc đĩa men xanh.",
        "Cô cần vài lá húng non cho món tối nay. Cháu nhặt giúp cô nhé.",
      ],
      [
        "dining",
        "Lau vết trà",
        "Akiko đưa Ren chiếc lót ly đan mà cô từng dùng ở nhà mẹ cậu.",
        "Chỗ Ren ngồi còn vết nước trà. Cô lấy khăn, cháu cất tách nhé?",
      ],
      [
        "bath",
        "Thay tấm rèm giặt",
        "Hai cô cháu treo tấm rèm khô lên, mở cửa cho thoáng.",
        "Rèm mới khô rồi. Cháu giữ giúp cô một đầu khi cô móc đầu kia nhé.",
      ],
    ],
    [
      [
        "living",
        "Mở cửa đón gió",
        "Akiko nhờ Ren giữ rèm khi cơn gió ngoài hiên thổi vào.",
        "Gió ngoài hiên dịu rồi. Cháu giữ rèm để cô mở cửa nhé?",
      ],
      [
        "kitchen",
        "Ướp cơm giấm",
        "Akiko quạt còn Ren đảo nhẹ để hạt cơm khỏi nát.",
        "Cô vừa rưới giấm. Cháu đảo nhẹ trong lúc cô quạt nhé.",
      ],
      [
        "akiko",
        "Cất thiệp mùa hè",
        "Akiko chừa một ngăn cho tấm bưu thiếp Ren định gửi vào ngày đi làm đầu tiên.",
        "Trong hộp này cô còn giữ thiệp mẹ cháu gửi thời đi học đấy.",
      ],
      [
        "dining",
        "Lên thực đơn tuần tới",
        "Akiko ghi món Ren đề nghị vào giữa trang sổ.",
        "Tuần tới cháu muốn ăn món gì? Cô đang ghi danh sách đi chợ.",
      ],
    ],
  ],
  haruka: [
    [
      [
        "bath",
        "Phơi áo đi mưa",
        "Haruka chỉ Ren cách trải áo khỏi chạm sàn và cảm ơn vì cậu đã giữ cửa.",
        "Áo mưa nhỏ nước xuống sàn rồi. Em giữ cửa cho chị với.",
      ],
      [
        "living",
        "Đặt ly trà cạnh ghế",
        "Haruka dịch quyển sổ sang một bên để lấy chỗ cho ly trà Ren mang vào.",
        "Em cầm trà à? Đợi chị dời quyển sổ để lấy chỗ.",
      ],
      [
        "haruka",
        "Sắp mẫu tranh",
        "Haruka nhờ Ren xếp ba bản phác theo sắc độ nắng.",
        "Chị đang xếp ba bản phác theo độ sáng. Em nhìn qua giúp chị nhé?",
      ],
      [
        "dining",
        "Nghe chuyện ngày làm",
        "Haruka kể về ngày đầu đi làm và chiếc bút cô luôn mang theo.",
        "Hôm nay chị dùng lại cây bút mua từ ngày đầu đi làm.",
      ],
    ],
    [
      [
        "living",
        "Chọn đĩa nhạc",
        "Haruka để Ren chọn mặt đĩa cho cả hai nghe khi quét nhà.",
        "Đĩa này có hai mặt. Em chọn một mặt để nghe lúc mình quét nhà nhé?",
      ],
      [
        "dining",
        "Lót bàn ăn",
        "Haruka và Ren xoay tấm lót để những đường kẻ gặp nhau.",
        "Hai đường kẻ trên tấm lót cứ lệch nhau. Em đứng phía kia nhìn giúp chị.",
      ],
      [
        "kitchen",
        "Thử mẻ mì lạnh",
        "Haruka để Ren chỉnh độ mặn của nước chấm rồi mới bưng mì ra.",
        "Chị chưa chắc nước chấm đủ mặn. Em nếm một chút nhé?",
      ],
      [
        "haruka",
        "Nhìn bản in mới",
        "Haruka đặt hai bản cạnh nhau để nghe Ren thích gam màu nào.",
        "Hai bản này khác nhau đúng một sắc xanh. Em thích bản nào hơn?",
      ],
    ],
    [
      [
        "kitchen",
        "Cắt phần bánh mì",
        "Haruka để dành cho Ren phần giòn ở đầu ổ bánh.",
        "Chị cắt bánh nhé. Em thích miếng giữa hay phần vỏ giòn?",
      ],
      [
        "living",
        "Gói sách đem trả",
        "Haruka tìm một tờ giấy cũ vừa đủ để bọc hai cuốn.",
        "Chị phải mang hai cuốn này đi trả. Em tìm giúp chị một tờ giấy gói được không?",
      ],
      [
        "bath",
        "Gấp khăn đã phơi",
        "Haruka phát hiện chiếc khăn của Ren khô nhanh hơn vì cậu giũ kỹ.",
        "Khăn của em khô trước mà chị không biết vì sao.",
      ],
      [
        "dining",
        "Tập tự giới thiệu",
        "Haruka nghe Ren nói về công việc đầu đời và góp một câu ngắn.",
        "Em thử giới thiệu bản thân như lúc vào phỏng vấn nhé? Chị nghe rồi góp ý.",
      ],
    ],
    [
      [
        "dining",
        "Tính tiền đi chợ",
        "Haruka vẽ một bảng nhỏ để mọi người dễ ghi lại khoản đã chi.",
        "Chị đang cộng các khoản trong hóa đơn. Em đọc giúp chị dòng cuối.",
      ],
      [
        "haruka",
        "Chọn giấy vẽ",
        "Cô đưa Ren hai mảnh giấy để thử xem loại nào bắt nét tốt hơn.",
        "Hai loại giấy này bắt mực khác nhau. Em muốn thử vẽ một nét không?",
      ],
      [
        "living",
        "Chỉnh chiếc quạt",
        "Haruka hướng quạt về ghế của Ren, nơi lưng áo cậu đã thấm mồ hôi.",
        "Chỗ em ngồi có gió chưa? Chị chỉnh chiếc quạt nhé.",
      ],
      [
        "kitchen",
        "Rang hạt mè",
        "Haruka đứng cạnh bếp, nhắc Ren đổ mè ra đĩa ngay khi thơm.",
        "Em nghe tiếng mè nổ chưa? Lấy giúp chị cái đĩa nhé.",
      ],
    ],
    [
      [
        "living",
        "Sắp tạp chí",
        "Haruka gài dấu trang vào một mẫu CV cô nghĩ Ren sẽ thích.",
        "Trong chồng tạp chí này có một mẫu CV chị nghĩ em dùng được.",
      ],
      [
        "bath",
        "Lau kệ ngoài bồn",
        "Haruka giữ khay xà phòng để Ren hong khô tấm lót.",
        "Tấm lót trên kệ còn ướt. Em nhấc khay lên giúp chị một lát nhé.",
      ],
      [
        "dining",
        "Đọc nháp thư xin việc",
        "Haruka chỉ vào một câu Ren nói tự nhiên hơn khi đọc thành tiếng.",
        "Bản nháp thư xin việc ở đây à? Em muốn đọc thử thành tiếng không?",
      ],
      [
        "haruka",
        "Lưu tranh vào bìa",
        "Haruka ghi ngày bên dưới bức tranh Ren đã giúp chọn màu.",
        "Chị vừa làm xong bản màu em chọn. Em giúp chị mở bìa được không?",
      ],
    ],
    [
      [
        "haruka",
        "Gỡ cuộn giấy vẽ",
        "Haruka giữ hai đầu giấy trong khi Ren chặn góc bằng sách.",
        "Giấy cứ muốn cuộn lại. Em đặt quyển sách lên góc bên kia nhé.",
      ],
      [
        "kitchen",
        "Khuấy mứt mơ",
        "Haruka đổi tay khuấy với Ren trước khi hỗn hợp bén đáy nồi.",
        "Chị khuấy mứt nãy giờ mỏi tay rồi. Em đổi lượt với chị được không?",
      ],
      [
        "dining",
        "Đọc sơ đồ xe buýt",
        "Haruka và Ren tìm chuyến cuối về nhà nếu lỡ đứng xem lễ lâu.",
        "Sau đêm hội mình về tuyến nào nhỉ? Chị đem sơ đồ ra đây rồi.",
      ],
      [
        "dining",
        "Xếp chén tráng miệng",
        "Haruka nhớ Ren thích phần thạch có ít si-rô.",
        "Em cho bốn chén lên khay giúp chị nhé. Chị sắp rưới si-rô.",
      ],
    ],
    [
      [
        "dining",
        "Sắp bộ đũa gỗ",
        "Ren nhận ra một đôi đũa đã bạc màu. Haruka bảo đó là đôi cô dùng hồi nhỏ.",
        "Em đoán xem đôi đũa bạc màu này là của ai hồi nhỏ.",
      ],
      ["away"],
      [
        "kitchen",
        "Nướng khoai mật",
        "Haruka và Ren so vết nứt trên vỏ để chọn củ chín trước.",
        "Mẻ khoai thơm rồi. Em xem củ nào nứt vỏ trước không?",
      ],
      [
        "haruka",
        "Đề ngày lên tranh",
        "Haruka viết thêm tên Ren bên cạnh ngày hoàn thành bức ký họa.",
        "Bức ký họa xong rồi. Chị ghi chung tên hai người nhé?",
      ],
    ],
  ],
  yui: [
    [
      [
        "dining",
        "Tách tem khỏi phong bì",
        "Yui đưa Ren chiếc tem hình cá vàng để đánh dấu sổ tay.",
        "Con tem cá vàng đẹp quá. Em biết cách bóc nó mà không rách không?",
      ],
      ["away"],
      [
        "kitchen",
        "Làm đá chanh",
        "Yui để Ren chọn bỏ thêm một lát vỏ chanh vào mỗi khuôn.",
        "Khuôn đá còn trống. Em muốn thử để một lát chanh vào từng ngăn không?",
      ],
      [
        "yui",
        "Chọn ảnh buổi sáng",
        "Yui thích tấm Ren chụp lúc rèm còn hắt bóng lên sàn.",
        "Chị in hai tấm chụp lúc mới mở rèm. Em xem thích tấm nào nhé?",
      ],
    ],
    [
      [
        "kitchen",
        "Trộn cơm nắm",
        "Yui nhận phần cơm nắm hơi méo của Ren và bọc nó cẩn thận nhất.",
        "Cơm còn ấm. Em nắm thử một chiếc, chị lấy giấy gói.",
      ],
      [
        "yui",
        "Dán nhãn hộp phim",
        "Yui ghi chữ nhỏ ở mặt sau để nhớ hôm nào Ren dùng cuộn phim ấy.",
        "Chị sợ quên cuộn nào chụp hôm mưa. Em nhớ ngày hôm đó không?",
      ],
      [
        "living",
        "Thử chụp qua rèm",
        "Yui kéo rèm chậm để Ren bắt được vệt nắng trên tay vịn.",
        "Vệt nắng đang nằm đúng trên tay vịn đấy. Em cầm máy thử nhé?",
      ],
      [
        "bath",
        "Rửa khay màu",
        "Yui kê khay bên cửa sổ để sáng mai hai người dùng tiếp.",
        "Khay màu còn dính xanh ở góc. Em lấy giúp chị chiếc khăn khô nhé.",
      ],
    ],
    [
      [
        "living",
        "Chỉnh lại radio",
        "Yui nhờ Ren giữ ăng-ten đến khi nghe được đài Yokohama.",
        "Radio rè quá. Em giữ ăng-ten để chị thử dò lại đài.",
      ],
      [
        "dining",
        "Vẽ biển cho khay bánh",
        "Yui để nguyên dòng chữ hơi nghiêng vì đó là chữ của Ren.",
        "Còn thiếu một tấm biển cho khay bánh. Em viết tên món vào đây nhé?",
      ],
      [
        "yui",
        "Ghi chú vào mặt sau ảnh",
        "Yui hỏi Ren muốn gọi ngày mưa bất chợt ấy là gì.",
        "Tấm này chụp đúng lúc trời đổ mưa. Em muốn ghi gì sau ảnh?",
      ],
      [
        "kitchen",
        "Rang bỏng ngô",
        "Yui đưa cho Ren chiếc bát lớn vừa lúc mẻ ngô nở rộ.",
        "Em nghe tiếng nổ chưa? Lấy bát to ra giúp chị với.",
      ],
    ],
    [
      [
        "bath",
        "Hong túi vải",
        "Yui tìm thấy vé xe trong túi và nhờ Ren để dành làm dấu trang.",
        "Túi này ướt hết đáy. Em hong giúp chị ở cạnh cửa sổ nhé.",
      ],
      [
        "kitchen",
        "Trang trí ly soda",
        "Yui đặt một viên đá chanh nhỏ vào cốc Ren vừa làm.",
        "Chị vừa làm soda. Em chọn một viên đá chanh thả vào ly nhé?",
      ],
      [
        "dining",
        "Chọn ảnh làm bưu thiếp",
        "Yui chọn tấm có bóng ba người trong sân và nhờ Ren tìm phong bì.",
        "Bóng cả nhà đổ vào sân đẹp quá. Em thấy in tấm nào làm bưu thiếp?",
      ],
      [
        "yui",
        "Xếp ảnh lên bảng ghim",
        "Yui để Ren chọn tấm sẽ treo ở vị trí giữa.",
        "Chị còn một chỗ giữa bảng. Em chọn tấm ảnh để treo ở đó nhé.",
      ],
    ],
    [
      [
        "yui",
        "Cuộn lại dây máy ảnh",
        "Yui cho Ren mượn một dây đeo cổ tay để cậu mang máy theo khi đi dạo.",
        "Cái dây đeo lại rối. Em cầm một đầu để chị cuộn lại nhé?",
      ],
      [
        "living",
        "Tìm bản nhạc lễ hội",
        "Yui gõ nhịp lên bàn để Ren thử nhớ đoạn điệp khúc.",
        "Chị nhớ đoạn điệp khúc đêm hội mà không nhớ tên bài. Em nghe thử nhé?",
      ],
      [
        "bath",
        "Hong cọ vẽ",
        "Yui giữ các đầu cọ nằm ngang khi Ren lót khăn sạch bên dưới.",
        "Để cọ đứng lúc còn ẩm sẽ hỏng đầu. Em lót khăn giúp chị nhé.",
      ],
      [
        "dining",
        "Đếm vé trong sổ",
        "Yui hỏi Ren muốn giữ tấm vé có con dấu xanh hay con dấu đỏ.",
        "Chị tìm được hai tấm vé có con dấu khác màu. Em giữ tấm nào?",
      ],
    ],
    [
      [
        "dining",
        "Chọn dây buộc hộp bánh",
        "Yui buộc một nơ nhỏ giống nơ Ren từng làm cho giỏ đi chợ.",
        "Em chọn giúp chị giữa dây xanh với dây màu kem nhé.",
      ],
      [
        "bath",
        "Rửa bụi trên khay",
        "Yui đưa Ren xem một vệt màu còn lại từ lần làm biển lễ hội.",
        "Khay để ngoài hiên dính bụi rồi. Em đem ra bồn cùng chị nhé?",
      ],
      [
        "yui",
        "Xếp lại góc chụp",
        "Yui dịch ghế vào khoảng sáng Ren vừa chỉ để mai chụp tiếp.",
        "Chị muốn để ghế ở chỗ có nắng sáng mai. Em xem góc này được không?",
      ],
      [
        "living",
        "Xem lại ảnh cả nhà",
        "Yui dừng ở tấm có cả Ren và ghi nhớ để in thêm một bản.",
        "Em thấy tấm nào nên in thêm cho cô Akiko?",
      ],
    ],
    [
      [
        "kitchen",
        "Úp khuôn thạch",
        "Yui và Ren chờ vài giây trước khi nhấc khuôn chiếc thạch cuối.",
        "Khuôn nguội rồi. Em giúp chị úp miếng đầu tiên ra đĩa nhé.",
      ],
      [
        "yui",
        "Chọn bìa album",
        "Yui gấp thử tờ bìa Ren chọn rồi để chừa chỗ ghi tháng.",
        "Chị đang làm bìa album. Em muốn dùng giấy màu nào?",
      ],
      [
        "dining",
        "Ghi ngày lên lịch bàn",
        "Yui vẽ pháo hoa cạnh ngày đi xem và dặn Ren giữ bút đánh dấu.",
        "Em nhớ ngày đi xem pháo hoa chưa? Chị đánh dấu lên lịch nhé.",
      ],
      [
        "living",
        "Nghe lại tiếng ve",
        "Yui phát đoạn thu ngoài hiên để Ren nghe tiếng cả hai gọi nhau phía sau.",
        "Em nghe thử đoạn chị thu ngoài hiên. Có giọng em ở chỗ cuối đấy.",
      ],
    ],
  ],
};

// true là cửa khóa. Thứ tự buổi và ngày giống lịch sinh hoạt.
const doors = {
  guest: Array.from({ length: 7 }, () => [false, false, false, false]),
  akiko: [
    [true, true, true, false],
    [true, true, false, true],
    [true, true, true, false],
    [true, true, true, true],
    [false, true, true, true],
    [true, true, true, true],
    [true, true, false, true],
  ],
  haruka: [
    [true, true, false, true],
    [true, true, true, false],
    [true, true, true, true],
    [true, false, true, true],
    [true, true, true, false],
    [false, true, true, true],
    [true, false, true, false],
  ],
  yui: [
    [true, true, true, false],
    [true, false, true, true],
    [true, true, false, true],
    [true, true, true, false],
    [false, true, true, true],
    [true, true, false, true],
    [true, false, true, true],
  ],
  bath: [
    [false, false, false, true],
    [false, false, false, false],
    [false, false, false, true],
    [false, false, false, false],
    [false, false, false, true],
    [false, false, false, false],
    [false, false, false, false],
  ],
};

const rooms = [
  {
    id: "kitchen",
    name: "Bếp",
    floor: 1,
    x: 3,
    y: 5,
    w: 43,
    h: 38,
    template: "dining-linen",
    description:
      "Trên quầy bếp có một ấm trà lúa mạch và những chiếc giỏ đan đi chợ.",
  },
  {
    id: "dining",
    name: "Phòng ăn",
    floor: 1,
    x: 50,
    y: 5,
    w: 47,
    h: 38,
    template: "dining-linen",
    description:
      "Quanh bàn gỗ thấp có bốn chỗ ngồi và một lọ hoa Akiko thay mỗi tuần.",
  },
  {
    id: "living",
    name: "Phòng khách",
    floor: 1,
    x: 3,
    y: 55,
    w: 54,
    h: 40,
    template: "living-linen",
    description:
      "Rèm mỏng lay trước cửa sổ. Chiếc quạt quay bên cạnh sofa và khay trà.",
  },
  {
    id: "guest",
    name: "Phòng của Ren",
    floor: 1,
    x: 63,
    y: 55,
    w: 34,
    h: 40,
    template: "bedroom-linen",
    owner: "ren",
    private: true,
    description:
      "Căn phòng Akiko dành cho Ren có giường thấp, vali và một quyển sổ tìm việc.",
  },
  {
    id: "akiko",
    name: "Phòng của Akiko",
    floor: 2,
    x: 3,
    y: 5,
    w: 43,
    h: 38,
    template: "bedroom-deco",
    owner: "akiko",
    private: true,
    description:
      "Bên cửa sổ có sổ chi tiêu, thư từ và mấy bưu thiếp Akiko giữ từ thời đi học.",
  },
  {
    id: "haruka",
    name: "Phòng của Haruka",
    floor: 2,
    x: 50,
    y: 5,
    w: 47,
    h: 38,
    template: "bedroom-loft",
    owner: "haruka",
    private: true,
    description:
      "Bàn vẽ quay về phía cửa sổ, đủ sáng để Haruka phân biệt những màu gần giống nhau.",
  },
  {
    id: "yui",
    name: "Phòng của Yui",
    floor: 2,
    x: 3,
    y: 55,
    w: 54,
    h: 40,
    template: "bedroom-linen",
    owner: "yui",
    private: true,
    description:
      "Bảng ghim cạnh bàn treo ảnh chụp bằng máy phim, vé xe và những mẩu giấy nhỏ.",
  },
  {
    id: "bath",
    name: "Phòng tắm",
    floor: 2,
    x: 63,
    y: 55,
    w: 34,
    h: 40,
    template: "bath-linen",
    description:
      "Bồn ngâm gỗ nằm sau rèm. Bên ngoài có bồn rửa, giá khăn và một ô cửa thông gió.",
  },
].map((room) => ({
  ...room,
  label: room.name,
  sceneId: "home-" + room.id,
  ...(doors[room.id] && { entry: "knock", doorSchedule: doors[room.id] }),
}));

const personalActions = [
  {
    id: "akiko-letter",
    personId: "akiko",
    label: "Viết thư về cho mẹ",
    requires: { affection: { akiko: 10 } },
    delta: 2,
    once: true,
    text: "Akiko gợi ý Ren kể cho mẹ một việc cậu đã tự làm được. Cô đợi cậu viết xong mới đem phong bì ra.",
  },
  {
    id: "haruka-interview",
    personId: "haruka",
    label: "Tập phỏng vấn với Haruka",
    requires: { affection: { haruka: 10 } },
    delta: 2,
    once: true,
    text: "Haruka hỏi Ren về một lần cậu nhờ ai đó giúp. Ren nghĩ đến ngày đầu tiên cậu bước vào căn nhà này.",
  },
  {
    id: "yui-portrait",
    personId: "yui",
    label: "Chụp ảnh kỷ niệm với Yui",
    requires: { affection: { yui: 10 } },
    delta: 2,
    once: true,
    text: "Yui đặt máy lên kệ, tự hẹn giờ rồi chạy vào khung hình. Ren muốn gửi một bản về cho mẹ.",
  },
];

const alternateActions = [
  {
    id: "akiko-rice-joke",
    personId: "akiko",
    weekday: 0,
    shift: 0,
    delta: 0,
    label: "Đề nghị ăn cơm nắm hình vuông",
    text: "Akiko bật cười, lấy ra một chiếc hộp vuông rồi bảo Ren cứ thử làm chiếc đầu tiên.",
  },
  {
    id: "akiko-flowers-rush",
    personId: "akiko",
    weekday: 4,
    shift: 1,
    delta: -1,
    label: "Đặt luôn lọ hoa sát mép bàn",
    text: "Akiko kịp đỡ chiếc lọ khi khăn trải bàn bị kéo. Cô nhắc Ren lần sau đặt lọ vào giữa bàn.",
  },
  {
    id: "haruka-tea-quiet",
    personId: "haruka",
    weekday: 0,
    shift: 1,
    delta: 0,
    label: "Ngồi đọc một trang tạp chí",
    text: "Haruka nhấc góc tạp chí lên để Ren lật trang. Hai người đọc yên lặng một lát.",
  },
  {
    id: "haruka-sketch-hurry",
    personId: "haruka",
    weekday: 0,
    shift: 2,
    delta: -1,
    label: "Xếp chồng hết tranh lên một góc",
    text: "Haruka rút một bản mực còn ướt ra khỏi chồng giấy. Cô nhờ Ren hỏi trước khi dọn tranh lần sau.",
  },
  {
    id: "yui-postcard-joke",
    personId: "yui",
    weekday: 0,
    shift: 0,
    delta: 0,
    label: "Vẽ thêm một con cá lên phong bì",
    text: "Yui nhìn con cá Ren vẽ rồi tự vẽ cho nó một cái bong bóng nói chuyện.",
  },
  {
    id: "yui-popcorn-noise",
    personId: "yui",
    weekday: 2,
    shift: 3,
    delta: -1,
    label: "Lắc cả bát bỏng cho nghe vui tai",
    text: "Mấy hạt bỏng văng ra sàn. Yui đưa Ren cái chổi rồi chuyển bát sang phía mình.",
  },
];

const encounters = [
  {
    id: "haruka-empty",
    sceneId: "summer-encounter-haruka-empty",
    roomId: "haruka",
    title: "Phòng vắng",
    weekday: 6,
    shift: 1,
    requires: { absent: ["haruka"] },
    actors: ["ren"],
    speaker: "ren",
    description:
      "Haruka ra ngoài mua giấy. Trên bàn vẽ có một quyển sổ đang mở.",
    dialogue: "Chị ấy đi rồi. Mình đến để trả cuốn tạp chí mượn hôm qua.",
    choices: [
      {
        id: "leave-note",
        label: "Để tạp chí ở bậc cửa cùng lời nhắn",
        rewards: { haruka: 1 },
        text: "Lúc về, Haruka thấy lời nhắn và cảm ơn Ren đã để cô tự dọn chỗ trên bàn.",
      },
      {
        id: "return-later",
        label: "Mang tạp chí về, đợi Haruka về nhà",
        rewards: { haruka: 0 },
        text: "Ren khép cửa nhẹ nhàng và mang tạp chí về phòng mình.",
      },
    ],
  },
  {
    id: "yui-mirror",
    sceneId: "summer-encounter-yui-mirror",
    roomId: "yui",
    title: "Tấm gương buổi sáng",
    weekday: 4,
    shift: 0,
    requires: { present: ["yui"] },
    actors: ["ren", "yui"],
    speaker: "yui",
    description:
      "Yui đang tập tạo dáng chụp ảnh trước gương. Cô đứng khựng lại khi thấy Ren.",
    dialogue:
      "Ren thấy hết rồi à? Chị đang thử xem đứng thế nào cho khỏi nhắm mắt đúng lúc chụp.",
    choices: [
      {
        id: "help-pose",
        label: "Đếm nhịp để Yui thử lại",
        rewards: { yui: 2 },
        text: "Ren đếm đến ba. Yui thử một lần nữa rồi kéo ghế lại để cả hai xem ảnh.",
      },
      {
        id: "wave-mirror",
        label: "Vẫy tay chào người trong gương",
        rewards: { yui: 0 },
        text: "Yui vẫy tay theo. Cả hai bật cười khi nhận ra mình đang chào bốn người trong gương.",
      },
    ],
  },
  {
    id: "akiko-late-talk",
    sceneId: "summer-encounter-akiko-late-talk",
    roomId: "akiko",
    title: "Chuyện dưới ngọn đèn bàn",
    weekday: 2,
    shift: 3,
    requires: { present: ["akiko"], affection: { akiko: 4 } },
    actors: ["ren", "akiko"],
    speaker: "akiko",
    description:
      "Akiko vẫn thức viết thư dưới ánh đèn bàn. Cô kéo ghế cho Ren khi nghe tiếng gõ cửa.",
    dialogue:
      "Hồi bằng tuổi cháu, mẹ cháu cũng lên đây tìm việc. Đêm trước buổi phỏng vấn, cô ấy gọi cho cô chỉ để nghe một giọng quen.",
    choices: [
      {
        id: "talk-job",
        label: "Kể điều Ren lo về công việc đầu tiên",
        rewards: { akiko: 2 },
        text: "Akiko lắng nghe rồi bảo Ren cứ gọi cho cô nếu muốn tập nói trước ngày phỏng vấn.",
      },
      {
        id: "say-goodnight",
        label: "Chúc Akiko ngủ ngon rồi khép cửa",
        rewards: { akiko: 0 },
        text: "Akiko gật đầu, viết nốt dòng thư rồi tắt ngọn đèn lớn.",
      },
    ],
  },
  {
    id: "bath-interrupt",
    sceneId: "summer-encounter-bath-interrupt",
    roomId: "bath",
    title: "Có người trong phòng tắm",
    weekday: 3,
    shift: 1,
    requires: { present: ["akiko"] },
    actors: ["ren"],
    speaker: "akiko",
    exitWhenDone: true,
    blockWhilePresent: true,
    description:
      "Ren vừa hé cửa thì nghe tiếng Akiko vọng ra từ sau vách. Cậu lùi ngay ra hành lang.",
    dialogue: "Cô đang ở trong này! Cháu quay lại sau nhé.",
    choices: [
      {
        id: "apologize",
        label: "Xin lỗi rồi khép cửa lại",
        rewards: { akiko: 0 },
        text: "Ren khép cửa, gõ hai tiếng xin lỗi từ ngoài rồi quay lại hành lang.",
      },
      {
        id: "mark-occupied",
        label: "Xin lỗi và treo biển ‘Đang có người’",
        rewards: { akiko: 1 },
        text: "Cậu treo tấm biển lên móc bên ngoài. Akiko nói vọng ra cảm ơn.",
      },
    ],
  },
  {
    id: "haruka-tv",
    sceneId: "summer-encounter-haruka-tv",
    roomId: "living",
    title: "Buổi chiều trước màn hình",
    date: "2026-06-15",
    weekday: 0,
    shift: 1,
    requires: {
      present: ["haruka"],
      absent: ["akiko", "yui"],
      affection: { haruka: 6 },
    },
    actors: ["ren", "haruka"],
    speaker: "haruka",
    description:
      "Chiều thứ Hai, Akiko và Yui đều ra ngoài. Haruka đang xem chương trình nấu ăn trên sofa.",
    dialogue:
      "Chị đang xem họ làm omurice. Chị vẫn chưa biết làm sao để trứng ôm được cơm mà không rách. Em muốn ngồi xem cùng không?",
    choices: [
      {
        id: "watch-together",
        label: "Ngồi xem cùng Haruka",
        rewards: { haruka: 2 },
        text: "Hai người xem đầu bếp lật trứng. Haruka tua lại đúng đoạn đó để Ren kịp ghi cách làm.",
      },
      {
        id: "ask-sports",
        label: "Xin đổi kênh xem trận bóng",
        rewards: { haruka: 0 },
        text: "Haruka nhờ Ren đợi hết phần lật trứng. Cô đưa điều khiển cho cậu đúng lúc chương trình chuyển sang quảng cáo.",
      },
    ],
  },
];

const dialogues = [
  {
    id: "yui-kitchen-soda",
    personId: "yui",
    roomId: "kitchen",
    weekday: 3,
    shift: 1,
    title: "Ly soda chiều thứ Năm",
    prompt:
      "Ren, em muốn thử pha soda chanh không? Chị đang phân vân nên cho thêm đá hay một ít vỏ chanh.",
    choices: [
      {
        id: "try-lemon",
        label: "Thử thêm một lát vỏ chanh",
        nextDialogueId: "yui-kitchen-soda-after",
        text: "Yui chà lát vỏ quanh miệng ly rồi đưa Ren ngửi thử.",
        rewards: { yui: 1 },
      },
      {
        id: "just-ice",
        label: "Thêm đá rồi mang ra bàn",
        text: "Yui thả thêm hai viên đá và đưa Ren chiếc lót ly.",
        rewards: { yui: 0 },
      },
    ],
  },
  {
    id: "yui-kitchen-soda-after",
    personId: "yui",
    roomId: "kitchen",
    entry: false,
    weekday: 3,
    shift: 1,
    title: "Mùi chanh trên miệng ly",
    prompt: "Thơm hơn hẳn đấy. Mình để ly còn lại cho ai nhỉ?",
    choices: [
      {
        id: "save-for-akiko",
        label: "Đậy lại để phần cô Akiko",
        text: "Yui lấy đĩa nhỏ đậy ly rồi đặt vào ngăn mát.",
        rewards: { yui: 1 },
      },
      {
        id: "drink-together",
        label: "Chia làm hai cốc nhỏ",
        text: "Yui chia đều soda, kể cả mấy viên đá còn sót lại.",
        rewards: { yui: 0 },
      },
    ],
  },
  {
    id: "haruka-music",
    personId: "haruka",
    roomId: "living",
    weekday: 0,
    shift: 1,
    title: "Một đoạn nhạc của Haruka",
    requires: { affection: { haruka: 6 } },
    prompt:
      "Chị đang tập một đoạn nhạc để gửi cho bạn. Đoạn đổi hợp âm còn hay vấp. Em muốn nghe thử không?",
    choices: [
      {
        id: "play-music",
        label: "Nghe Haruka đàn và đếm nhịp cùng chị",
        requires: { affection: { haruka: 6 } },
        sceneId: "summer-dialogue-haruka-music",
        nextDialogueId: "haruka-music-after",
        rewards: { haruka: 1 },
        text: "Haruka kéo ghế lại và đặt cây đàn lên đùi.",
      },
      {
        id: "give-space",
        label: "Để Haruka tập thêm một mình",
        text: "Ren khép cửa phòng khách nhẹ tay để tiếng ngoài hành lang khỏi vọng vào.",
        rewards: { haruka: 0 },
      },
    ],
  },
  {
    id: "haruka-music-after",
    personId: "haruka",
    roomId: "living",
    entry: false,
    title: "Sau nốt cuối",
    prompt:
      "Lần này đoạn khó trôi qua nhanh thật. Em nghe có chỗ nào chị nên chơi lại không?",
    choices: [
      {
        id: "praise-last-phrase",
        label: "Khen cách Haruka giữ nốt cuối",
        text: "Haruka gảy riêng nốt cuối thêm một lần rồi ghi dấu vào mép bản nhạc.",
        rewards: { haruka: 1 },
      },
      {
        id: "say-thanks",
        label: "Cảm ơn vì đã cho Ren nghe thử",
        text: "Haruka gấp bản nhạc lại rồi bảo lần sau sẽ chơi cả bài.",
        rewards: { haruka: 0 },
      },
    ],
  },
  {
    id: "haruka-song-talk",
    personId: "haruka",
    roomId: "living",
    weekday: 3,
    shift: 2,
    entry: false,
    title: "Bài hát bên cửa sổ",
    prompt:
      "Em nghe thấy à? Chị nhớ được giai điệu, còn lời thì chỉ nhớ mấy câu mẹ hay hát hồi nhỏ.",
    choices: [
      {
        id: "ask-accompaniment",
        label: "Hỏi Haruka có muốn thử hát cùng tiếng đàn",
        requires: { affection: { haruka: 6 } },
        sceneId: "summer-dialogue-haruka-music",
        nextDialogueId: "haruka-music-after",
        rewards: { haruka: 1 },
        text: "Haruka mở tập nhạc và chỉ cho Ren chỗ vào nhịp.",
      },
      {
        id: "remember-melody",
        label: "Nói đoạn giai điệu ấy Ren cũng từng nghe",
        text: "Haruka hát lại hai câu cuối để Ren thử nghĩ xem mình đã nghe chúng ở đâu.",
        rewards: { haruka: 1 },
      },
    ],
  },
];

const observations = [
  {
    id: "haruka-song",
    personId: "haruka",
    roomId: "living",
    weekday: 3,
    shift: 2,
    probability: 0.55,
    title: "Tiếng hát bên cửa sổ",
    previewSceneId: "summer-observation-haruka-song",
    prompt:
      "Từ ngưỡng cửa, Ren nghe Haruka hát khe khẽ bên cửa sổ. Cô chưa nhận ra cậu vừa đến.",
    choices: [
      {
        id: "stay-and-listen",
        label: "Ở lại nghe",
        nextDialogueId: "haruka-song-talk",
        text: "Ren đứng yên đến khi câu hát dứt. Haruka quay lại khi cậu gõ nhẹ lên khung cửa.",
      },
      {
        id: "leave-quietly",
        label: "Rời đi",
        leave: true,
        text: "Ren lùi khỏi cửa để Haruka hát tiếp.",
      },
    ],
  },
];

export const summerContent = {
  version: 1,
  title: "Kỳ nghỉ hè đáng nhớ",
  intro:
    "Ren 18 tuổi và vừa thi xong kỳ tốt nghiệp cấp ba. Cậu lên Yokohama ở nhờ nhà cô Akiko, bạn thân của mẹ, để chuẩn bị tìm việc. Hai con gái đã trưởng thành của cô là Haruka và Yui. Ren có ba tháng để làm quen với nhịp sống trong nhà, giúp cả nhà chuẩn bị những dịp đặc biệt và gom vài kỷ niệm mang theo.",
  playerId: "ren",
  startRoom: "guest",
  startDate: "2026-06-01",
  endDate: "2026-08-31",
  affectionMax: 40,
  dailyAffectionCap: 4,
  weekdays: [
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
    "Chủ nhật",
  ],
  shifts: [
    { id: "morning", label: "Sáng", time: "08:00" },
    { id: "afternoon", label: "Chiều", time: "14:00" },
    { id: "evening", label: "Tối", time: "18:00" },
    { id: "night", label: "Đêm", time: "21:00" },
  ],
  rooms,
  people: [
    {
      id: "ren",
      name: "Ren",
      age: 18,
      role: "Khách mùa hè",
      color: "#396463",
      description:
        "Cậu vừa rời trường và đang chuẩn bị tìm công việc đầu tiên.",
    },
    {
      id: "akiko",
      name: "Akiko",
      age: 45,
      role: "Bạn của mẹ Ren",
      color: "#9c552e",
      description:
        "Cô giữ nếp sinh hoạt của căn nhà và biết nhiều chuyện mẹ Ren hồi trẻ.",
    },
    {
      id: "haruka",
      name: "Haruka",
      age: 23,
      role: "Chị cả",
      color: "#51668f",
      description:
        "Cô vẽ minh họa và nhớ mình đã bối rối thế nào khi đi phỏng vấn lần đầu.",
    },
    {
      id: "yui",
      name: "Yui",
      age: 20,
      role: "Em út",
      color: "#9d4c69",
      description:
        "Cô hay mang máy ảnh phim theo để chụp sinh hoạt trong nhà và quanh khu phố.",
    },
  ],
  schedules: Array.from({ length: 7 }, (_, day) =>
    Object.fromEntries(
      Object.entries(routines).map(([id, week]) => [
        id,
        week[day].map(([room]) => room),
      ]),
    ),
  ),
  actions: [
    ...Object.entries(routines).flatMap(([personId, week]) =>
      week.flatMap((day, weekday) =>
        day.flatMap(([roomId, label, text, prompt], shift) =>
          roomId === "away"
            ? []
            : [
                {
                  id: personId + "-" + weekday + "-" + shift,
                  personId,
                  weekday,
                  shift,
                  label,
                  text,
                  prompt,
                  delta: 2,
                },
              ],
        ),
      ),
    ),
    ...alternateActions,
    ...personalActions,
  ],
  encounters,
  dialogues,
  observations,
  milestones: [
    {
      id: "market",
      sceneId: "summer-market",
      roomId: "kitchen",
      title: "Giỏ hàng sau buổi chợ",
      date: "2026-06-20",
      shift: 1,
      description:
        "Akiko và Ren phân loại rau, thức khô và đồ dễ dập sau buổi đi chợ. Xếp đúng món vào từng giỏ để chuẩn bị bữa cơm.",
      requires: { affection: { akiko: 8 }, present: ["akiko"] },
      rewards: { akiko: 3 },
    },
    {
      id: "festival",
      sceneId: "summer-festival",
      roomId: "dining",
      title: "Đèn giấy đêm hội",
      date: "2026-07-18",
      shift: 2,
      description:
        "Haruka bày giấy và dây trên bàn ăn. Gấp và treo những chiếc đèn theo mẫu để cả nhà mang ra lễ matsuri.",
      requires: { affection: { haruka: 16 }, present: ["haruka"] },
      rewards: { haruka: 3 },
    },
    {
      id: "fireworks",
      sceneId: "summer-fireworks",
      roomId: "living",
      title: "Trước giờ pháo hoa",
      date: "2026-08-22",
      shift: 3,
      description:
        "Yui và Ren gom chiếu, quạt và máy ảnh trong phòng khách để kịp ra bờ sông trước lúc pháo hoa bắt đầu.",
      requires: { affection: { yui: 24 }, present: ["yui"] },
      rewards: { yui: 3 },
    },
  ],
  endings: [
    {
      id: "together",
      sceneId: "summer-ending-together",
      roomId: "dining",
      title: "Ngày hẹn mùa sau",
      text: "Bữa cơm tối kéo dài tới khi trà đã nguội. Yui dán ảnh cả nhà vào album, Haruka cài địa chỉ nơi Ren sắp phỏng vấn vào bìa, còn Akiko mở lịch để hẹn một bữa cơm sau khi cậu đi làm. Ren nhận ra ở thành phố này đã có một nơi chờ cậu về.",
      requires: { maxAffection: true },
    },
    {
      id: "farewell",
      sceneId: "summer-ending-farewell",
      roomId: "living",
      title: "Tạm biệt mùa hè",
      text: "Hết tháng Tám, Ren kéo vali qua ngưỡng cửa. Cậu cảm ơn Akiko, Haruka và Yui, rồi bắt xe đến phòng trọ gần nơi sắp phỏng vấn. Khi xe qua cầu, cậu nhìn lại về phía căn nhà vừa tắt đèn hiên.",
    },
  ],
};
