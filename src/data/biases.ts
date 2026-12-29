// 13 cognitive traps (System 1 vs System 2) with antidotes.
import type { TabId } from './methods';

export interface Bias {
  id: string;
  n: number;
  name: string;
  system1: string;
  statement: string; // self-scan statement rated 1..5
  detox: string;
  detoxAction: string; // concrete exercise shown when the detox button is pressed
  prompts?: string[];
  tab: TabId;
  science: string;
}

export const BIASES: Bias[] = [
  {
    id: 'herd', n: 1, name: 'Bầy đàn', system1: 'Chạy theo số đông: bạn học gì mình học nấy.',
    statement: 'Tôi hay chọn tài liệu/khóa học vì thấy nhiều người dùng, chưa chắc nó hợp với mình.',
    detox: 'Truy vấn Socrates 5 lần "Tại sao?"',
    detoxAction: 'Viết quyết định học tập bạn đang theo số đông, rồi hỏi "Tại sao?" 5 lần liên tiếp. Nếu tầng thứ 5 không gắn với mục tiêu của bạn — dừng lại.',
    prompts: ['Tại sao mình chọn cách này?', 'Tại sao lý do đó quan trọng?', 'Tại sao điều đó đúng với riêng mình?', 'Tại sao không có cách khác tốt hơn?', 'Tại sao mình chắc chắn?'],
    tab: 'lab', science: 'Asch (1951) — thí nghiệm tuân thủ đám đông',
  },
  {
    id: 'scarcity', n: 2, name: 'Khan hiếm & Miễn phí', system1: 'Sợ lỡ thứ hiếm (FOMO) nhưng coi thường thời gian vì nó "miễn phí".',
    statement: 'Tôi dễ bị cuốn vào ưu đãi/sự kiện "sắp hết" nhưng lại phung phí thời gian rảnh mà không thấy tiếc.',
    detox: 'Đồng hồ đếm ngược thời gian hữu hạn',
    detoxAction: 'Xem số ngày còn lại tới hạn chót của bạn ở thẻ bên dưới. "Ngày mai của ngày mai khác ngày mai" — mỗi ngày trôi qua không quay lại.',
    tab: 'lab', science: 'Cialdini — Nguyên tắc khan hiếm; Ariely — Sức hút của "miễn phí"',
  },
  {
    id: 'availability', n: 3, name: 'Sẵn có & Chân lý ảo tưởng', system1: 'Tin điều mình nghe nhiều lần; ngại đổi mới vì quán tính.',
    statement: 'Tôi tin một mẹo học vì thấy nó lặp lại nhiều trên mạng, dù chưa kiểm chứng.',
    detox: 'Info Diet — kiêng tin rác',
    detoxAction: 'Garbage in, garbage out. Hôm nay: bỏ theo dõi 3 nguồn tin/kênh rác, chỉ giữ nguồn có dẫn chứng.',
    tab: 'focus', science: 'Tversky & Kahneman (1973) — Availability heuristic; Hasher et al. (1977) — Illusory truth effect',
  },
  {
    id: 'causal', n: 4, name: 'Nhân quả, Lấy mẫu sai & Xác suất', system1: 'Nhầm A ⇒ B với B ⇒ A; tin vào mẫu lệch ("flex" trên mạng).',
    statement: 'Tôi kết luận "cách này hiệu quả" chỉ sau 1–2 lần thử hoặc vì vài người khoe kết quả.',
    detox: 'Kiểm chứng dữ liệu hai chiều',
    detoxAction: 'Trả lời: (1) A ⇒ B có chắc không? (2) B ⇒ A có đúng không? (3) Đã lặp ≥ 5–7 lần chưa? (4) Mẫu có gồm cả người thất bại không?',
    tab: 'lab', science: 'Lỗi khẳng định hệ quả (affirming the consequent); sai lệch lấy mẫu',
  },
  {
    id: 'survivorship', n: 5, name: 'Sống sót', system1: 'Chỉ nhìn ví dụ thành công; "tìm chìa khóa nơi có ánh đèn" — chỉ ôn phần dễ.',
    statement: 'Tôi hay ôn lại phần mình đã giỏi vì thấy dễ chịu, né phần yếu.',
    detox: 'Kiểm toán lỗi sai & điểm yếu bị ẩn',
    detoxAction: 'Mở Sổ Lỗi Sai, chọn 1 nhóm lỗi lặp nhiều nhất và luyện lại 3 câu cùng dạng ngay hôm nay.',
    tab: 'errors', science: 'Abraham Wald — phân tích máy bay trở về (WWII)',
  },
  {
    id: 'framing', n: 6, name: 'Đóng khung, Sợ mất & Mỏ neo', system1: 'Sợ mất gấp đôi sướng được; bị trói bởi niềm tin cũ ("con voi và sợi xích").',
    statement: 'Tôi hay nghĩ "mình vốn dốt môn này" và ngại thử vì sợ điểm thấp.',
    detox: 'Tái đóng khung + Câu hỏi phá mỏ neo',
    detoxAction: 'Viết lại câu "Mình dốt…" thành "Mình chưa giỏi… nhưng đang…". Rồi trả lời: "Làm sao đạt mục tiêu 1 năm trong 3 tháng?"',
    tab: 'lab', science: 'Kahneman & Tversky (1979) — Loss aversion; Tversky & Kahneman (1974) — Anchoring',
  },
  {
    id: 'present', n: 7, name: 'Hiện tại (Trì hoãn)', system1: 'Chọn sướng trước mắt, đẩy việc khó sang mai.',
    statement: 'Tôi thường lướt điện thoại "một chút" rồi mất cả buổi trước khi bắt đầu học.',
    detox: 'Quy tắc 2 phút — "bắn trước nhắm sau"',
    detoxAction: 'Đứng dậy ngay, mở đúng trang tài liệu và làm 2 phút. Hard choice, easy life.',
    tab: 'focus', science: 'O\'Donoghue & Rabin (1999) — Present bias',
  },
  {
    id: 'dunning', n: 8, name: 'Kiêu ngạo, Dunning-Kruger & Điểm mù', system1: '"Tôi biết rồi" — tự đánh giá quá cao.',
    statement: 'Tôi hay nghĩ mình đã hiểu bài nhưng khi làm đề lại sai.',
    detox: 'Đo Calibration Gap',
    detoxAction: 'So điểm tự khai với điểm bài Holdout. Khoảng chênh chính là "cái mình không biết là mình không biết".',
    tab: 'errors', science: 'Kruger & Dunning (1999)',
  },
  {
    id: 'confirmation', n: 9, name: 'Xác nhận & Tự phục vụ', system1: 'Thắng nhờ mình, thua do đề khó/giáo viên.',
    statement: 'Khi điểm thấp, tôi thường nghĩ do đề khó hoặc do người chấm.',
    detox: 'Phản biện giả thuyết ngược',
    detoxAction: 'Với lần điểm thấp gần nhất, viết 3 lý do nằm trong tầm kiểm soát của bạn.',
    tab: 'lab', science: 'Wason (1960) — Confirmation bias; Miller & Ross (1975) — Self-serving bias',
  },
  {
    id: 'ikea', n: 10, name: 'Sở hữu (IKEA) & Phản vệ', system1: 'Cố chấp cách học cũ vì đã tốn công; chống đối khi bị ép.',
    statement: 'Tôi khó bỏ cách học quen (chép lại, tô màu) dù thấy kết quả không tăng.',
    detox: 'Tự chọn quy tắc học của chính mình',
    detoxAction: 'Tự viết 3 quy tắc học bạn muốn thử trong 7 ngày (không ai ép). Lưu vào Nghi thức Zanshin.',
    tab: 'focus', science: 'Norton, Mochon & Ariely (2012) — IKEA effect; Brehm (1966) — Reactance',
  },
  {
    id: 'sunk', n: 11, name: 'Chi phí chìm', system1: 'Tiếc công nên tiếp tục tài liệu/cách học kém hiệu quả.',
    statement: 'Tôi vẫn cày tiếp một cuốn sách/khóa học kém hiệu quả vì đã lỡ trả tiền/bỏ công.',
    detox: 'Câu hỏi cắt lỗ',
    detoxAction: '"Nếu bắt đầu lại hôm nay, mình có chọn cách này không?" Nếu không — dừng, chuyển sang nguồn tốt hơn.',
    tab: 'lab', science: 'Arkes & Blumer (1985) — Sunk cost',
  },
  {
    id: 'halo', n: 12, name: 'Hào quang & Tư duy Mũi nhọn', system1: 'Bị vẻ ngoài/bằng cấp đánh lừa; dàn trải thay vì mài sắc.',
    statement: 'Tôi tin ngay lời khuyên của người nổi tiếng mà không xem bằng chứng; tôi học dàn trải mọi thứ.',
    detox: 'Xây 1–2 mũi nhọn sở trường',
    detoxAction: 'Chọn 1–2 kỹ năng/môn bạn có lợi thế, đặt mục tiêu vượt trội ở đó để tạo đà tâm lý.',
    tab: 'lab', science: 'Thorndike (1920) — Halo effect',
  },
  {
    id: 'social', n: 13, name: 'So sánh xã hội & Tính tương đối', system1: 'Đo giá trị bản thân bằng người khác.',
    statement: 'Tôi thấy chán nản khi nhìn bạn bè khoe điểm/thành tích trên mạng.',
    detox: 'Hạnh phúc = Thực tại − Kỳ vọng; bảo vệ Attention',
    detoxAction: 'So sánh với chính mình tuần trước. Ẩn 5 tài khoản khiến bạn so sánh. Attention là tiền tệ quan trọng nhất.',
    tab: 'focus', science: 'Festinger (1954) — Social comparison theory',
  },
];

export const BIAS_BY_ID: Record<string, Bias> = Object.fromEntries(BIASES.map((b) => [b.id, b]));
