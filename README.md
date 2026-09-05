# Recall Vault

Ứng dụng học và ôn từ vựng tiếng Anh bằng **lặp lại ngắt quãng** (spaced repetition),
dành cho người Việt trình độ sơ – trung cấp. Giao diện tiếng Anh.

Không cần server, không cần database. Dữ liệu nằm trong `localStorage` của trình duyệt.

## Chạy

Có **hai cách chạy**, dùng chung một mã nguồn. App tự nhận biết mình đang ở đâu
và chọn nơi lưu tương ứng — không có nút gạt nào để bấm nhầm.

### Cách 1 — Docker + Postgres (khuyên dùng)

```bash
npm run build          # gộp src/ thành file HTML
docker compose up -d   # bật Postgres + server
```

Mở **http://localhost:3100**. Góc dưới thanh bên hiện `Postgres` màu xanh.

Dữ liệu nằm trong Postgres, ngoài trình duyệt — đổi Chrome sang Opera vẫn thấy,
xoá cache không mất, và quản lý được bằng SQL.

### Cách 2 — không cần Docker

```bash
npm run build
```

Mở **`recall-vault-local.html`** bằng double-click. Badge hiện `Browser` màu vàng:
dữ liệu nằm trong `localStorage` của đúng trình duyệt đó.

> Hai cách dùng **hai kho tách biệt**. Chuyển qua lại bằng Backup → Copy JSON.

Sửa bất cứ file nào trong `src/` thì phải build lại — trình duyệt đọc file đã gộp,
không đọc `src/`. Không phải dựng lại image: thư mục dự án được gắn vào container
ở chế độ chỉ đọc, `npm run build` xong tải lại trang là thấy.

## Làm việc với cơ sở dữ liệu

```bash
# mở psql
docker compose exec db psql -U recall -d recall_vault

# xem nhanh tình hình kho từ
docker compose exec db psql -U recall -d recall_vault -c 'SELECT * FROM vault_summary'

# những từ đến hạn hôm nay
docker compose exec db psql -U recall -d recall_vault \
  -c "SELECT word, vi, level, due FROM words WHERE due <= to_char(now(),'YYYY-MM-DD') ORDER BY due"

# nạp một bộ từ từ file JSON
curl -X PUT http://localhost:3100/api/state \
  -H "Content-Type: application/json" --data-binary @technology-vocab.json
```

| Endpoint | Việc |
|---|---|
| `GET /api/health` | Kiểm tra server và DC còn sống |
| `GET /api/state` | Lấy toàn bộ kho từ + lịch sử học |
| `PUT /api/state` | Ghi đè toàn bộ, trong một giao dịch |
| `GET /api/words` | Danh sách từ, sắp theo bảng chữ cái |
| `POST /api/words` | Thêm hoặc sửa một từ (hoặc một mảng từ) |
| `GET`/`DELETE /api/words/:id` | Xem hoặc xoá một từ |

Cổng lệch mặc định để không đụng dự án khác trên máy: **Postgres 5434**
(5432 là `aichatbot_postgres`, 5433 là `tamnest-postgres`), **app 3100**.

Lệnh khác: `docker compose logs -f app` · `docker compose down` ·
`docker compose down -v` (xoá luôn dữ liệu, dùng khi cần đổi lược đồ trong
`db/init.sql` — file đó chỉ chạy một lần lúc volume còn trống).

## Hai file sinh ra

| File | Dùng để |
|---|---|
| `recall-vault-local.html` | Mở trên máy. Có `<!doctype>`, `<meta charset>`, viewport đầy đủ. |
| `recall-vault.html` | Nguồn để publish lên Artifact. Không có khung tài liệu vì server tự chèn. |

> ⚠️ Đừng mở `recall-vault.html` bằng double-click — thiếu `<meta charset>` nên
> tiếng Việt và ký hiệu IPA sẽ vỡ thành ký tự rác.

## Cấu trúc

```
src/
├── head.html               # <title> + link Google Fonts
├── shell.html              # sidebar, header, banner cảnh báo storage
├── shell-close.html        # đóng <main> và .app
├── dialogs.html            # form thêm/sửa từ, backup, hộp xác nhận
├── views/
│   ├── today.html          # trang chủ: số từ đến hạn, streak, chủ đề
│   ├── review.html         # dựng phiên ôn + màn hình ôn + tổng kết
│   ├── vault.html          # kho từ vựng
│   └── progress.html       # thống kê, biểu đồ, dự báo 30 ngày
├── styles/
│   ├── tokens.css          # nguyên thủy: bo góc, font, easing
│   ├── theme-light.css     # bảng màu gốc
│   ├── theme-dark.css      # định nghĩa lại đúng các token trên
│   ├── base.css            # reset, khung, sidebar, form
│   ├── components.css      # nút, thẻ, bảng, quiz, dialog, biểu đồ
│   ├── motion.css          # toàn bộ hiệu ứng chuyển động
│   └── responsive.css      # media query — luôn nằm cuối
├── modules/
│   ├── srs/                # thuật toán lặp ngắt quãng
│   ├── vocabulary/         # kho từ, form thêm/sửa, dạng thức từ, bộ từ mẫu
│   ├── review/             # phiên ôn: flashcard, quiz, dictation
│   ├── progress/           # thống kê và biểu đồ
│   └── today/              # trang chủ
├── shared/
│   ├── storage/            # localStorage + export/import JSON
│   ├── speech/             # Web Speech API
│   ├── motion/             # count-up, ripple, stagger, pill điều hướng
│   ├── theme/              # chuyển sáng/tối
│   ├── router.js           # go() giữa các trang
│   └── utils.js            # $, esc, shuffle, toast, icon
├── events.js               # nối toàn bộ sự kiện
└── main.js                 # khởi động — chạy cuối cùng
```

## Điều quan trọng nhất khi sửa code

Các file `.js` trong `src/` **không phải ES module**. Chúng là những mảnh mã được
`build.mjs` nối lại bên trong **cùng một IIFE**, nên dùng chung một closure:
gọi thẳng hàm của file khác được, không cần `import`/`export`.

Lý do: trình duyệt chặn ES module trên `file://`, `<script type="module">` mở bằng
double-click sẽ trắng trang. Gộp là cách duy nhất vừa chia được module khi viết,
vừa giữ được cái double-click khi dùng.

**Hệ quả:** thứ tự trong `JS_PARTS` ở `build.mjs` là có ý nghĩa. `storage.js` phải
đứng đầu (đặt `KEY` rồi mới dò được localStorage) và `main.js` phải đứng cuối.

## Phương pháp học

| Nguyên tắc | Cài đặt ở đâu |
|---|---|
| Spaced repetition | `modules/srs/` — hộp Leitner 1–5 kèm ease factor kiểu SM-2 |
| Active recall | Mặt trước thẻ không có đường nào lộ nghĩa, bắt buộc bấm "Show answer" |
| Chunking | Chip chủ đề ở trang chủ, mở phiên ôn chỉ trong một chủ đề |
| Học theo ngữ cảnh | Câu ví dụ xuất hiện ở mặt sau thẻ, trong phản hồi quiz, và là đề bài của câu điền từ |
| Phản hồi tức thì | Chấm ngay khi chọn, kèm huy hiệu lên hộp bay lên |

Khoảng cách ôn theo hộp: 1 · 3 · 7 · 16 · 35 ngày. Trả lời sai đưa từ về thẳng hộp 1.
Qua hộp 5 thì khoảng cách tự nhân với ease factor.

## Sao lưu

Dữ liệu chỉ nằm trong một trình duyệt trên một máy, không tự đồng bộ đi đâu.
Vào **Backup → Copy JSON** để lấy bản sao lưu mang đi được.
