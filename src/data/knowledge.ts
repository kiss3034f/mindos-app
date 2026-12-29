// Structured interactive checklists & reference frameworks for Tiers 1, 2, 3.

export const SLEEP_DO_6 = [
  { id: 'sun', label: 'Tắm nắng sáng 10–15 phút trước 7h để neo đồng hồ sinh học' },
  { id: 'move', label: 'Vận động buổi sáng đẩy đỉnh thân nhiệt và cortisol tỉnh táo' },
  { id: 'water', label: 'Uống đủ nước trong ngày tránh thiếu oxy và ngáp vặt' },
  { id: 'fixed', label: 'Cố định giờ ngủ – dậy cả cuối tuần (phản xạ Pavlov)' },
  { id: 'siesta', label: 'Ngủ trưa Siesta 15–30p (tối ưu ~26p, 12h–14h) reset Attention' },
  { id: 'room', label: 'Phòng ngủ tối, mát hơn bên ngoài 3–5°C, yên tĩnh, gọn gàng' },
];

export const SLEEP_AVOID_5 = [
  { id: 'blue', label: 'Ánh sáng xanh & nằm lướt điện thoại 1 giờ trước khi ngủ' },
  { id: 'caffeine', label: 'Caffeine sau 14h (bán thải ~6h) và trong 1 giờ đầu sau khi dậy' },
  { id: 'alcohol', label: 'Rượu bia (cắt giấc ngủ REM dù gây buồn ngủ giả)' },
  { id: 'heavy', label: 'Ăn nặng / tinh bột sát giờ ngủ (nên ăn xong trước 3–4 giờ)' },
  { id: 'stress', label: 'Xem tin giật gân, tranh cãi hoặc làm việc căng thẳng sát giờ ngủ' },
];

export const EVENING_5_STEPS = [
  'Đón hoàng hôn hoặc đi bộ/vận động nhẹ cuối ngày',
  'Hạ thân nhiệt: tắm nước ấm rồi ra phòng mát',
  'Bật đèn vàng + Night Shift + Airplane Mode + viết Sticky Note việc ngày mai',
  'Đặt báo thức xa tầm tay (buộc phải đứng dậy để tắt)',
  'Thiền hơi thở sâu (thở ra dài hơn hít vào) hoặc xả não bằng 3 dòng journal',
];

export const MORNING_5_STEPS = [
  'Xếp mền ngay khi dậy để tạo Small Win đầu ngày',
  'Đón ánh sáng mặt trời 10–15 phút',
  'Vận động nhanh 10–15 phút đẩy nhịp tim lên ~120 nhịp/phút',
  'Ăn sáng giàu đạm (~30g) & chất béo tốt trong 30 phút đầu',
  'Tắm mát và ghi nhận mục tiêu Domino hôm nay vào journal',
];

export const GLUCOSE_6_TIPS = [
  { id: 'chew', label: 'Ăn chậm, nhai kỹ tối thiểu 20–30 phút' },
  { id: 'protein', label: 'Ưu tiên đạm & chất xơ (~30g đạm trong 30p đầu sáng)' },
  { id: 'savory', label: 'Bữa sáng mặn; hạn chế đường, bánh ngọt, nước ép đóng chai' },
  { id: 'lowgi', label: 'Chọn tinh bột GI thấp hấp thụ chậm (đậu, khoai, gạo lứt, yến mạch nguyên hạt)' },
  { id: 'order', label: 'Thứ tự ăn chuẩn: Rau củ → Đạm & Chất béo tốt → Tinh bột' },
  { id: 'walk', label: 'Đi bộ nhẹ 100 bước hoặc squat chậm 2 phút ngay sau ăn' },
];

export const SUGAR_CUT_5 = [
  'Uống 1 ly nước lọc đầy khi cơn thèm ngọt xuất hiện',
  'Đứng dậy đi bộ/vận động nhẹ 3–5 phút để đổi trạng thái',
  'Ăn thực phẩm giàu chất xơ trước bữa để làm chậm hấp thụ',
  'Bổ sung đủ đạm (1–1.5 g/kg) và chất béo tốt để no bền',
  'Ưu tiên Omega-3/DHA, rau họ cải, sữa đậu tươi, sữa chua ít đường nuôi hệ vi sinh đường ruột (70% miễn dịch & 95% serotonin)',
];

export const NUTRITION_FACTS_TIPS = [
  'Kiểm tra đuôi "-ose" (sucrose, fructose, dextrose, maltose) và siro ngô — tất cả đều là đường.',
  'Đọc thứ tự thành phần: nguyên liệu đứng đầu chiếm tỷ lệ cao nhất.',
  'Chú ý đơn vị khẩu phần (serving size): 1 chai có thể chứa 2–3 khẩu phần.',
];

export const EXERCISE_5_LEVELS = [
  { level: 1, title: 'Bơm Oxy lên não', desc: 'Tăng lưu lượng máu, giảm buồn ngủ và sương mù não ngay lập tức.' },
  { level: 2, title: 'Kích hoạt Dopamine & Serotonin', desc: 'Tạo động lực bền vững và ổn định cảm xúc thay thế dopamine rẻ.' },
  { level: 3, title: 'Sinh tế bào mới ở hồi hải mã', desc: 'Tăng BDNF hỗ trợ hình thành ký ức dài hạn.' },
  { level: 4, title: 'Nâng chất lượng khớp thần kinh (synapse)', desc: 'Kết nối giữa các nơ-ron dày và truyền tín hiệu ổn định hơn.' },
  { level: 5, title: 'Tăng tốc phản xạ nhận thức', desc: 'Cải thiện tốc độ xử lý thông tin và chuyển đổi trạng thái tỉnh táo.' },
];

export const MENTAL_EXERCISES_7 = [
  { id: 'sun', label: 'Tắm nắng sáng sớm' },
  { id: 'nature', label: 'Tiếp xúc thiên nhiên / cây xanh 15 phút' },
  { id: 'desk', label: 'Dọn sạch bàn học cuối ngày (reset môi trường cho sáng mai)' },
  { id: 'journal', label: 'Thiền hơi thở 5 phút hoặc viết 3 dòng journal xả não' },
  { id: 'gratitude', label: 'Thực hành lòng biết ơn hoặc giúp đỡ 1 người hôm nay' },
  { id: 'vision', label: 'Hình dung tầm nhìn (Visualization 2 phút sáng/tối)' },
  { id: 'play', label: 'Chủ động lên lịch nghỉ ngơi / vui chơi không tội lỗi' },
];

export const DIGITAL_MINIMALISM_4 = [
  { level: 1, title: 'Cấp 1 · Cai phản xạ mạng xã hội', desc: 'Không đăng bài tìm lượt thích, không sa đà tranh cãi / drama.' },
  { level: 2, title: 'Cấp 2 · Cắt nguồn kích thích', desc: 'Ẩn hoặc xóa app clip ngắn trên điện thoại; tắt toàn bộ thông báo không khẩn cấp.' },
  { level: 3, title: 'Cấp 3 · Batching trên PC', desc: 'Chỉ kiểm tra tin nhắn/email 2 khung giờ cố định mỗi ngày trên máy tính.' },
  { level: 4, title: 'Cấp 4 · Chặn News Feed', desc: 'Dùng tiện ích chặn News Feed / đề xuất video trên trình duyệt để chỉ mở thứ mình chủ động tìm.' },
];

export const FOCUS_LADDER_6 = [
  { level: 1, title: 'Level 1 · Single-task 30p → 2h', desc: 'Làm đúng 1 việc duy nhất, không mở tab thứ hai.' },
  { level: 2, title: 'Level 2 · Đi bộ / bơi một mình không tai nghe', desc: 'Để não chịu được sự yên tĩnh, không nhồi thêm thông tin.' },
  { level: 3, title: 'Level 3 · Tắm mát sau vận động', desc: 'Luyện khả năng chịu khó chịu có kiểm soát.' },
  { level: 4, title: 'Level 4 · Airplane Mode khi học', desc: 'Cắt hoàn toàn sóng và thông báo trong suốt block Deep Work.' },
  { level: 5, title: 'Level 5 · Thiền & Journal mỗi ngày', desc: 'Quan sát ý nghĩ xao nhãng mà không chạy theo.' },
  { level: 6, title: 'Level 6 · Monk Mode 3–10 ngày', desc: 'Giai đoạn nước rút: cắt toàn bộ lịch phụ, dồn lực vào 1 Quân Domino.' },
];

export const PARETO_10_PRINCIPLES = [
  { id: 'p1', n: 1, name: 'Thống kê định lượng', prompt: '20% đơn vị kiến thức/từ vựng nào xuất hiện nhiều nhất (>80% đề)? (VD: 1.000 từ thông dụng phủ >90%, 100–300 từ chuyên ngành)' },
  { id: 'p2', n: 2, name: 'KPI Kết quả / First Principles', prompt: 'Môn/phần nào chỉ cần tối ưu điểm bằng ít công, phần nào cần chuyên sâu dài hạn?' },
  { id: 'p3', n: 3, name: 'Tần suất đủ ngưỡng', prompt: 'Đâu là điểm bão hòa để dừng, tránh cày thừa mứa vô ích?' },
  { id: 'p4', n: 4, name: 'Thời điểm (Thiên thời)', prompt: 'Khung giờ vàng tỉnh táo nhất trong ngày của bạn là lúc nào để đặt việc khó nhất?' },
  { id: 'p5', n: 5, name: 'Lỗi sai (Nút thắt cổ chai)', prompt: '3 lỗi sai lặp lại nhiều nhất đang kéo tụt điểm của bạn là gì?' },
  { id: 'p6', n: 6, name: 'Nền tảng gốc', prompt: 'Khái niệm điểm nút nào nếu hiểu bản chất sẽ suy ra được các công thức/dạng còn lại?' },
  { id: 'p7', n: 7, name: 'Kỹ năng bất biến', prompt: 'Bạn đang đầu tư bao nhiêu % cho kỹ năng không lỗi thời (Học cách học, Tư duy phản biện, Tiếng Anh)?' },
  { id: 'p8', n: 8, name: 'Đòn bẩy nhân hiệu suất', prompt: 'Kỹ năng đòn bẩy nào (Viết/Journal, Tiếng Anh, Nói/Thuyết phục, Tâm lý học, Lập trình cơ bản) sẽ nâng tất cả môn khác?' },
  { id: 'p9', n: 9, name: 'USP cá nhân + "What If"', prompt: 'Sở trường sẵn có của bạn là gì? Nếu kết hợp nó với mục tiêu hiện tại thì sao?' },
  { id: 'p10', n: 10, name: 'Thứ tự (Sequence)', prompt: 'Chương/kỹ năng nào nên học TRƯỚC để mọi phần sau tự động dễ hơn?' },
];
