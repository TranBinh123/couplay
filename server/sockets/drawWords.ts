/** Server-only, so the client bundle never contains the answers. */
export const DRAW_WORDS: string[] = [
  // Con vật
  'con mèo', 'con chó', 'con voi', 'con cá', 'con rùa', 'con thỏ', 'con gà', 'con vịt', 'con rắn', 'con bướm',
  'con ong', 'con nhện', 'con ốc sên', 'con cua', 'con bạch tuộc', 'hươu cao cổ', 'chim cánh cụt', 'cá mập', 'con khỉ', 'con heo',
  // Đồ ăn, thức uống
  'bánh mì', 'tô phở', 'trà sữa', 'cây kem', 'pizza', 'bánh kem', 'quả táo', 'quả chuối', 'dưa hấu', 'quả dứa',
  'chùm nho', 'củ cà rốt', 'quả trứng', 'cà phê', 'bánh chưng', 'kẹo mút', 'trái dừa', 'quả ớt', 'bắp ngô', 'hamburger',
  // Đồ vật
  'cái ô', 'cái ghế', 'cái kéo', 'đồng hồ', 'điện thoại', 'máy ảnh', 'bóng đèn', 'chìa khóa', 'cái giường', 'cái quạt',
  'bàn chải đánh răng', 'cái nồi', 'quyển sách', 'cây bút chì', 'kính mắt', 'cái mũ', 'đôi giày', 'cái váy', 'ba lô', 'hộp quà',
  'nón lá', 'đèn lồng', 'cây đàn guitar', 'quả bóng', 'con diều', 'cây nến', 'cái thang', 'cái gương', 'tủ lạnh', 'tivi',
  // Phương tiện, nơi chốn
  'xe đạp', 'xe máy', 'ô tô', 'máy bay', 'tàu hỏa', 'con thuyền', 'tên lửa', 'xe buýt', 'ngôi nhà', 'cây cầu',
  'cái lều', 'lâu đài', 'kim tự tháp', 'trường học', 'bệnh viện',
  // Thiên nhiên
  'mặt trời', 'mặt trăng', 'ngôi sao', 'cầu vồng', 'đám mây', 'ngọn núi', 'núi lửa', 'cây dừa', 'bông hoa', 'cây thông',
  'trời mưa', 'người tuyết', 'bãi biển', 'sấm sét', 'hòn đảo',
  // Người và chuyện hai đứa
  'trái tim', 'nụ hôn', 'cầu hôn', 'nhẫn cưới', 'cô dâu', 'nắm tay', 'thư tình', 'em bé', 'ông già noel', 'siêu nhân',
  'ngủ gật', 'nấu ăn', 'câu cá', 'đá bóng', 'chụp ảnh', 'ma', 'người ngoài hành tinh', 'công chúa', 'cướp biển', 'ảo thuật gia',
];

/** "Con  Mèo!" and "con meo" compare equal: accents, case, spacing and punctuation are ignored. */
export function normalizeGuess(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');
}
