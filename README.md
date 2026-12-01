# Couplay — Web App Minigame Thời Gian Thực Cho Cặp Đôi

Ứng dụng web chơi minigame trực tuyến dành cho cặp đôi trên 2 thiết bị riêng biệt, đồng bộ tức thì qua **Socket.IO**, giao diện responsive (mobile & desktop), hỗ trợ **song ngữ Việt – Anh (`VI | EN`)** và hệ thống phản ứng emoji bay nổi giữa 2 người.

---

## 1. Cấu Trúc Thư Mục & Giải Thích

```text
.
├── public/assets/custom/             # Thư mục ảnh tùy chỉnh (thả background.png/jpg & trophy.png/cup.png vào đây)
├── server.ts                         # Điểm khởi chạy Express + HTTP + Socket.IO (Port 3000)
│                                     # Dev: gắn Vite middleware; Prod: phục vụ thư mục dist/
├── shared/                           # Mã TypeScript dùng chung cho cả Client và Server
│   ├── types.ts                      # Định nghĩa kiểu dữ liệu Room, Player, CaroState, QuickEyesState...
│   ├── constants.ts                  # Hằng số kích thước bàn cờ, thời gian, emojis, màu chủ đạo
│   ├── caroLogic.ts                  # Thuật toán kiểm tra thắng Caro Chặn 2 Đầu (4 trục × 2 chiều)
│   └── quickEyesLogic.ts             # Bộ sinh ngẫu nhiên Mulberry32 cùng seed & xáo trộn bảng số
├── server/                           # Backend Socket.IO & quản lý phòng
│   ├── rooms/
│   │   └── roomManager.ts            # Tạo/vào phòng theo mã 6 ký tự, giới hạn 2 người, giữ chỗ 30s khi rớt mạng
│   └── sockets/
│       ├── registerSockets.ts        # Cổng Socket.IO trung tâm (room, emoji reactions, reconnect)
│       ├── caro.socket.ts            # Xử lý sự kiện & đồng hồ đếm ngược lượt của Cờ Caro
│       ├── quickEyes.socket.ts       # Xử lý đồng bộ seed, đếm ngược 3-2-1-GO, tap & phạt Nhanh Mắt
│       └── planeShooter.socket.ts    # Stub module sẵn sàng cho game Bắn Máy Bay
└── src/                              # Frontend React + Vite + TailwindCSS
    ├── main.tsx & App.tsx            # Điều hướng Lobby → RoomHub → Game Arena
    ├── index.css                     # TailwindCSS v4 theme (#DFE5EB, #111217, #EF223C) & keyframes
    ├── i18n/translations.ts          # Từ điển song ngữ Việt – Anh
    ├── context/
    │   ├── LanguageContext.tsx       # Quản lý ngôn ngữ VI | EN
    │   └── SocketContext.tsx         # Kết nối Socket.IO, lưu playerId reconnect, đồng bộ đồng hồ server
    ├── utils/soundFx.ts              # Âm thanh tổng hợp Web Audio API (đặt quân, lên nốt, fanfare)
    ├── components/
    │   ├── Navbar.tsx                # Thanh trên cùng (Logo, trạng thái kết nối, đổi ngôn ngữ, âm thanh)
    │   ├── ConnectionBanner.tsx      # Cảnh báo rớt mạng / đối thủ đang kết nối lại 30s
    │   └── FloatingReactions.tsx     # Thanh gửi và hiệu ứng emoji bay nổi giữa 2 máy
    ├── pages/
    │   ├── LobbyPage.tsx             # Nhập biệt danh, tạo phòng, nhập mã hoặc nhận tự động ?room=CODE
    │   └── RoomHubPage.tsx           # Phòng chờ 2 người, sao chép mã/link, chọn game & chỉnh luật trực tiếp
    └── games/
        ├── registry.ts               # Registry tập trung danh sách game
        ├── Caro/
        │   ├── CaroGame.tsx          # Giao diện & tương tác Cờ Caro (hover 2 đầu mút, đường thắng, đổi size)
        │   └── CaroRuleModal.tsx     # Popup minh họa luật Chặn 2 Đầu bằng hình ảnh
        ├── QuickEyes/
        │   └── QuickEyesGame.tsx     # Lưới số cùng seed, tiến độ 2 người, ẩn số 1s, cảnh báo sắp về đích
        └── PlaneShooter/
            └── PlaneShooterGame.tsx  # Màn hình Coming Soon & nút quay lại phòng chờ
```

---

## 2. Tính Năng & Luật Chơi Đã Cài Đặt

### Phòng Chơi & Tương Tác Cặp Đôi
- **Tạo & Mời nhanh**: Sinh mã phòng 6 ký tự in hoa + link mời dạng `?room=XXXXXX` (tự điền khi mở link).
- **Xử lý mất kết nối / Reconnect**: `playerId` lưu trong `sessionStorage`. Khi rớt mạng hoặc tải lại trang, server giữ chỗ **30 giây** và khôi phục nguyên trạng thái trận đấu khi kết nối lại.
- **Emoji Reactions**: Gửi nhanh `❤️ 😂 🔥 🥺 👏 😜` bay nổi đồng bộ trên màn hình cả hai người.

### Game 1: Cờ Caro (Biến Thể Chặn 2 Đầu / Gomoku)
- **Kích thước**: `3×3` (thắng 3), `5×5` (thắng 4), `10×10` (thắng 5), `15×15` (thắng 5).
- **Luật chặn 2 đầu**: Trên các bàn `5×5`, `10×10`, `15×15`, chuỗi `N` quân liên tiếp chỉ thắng khi **ít nhất 1 trong 2 đầu còn trống** (mép bàn cờ hoặc quân đối thủ tính là bị chặn). Nếu chuỗi dài hơn `N` có ít nhất 1 cửa sổ `N` quân không bị chặn 2 đầu thì tính thắng.
- **Tiện ích UX**:
  - Popup minh họa luật bằng hình ảnh khi vào game lần đầu + nút `(?)` xem lại bất cứ lúc nào.
  - Hover ô trống hiển thị mờ 2 ô đầu mút để nhận biết đầu thoáng / đầu bị chặn.
  - Thông báo giải thích ngay khi tạo đủ `N` quân nhưng bị chặn 2 đầu.
  - Đếm ngược mỗi lượt (mặc định `30s`, tùy chỉnh `15s/20s/30s/45s`), hết giờ chuyển lượt; **tự động đổi người đi trước (`X`/`O`) sau mỗi ván**.

### Game 2: Nhanh Mắt — Chọn Số Theo Thứ Tự
- **Công bằng tuyệt đối**: Server phát chung một `seed` ngẫu nhiên để hai máy hiển thị cùng một bố cục bảng số và đếm ngược `3 - 2 - 1 - GO` theo đồng hồ server.
- **Cài đặt linh hoạt**: Kích thước (`3×3` đến `6×6`), số lượng số (`≤` tổng ô), thời gian (`30s / 60s / 90s / Không giới hạn`), chế độ phạt (`Không` / `+1s khóa 1s` / `Rung`), thứ tự (`Tăng dần` / `Giảm dần`), và **Chế độ Ẩn số** (chỉ hé lộ số mục tiêu tiếp theo trong 1 giây rồi ẩn).
- **Kịch tính**: Âm thanh tăng dần cao độ (*lên nốt*) khi bấm đúng, chỉ dẫn `"Cần tìm: X"` ngay dưới lưới, và cảnh báo `"Đối thủ sắp về đích!"` khi đối phương chỉ còn 2–3 số.

---

## 3. Hướng Dẫn Chạy Local

Yêu cầu: **Node.js >= 20** (khuyến nghị Node 22).

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo file biến môi trường (tùy chọn khi chạy local cùng cổng)
cp .env.example .env

# 3. Chạy chế độ phát triển (Express + Socket.IO + Vite trên port 3000)
npm run dev

# 4. Kiểm tra kiểu TypeScript & build production
npm run lint
npm run build
npm start
```

Mở trình duyệt tại `http://localhost:3000`. Bạn có thể mở 2 tab ẩn danh (hoặc 1 tab máy tính + 1 điện thoại trong cùng mạng LAN) để test real-time giữa 2 người chơi.

---

## 4. Hướng Dẫn Deploy (Vercel + Render / Railway)

Vì Vercel Serverless không giữ kết nối WebSocket dài hạn cho Socket.IO, mô hình chuẩn khi đưa lên production là **tách Backend Socket.IO lên Render/Railway** và **Frontend lên Vercel**.

### Bước A: Deploy Backend (Render hoặc Railway)
1. Đưa mã nguồn lên GitHub.
2. Trên **Render** (New → Web Service) hoặc **Railway** (New Project → Deploy from GitHub):
   - **Build Command**: `npm install && npm run build` (hoặc chỉ `npm install` nếu chỉ chạy backend).
   - **Start Command**: `npm start` (chạy `NODE_ENV=production tsx server.ts`).
   - **Environment Variables**:
     - `NODE_ENV=production`
     - `CORS_ORIGIN=https://<ten-app-cua-ban>.vercel.app` (có thể nhập nhiều domain cách nhau bằng dấu phẩy).
3. Lấy URL public của backend sau khi deploy xong, ví dụ: `https://duoplay-api.onrender.com`.

### Bước B: Deploy Frontend (Vercel)
1. Import cùng repository vào **Vercel**.
2. Cấu hình Build:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Thêm **Environment Variable** trên Vercel:
   - `VITE_SOCKET_URL=https://duoplay-api.onrender.com`
4. Deploy. Frontend trên Vercel sẽ kết nối Socket.IO trực tiếp tới backend Render/Railway thông qua `VITE_SOCKET_URL`.

*(Ghi chú: Bạn cũng có thể deploy cả Frontend + Backend chung 1 service duy nhất trên Render hoặc Railway mà không cần Vercel, chỉ cần chạy `npm run build` và `npm start`, để trống `VITE_SOCKET_URL`.)*

---

## 5. Hướng Dẫn Mở Rộng Khi Thêm Game "Bắn Máy Bay" Sau Này

Kiến trúc hiện tại đã cô lập sẵn từng game theo dạng module độc lập:

1. **Shared Types (`shared/types.ts`)**:
   - Mở rộng `PlaneShooterState` với tọa độ 2 máy bay, danh sách đạn, kẻ địch, điểm số và máu.
2. **Backend Socket Module (`server/sockets/planeShooter.socket.ts`)**:
   - Đã được đăng ký sẵn trong `registerSockets.ts`.
   - Thêm game loop (`setInterval` 30–60fps lưu qua `roomManager.registerGameTimer` hoặc map riêng để tự dọn dẹp khi rời phòng) và các sự kiện như `planeShooter:move`, `planeShooter:shoot`, phát `planeShooter:tick` về phòng.
3. **Frontend Component (`src/games/PlaneShooter/PlaneShooterGame.tsx`)**:
   - Thay thế màn hình Coming Soon bằng `<canvas>` (hoặc `react-konva`) nhận state từ `useSocket()`, hỗ trợ điều khiển bàn phím trên desktop và kéo ngón tay trên mobile.
4. **Game Registry (`src/games/registry.ts`)**:
   - Đổi `planeShooter.available` từ `false` thành `true` và cập nhật mô tả trong `src/i18n/translations.ts`.
