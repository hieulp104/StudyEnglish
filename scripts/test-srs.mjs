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
const daysBetween = (a, b) =>
  Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000);
const state = { words: [], log: {}, best: 0 };
const save = () => {};

const load = new Function(
  "state", "todayKey", "dayOffsetKey", "daysBetween", "save", "out",
  src + `
  out.schedulePreview = schedulePreview;
  out.applyGrade = applyGrade;
  out.applyLearningStep = applyLearningStep;
  out.isLeech = isLeech;
  out.isDue = isDue;
  out.streak = streak;
  out.slipRatio = slipRatio;
  out.dayPlan = dayPlan;
  out.dayGoal = dayGoal;
  out.planLeft = planLeft;
  out.BOX = BOX;
  out.LEARN_STEPS = LEARN_STEPS;
  out.LEECH_LAPSES = LEECH_LAPSES;
  out.RECHECK_FIRST = RECHECK_FIRST;
  out.REVIEW_PER_DAY = REVIEW_PER_DAY;`
);
const srs = {};
load(state, todayKey, dayOffsetKey, daysBetween, save, srs);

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

console.log("\nÔN TRỄ MÀ VẪN NHỚ — cộng một phần số ngày trễ");
{
  // hộp 2, hẹn 3 ngày, trễ 5 ngày → Good: 7 × (3 + 5·½) / 3 ≈ 13 ngày
  const late = newWord({ level: 2, interval: 3, reps: 4, due: dayOffsetKey(-5) });
  const g = srs.schedulePreview(late, "good");
  check("Good trễ 5 ngày: 7 → 13 ngày", g.interval, 13);
  check("…và đúng hạn thì vẫn 7 ngày", srs.schedulePreview(newWord({ level: 2, interval: 3, reps: 4 }), "good").interval, 7);
  // trễ nhiều: hộp phải đuổi theo, để lần Good sau không tụt khoảng cách
  const far = newWord({ level: 2, interval: 4, reps: 6, due: dayOffsetKey(-87) });
  const f = srs.schedulePreview(far, "good");
  check("Good trễ 87 ngày: giãn ra cả tháng", f.interval >= 35, true);
  check("…và hộp lên theo (hộp 5)", f.level, 5);
  const h = srs.schedulePreview(newWord({ level: 3, interval: 7, reps: 5, due: dayOffsetKey(-8) }), "hard");
  check("Hard trễ chỉ cộng ¼ và giữ hộp", [h.level, h.interval], [3, 5]);
  const e = srs.schedulePreview(newWord({ level: 5, interval: 35, reps: 9, due: dayOffsetKey(-35) }), "easy");
  check("Easy cộng trọn số ngày trễ", e.interval, 222);
  check("Again thì trễ bao nhiêu cũng về hộp 1",
    srs.schedulePreview(newWord({ level: 4, interval: 16, reps: 7, due: dayOffsetKey(-30) }), "again").level, 1);
  check("từ đang học lại (interval 0) không được cộng",
    srs.schedulePreview(newWord({ level: 1, interval: 0, reps: 3, due: dayOffsetKey(-20) }), "good").interval, 3);
  check("từ mới không được cộng",
    srs.schedulePreview(newWord({ due: dayOffsetKey(-20) }), "good").interval, 3);
}

console.log("\nTỪ ĐÃ RÚT — hẹn kiểm tra lại");
{
  check("kỳ kiểm tra đầu là 90 ngày", srs.RECHECK_FIRST, 90);
  const w = newWord({ level: 4, interval: 25, reps: 8, easyStreak: 2 });
  check("nút Easy lần 3 hiện đúng 90 ngày", srs.schedulePreview(w, "easy").interval, 90);
  const lateEasy = newWord({ level: 4, interval: 24, reps: 8, easyStreak: 2, due: dayOffsetKey(-65) });
  check("rút lúc ôn trễ: Easy không ngắn hơn Good",
    srs.schedulePreview(lateEasy, "easy").interval >= srs.schedulePreview(lateEasy, "good").interval, true);
  const r = srs.applyGrade(w, "easy");
  check("Easy lần 3 → rút", [w.retired, r.retired], [true, true]);
  check("…hẹn kiểm tra sau 90 ngày", daysFromToday(w.due), 90);
  check("…và hôm nay không đến hạn", srs.isDue(w), false);
  const due = newWord({ level: 4, interval: 90, reps: 9, retired: true, due: dayOffsetKey(-3) });
  check("tới kỳ kiểm tra → đến hạn", srs.isDue(due), true);
  const kept = Object.assign({}, due);
  const k = srs.applyGrade(kept, "good");
  check("kiểm tra lại, vẫn nhớ → rút tiếp", [kept.retired, k.kept], [true, true]);
  check("…kỳ sau cách gấp đôi (180 ngày)", kept.interval, 180);
  check("…tối đa 1 năm", srs.schedulePreview(newWord({ retired: true, interval: 300, reps: 9 }), "good").interval, 365);
  const lost = Object.assign({}, due);
  const l = srs.applyGrade(lost, "again");
  check("kiểm tra lại mà quên → về vòng ôn, hộp 1", [lost.retired, lost.level, l.back], [false, 1, true]);
  const shaky = Object.assign({}, due);
  srs.applyGrade(shaky, "hard");
  check("kiểm tra lại mà phải nghĩ lâu → cũng về vòng ôn", shaky.retired, false);
}

console.log("\nĐỘ TRỄ TƯƠNG ĐỐI — sắp quên đi trước, đã quên hẳn đi sau");
{
  const strong = newWord({ interval: 24, reps: 8, due: dayOffsetKey(-65) });   // trễ ~2.7 lần
  const weak = newWord({ interval: 4, reps: 4, due: dayOffsetKey(-87) });      // trễ ~22 lần
  check("từ hẹn xa, trễ ít so với khoảng cách → xếp trước", srs.slipRatio(strong) < srs.slipRatio(weak), true);
  check("đúng hạn → 0", srs.slipRatio(newWord({ interval: 7, reps: 3 })), 0);
}

console.log("\nKẾ HOẠCH NGÀY — trả nợ dần");
{
  const mk = (n, over) => Array.from({ length: n }, (_, i) => newWord(Object.assign({ id: over.p + i }, over)));
  state.log = {};
  state.words = mk(94, { p: "r", reps: 5, level: 2, interval: 4, due: dayOffsetKey(-80) })
    .concat(mk(39, { p: "n", due: dayOffsetKey(-80) }));
  const p = srs.dayPlan();
  check("nợ 94 lượt ôn → hôm nay chỉ nhận 35", p.goal, srs.REVIEW_PER_DAY);
  check("…và hoãn từ mới", p.newOk, 0);
  state.words = mk(10, { p: "r", reps: 5, level: 2, interval: 4 }).concat(mk(39, { p: "n" }));
  check("nợ ít → ôn hết + 9 từ mới", srs.dayPlan().goal, 19);
  state.log[todayKey()] = { reviews: 0, correct: 0, goal: 133, done: 0, learn: 0 };
  check("mục tiêu cũ 133 tự hạ khi chưa ôn gì", srs.dayGoal().goal, 19);
  state.log[todayKey()] = { reviews: 4, correct: 4, goal: 25, done: 4, learn: 0 };
  check("đã bắt đầu ôn thì mục tiêu đứng yên", srs.dayGoal().goal, 25);
  state.log[todayKey()] = { reviews: 20, correct: 20, goal: 133, done: 20, learn: 0 };
  check("mục tiêu luật cũ dù đã ôn dở cũng bị chặn ở 35 + 9", srs.dayGoal().goal, 44);
  state.log[todayKey()] = { reviews: 4, correct: 4, goal: 25, done: 4, learn: 0 };
  check("còn lại trong kế hoạch = mục tiêu − đã xong", srs.planLeft(), 21);
  state.words = []; state.log = {};
}

console.log(`\n${pass} đạt · ${fail} hỏng\n`);
process.exit(fail ? 1 : 0);
