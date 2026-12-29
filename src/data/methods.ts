// Method catalog: every prescribable method carries its scientific basis (Cơ sở khoa học / Nguyên lý gốc).
export type MethodKind = 'strategy' | 'technique' | 'biofix';
export type TabId = 'profile' | 'focus' | 'practice' | 'memory' | 'errors' | 'lab';

export interface Science {
  name: string;
  note: string;
}

export interface Method {
  id: string;
  kind: MethodKind;
  tier: 1 | 2 | 3 | 4;
  name: string;
  summary: string;
  steps: string[];
  science: Science[];
  tab: TabId;
  toolLabel: string;
}

export const METHODS: Record<string, Method> = {
  foundation_recall: {
    id: 'foundation_recall', kind: 'strategy', tier: 4,
    name: 'Active Recall + Spaced Repetition + Kumon bước nhỏ',
    summary: 'Củng cố nền tảng bằng tự truy xuất trên giấy trắng, ôn theo 4 mốc 24h → 3 ngày → 7 ngày → 30 ngày và chia bài thành bước vừa sức.',
    steps: [
      'Đọc một mục ngắn, đóng tài liệu, viết lại mọi thứ nhớ được vào Khung Giấy Trắng.',
      'So sánh với tài liệu, ghi phần thiếu/sai thành thẻ ôn.',
      'Ôn mọi thẻ đến hạn mỗi ngày trước khi học bài mới (2 phút ôn bài hôm qua).',
      'Chia chương thành các bước Kumon: mỗi bước làm đúng ≥ 90% mới sang bước sau.',
    ],
    science: [
      { name: 'Ebbinghaus (1885) — Đường cong quên', note: 'Trí nhớ suy giảm theo hàm mũ; ôn đúng thời điểm làm phẳng đường cong.' },
      { name: 'Roediger & Karpicke (2006) — Testing effect', note: 'Tự kiểm tra cho khả năng nhớ lâu cao hơn đọc lại.' },
      { name: 'Phương pháp Kumon (Toru Kumon)', note: 'Bước nhỏ, lặp đến thành thạo, tự học theo nhịp riêng.' },
    ],
    tab: 'memory', toolLabel: 'Mở Xưởng Ghi nhớ',
  },
  application_lab: {
    id: 'application_lab', kind: 'strategy', tier: 4,
    name: 'Pre-Test 80/20 + Phòng 4 bước Đọc đề + Feynman + Sổ Lỗi Sai',
    summary: 'Làm đề trước để lọc 20% lỗ hổng, luyện đọc – bóc tách đề – tự đặt câu hỏi, giải thích bằng lời đơn giản và gom lỗi lặp lại.',
    steps: [
      'Làm Pre-Test theo chủ đề trước khi học lý thuyết; bỏ qua phần đã đúng chắc chắn.',
      'Mỗi ngày giải 2 câu trong Phòng 4 bước: khóa dữ kiện → trả lời thử → Feynman → tự chế câu biến thể.',
      'Mọi câu sai/chưa chắc vào Sổ Lỗi Sai, phân loại nguyên nhân gốc.',
      'Lặp lại dạng sai 3–5 lần đến khi hết sai.',
    ],
    science: [
      { name: 'Thang Bloom (Anderson & Krathwohl, 2001)', note: 'Vận dụng/Phân tích/Đánh giá là các tầng nhận thức riêng, cần luyện riêng.' },
      { name: 'Pretesting effect (Richland, Kornell & Kao, 2009)', note: 'Thử trả lời trước khi học — kể cả khi sai — giúp học sau hiệu quả hơn.' },
      { name: 'Kỹ thuật Feynman', note: 'Giải thích bằng ngôn ngữ đơn giản để lộ chỗ chưa hiểu.' },
      { name: 'Chavruta (học cặp Talmud)', note: 'Hỏi ngược – phản biện thành tiếng để kiểm định lập luận.' },
    ],
    tab: 'practice', toolLabel: 'Mở Phòng Thực hành',
  },
  pareto_domino: {
    id: 'pareto_domino', kind: 'strategy', tier: 3,
    name: 'Bộ lọc 20/80 + Quân Domino + Time Blocking giờ vàng',
    summary: 'Cắt 80% việc râu ria, dồn lực vào 1 Quân Domino, xếp việc nặng vào giờ vàng Attention và theo dõi Thanh đo Máy lọc nước.',
    steps: [
      'Chạy Wizard 10 nguyên tắc 20/80 để chọn 20% nội dung tạo 80% điểm.',
      'Chọn 1 Quân Domino cho 1–3 tháng; dồn 50–80% thời gian vào nó.',
      'Xếp block Deep Work 50/10 hoặc 90/20 vào khung rảnh dài trùng giờ vàng.',
      'Khi Thanh đo Máy lọc nước báo tràn: dừng, đi bộ 10 phút.',
    ],
    science: [
      { name: 'Nguyên lý Pareto 20/80', note: 'Một phần nhỏ nguyên nhân tạo ra phần lớn kết quả.' },
      { name: 'Keller & Papasan — The ONE Thing (Domino)', note: 'Một việc đúng làm các việc sau dễ hơn hoặc không cần thiết.' },
      { name: 'Kleitman — Nhịp siêu ngày (BRAC ~90 phút)', note: 'Chu kỳ tỉnh táo ~90 phút là cơ sở cho block 90/20.' },
      { name: 'Cal Newport — Deep Work', note: 'Làm việc sâu không gián đoạn tạo giá trị khó thay thế.' },
    ],
    tab: 'focus', toolLabel: 'Mở Trạm Tập trung',
  },
  deliberate_plus4: {
    id: 'deliberate_plus4', kind: 'strategy', tier: 3,
    name: 'Luyện tập chủ đích +4% + Kiểm chứng Holdout',
    summary: 'Nền và vận dụng đã vững: tăng độ khó ~4% ngoài vùng an toàn mỗi tuần và đo tiến bộ thật bằng tập đề chưa từng làm.',
    steps: [
      'Mỗi phiên chọn bài khó hơn mức thoải mái một chút (hiểu ~95%).',
      'Ghi lại lỗi và phản hồi ngay sau mỗi bài.',
      'Mỗi 7 ngày làm 1 bài Kiểm chứng Holdout 20%.',
    ],
    science: [
      { name: 'Ericsson, Krampe & Tesch-Römer (1993)', note: 'Luyện tập chủ đích: mục tiêu rõ, phản hồi tức thì, ngay ngoài vùng an toàn.' },
      { name: 'Flow (Csikszentmihalyi) & quy tắc ~4%', note: 'Thử thách cao hơn kỹ năng một chút giữ trạng thái dòng chảy.' },
    ],
    tab: 'errors', toolLabel: 'Mở Kiểm chứng Holdout',
  },
  holdout_error_checklist: {
    id: 'holdout_error_checklist', kind: 'technique', tier: 2,
    name: 'Bài test Holdout 20% + Checklist lỗi sai',
    summary: 'Đo năng lực thật bằng câu hỏi chưa từng thấy và rà Checklist lỗi trước khi nộp để thu hẹp điểm mù.',
    steps: ['Làm bài Holdout 6 câu, chưa xem lời giải trước.', 'So điểm với điểm tự khai — ghi nhận khoảng chênh.', 'Trước khi nộp bài nào cũng rà 5 lỗi hay gặp nhất trong Sổ Lỗi Sai.'],
    science: [
      { name: 'Kruger & Dunning (1999)', note: 'Người mới thường đánh giá quá cao năng lực vì thiếu chính kỹ năng để nhận ra lỗi.' },
      { name: 'Holdout validation (học máy)', note: 'Đánh giá trên dữ liệu chưa thấy để tránh "học thuộc đề".' },
    ],
    tab: 'errors', toolLabel: 'Làm bài Holdout',
  },
  kumon_smallwins_reframe: {
    id: 'kumon_smallwins_reframe', kind: 'technique', tier: 2,
    name: 'Kumon + Small Wins + Reframing ngôn từ',
    summary: 'Bạn làm tốt hơn mình nghĩ. Tích lũy chiến thắng nhỏ mỗi ngày và đổi "mình dốt" thành "mình chưa giỏi phần này".',
    steps: ['Chia mục tiêu thành bước Kumon chắc chắn làm được hôm nay.', 'Đánh dấu mỗi bước xong — nhìn thấy tiến bộ.', 'Viết lại một câu tự chê thành câu "chưa… nhưng đang…".'],
    science: [
      { name: 'Amabile & Kramer (2011) — Progress Principle', note: 'Tiến bộ nhỏ nhìn thấy được là nguồn động lực mạnh nhất.' },
      { name: 'Dweck — Growth mindset ("chưa")', note: 'Năng lực có thể phát triển; ngôn từ định hình nỗ lực.' },
      { name: 'Tversky & Kahneman (1981) — Framing', note: 'Cùng một sự thật, cách đóng khung thay đổi quyết định.' },
    ],
    tab: 'memory', toolLabel: 'Mở Kumon Micro-Step',
  },
  anti_procrastination: {
    id: 'anti_procrastination', kind: 'technique', tier: 2,
    name: 'Quy tắc 2 phút + Parkinson 20p + Seinfeld + Hợp đồng Loss Aversion',
    summary: 'Phá ma sát khởi động, ép deadline ngắn, giữ chuỗi ngày và đặt cược mất mát (phạt gấp đôi nếu lỡ 2 ngày liên tiếp); kèm Info Diet & Digital Minimalism 4 cấp.',
    steps: [
      'Bắt đầu bằng 2 phút: đứng dậy, mở đúng trang cần làm.',
      'Chạy đồng hồ Parkinson 20 phút với 1 đầu việc siêu cụ thể.',
      'Tích lưới Seinfeld mỗi ngày; vượt 5 ngày đầu và vùng chững.',
      'Ký Hợp đồng cam kết với bạn đồng hành; lỡ 2 ngày liên tiếp → phạt x2.',
      'Leo dần 4 cấp Digital Minimalism; kiêng tin rác (Info Diet).',
    ],
    science: [
      { name: 'Kahneman & Tversky (1979) — Prospect Theory', note: 'Nỗi đau mất mát ≈ gấp đôi niềm vui được — dùng để giữ cam kết.' },
      { name: 'Định luật Parkinson (1955)', note: 'Công việc nở ra lấp đầy thời gian cho phép.' },
      { name: 'O\'Donoghue & Rabin (1999) — Present bias', note: 'Ta đánh giá quá cao phần thưởng tức thì.' },
      { name: 'Cal Newport — Digital Minimalism', note: 'Giảm công nghệ chỉ còn thứ phục vụ giá trị cốt lõi.' },
    ],
    tab: 'focus', toolLabel: 'Mở Đồng hồ & Seinfeld',
  },
  dual_notes_mnemonics: {
    id: 'dual_notes_mnemonics', kind: 'technique', tier: 4,
    name: 'Ghi chú 2 cột hẹp + Liên kết hình ảnh kỳ dị + Phản biện ra tiếng',
    summary: 'Biến lý thuyết khô thành hình ảnh hành động phi logic, ghi chép cột hẹp dễ quét và đọc to – phản biện để mã hóa sâu.',
    steps: ['Ghi chú bằng 2 cột hẹp: cột trái ý chính, cột phải ví dụ/câu hỏi.', 'Mỗi khái niệm khó → 1 cảnh kỳ dị 3 bước trong Phòng Liên kết.', 'Đọc to lời giải thích, tự hỏi "nếu… thì sao?".'],
    science: [
      { name: 'Bizarreness effect (McDaniel & Einstein, 1986)', note: 'Hình ảnh kỳ dị được nhớ tốt hơn hình ảnh bình thường.' },
      { name: 'Dual coding (Paivio, 1971)', note: 'Lời + hình tạo hai đường truy xuất.' },
      { name: 'Production effect (MacLeod et al., 2010)', note: 'Đọc to giúp nhớ tốt hơn đọc thầm.' },
    ],
    tab: 'memory', toolLabel: 'Mở Ghi chú & Liên kết',
  },
  kaizen6: {
    id: 'kaizen6', kind: 'technique', tier: 4,
    name: 'Mức sàn Kaizen 6 phút/ngày + khung rảnh vụn',
    summary: 'Ngày bận vẫn không đứt chuỗi: 2 phút Active Recall + 2 phút Spaced Repetition + 2 phút luyện chủ đích; tận dụng khung 15–30 phút để ôn thẻ.',
    steps: ['Bấm chế độ Kaizen 6 phút ở Xưởng Ghi nhớ.', 'Ôn thẻ trong khung rảnh vụn (xe buýt, giờ ra chơi).'],
    science: [
      { name: 'Robert Maurer — Kaizen', note: 'Bước cực nhỏ vượt qua phản ứng sợ hãi của hạch hạnh nhân.' },
      { name: 'BJ Fogg — Tiny Habits', note: 'Hành vi nhỏ + mốc kích hoạt rõ = thói quen bền.' },
    ],
    tab: 'memory', toolLabel: 'Bắt đầu Kaizen 6 phút',
  },
  deep_work_block: {
    id: 'deep_work_block', kind: 'technique', tier: 2,
    name: 'Time Blocking + Single-task + Hộp xả Con Khỉ',
    summary: 'Một block, một việc. Ý nghĩ vặt ghi vào Hộp Sticky để xử lý cuối ngày, tránh chi phí chuyển đổi.',
    steps: ['Mỗi block chỉ một việc; điện thoại ngoài tầm tay.', 'Ý nghĩ vặt → Hộp xả Con Khỉ.', 'Leo dần Lộ trình 6 Level tập trung.'],
    science: [
      { name: 'Switching cost (Rubinstein, Meyer & Evans, 2001)', note: 'Chuyển việc liên tục làm mất thời gian và tăng lỗi.' },
      { name: 'Attention residue (Leroy, 2009)', note: 'Việc dở dang để lại "cặn chú ý" làm giảm hiệu suất việc mới.' },
    ],
    tab: 'focus', toolLabel: 'Mở Trạm Tập trung',
  },
  bio_reset: {
    id: 'bio_reset', kind: 'biofix', tier: 1,
    name: 'Chu kỳ ngủ 90p + 6 mẹo hạ đỉnh Glucose + Nước Galpin + Đi bộ 10p',
    summary: 'Sửa "phần cứng": ngủ đủ theo chu kỳ, ăn đúng thứ tự để tránh buồn ngủ sau ăn, uống nước theo cân nặng và vận động ngắn khi não bão hòa.',
    steps: [
      'Đặt giờ ngủ–dậy theo bội số 90 phút (mặc định 5 chu kỳ = 7.5h).',
      'Ăn theo thứ tự Rau củ → Đạm & Chất béo tốt → Tinh bột; đi bộ 100 bước sau ăn.',
      'Uống 2 × cân nặng (ml) mỗi 20 phút học sâu.',
      'Đi bộ 10 phút ngay khi thấy não bão hòa.',
    ],
    science: [
      { name: 'Kleitman — Chu kỳ ngủ ~90 phút', note: 'Thức dậy cuối chu kỳ giảm cảm giác ì.' },
      { name: 'Matthew Walker — Why We Sleep', note: 'Thiếu ngủ làm suy giảm ghi nhớ và chú ý.' },
      { name: 'Jessie Inchauspé — Glucose Revolution', note: 'Thứ tự ăn và vận động sau ăn làm phẳng đỉnh đường huyết.' },
      { name: 'Andy Galpin — Hydration', note: 'Bù nước theo cân nặng trong thời gian hoạt động.' },
      { name: 'John Ratey — Spark', note: 'Vận động tăng BDNF, hỗ trợ học tập.' },
    ],
    tab: 'lab', toolLabel: 'Mở Bio-Mind Lab',
  },
  bio_maintain: {
    id: 'bio_maintain', kind: 'biofix', tier: 1,
    name: 'Giữ nhịp sinh học: cố định giờ ngủ–dậy + nước + giãn cơ mỗi 30–45p',
    summary: 'Phần cứng đang ổn. Giữ giờ ngủ–dậy cả cuối tuần, uống nước đều và đứng dậy giãn cơ định kỳ.',
    steps: ['Giữ cùng giờ dậy cả cuối tuần.', 'Uống nước theo Máy tính Galpin.', 'Đứng dậy giãn cơ mỗi 30–45 phút.'],
    science: [
      { name: 'Nhịp sinh học (Circadian rhythm)', note: 'Giờ dậy cố định neo đồng hồ sinh học.' },
      { name: 'Andy Galpin — Hydration', note: 'Thiếu nước nhẹ cũng làm giảm tập trung.' },
    ],
    tab: 'lab', toolLabel: 'Mở Bio-Mind Lab',
  },
};

export function methodName(id: string): string {
  return METHODS[id]?.name ?? id;
}
