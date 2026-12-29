/**
 * build.mjs — gộp mã nguồn trong src/ thành hai file HTML tự chứa.
 *
 *   node build.mjs      (hoặc: npm run build)
 *
 * Sinh ra:
 *   recall-vault.html        nguồn để publish lên Artifact — không có
 *                            <!doctype>/<head>/<body> vì server tự chèn.
 *   recall-vault-local.html  bản đầy đủ, double-click là chạy từ ổ đĩa.
 *
 * VÌ SAO PHẢI GỘP THAY VÌ DÙNG import
 * Trình duyệt chặn ES module trên giao thức file:// (CORS), nên
 * <script type="module"> mở bằng double-click sẽ trắng trang. Gộp thành một
 * file là cách duy nhất vừa chia được module khi viết, vừa giữ được cái
 * double-click khi dùng.
 *
 * HỆ QUẢ: các file .js trong src/ KHÔNG phải ES module. Chúng là những mảnh
 * mã được nối lại bên trong cùng một IIFE, nên dùng chung một closure —
 * không cần import/export, gọi thẳng hàm của nhau được. Đổi lại, THỨ TỰ
 * trong mảng JS_PARTS bên dưới là có ý nghĩa và không được xáo tuỳ tiện.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFile(join(ROOT, p), "utf8");

/* Thứ tự CSS = thứ tự cascade. Token trước, theme sau, rồi mới tới component. */
const CSS_PARTS = [
  "src/styles/tokens.css",
  "src/styles/theme-light.css",
  "src/styles/theme-dark.css",
  "src/styles/base.css",
  "src/styles/components.css",
  "src/styles/motion.css",
  "src/styles/sounds.css",       // bảng phiên âm
  "src/styles/pronounce.css",    // khung nói theo + chấm phát âm
  "src/styles/practice.css",     // Practice cards, tuỳ chọn thẻ, đổi chiều
  "src/styles/responsive.css",   // media query phải nằm cuối
];

/* Thứ tự HTML = thứ tự thẻ trên trang. shell mở .app và <main>,
   shell-close đóng lại, dialog nằm ngoài cùng. */
const HTML_PARTS = [
  "src/shell.html",
  "src/views/today.html",
  "src/views/review.html",
  "src/views/vault.html",
  "src/views/progress.html",
  "src/views/sounds.html",
  "src/shell-close.html",
  "src/dialogs.html",
];

/* Thứ tự JS. Khai báo hàm được hoisted nên phần lớn thứ tự là để đọc cho
   dễ, NHƯNG các lệnh chạy ngay ở cấp cao nhất thì phụ thuộc thứ tự thật:
   storage.js đặt KEY rồi mới dò được localStorage, và main.js phải chạy
   cuối cùng vì nó khởi động toàn bộ. */
const JS_PARTS = [
  "src/shared/storage/storage.js",        // state, save/load, dò storage
  "src/modules/srs/srs.js",               // thuật toán lặp ngắt quãng
  "src/modules/vocabulary/sample-deck.js",// bộ từ khởi động
  "src/shared/speech/speech.js",          // Web Speech API
  "src/shared/utils.js",                  // $, esc, shuffle, toast, icon
  "src/shared/motion/motion.js",          // count-up, ripple, stagger, pill
  "src/modules/vocabulary/word-forms.js", // sinh dạng thức từ cho cloze
  "src/shared/theme/theme.js",            // sáng/tối
  "src/shared/router.js",                 // go() + đếm trên sidebar
  "src/modules/today/today.js",
  "src/modules/vocabulary/vault-view.js",
  "src/modules/progress/progress.js",
  "src/modules/sounds/ipa.js",            // bảng IPA + tách phiên âm
  "src/modules/pronounce/score.js",       // chấm từng âm (không DOM)
  "src/modules/pronounce/engine.js",      // tải mô hình, thu âm, chạy mô hình
  "src/modules/pronounce/coach.js",       // khung "nói theo" dưới thẻ từ
  "src/modules/review/session.js",        // flashcard, quiz, dictation
  "src/modules/review/options.js",        // chiều thẻ, đọc to, phân loại — vẽ hàng tuỳ chọn
  "src/modules/review/practice.js",       // Practice cards: lật tự do, Know / Still learning
  "src/modules/vocabulary/word-form.js",  // dialog thêm/sửa từ
  "src/shared/storage/backup.js",         // export/import JSON
  "src/events.js",                        // nối sự kiện
  "src/main.js",                          // khởi động — luôn cuối cùng
];

const join_ = async (paths) => (await Promise.all(paths.map(read))).join("");

const [head, css, html, js] = await Promise.all([
  read("src/head.html"),
  join_(CSS_PARTS),
  join_(HTML_PARTS),
  join_(JS_PARTS),
]);

const body = `${html}
<script>
(function () {
  "use strict";
${js}})();
</script>
`;

/* Bản Artifact: bắt đầu thẳng bằng <title>, không có khung tài liệu. */
const artifact = `${head}<style>\n${css}</style>\n${body}`;

/* Bản local: thêm khung đầy đủ. Thiếu <meta charset> là tiếng Việt và IPA
   vỡ hết khi mở bằng file:// — trình duyệt sẽ đoán bảng mã theo locale. */
const local = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
${head}<style>
${css}</style>
</head>
<body>
${body}</body>
</html>
`;

await writeFile(join(ROOT, "recall-vault.html"), artifact, "utf8");
await writeFile(join(ROOT, "recall-vault-local.html"), local, "utf8");

/* Trang hướng dẫn dùng chung một mẹo: nguồn viết theo dạng Artifact (không có
   khung tài liệu), build bọc thêm khung để mở được bằng double-click. */
const guideSrc = await read("docs/guide.src.html");
const guide = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
${guideSrc}</body>
</html>
`.replace("<div class=\"wrap\">", "</head>\n<body>\n<div class=\"wrap\">");
await writeFile(join(ROOT, "docs/huong-dan-su-dung.html"), guide, "utf8");

const kb = (s) => (Buffer.byteLength(s, "utf8") / 1024).toFixed(1);
console.log(`recall-vault.html            ${kb(artifact)} KB  (nguồn Artifact)`);
console.log(`recall-vault-local.html      ${kb(local)} KB  (mở bằng double-click)`);
console.log(`docs/huong-dan-su-dung.html  ${kb(guide)} KB  (hướng dẫn, mở offline)`);
console.log(`CSS ${CSS_PARTS.length} file · HTML ${HTML_PARTS.length} file · JS ${JS_PARTS.length} file`);
