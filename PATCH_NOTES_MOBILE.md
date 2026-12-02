# Patch: responsive điện thoại

Giải nén đè lên thư mục gốc dự án.

- `index.html`: `viewport-fit=cover`, `theme-color`.
- `src/index.css`: `touch-action: manipulation` (bấm liên tục không bị zoom/trễ), chặn cuộn ngang, chống tự phóng chữ.
- `src/App.tsx`: `min-h-screen` → `min-h-dvh` (đúng chiều cao khi thanh địa chỉ co giãn).
- `src/components/Navbar.tsx`: gọn hơn ở 320px, nút ≥40px, nút rời phòng chỉ còn icon trên mobile, safe-area.
- `src/components/FloatingReactions.tsx`: mobile = 1 nút nổi, chạm mới bung thanh emoji (tự thu sau 4s); ≥sm giữ nguyên thanh cũ.
- `src/pages/LobbyPage.tsx`: input 16px (iOS không tự zoom), nút cao hơn, thẻ game xếp ngang gọn.
- `src/pages/RoomHubPage.tsx`: `grid-cols-1` (tên dài không làm nở trang), cúp nhỏ lại trên màn hẹp, chip ≥40px, nút "Bắt đầu" full-width, nút Luật không đè tiêu đề.
- `src/games/Caro/CaroGame.tsx`: thanh trên 1 hàng, HUD 2 cột (timer hàng trên), tên không bị cắt thành "A…", ô/viền bàn nhỏ gọn, ẩn gợi ý "Di chuột" trên thiết bị cảm ứng, overlay kết thúc cuộn được + nút full-width.
- `src/games/Caro/CaroRuleModal.tsx`: popup cuộn được, nút "Đã hiểu" luôn hiện (trước đây bị cắt trên màn thấp).
- `src/games/QuickEyes/QuickEyesGame.tsx`: thanh trên gọn, tên truncate, "Cần tìm" đặt trên lưới ở mobile, overlay kết thúc như Caro.
- `.npmrc` (mới): `legacy-peer-deps=true` để `npm install` hết lỗi ERESOLVE (vite 8 vs esbuild 0.25).
