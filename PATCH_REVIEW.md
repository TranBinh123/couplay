# Patch review: lỗi server, Nhanh Mắt, và cấu hình

Giải nén đè lên thư mục gốc dự án. Gói này chỉ chứa các file đã thay đổi.

## Đã sửa (đã kiểm chứng bằng server thật + socket.io-client)

### 1. Server crash khi nhận payload xấu (nghiêm trọng)
Một lỗi ném ra trong listener của socket.io làm **chết toàn bộ process**, mọi phòng đều mất.
- `caro:move` không có payload khi đang chơi → crash. Đã sửa: đọc `payload?.row`, `payload?.col`.
- `quickEyes:tap` không có payload → crash. Đã viết lại handler (xem mục 3).
- `room:join` với `code` không phải chuỗi → crash. Đã thêm `asString()` cho mọi trường đầu vào.
- `room:create` với `playerName` là số → crash. Đã sửa như trên.

### 2. Rò rỉ phòng: socket còn nhận broadcast của phòng cũ
Tạo hoặc vào phòng mới chỉ đổi mapping trong `roomManager`, socket vẫn nằm trong phòng socket.io cũ.
Kết quả: người chơi nhận `room:state` và emoji của phòng cũ. Đã thêm `leaveOtherRooms()`.

### 3. Nhanh Mắt (chế độ Ẩn số) lộ toàn bộ đáp án (nghiêm trọng)
Server gửi `cells` đầy đủ, `seed` (PRNG là public nên seed tái tạo được bảng) và `nextTarget`.
Chỉ có phần "ẩn" là ở client nên dùng DevTools là xem được hết.
- `toPublicRoom()` (trong `socketUtils.ts`) che `cells`, `seed`, `nextTarget` khi đang chơi ở chế độ ẩn.
- Mỗi người chơi nhận ô tiếp theo của mình qua sự kiện riêng `quickEyes:reveal` (1 giây), không broadcast.
- Client tap theo **chỉ số ô** (`{ index }`), không gửi giá trị. Sai ô không lộ giá trị (`value: null`).

### 4. Nhanh Mắt: tiền phạt `+1s` chỉ là khóa tạm thời
Luật giữ nguyên: ai về đích trước thắng ngay, ván kết thúc tức thì. Phạt sai `+1s` chỉ khóa thao tác 1 giây, không ảnh hưởng kết quả. Mã cũ tính `effectiveDurationMs` nhưng không dùng; đã bỏ phần thừa đó.

### 5. Nhanh Mắt: lệch thời gian khóa 950ms (server) vs 1000ms (client)
Đã dùng một hằng số duy nhất `QUICK_EYES_PLUS_ONE_LOCK_MS = 1000`, server gửi kèm `lockDurationMs`.

### 6. Nhanh Mắt: Map `playerLockoutUntil` rò rỉ bộ nhớ
Khóa phạt nay nằm trong `progress.lockedUntil`, dọn cùng phòng. Đã bỏ Map module-level.

### 7. Rematch và start có thể thực hiện giữa trận (đặc biệt Bắn Máy Bay)
- `planeShooter:rematch` không kiểm tra gì: **đối thủ có thể reset ván đang đấu**. Nay chỉ host, và chỉ khi `status === 'finished'`.
- `planeShooter:start` đè được ván đang chạy. Nay chỉ khi `status === 'waiting'`.
- Caro và Nhanh Mắt: rematch/start cũng kiểm tra cùng điều kiện.
- Đã xóa alias sự kiện `FIRE` không ai dùng.

### 8. Cấu hình không được kiểm tra đầy đủ
- Thu nhỏ lưới Nhanh Mắt mà không gửi `targetCount` → `targetCount` vẫn lớn hơn số ô. Nay được kẹp lại.
- `selectedGame` không thuộc danh sách game được bỏ qua (`ROOM_GAMES`).
- Tọa độ máy bay là chuỗi (`"5"`) làm phép cộng hàng/cột bị nối chuỗi. `validateFleetPlacement` nay từ chối giá trị không phải số nguyên và orientation lạ.

### 9. Broadcast không đồng nhất
`PATCH_NOTES.md` cũ nói đã tập trung broadcast qua `emitRoomState()`, nhưng `registerSockets.ts` vẫn gọi `io.to(...).emit('room:state', ...)` trực tiếp. Nay mọi `room:state` đi qua `emitRoomState()`.

### 10. Thiếu sót trong patch mobile và cài đặt
- `PATCH_NOTES_MOBILE.md` nói `App.tsx` đã đổi sang `min-h-dvh` và có `.npmrc`, nhưng gói trước không có cả hai. Nay đã có.
- `npm install` lỗi ERESOLVE nếu không có `.npmrc` (`legacy-peer-deps`).
- Đã bỏ `@google/genai` (không có import nào). `bun.lock` đã cập nhật (chỉ xóa 75 dòng).
- `package.json` đổi `name` từ `react-example` sang `couplay`.

### 11. Dọn dẹp
- Bỏ `roomRef` không dùng trong `SocketContext.tsx`.
- Dọn secret bố trí máy bay khi phòng bị xóa sau hết thời gian giữ chỗ (trước đây bị rò rỉ bộ nhớ).

## Thêm mới: đồng hồ lượt Bắn Máy Bay

- Mỗi lượt có **30 giây** (`PLANE_TURN_SECONDS` trong `shared/planeShooterLogic.ts`).
- Đếm ngược hiện ngay trên banner lượt. Đồng hồ server gửi `turnDeadline` + `serverNow`, client quy đổi theo `clockOffsetMs`.
- Bắt đầu: khi cả hai sẵn sàng, lượt đầu thuộc người bắt đầu theo `caroFirstRole`.
- Đổi lượt: mỗi phát bắn (trúng hoặc trượt) đặt lại đồng hồ cho đối thủ.
- Hết giờ: lượt chuyển sang đối thủ, không có phát bắn nào được ghi. Đồng hồ chỉ chạy khi `phase === 'playing'`.
- Kết thúc ván hoặc rematch: hủy đồng hồ.

## Thêm mới: Nối Điểm (Dots and Boxes)

- Lưới chọn theo số ô vuông: 3×3, 4×4, 5×5, 6×6 (tổng cạnh = 2·N·(N+1)).
- Xác định đi trước: 2 ô số ẩn (1–10), mỗi người chọn 1 ô khác nhau. Server giữ giá trị, chỉ lật khi cả hai đã chọn. Số lớn hơn đi trước; hòa thì chọn lại.
- Luật: vẽ 1 cạnh chưa có. Cạnh làm kín ô thì người vẽ ăn ô và được vẽ tiếp. Không kín ô thì chuyển lượt. Không giới hạn thời gian. Hết cạnh thì ai nhiều ô hơn thắng, bằng nhau là hòa.
- Server kiểm tra lượt, chỉ số cạnh, cạnh đã vẽ. Client chỉ gửi `dots:drawEdge {edge}`.
- Đánh dấu (marker) chỉ lưu trên client của người đánh dấu: `...` (nghi ngờ), đỏ (nguy hiểm), xanh (an toàn). Không gửi lên server. Cạnh đã vẽ không đánh dấu được. Có nút xóa marker.
- Hiệu ứng: âm thanh riêng cho cạnh, ô ăn, combo; ô pop khi ăn; COMBO xN khi ăn từ 2 ô trở lên trong một lượt; thông báo "Bạn ăn N ô! Được vẽ tiếp" (gửi riêng cho người ăn); xem trước ô sẽ kín khi rê chuột.
- Tùy chọn "Ẩn điểm đến cuối trận": server che chủ sở hữu ô trong `room:state` đến khi kết thúc. Thông báo ăn ô gửi riêng, nên không lộ người ăn.
- Chơi lại: host bấm, bàn mới và lật số lại.

Files mới: `shared/dotsLogic.ts`, `server/sockets/dots.socket.ts`, `src/games/Dots/DotsGame.tsx`.

## Chưa sửa (ghi nhận)

- **Caro "Đổi kích thước"** đổi cấu hình phòng vĩnh viễn (không chỉ ván đó). Đây là hành vi hiện tại, chưa đổi.
- **Không có rate limit** cho sự kiện socket.
- **Ẩn số vẫn lộ vị trí** của các ô đã hoàn thành cho đối thủ (`completedIndexes` được broadcast). Rủi ro thấp, nhưng nếu cần ẩn hoàn toàn thì phải che thêm.
- **Client `setPlaneLayout`** cập nhật layout cục bộ trước khi server xác nhận. Nếu server từ chối thì UI có thể lệch.
- **README.md** còn mô tả Bắn Máy Bay là "Coming Soon" và cũ về luật phạt. **`PATCH_GUIDE.md`** tham chiếu thư mục `patch/plane-shooter/` không có trong gói.
- **`.env.example`** không có trong gói dù README hướng dẫn `cp .env.example .env`.

## Kiểm chứng

- `tsc --noEmit`: pass.
- `vite build`: pass.
- Chạy server production thật + socket.io-client, 30 kiểm thử:
  - Nhanh Mắt hiện, ẩn, khóa phạt, hoàn thành hai người, tổng điểm = 1.
  - Ẩn số: không lộ `cells`/`seed`/`nextTarget`, reveal riêng tư, tap theo chỉ số.
  - Rò rỉ phòng, rematch Bắn Máy Bay giữa trận, cấu hình không hợp lệ, kẹp `targetCount`.
  - Bắn Máy Bay: đồng hồ 30s khởi tạo đúng, không đi tiếp lượt khi còn trong 30s, lượt tự chuyển sau 30s (`ps-timer.cjs`).
  - Nối Điểm: lật số và quyền đi trước, lượt giữ khi ăn ô, sai lượt/cạnh trùng/index sai bị bỏ qua, tổng ô = N², điểm đúng, chơi lại chỉ host, ẩn điểm che chủ sở hữu đến cuối, config không hợp lệ bị từ chối.
  - Nhanh Mắt: người về đích trước kết thúc ván ngay, người thắng được cộng một điểm (`qe-visible`).
  - Crash: `caro:move`, `quickEyes:tap`, `room:join`, `room:create` đều không còn làm chết server.
  - Caro bình thường (đi cờ, ô đã đánh bị bỏ qua, rematch giữa trận bị bỏ qua), tọa độ máy bay dạng chuỗi bị từ chối.
- **Chưa kiểm chứng**: giao diện trên trình duyệt thật (đặc biệt overlay Nhanh Mắt và chế độ Ẩn số khi hiện số).

## File thay đổi

- Cấu hình và công cụ: `package.json`, `bun.lock`, `.npmrc` (mới), `PATCH_REVIEW.md` (mới)
- Dùng chung: `shared/constants.ts`, `shared/types.ts`, `shared/planeShooterLogic.ts`, `shared/dotsLogic.ts` (mới)
- Server: `server/rooms/roomManager.ts`, `server/sockets/socketUtils.ts`, `registerSockets.ts`, `caro.socket.ts`, `quickEyes.socket.ts`, `planeShooter.socket.ts`, `dots.socket.ts` (mới)
- Client: `src/App.tsx`, `src/context/SocketContext.tsx`, `src/games/registry.ts`, `src/pages/RoomHubPage.tsx`, `src/utils/soundFx.ts`, `src/index.css`, `src/i18n/translations.ts`
- Trò chơi: `src/games/QuickEyes/QuickEyesGame.tsx`, `src/games/PlaneShooter/PlaneShooterGame.tsx`, `src/games/Dots/DotsGame.tsx` (mới)
