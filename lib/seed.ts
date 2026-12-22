import type { Course, Doc, Lesson } from './types'
// Original practice material. No student uploads are included in the application.
const sets = [
  [
    'Nhập môn Deep Learning',
    'Nền tảng',
    'CO3133',
    'Học biểu diễn|Phân biệt đặc trưng tự học và đặc trưng thủ công.|Để phân biệt chó và mèo, bạn có thể tự đo chiều dài tai rồi đưa vào SVM, hoặc đưa ảnh vào mạng CNN.|Deep Learning là một nhánh của Machine Learning. Mạng nhiều tầng có thể tự học biểu diễn từ dữ liệu.|Những tầng đầu có thể nhận ra cạnh và màu sắc. Các tầng sau kết hợp chúng thành bộ phận rồi thành đặc trưng của vật thể.|Nhiều tầng hơn chưa chắc tốt hơn khi dữ liệu ít.|CNN có lợi thế gì khi nhận trực tiếp ảnh?|Không cần train;Luôn chính xác hơn;Có thể tự học đặc trưng;Không cần tham số|2|Hãy so sánh việc chuẩn bị đầu vào.|CNN vẫn cần dữ liệu để học.;Hiệu năng còn phụ thuộc dữ liệu và cách học.;Các tầng CNN học đặc trưng khi tối ưu loss.;Bộ lọc CNN chứa trọng số học được.',
    'Nơ-ron nhân tạo|Tính đầu ra và đếm tham số của một neuron.|Một mô hình dùng số giờ học và số buổi đến lớp để ước lượng xác suất đậu môn. Mỗi đầu vào có một trọng số mô tả mức ảnh hưởng.|Neuron tính tổng có trọng số và cộng bias. Hàm kích hoạt biến đổi kết quả này thành đầu ra. $$z=\\sum_i w_i x_i+b$$|Với x = (4, 2), w = (0,5; 0,8) và b = −3, ta có z = 4 × 0,5 + 2 × 0,8 − 3 = 0,6. Qua sigmoid, đầu ra xấp xỉ 0,646.|Một neuron có n đầu vào và bias sẽ có n + 1 tham số. Sigmoid chuẩn không có trọng số học được.|Một neuron nhận 10 đặc trưng, dùng bias và Sigmoid. Có bao nhiêu tham số học được?|10;11;12;21|1|Đếm riêng trọng số và bias.|Còn thiếu bias.;10 trọng số cộng 1 bias bằng 11.;Sigmoid không thêm tham số.;Mỗi đặc trưng chỉ có một trọng số cho neuron này.',
    'Hàm kích hoạt|Tính ReLU và hiểu vai trò của phi tuyến.|Một neuron phát ra điểm −2. Tầng kế tiếp cần chặn tín hiệu âm.|ReLU giữ phần dương của đầu vào và đặt phần âm về 0. Tính phi tuyến giúp mạng học mối quan hệ phức tạp.|ReLU(−2) = 0, ReLU(3) = 3. Nếu bỏ hết phi tuyến, các lớp affine ghép lại vẫn chỉ là một phép affine.|ReLU không ép đầu ra vào đoạn từ 0 đến 1.|ReLU áp dụng lên (−3, 0, 4) cho kết quả gì?|(3, 0, 4);(−3, 0, 4);(0, 0, 1);(0, 0, 4)|3|Tính max với 0 theo từng phần tử.|Đây là lấy trị tuyệt đối.;Đầu vào âm bị chặn.;Phần dương không bị giới hạn ở 1.;Chỉ giá trị −3 đổi thành 0.',
    'Phân loại đa nhãn|Chọn loss theo kiểu nhãn.|Một ảnh có thể chứa cả xe đạp và người.|Mỗi nhãn là một quyết định nhị phân độc lập. BCEWithLogitsLoss nhận điểm thô và nhãn float cùng shape.|Với thứ tự người, xe, nhà thì [1, 1, 0] biểu diễn ảnh có hai nhãn đầu.|Không dùng sigmoid trước BCEWithLogitsLoss vì hàm đã tích hợp phép đó.|Ba nhãn độc lập, batch 8 ảnh. Shape nhãn là gì?|(8, 3);(8,);(3, 8);(8, 1)|0|Mỗi ảnh cần ba giá trị.|Có tám hàng, mỗi hàng ba nhãn.;Thiếu trục nhãn.;Trục batch phải ở đầu.;Mỗi ảnh cần đủ ba nhãn.',
  ],
  [
    'Mạng nơ-ron tích chập',
    'CNN',
    'Thị giác máy tính',
    'Kích thước đầu ra|Tính shape sau convolution.|Một ảnh 32×32 đi qua bộ lọc 3×3, stride 2 và padding 1.|Mỗi bộ lọc trượt qua một vùng nhỏ của ảnh. Với dilation 1, số vị trí trên một cạnh là floor((n + 2p − k)/s) + 1.|Thế số được floor((32 + 2 − 3)/2) + 1 = 16.|Làm tròn xuống rồi cộng 1. Tính hai cạnh riêng biệt.|Ảnh 28×28, k = 3, s = 1, p = 0 cho kích thước nào?|28×28;25×25;26×26;14×14|2|Đếm cả vị trí đầu tiên.|Không có padding nên cạnh giảm.;Thiếu một vị trí.;28 − 3 + 1 = 26.;Stride bằng 1.',
    'Đếm tham số CNN|Phân biệt số kênh và số pixel.|Bộ lọc ảnh màu RGB cần đọc đủ ba kênh.|Conv thường có Cout × (Cin × kH × kW + b) tham số, b bằng 1 nếu dùng bias.|Với 4 bộ lọc 3×3 có bias và 3 kênh đầu vào, tổng là 4 × (27 + 1) = 112.|Trọng số được dùng lại ở mọi vị trí không gian.|Conv 1×1, 8 kênh vào, 6 kênh ra, không bias có bao nhiêu tham số?|8;48;54;6|1|Tính số trọng số trong một bộ lọc rồi nhân số bộ lọc.|Đây chỉ là một bộ lọc.;8 × 6 = 48.;Bạn đã cộng bias.;Mỗi kênh ra cần 8 trọng số.',
    'Residual connection|Khớp kích thước trước khi cộng.|Nhánh chính giảm độ phân giải và tăng số kênh.|ResNet cộng đầu ra của nhánh chính và shortcut để tạo đường truyền gradient ngắn hơn.|Dùng convolution 1×1 stride 2 để đổi từ 32 kênh 16×16 thành 64 kênh 8×8.|Kiểm tra đủ cả kênh lẫn kích thước không gian.|Phép nào giúp tăng gấp đôi số kênh và giữ độ phân giải?|ReLU;MaxPool stride 2;Identity;Conv 1×1 stride 1 với gấp đôi bộ lọc|3|Xét tác dụng của số bộ lọc.|ReLU giữ shape.;Pooling giảm kích thước.;Identity không đổi shape.;Số bộ lọc quyết định số kênh ra.',
  ],
  [
    'Attention và Transformer',
    'Attention',
    'NLP',
    'Query, Key và Value|Đọc ma trận điểm attention.|Để tìm thông tin cho 3 từ trong 7 đoạn, mỗi từ cần so khớp với cả 7 đoạn.|Query biểu diễn điều cần tìm, Key để đối chiếu và Value mang nội dung được tổng hợp.|Q có shape (3, 8), K có shape (7, 8). Tích Q với K chuyển vị có shape (3, 7).|Ma trận điểm có mỗi hàng là một query.|5 query và 9 key tạo bao nhiêu điểm trong một head?|14;45;9;5|1|Mỗi cặp query và key cho một điểm.|Cần nhân số cặp.;5 × 9 = 45.;Đây là số điểm của một query.;Mỗi query cần 9 điểm.',
    'Causal mask|Ngăn rò rỉ thông tin tương lai.|Mô hình đang dự đoán từ tiếp theo trong câu.|Causal mask ngăn query vị trí i nhìn các key ở vị trí j lớn hơn i.|Với token thứ ba, chỉ các vị trí 1, 2, 3 được phép tham gia.|Causal mask và padding mask giải quyết hai vấn đề riêng.|Query thứ 4 trong 6 token thật có thể nhìn tối đa bao nhiêu token kể cả nó?|3;6;4;2|2|Đánh số từ 1.|Còn tính vị trí hiện tại.;Hai token sau bị chặn.;Tập gồm 1, 2, 3, 4.;Cả ba token trước đều hợp lệ.',
    'Multi-head attention|Tính chiều và hệ số chia của mỗi head.|Một vector 256 chiều được chia đều cho 4 head.|Các head học những cách so khớp khác nhau. Điểm tích vô hướng được chia cho căn bậc hai của chiều key.|Mỗi head có 256/4 = 64 chiều, nên hệ số chia bằng 8.|Số chiều một head và số chia là hai đại lượng khác nhau.|Với 128 chiều, 8 head bằng nhau, số chia là bao nhiêu?|4;16;8;128|0|Tính chiều từng head trước.|Căn bậc hai của 16 bằng 4.;16 là số chiều.;8 là số head.;128 là chiều gộp.',
  ],
  [
    'Huấn luyện và tối ưu',
    'Training',
    'PyTorch',
    'Gradient Descent|Cập nhật một trọng số bằng SGD.|Một trọng số bằng 2 có gradient dương. Tăng trọng số một chút sẽ làm loss tăng cục bộ.|SGD cập nhật ngược chiều gradient với bước điều chỉnh theo learning rate.|Gradient 3 và learning rate 0,1 cho w mới = 2 − 0,1 × 3 = 1,7.|Gradient âm làm trọng số tăng với SGD cơ bản.|w = 4, gradient = −2, learning rate = 0,5. w mới bằng bao nhiêu?|2;3;4;5|3|Chú ý hai dấu trừ.|Bỏ qua learning rate và đi sai chiều.;Sai hướng cập nhật.;Gradient khác 0.;4 − 0,5 × (−2) = 5.',
    'Overfitting|Chọn checkpoint từ validation loss.|Một mô hình càng học càng đúng trên tập train nhưng kém dần trên validation.|Overfitting xảy ra khi mô hình học quá sát đặc điểm riêng của tập huấn luyện.|Nếu validation loss là 0,5 rồi 0,3 rồi 0,4, hãy chọn checkpoint thứ hai để tối thiểu hóa loss.|Giữ tập test riêng cho đánh giá cuối.|Tập nào phù hợp nhất để chọn epoch dừng?|Train;Validation;Test;Cả ba gộp lại|1|Cần đánh giá trong quá trình phát triển.|Train không phản ánh khả năng tổng quát hóa.;Validation hỗ trợ chọn mô hình.;Dùng test để chọn sẽ làm lệch kết quả.;Gộp tập gây rò dữ liệu.',
    'Đánh giá với PyTorch|Tách chế độ module khỏi việc ghi gradient.|Bạn chạy cùng ảnh hai lần nhưng Dropout vẫn loại ngẫu nhiên các activation.|eval chuyển chế độ Dropout và BatchNorm. no_grad ngăn ghi đồ thị đạo hàm.|Khi suy luận thông thường, gọi model.eval() rồi chạy forward trong torch.no_grad().|Sau đánh giá, gọi model.train() khi học tiếp.|Lệnh nào tắt Dropout chuẩn khi đánh giá?|zero_grad();backward();model.eval();detach()|2|Cần đổi chế độ của module.|Lệnh này xóa gradient.;Lệnh này tính gradient.;Dropout chuyển sang chế độ đánh giá.;Chỉ ngắt liên kết gradient.',
  ],
]
export const demoPages: Record<string, string[]> = {}
export const demoDocs: Doc[] = []
export const demoCourses: Course[] = sets.map(
  ([title, tag, tag2, ...data], i) => {
    const id = 'demo-' + i
    demoPages[id] = []
    const lessons: Lesson[] = data.map((line, j) => {
      const [
        title,
        goal,
        example,
        concept,
        worked,
        tip,
        question,
        opts,
        ans,
        hint,
        feedback,
      ] = line.split('|')
      demoPages[id].push([title, example, concept, worked, tip].join('\n'))
      return {
        title,
        goal,
        slide: {
          example,
          concept,
          worked,
          tip,
          refs: [{ id, page: j + 1 }],
          quiz: {
            question,
            options: opts.split(';'),
            correct: +ans,
            hint,
            feedback: feedback.split(';'),
          },
        },
        attempts: [],
        variants: [],
        chat: [],
      }
    })
    demoDocs.push({
      name: title + ' · Ghi chú mẫu.txt',
      id,
      pages: lessons.length,
      size: new TextEncoder().encode(demoPages[id].join('\n\n')).length,
      created: 0,
    })
    return {
      id,
      title,
      project: i === 3 ? 'Ôn thi cuối kỳ' : 'Deep Learning',
      tags: [tag, tag2],
      favorite: false,
      sources: [id],
      prompt: '',
      cover: i,
      current: 0,
      lessons,
      updated: 4 - i,
      revision: 0,
    }
  },
)
