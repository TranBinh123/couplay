# Patch Đầy Đủ: Game Bắn Máy Bay (Biến Thể Chữ Thập 10×10)

Thư mục `patch/plane-shooter/` chứa **toàn bộ 11 file đã thêm mới và chỉnh sửa** theo đúng cấu trúc thư mục gốc của dự án để bạn chỉ cần copy đè vào repo hiện có:

## Danh sách file trong bộ Patch

### File mới hoàn toàn
- `shared/planeShooterLogic.ts` — Hình học máy bay 10 ô (`1+5+1+3`), xoay 4 hướng an toàn, kiểm tra hợp lệ không trùng ô, random 3 máy bay và chấm điểm bắn (`miss` / `hit` / `head`).

### File đã cập nhật / thay thế
- `shared/types.ts` — Bổ sung `PlaneOrientation`, `PlanePlacement`, `PlaneShotRecord`, `PlaneShooterState`.
- `server/sockets/planeShooter.socket.ts` — Xử lý Socket.IO server-authoritative, giữ bí mật vị trí máy bay chống cheat, bắn tọa độ và mở khóa khi kết thúc.
- `server/sockets/registerSockets.ts` — Gửi lại `planeShooter:myLayout` khi reconnect và dọn secret layout khi rời phòng / về hub.
- `src/context/SocketContext.tsx` — Quản lý state `myPlaneLayout` và các action `randomizePlaneLayout`, `setPlaneLayout`, `setPlaneReady`, `firePlaneShot`, `rematchPlaneShooter`.
- `src/utils/soundFx.ts` — Thêm hiệu ứng âm thanh Web Audio (`playPlaneSplash`, `playPlaneHit`, `playPlaneExplode`).
- `src/i18n/translations.ts` — Từ điển song ngữ `VI | EN` cho toàn bộ UI Bắn Máy Bay.
- `src/games/registry.ts` — Bật `planeShooter.available = true`.
- `src/games/PlaneShooter/PlaneShooterGame.tsx` — Giao diện đầy đủ 2 lưới 10×10 (`A→J`, `1→10`), bố trí xoay/ngẫu nhiên/sẵn sàng, marker suy luận riêng tư, lịch sử bắn và hiển thị 3 máy bay cuối trận.
- `src/pages/RoomHubPage.tsx` — Yêu cầu đủ 2 người để bắt đầu trận Bắn Máy Bay.
- `src/App.tsx` — Truyền `room` và `planeShooter` vào `<PlaneShooterGame />`.

## Cách áp dụng nhanh
Copy toàn bộ nội dung bên trong `patch/plane-shooter/` dán đè vào thư mục gốc của dự án (hoặc giải nén `patch/plane-shooter-patch.tar.gz`).
