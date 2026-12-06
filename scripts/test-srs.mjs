/**
 * test-srs.mjs — kiểm thử thuật toán lặp ngắt quãng.
 *
 *   node scripts/test-srs.mjs
 *
 * Các file trong src/ là mảnh mã chạy trong cùng một IIFE chứ không phải ES
 * module, nên không import trực tiếp được. Bộ test dựng lại đúng cái closure
 * đó: nạp src/modules/srs/srs.js vào một hàm cùng với vài stub tối thiểu,
 * rồi lôi các hàm cần kiểm ra ngoài.
 *
 * Đây là phần dễ sai nhất trong cả ứng dụng và sai thì không ai thấy ngay —
 * lịch ôn hỏng chỉ lộ ra sau vài tuần, lúc người học đã quên sạch.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = await readFile(join(ROOT, "src/modules/srs/srs.js"), "utf8");

/* ---- stub: đúng những gì srs.js cần từ các file khác ---- */
const pad = (n) => (n < 10 ? "0" + n : "" + n);
const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOffsetKey = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return todayKey(d);
};
const state = { words: [], log: {}, best: 0 };
const save = () => {};

const load = new Function(
  "state", "todayKey", "dayOffsetKey", "save", "out",
  src + `
  out.schedulePreview = schedulePreview;
  out.applyGrade = applyGrade;
  out.applyLearningStep = applyLearningStep;
  out.isLeech = isLeech;
  out.isDue = isDue;
  out.streak = streak;
  out.BOX = BOX;
  out.LEARN_STEPS = LEARN_STEPS;
  out.LEECH_LAPSES = LEECH_LAPSES;`
);
const srs = {};
load(state, todayKey, dayOffsetKey, save, srs);

/* ---- khung test tí hon ---- */
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}\n       nhận: ${JSON.stringify(got)}\n       cần : ${JSON.stringify(want)}`); }
}
function newWord(over = {}) {
  return Object.assign({
    id: "t1", word: "test", level: 1, ease: 2.5, interval: 0,
    due: todayKey(), reps: 0, lapses: 0, fav: false, hard: false,
    addedAt: todayKey(), lastReview: null,
  }, over);
}
const daysFromToday = (key) =>
  Math.round((new Date(key + "T00:00:00") - new Date(todayKey() + "T00:00:00")) / 86400000);

console.log("\nKHOẢNG CÁCH GIỮA CÁC HỘP");
check("hộp cơ sở 1·3·7·16·35 ngày", srs.BOX, [0, 1, 3, 7, 16, 35]);
check("Good ở hộp 1 → lên hộp 2", srs.schedulePreview(newWord({ level: 1 }), "good").level, 2);
check("Good ở hộp 5 → vẫn hộp 5", srs.schedulePreview(newWord({ level: 5 }), "good").level, 5);
check("Again → rơi thẳng về hộp 1", srs.schedulePreview(newWord({ level: 4 }), "again").level, 1);
check("Again → không giãn cách", srs.schedulePreview(newWord({ level: 4 }), "again").interval, 0);
check("Hard → giữ nguyên hộp", srs.schedulePreview(newWord({ level: 3 }), "hard").level, 3);

console.log("\nHỆ SỐ EASE");
check("Again trừ 0.2", +srs.schedulePreview(newWord({ ease: 2.5 }), "again").ease.toFixed(2), 2.3);
check("Hard trừ 0.15", +srs.schedulePreview(newWord({ ease: 2.5 }), "hard").ease.toFixed(2), 2.35);
check("Easy cộng 0.15", +srs.schedulePreview(newWord({ ease: 2.5 }), "easy").ease.toFixed(2), 2.65);
check("không tụt dưới sàn 1.3", srs.schedulePreview(newWord({ ease: 1.3 }), "again").ease, 1.3);
check("không vượt trần 3.0", srs.schedulePreview(newWord({ ease: 3.0 }), "easy").ease, 3.0);
check("Easy giãn xa hơn Good",
  srs.schedulePreview(newWord({ level: 2 }), "easy").interval >
  srs.schedulePreview(newWord({ level: 2 }), "good").interval, true);
check("Hard sát hơn Good",
  srs.schedulePreview(newWord({ level: 3 }), "hard").interval <
  srs.schedulePreview(newWord({ level: 3 }), "good").interval, true);

console.log("\nQUA HỘP 5 THÌ NHÂN VỚI EASE");
{
  const w = newWord({ level: 5, interval: 35, ease: 2.5, reps: 9 });
  const a = srs.schedulePreview(w, "good");
  check("35 ngày × 2.5 → 88 ngày", a.interval, 88);
  const b = srs.schedulePreview(newWord({ level: 5, interval: 200, ease: 2.5 }), "good");
  check("chặn trần ở 365 ngày", b.interval, 365);
}

console.log("\nHỌC LẦN ĐẦU — từ mới phải nhớ đúng 2 lần mới được đi");
{
  check("cần đúng 2 lần", srs.LEARN_STEPS, 2);
  const w = newWord();
  srs.applyLearningStep(w);
  check("sau bước 1 vẫn ở hộp 1", w.level, 1);
  check("sau bước 1 vẫn đến hạn hôm nay", daysFromToday(w.due), 0);
  check("sau bước 1 đã tính là 1 lượt ôn", w.reps, 1);
  srs.applyGrade(w, "good");
  check("sau bước 2 mới lên hộp 2", w.level, 2);
  check("sau bước 2 mới giãn ra ngày khác", daysFromToday(w.due) >= 1, true);
}

console.log("\nTỪ LÌ");
{
  check("ngưỡng là 4 lần quên", srs.LEECH_LAPSES, 4);
  check("quên 3 lần thì chưa phải", srs.isLeech(newWord({ lapses: 3 })), false);
  check("quên 4 lần thì bị đánh dấu", srs.isLeech(newWord({ lapses: 4 })), true);
  const w = newWord({ level: 3, reps: 5, lapses: 3 });
  srs.applyGrade(w, "again");
  check("Again làm tăng số lần quên", w.lapses, 4);
  check("và tự cắm cờ khó", w.hard, true);
}

console.log("\nĐẾN HẠN");
check("hạn hôm qua → đến hạn", srs.isDue(newWord({ due: dayOffsetKey(-1) })), true);
check("hạn hôm nay → đến hạn", srs.isDue(newWord({ due: dayOffsetKey(0) })), true);
check("hạn ngày mai → chưa", srs.isDue(newWord({ due: dayOffsetKey(1) })), false);

console.log("\nCHUỖI NGÀY HỌC");
{
  state.log = {};
  check("chưa học gì → 0", srs.streak(), 0);
  state.log[dayOffsetKey(-1)] = { reviews: 5, correct: 4 };
  state.log[dayOffsetKey(-2)] = { reviews: 8, correct: 6 };
  check("hai ngày liền trước → 2", srs.streak(), 2);
  state.log[todayKey()] = { reviews: 3, correct: 3 };
  check("cộng hôm nay → 3", srs.streak(), 3);
  delete state.log[dayOffsetKey(-1)];
  check("đứt quãng thì chỉ tính hôm nay", srs.streak(), 1);
}

console.log("\nĐỘ CHÍNH XÁC — lần đầu gặp không tính");
{
  state.log = {};
  const k = todayKey();
  const fresh = newWord({ id: "f1" });
  srs.applyLearningStep(fresh);       // lần đầu thấy từ mới
  check("lần đầu gặp: tính là một lượt", state.log[k].reviews, 1);
  check("…ghi vào learn", state.log[k].learn, 1);
  check("…nhưng KHÔNG vào correct", state.log[k].correct, 0);
  srs.applyGrade(fresh, "good");      // lần thứ hai: nhớ lại thật
  check("lần nhớ lại sau đó thì tính đúng", state.log[k].correct, 1);
  check("learn không tăng thêm", state.log[k].learn, 1);
  const fresh2 = newWord({ id: "f2" });
  srs.applyGrade(fresh2, "again");    // chưa thấy bao giờ mà bấm Again
  check("Again ở lần đầu gặp cũng chỉ là learn", [state.log[k].reviews, state.log[k].learn, state.log[k].correct], [3, 2, 1]);
}

console.log(`\n${pass} đạt · ${fail} hỏng\n`);
process.exit(fail ? 1 : 0);
