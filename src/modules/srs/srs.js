  /* =========================================================================
     2. SPACED REPETITION ENGINE
     A Leitner box system (levels 1–5) with an SM-2 style ease factor.

     • Every word sits in a box. The box sets the base interval:
         box 1 → 1 day, box 2 → 3, box 3 → 7, box 4 → 16, box 5 → 35 days.
       Those steps roughly track the forgetting curve: each successful recall
       leaves the memory decaying more slowly, so the next test can wait longer.
     • The ease factor (1.3–3.0) personalises those steps per word. Words you
       find easy stretch out faster; words you keep fumbling stay tight even at
       the same box, which is what SM-2 added over plain Leitner.
     • A wrong answer drops the word straight back to box 1 and shaves the ease.
       Partial credit would let a half-forgotten word keep a long interval,
       and that is exactly how leeches survive in a deck.
     • "Again" schedules the word for later in the same session rather than a
       future day — relearning works best while the failure is still fresh.
     ========================================================================= */
  var BOX = [0, 1, 3, 7, 16, 35];      // base interval in days, indexed by box 1..5
  var MAX_BOX = 5;
  var EASE_MIN = 1.3, EASE_MAX = 3.0, EASE_DEFAULT = 2.5;

  function baseFor(level) { return BOX[Math.max(1, Math.min(MAX_BOX, level))]; }

  // Pure function: what a grade WOULD do to a word. Used both to apply the
  // answer and to print the interval preview under each grade button.
  function schedulePreview(w, grade) {
    var ease = w.ease || EASE_DEFAULT;
    var level = w.level || 1;
    var interval = w.interval || 0;

    if (grade === "again") {
      // Lapse: back to box 1, ease penalty, and re-queue inside this session.
      level = 1;
      ease = Math.max(EASE_MIN, ease - 0.2);
      interval = 0;
    } else if (grade === "hard") {
      // Recalled, but slowly. Hold the box, tighten the ease, shorten the gap.
      ease = Math.max(EASE_MIN, ease - 0.15);
      interval = Math.max(1, Math.round(baseFor(level) * 0.6 * (ease / EASE_DEFAULT)));
    } else if (grade === "good") {
      level = Math.min(MAX_BOX, level + 1);
      interval = level < MAX_BOX
        ? Math.round(baseFor(level) * (ease / EASE_DEFAULT))
        // Past the top box there is no bigger box left, so the interval itself
        // keeps multiplying by ease — this is where SM-2 takes over from Leitner.
        : Math.max(BOX[MAX_BOX], Math.round(interval * ease));
    } else { // easy
      ease = Math.min(EASE_MAX, ease + 0.15);
      level = Math.min(MAX_BOX, level + 1);
      interval = level < MAX_BOX
        ? Math.round(baseFor(level) * (ease / EASE_DEFAULT) * 1.35)
        : Math.max(BOX[MAX_BOX], Math.round(interval * ease * 1.2));
    }
    if (grade !== "again") interval = Math.max(1, Math.min(365, interval));
    return { level: level, ease: ease, interval: interval };
  }

  // Commit a grade to the word and write the day's review log.
  function applyGrade(w, grade) {
    var before = w.level;
    var first = w.reps === 0;   // lần đầu gặp — chưa có gì để "nhớ lại"
    var next = schedulePreview(w, grade);
    w.level = next.level;
    w.ease = next.ease;
    w.interval = next.interval;
    w.due = dayOffsetKey(next.interval);          // interval 0 → due today again
    w.reps += 1;
    w.lastReview = todayKey();
    if (grade === "again") { w.lapses += 1; w.hard = true; }
    if (grade === "easy" && w.hard && w.level >= 3) w.hard = false;

    /* Ba lần Easy LIÊN TIẾP thì coi như đã thuộc và rút từ khỏi vòng ôn.
       Chuỗi phải liên tiếp: chỉ cần một lần Hard hay Again là đếm lại từ đầu,
       vì "nhớ ngay không cần nghĩ" ba lần liền mới là bằng chứng đã thuộc,
       còn nhớ được lúc được lúc không thì chưa. */
    if (grade === "easy") w.easyStreak = (w.easyStreak || 0) + 1;
    else w.easyStreak = 0;
    var justRetired = false;
    if (!w.retired && w.easyStreak >= EASY_TO_RETIRE) { w.retired = true; justRetired = true; }

    noteReview(grade !== "again", first);

    /* Một từ được tính là XONG khi nó rời khỏi hôm nay — tức trả lời đúng và
       hạn mới đã sang ngày khác. Bấm Again hay đang ở bước học lần đầu thì
       chưa tính, vì từ vẫn còn nằm đó chờ. Con số này chỉ tăng, không bao giờ
       giảm, nên vòng tiến độ không bao giờ tụt ngược. */
    if (grade !== "again" && w.due > todayKey()) state.log[todayKey()].done += 1;

    save();
    return { up: next.level > before, down: grade === "again", retired: justRetired };
  }

  /* Ghi một lượt ôn vào nhật ký ngày. Tách riêng vì bước học lần đầu cũng
     phải được tính, dù nó không hề đụng tới lịch giãn cách.
     first = lần đầu tiên gặp từ này. Nó vẫn là một lượt học (đếm vào reviews,
     streak, biểu đồ), nhưng KHÔNG vào độ chính xác: chưa từng thấy thì không
     có gì để nhớ đúng hay sai. Trước đây bước này luôn được ghi là "đúng",
     nên độ chính xác bị thổi phồng. */
  function noteReview(correct, first) {
    var k = todayKey();
    if (!state.log[k]) state.log[k] = { reviews: 0, correct: 0, goal: 0, done: 0, learn: 0 };
    state.log[k].reviews += 1;
    if (first) state.log[k].learn = (state.log[k].learn || 0) + 1;
    else if (correct) state.log[k].correct += 1;
    var s = streak();
    if (s > state.best) state.best = s;
  }

  /* =========================================================================
     HỌC LẦN ĐẦU — vì sao gặp một lần là không đủ

     Một từ mới gặp đúng MỘT lần rồi đẩy sang 3 ngày sau là quá tham. Đường
     cong quên của Ebbinghaus dốc nhất trong vài giờ đầu; nhớ lại được một
     lần chưa tạo nổi dấu vết bền. Anki gọi cái này là "learning steps":
     từ mới phải được truy hồi đúng HAI lần trong cùng buổi thì mới được rời
     đi. Lần thứ hai cách lần đầu vài thẻ, đủ xa để thật sự phải nhớ lại chứ
     không phải đọc lại từ trí nhớ ngắn hạn.
     ========================================================================= */
  var LEARN_STEPS = 2;    // số lần nhớ đúng cần có trước khi từ mới rời buổi học
  var LEARN_GAP = 6;      // gặp lại sau chừng này thẻ

  /* Một bước học: ghi nhận đã gặp, nhưng KHÔNG giãn cách. Từ vẫn ở hộp 1 và
     vẫn đến hạn hôm nay — nó chưa đi đâu cả. */
  function applyLearningStep(w) {
    var first = w.reps === 0;
    w.reps += 1;
    w.level = 1;
    w.interval = 0;
    w.due = todayKey();
    w.lastReview = todayKey();
    noteReview(true, first);
    save();
  }

  /* =========================================================================
     TỪ LÌ (leech) — 5% số từ ngốn 50% thời gian

     Từ sai từ 4 lần trở lên gần như không bao giờ tự khá lên: nó thiếu một
     cái móc trong đầu người học chứ không phải thiếu số lần lặp. Cứ để nó
     quay vòng thì nó ăn hết buổi học. Đánh dấu ra để xử lý riêng.
     ========================================================================= */
  var LEECH_LAPSES = 4;
  function isLeech(w) { return w.lapses >= LEECH_LAPSES; }

  /* Số lần bấm Easy liên tiếp thì từ được rút khỏi vòng ôn. Sau 3 lần Easy
     từ đã ở hộp 4 với giãn cách 25 ngày, tức gần như đã biến mất rồi — rút
     hẳn chỉ là chốt lại điều đã đúng trên thực tế. */
  var EASY_TO_RETIRE = 3;

  /* Trần từ mới. Ôn tập là nợ đã vay, từ mới là vay thêm. Ngày nào nợ còn dày
     thì không vay nữa — đây là cơ chế chống vỡ trận quan trọng nhất của mọi
     hệ lặp ngắt quãng, và là lý do phần lớn người bỏ Anki sau hai tuần. */
  var NEW_PER_SESSION = 9;
  var NEW_HOLD_AT = 30;

  /* Từ đã rút thì không bao giờ đến hạn nữa. Chặn ngay tại đây là chặn được
     mọi đường: trang chủ, phiên ôn, bộ lọc, biểu đồ dự báo. */
  function isDue(w) { return !w.retired && w.due <= todayKey(); }
  function isOverdue(w) { return !w.retired && w.due < todayKey(); }

  /* =========================================================================
     MỤC TIÊU NGÀY — chốt một lần, không đổi

     Trước đây mẫu số là "đã ôn + còn đến hạn". Bấm Again làm vế sau tăng lên,
     nên càng làm việc thì phần trăm càng tụt. Đó là kiểu phản hồi khiến người
     ta bỏ cuộc: nỗ lực bị trừng phạt.

     Giờ khối lượng của ngày được CHỐT ngay lần đầu mở app trong ngày, rồi
     không đổi nữa dù sau đó có bao nhiêu từ rơi lại. Vòng tròn chỉ đi tới.
     ========================================================================= */
  function dayGoal() {
    var k = todayKey();
    if (!state.log[k]) state.log[k] = { reviews: 0, correct: 0, goal: 0, done: 0, learn: 0 };
    var e = state.log[k];
    if (e.goal === undefined) e.goal = 0;
    if (e.done === undefined) e.done = 0;
    if (!e.goal && !e.reviews) e.goal = dueWords().length;   // chốt lúc chưa làm gì
    return e;
  }
  function activeWords() { return state.words.filter(function (w) { return !w.retired; }); }
  function retiredWords() { return state.words.filter(function (w) { return w.retired; }); }
  function dueWords() { return state.words.filter(isDue); }

  function fmtInterval(days) {
    if (days <= 0) return "later today";
    if (days === 1) return "1d";
    if (days < 7) return days + "d";
    if (days < 30) return Math.round(days / 7) + "w";
    if (days < 365) return Math.round(days / 30) + "mo";
    return Math.round(days / 365) + "y";
  }
  function dueLabel(w) {
    if (w.retired) return "retired";
    var diff = daysBetween(w.due, todayKey());
    if (w.reps === 0) return "new";
    if (diff <= 0) return "due now";
    if (diff === 1) return "tomorrow";
    return "in " + fmtInterval(diff);
  }

  /* --- streak: consecutive study days, ending today or yesterday ---------- */
  function streak() {
    var n = 0;
    var start = state.log[todayKey()] && state.log[todayKey()].reviews > 0 ? 0 : 1;
    if (start === 1 && !(state.log[dayOffsetKey(-1)] && state.log[dayOffsetKey(-1)].reviews > 0)) return 0;
    for (var i = start; i < 400; i++) {
      var e = state.log[dayOffsetKey(-i)];
      if (e && e.reviews > 0) n++; else break;
    }
    return n;
  }

