# Recall Vault

Ứng dụng học và ôn từ vựng tiếng Anh bằng **lặp lại ngắt quãng** (spaced repetition),
dành cho người Việt trình độ sơ – trung cấp. Giao diện tiếng Anh.

Chạy bằng Docker với PostgreSQL, hoặc mở thẳng một file HTML khi không muốn bật Docker.

## Yêu cầu

Chỉ cần **Docker Desktop**. Không cần cài Node — container tự build giao diện.

## Chạy

```bash
git clone <url-repo>
cd HocTiengAnh
docker compose up -d
```

Mở **http://localhost:3100**. Lần đầu mất khoảng một phút để tải image Postgres.

Kho từ khởi động sẵn 21 cụm từ công sở **Starting Your First Job** (mức B1–C1, IPA
giọng Mỹ): B1 mở hôm nay, B2 ngày mai, C1 ngày kia. Muốn nạp lại bất cứ lúc nào:
**Backup → Load the First Job deck**. Sửa bộ từ trong `scripts/make-deck.mjs`
rồi chạy `npm run deck && npm run build`.

Hướng dẫn sử dụng đầy đủ: **http://localhost:3100/huong-dan**

| Lệnh | Việc |
|---|---|
| `docker compose up -d` | Bật |
| `docker compose down` | Tắt, giữ nguyên dữ liệu |
| `docker compose logs -f app` | Xem log |
| `docker compose down -v` | Tắt và **xoá sạch dữ liệu** |

> Cổng lệch mặc định để không đụng dự án khác: **Postgres 5438**, **app 3100**,
> **điện thoại 3101**. Đổi trong `docker-compose.yml` nếu máy bạn đã dùng cổng đó.
>
> Postgres và cổng 3100 chỉ mở cho **chính máy này** (`127.0.0.1`) — người ngồi
> chung Wi-Fi không đọc, không xoá được kho từ. Cổng 3101 mở cho mạng LAN nhưng
> bắt nhập mã truy cập.

## Dùng trên điện thoại

1. Điện thoại và máy tính cùng một Wi-Fi.
2. Trên máy tính, mở app → **Backup** → mục **Use on your phone**: có mã truy cập
   dạng `XXXX-XXXX-XXXX` (cũng in trong `docker compose logs app`).
3. Trên điện thoại, mở `http://<IP máy tính>:3101` (xem IP bằng `ipconfig`),
   nhập mã một lần. Trình duyệt nhớ mã một năm.

Lộ mã thì bấm **New code** — mọi điện thoại đã đăng nhập phải nhập lại. Không
cần dùng điện thoại thì xoá dòng `"3101:3101"` trong `docker-compose.yml`.

Học trên nhiều máy cùng lúc không đè dữ liệu của nhau: mỗi máy chỉ gửi lên
những gì **nó** đã đổi (từ vừa chấm, vừa thêm, vừa xoá), số lượt ôn trong ngày
được cộng dồn, và máy nào quay lại tab cũng tự tải thay đổi của máy khác về.
Mất mạng giữa buổi thì bài ôn được giữ trong trình duyệt, có mạng lại là tự gửi.

## Sửa code

Container chạy `build.mjs` mỗi lần khởi động, nên sửa xong chỉ cần:

```bash
docker compose restart app
```

Nếu máy bạn có **Node 18+** thì nhanh hơn — build ngay tại chỗ rồi F5, không
cần khởi động lại container:

```bash
npm run build
```

Dù cách nào cũng nhớ: trình duyệt đọc file HTML đã gộp, **không đọc `src/`**.

## Chạy không cần Docker

Có Node thì `npm run build` rồi mở thẳng `recall-vault-local.html` bằng
double-click. App tự nhận ra không có server và chuyển sang lưu trong
`localStorage` của trình duyệt.

> Hai cách dùng **hai kho dữ liệu tách biệt**. Chuyển qua lại bằng
> Backup → Download .json rồi Import ở bên kia.

## File sinh ra, không nằm trong Git

`recall-vault.html` · `recall-vault-local.html` · `docs/huong-dan-su-dung.html`
· `technology-vocab.json`

Chúng được sinh từ `src/`, `docs/guide.src.html` và `scripts/`. Commit vào chỉ
tổ làm mỗi lần build thành một diff 160KB.

## Làm việc với cơ sở dữ liệu

```bash
# mở psql
docker compose exec db psql -U recall -d recall_vault

# xem nhanh tình hình kho từ
docker compose exec db psql -U recall -d recall_vault -c 'SELECT * FROM vault_summary'

# những từ đến hạn hôm nay
docker compose exec db psql -U recall -d recall_vault \
  -c "SELECT word, vi, level, due FROM words WHERE due <= to_char(now(),'YYYY-MM-DD') ORDER BY due"

# thay CẢ KHO bằng một file JSON (force=1: cố ý ghi đè, server vẫn chụp ảnh trước)
curl -X PUT "http://localhost:3100/api/state?force=1" \
  -H "Content-Type: application/json" --data-binary @technology-vocab.json
```

| Endpoint | Việc |
|---|---|
| `GET /api/health` | Kiểm tra server và database còn sống |
| `GET /api/state` | Lấy toàn bộ kho từ + lịch sử học + số phiên bản `rev`. `?since=<rev>` → chỉ trả `{ same: true }` nếu chưa ai ghi gì |
| `POST /api/sync` | Cách app ghi: chỉ gửi phần thay đổi (từ đã sửa, id đã xoá, phần chênh của nhật ký). `client` + `seq` chống gửi trùng |
| `PUT /api/state` | Ghi đè toàn bộ. Phải kèm `"base": <rev hiện tại>` hoặc `?force=1`, không thì 409 |
| `GET /api/snapshots` | Ảnh chụp tự động (trước khi xoá, trước khi thay cả kho, mỗi ngày một bản; giữ 20) |
| `POST /api/snapshots/:id/restore` | Khôi phục — cũng làm được trong app: Backup → Server snapshots |
| `GET`/`POST /api/access` | Xem / đổi mã truy cập cho điện thoại (chỉ ở cổng 3100) |
| `GET /api/words` | Danh sách từ, sắp theo bảng chữ cái |
| `POST /api/words` | Thêm hoặc sửa một từ (hoặc một mảng từ) |
| `GET`/`DELETE /api/words/:id` | Xem hoặc xoá một từ |

Mọi lệnh ghi gửi từ trình duyệt phải cùng nguồn với trang (header `Origin`), nên
một trang web lạ đang mở không gọi được vào `localhost:3100` để xoá kho. `curl`
không gửi `Origin` nên vẫn dùng bình thường.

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
│   ├── storage/            # đồng bộ với server, bản sao offline, export/import JSON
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

Chạy bằng Docker thì dữ liệu nằm trong volume `recall-db-data` của Postgres,
sống qua mọi lần `docker compose down`. Chỉ mất khi chạy `down -v` — và kể cả
lúc đó, trình duyệt nào còn bản sao sẽ tự đưa kho lên lại lần mở sau.

Server tự chụp ảnh toàn bộ kho trước mỗi lần xoá từ, trước khi thay cả kho, và
mỗi ngày một bản (giữ 20 bản). Khôi phục trong app: **Backup → Server snapshots**.

Chạy bằng file thì dữ liệu nằm trong `localStorage` của đúng một trình duyệt
trên đúng một máy.

Cách nào cũng nên thỉnh thoảng vào **Backup → Download .json** cất một bản — đó
là thứ duy nhất mang đi được giữa hai chế độ.

## Giấy phép

[MIT](LICENSE) — dùng, sửa, chia sẻ thoải mái.
