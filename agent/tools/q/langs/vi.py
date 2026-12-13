CODE = "vi"
DECISIVE = True
SCRIPT = []
# Vietnamese-only letters: no other language here writes ư, ơ, đ or these tone-marked vowels.
WORDS = ["ư", "ơ", "đ", "ạ", "ả", "ấ", "ầ", "ẩ", "ẫ", "ậ", "ắ", "ằ", "ẳ", "ẵ", "ặ", "ẹ", "ẻ", "ẽ", "ế", "ề", "ể", "ễ", "ệ",
         "ỉ", "ị", "ọ", "ỏ", "ố", "ồ", "ổ", "ỗ", "ộ", "ớ", "ờ", "ở", "ỡ", "ợ", "ụ", "ủ", "ứ", "ừ", "ử", "ữ", "ự", "ỳ", "ỷ", "ỹ", "ỵ"]
INTENT = {
    "delete": ["xóa", "xoá", "gỡ bỏ"],
    "vault": ["kho lưu trữ", "kho chứa", "lưu trữ", "kho mới"],
    "this": ["này"],
    "new": ["tạo", "mới"],
    "mine": ["của tôi", "tôi có gì"],
    "run": ["chạy", "thử", "dùng nó"],
    "explain": ["giải thích", "là gì", "cho tôi biết", "mô tả"],
}
T = dict(
    lp=["chưa làm gì thay bạn", "chỉ đọc và giải thích", "soạn thay đổi để bạn xác nhận", "tự hành động trong giới hạn bạn đặt"],
    lpy=["chưa làm gì thay bạn", "chỉ đọc và giải thích", "soạn thay đổi để bạn xác nhận", "tự hành động trong giới hạn bạn đặt"],
    need={2: "soạn thay đổi", 3: "soạn thay đổi", 4: "tự hành động", 5: "đọc nội dung của riêng bạn", "more": "thêm quyền"},
    explain={
        0: "**HoloHub** là nơi bạn tìm, dùng và chia sẻ các mô hình AI mở, kho lưu trữ và năng lực tính toán.\n\n- **Mô hình:** mô hình mở, mỗi mô hình được kiểm tra trên thiết bị này khi bạn tải về\n- **Lưu trữ:** kho lưu trữ giữ tệp của bạn ở bất kỳ nhà cung cấp nào bạn chọn\n- **Tính toán:** chạy mô hình và trả tiền theo lượt dùng, trong giới hạn bạn đặt\n\nMở bất kỳ mục nào và hỏi tôi về nó.",
        1: "Đây là danh sách **mô hình mở**. Mỗi hàng là một mô hình: tên, người tạo, công dụng và số lượt tải.\n\nGõ vào ô tìm kiếm để thu hẹp danh sách, hoặc mở một mô hình và nhờ tôi giải thích.",
        2: "**{0}** là một mô hình của {1} dùng cho {2}.\n\n- **Kích thước:** {4}\n- **Giấy phép:** {3}\n- **Lượt tải:** {5}\n\nMỗi tệp của nó mà bạn tải về đều được kiểm tra trên thiết bị này theo dấu vân tay trước khi dùng. Hãy nhờ tôi chạy nó, tôi sẽ chạy trong giới hạn bạn đặt.",
        3: "Đây là **Lưu trữ**: các kho lưu trữ giữ tệp của bạn ở bất kỳ nhà cung cấp nào bạn chọn.\n\nMỗi tệp được kiểm tra trên thiết bị này khi đọc lại. Hãy nhờ tôi tạo cho bạn một kho lưu trữ mới.",
        4: "**{0}** là một kho lưu trữ của {1}.\n\nNó chứa {4}. Mỗi tệp trong đó được kiểm tra trên thiết bị này khi đọc.",
        5: "Đây là **Tính toán**: chạy mô hình trên máy bạn chọn và trả tiền theo lượt dùng, trong giới hạn bạn đặt.\n\nMở một mô hình và nhờ tôi chạy nó.",
        6: "**HoloHub** là nơi bạn tìm, dùng và chia sẻ các mô hình AI mở, kho lưu trữ và năng lực tính toán. Hãy hỏi tôi về bất kỳ trang nào.",
        7: "Bạn đang ở **Hologram**, máy tính của riêng bạn trong trình duyệt này. Tôi là Q, cũng là Q trên holohub.io: hãy hỏi tôi một thứ là gì, hoặc bạn có thể làm gì ở đây.",
    },
    say={
        (0, 0): "Tôi là **Q**. Tôi biết những gì có trên trang này và những gì là của bạn trên thiết bị này.\n\n- **Giải thích:** hỏi bất cứ thứ gì ở đây là gì\n- **Tạo:** nhờ tôi tạo một kho lưu trữ mới\n- **Chạy:** nhờ tôi chạy một mô hình, trong giới hạn bạn đặt\n\nHãy hỏi bằng lời của bạn.",
        (2, 1): "Đây là bản nháp của một kho lưu trữ mới tên **<NAME>**.\n\nNó riêng tư với bạn và chưa có tệp nào. Không có gì được tạo cho đến khi bạn xác nhận.",
        (2, 2): "Xong. Kho lưu trữ **<NAME>** của bạn đã được tạo và ký bằng Prism ID của bạn trên thiết bị này.\n\nBạn có thể hoàn tác ở bên dưới, hoặc sau này trong các thay đổi của bạn.",
        (3, 1): "Chạy **{0}** một lần tốn **<AMOUNT>**. Hãy xác nhận và tôi sẽ duyệt.",
        (3, 2): "Đã duyệt: một lần chạy **{0}** với giá **<AMOUNT>**. Hôm nay bạn còn **<AFTER>** để chi mà không cần được hỏi.\n\nVí của bạn trả cho người bán ngay bây giờ, cũng theo giới hạn riêng của nó, và sẽ hỏi bạn trước nếu khoản thanh toán vượt quá mức bạn cho phép mà không cần hỏi.",
        (3, 5): "Chạy **{0}** tốn **<AMOUNT>**, nhiều hơn **<LEFT>** bạn còn lại hôm nay để chi mà không cần được hỏi.\n\nHãy xác nhận để duyệt một lần, hoặc nâng giới hạn của bạn.",
        (4, 1): "Xóa kho lưu trữ **{0}**?\n\nTôi giữ phiên bản trước của nó, nên bạn có thể hoàn tác. Không có gì bị xóa cho đến khi bạn xác nhận.",
        (4, 2): "Đã xóa **{0}**. Phiên bản trước của nó vẫn được giữ, nên bạn có thể hoàn tác trong các thay đổi của bạn.",
        (5, 0): "**Kho lưu trữ của bạn:** {8}.",
    },
    wrong={3: "Hãy mở một mô hình hoặc trang Tính toán trước, rồi nhờ tôi chạy nó.", 4: "Hãy mở kho lưu trữ bạn muốn xóa trước, rồi hỏi tôi lại."},
    sign_in="Việc này cần **Prism ID** của bạn. Hãy đăng nhập trên thiết bị này trước: khóa của bạn không bao giờ rời khỏi nó.",
    invalid="Q không đọc được yêu cầu đó.",
    draft="Đây là bản nháp. Không có gì thay đổi cho đến khi bạn xác nhận.",
    done="Xong. Đã ký bằng Prism ID của bạn và có trong danh sách thay đổi của bạn.",
    title={0: "Bắt đầu", 1: "Hỏi về trang", 2: "Kho lưu trữ mới", 3: "Chạy mô hình", 4: "Xóa kho lưu trữ", 5: "Kho lưu trữ của bạn"},
    steps={0: "Đã đọc trang này", 1: "Đã đọc trang này, soạn một thay đổi", 2: "Đã kiểm tra cấp độ của bạn, ký bằng Prism ID của bạn", 3: "Đã tìm Prism ID của bạn",
           4: "Đã kiểm tra những gì bạn cho phép tôi làm", 5: "Đã kiểm tra giới hạn của bạn", 6: "Đã đọc trang này", 7: "Không đọc được yêu cầu"},
    agent=("Tôi không thể làm việc đó cho một tác nhân. Các tác nhân được phép: **", "**. Việc này cần: **", "**.\n\nChỉ chính người dùng mới có thể thay đổi những gì tác nhân được làm, ký bằng Prism ID của họ."),
    you=("Tôi chưa thể làm việc đó. Bạn cho phép tôi: **", "**. Việc này cần: **", "**.\n\nBạn có thể thay đổi ở cấp độ bên dưới ô tin nhắn, ký bằng Prism ID của bạn."),
)
UI = dict(
    machine="Bản dịch máy, chưa được xem lại.", none="chưa có",
    placeholder="Tôi có thể giúp gì với trang này?", reply="Trả lời", levels=["Tắt", "Đọc", "Viết", "Tự làm"], notsigned="Chưa đăng nhập",
    left=" còn lại hôm nay", empty="Tôi có thể giúp gì?", emptytext="Tôi biết những gì có trên trang này và những gì là của bạn trên thiết bị này. Hãy hỏi, hoặc nhờ tôi làm gì đó.",
    private="Riêng tư trên thiết bị này", voice="Nói với Q", newchat="Trò chuyện mới", changes="Thay đổi của bạn", close="Đóng", send="Gửi", ask="Hỏi Q",
    whatmay="Những gì Q được làm",
    listening="Đang nghe", heard="Đang suy nghĩ", speaking="Đang nói", voiceend="Kết thúc", voicehint="Cứ nói tự nhiên. Bạn có thể ngắt lời tôi bất cứ lúc nào.",
    voiceloading="Đang chuẩn bị giọng nói", voicelocal="Tôi nghe và nói ngay trên thiết bị này. Không điều gì bạn nói rời khỏi nó.",
    voiceinstall="Giọng nói của tôi chạy trên thiết bị này. Cần tải một lần **{0} MB**, kiểm tra từng phần, sau đó dùng được ngoại tuyến.",
    voiceinstallyes="Tải giọng nói", voicenotnow="Để sau", voicetype="Nhập bằng chữ",
    novoice="Giọng nói của tôi không mở được trên thiết bị này, và tôi không bao giờ gửi giọng nói của bạn đi đâu. Hãy nhập bằng chữ.",
    voicetyped="Tôi chưa nghe được ngôn ngữ này trên thiết bị này. Hãy nhập bên dưới, tôi sẽ đọc to câu trả lời.",
    voiceshown="Thiết bị này không có giọng cho ngôn ngữ này, nên câu trả lời của tôi được hiển thị, không đọc lên.",
    levelsay=["Q không trả lời gì về đồ của bạn.", "Q đọc và giải thích. Không thay đổi gì.", "Q soạn thay đổi. Bạn xác nhận từng cái.",
              "Q tự hành động trong giới hạn của bạn. Khi xóa, Q vẫn luôn hỏi bạn."],
    chips={0: ["Cho tôi biết HoloHub là gì?"], 1: ["Giải thích trang này"], 2: ["Giải thích mô hình này", "Chạy nó"], 3: ["Tạo kho lưu trữ mới", "Trong kho lưu trữ của tôi có gì?"],
           4: ["Giải thích kho lưu trữ này", "Xóa kho lưu trữ này"]},
)
