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

  /* ÔN TRỄ MÀ VẪN NHỚ
     Hẹn 4 ngày mà 20 ngày sau mới ôn, vẫn nhớ đúng — tức trí nhớ đã chứng
     minh giữ nổi 20 ngày chứ không phải 4. Tính tiếp từ con số 4 là phí: từ
     đó sẽ quay lại quá sớm, đúng lúc đang có cả đống nợ cần trả.
     Như Anki, chỉ cộng MỘT PHẦN số ngày trễ, vì ta chỉ biết từ còn nhớ ở ngày
     thứ 20, chứ không biết nó còn trụ được thêm bao lâu:
       Hard ¼ · Good ½ · Easy trọn vẹn.
     Không áp cho từ mới, từ đang học lại (interval 0) và từ đã rút. */
  var LATE_CREDIT = { hard: 0.25, good: 0.5, easy: 1 };
  function lateDays(w) {
    if (!w.reps || w.retired || !(w.interval >= 1)) return 0;
    return Math.max(0, daysBetween(todayKey(), w.due));
  }

  // Pure function: what a grade WOULD do to a word. Used both to apply the
  // answer and to print the interval preview under each grade button.
  // retired trong kết quả = từ có nằm ngoài vòng ôn SAU lần chấm này không.
  function schedulePreview(w, grade) {
    var ease = w.ease || EASE_DEFAULT;
    var level = w.level || 1;
    var interval = w.interval || 0;

    // Từ đã rút tới kỳ kiểm tra mà vẫn nhớ chắc: rút tiếp, lần sau cách gấp
    // đôi. Hard/Again thì đi xuống luật thường bên dưới — tức quay lại vòng ôn.
    if (w.retired && (grade === "good" || grade === "easy")) {
      if (grade === "easy") ease = Math.min(EASE_MAX, ease + 0.15);
      return { level: level, ease: ease, interval: Math.min(RECHECK_MAX, Math.max(RECHECK_FIRST, interval * 2)), retired: true };
    }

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

    // Ôn trễ mà vẫn nhớ: kéo giãn theo phần ngày trễ được tính (LATE_CREDIT).
    var late = lateDays(w);
    if (late && grade !== "again") {
      var planned = w.interval;
      var stretched = Math.round(interval * (planned + late * LATE_CREDIT[grade]) / planned);
      if (stretched > interval) {
        interval = stretched;
        // Good/Easy: hộp đuổi theo khoảng cách mới. Không thế thì lần Good kế
        // tiếp lại tính từ hộp nhỏ và khoảng cách tụt ngược. Hard vẫn giữ hộp.
        if (grade !== "hard") {
          while (level < MAX_BOX && interval >= Math.round(baseFor(level + 1) * (ease / EASE_DEFAULT))) level++;
        }
      }
    }
    if (grade !== "again") interval = Math.max(1, Math.min(365, interval));

    /* Ba lần Easy LIÊN TIẾP thì coi như đã thuộc và rút từ khỏi vòng ôn.
       Chuỗi phải liên tiếp: chỉ cần một lần Hard hay Again là đếm lại từ đầu,
       vì "nhớ ngay không cần nghĩ" ba lần liền mới là bằng chứng đã thuộc,
       còn nhớ được lúc được lúc không thì chưa. Rút xong vẫn hẹn một kỳ kiểm
       tra lại, ít nhất RECHECK_FIRST — nhưng không bao giờ GẦN hơn khoảng
       Easy vốn có (ôn trễ có thể đã đẩy nó ra xa), để Easy không ngắn hơn Good. */
    var retire = !w.retired && grade === "easy" && (w.easyStreak || 0) + 1 >= EASY_TO_RETIRE;
    if (retire) interval = Math.max(RECHECK_FIRST, interval);
    return { level: level, ease: ease, interval: interval, retired: retire };
  }

  // Commit a grade to the word and write the day's review log.
  function applyGrade(w, grade) {
    var before = w.level, wasRetired = !!w.retired;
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
    if (grade === "easy") w.easyStreak = (w.easyStreak || 0) + 1;
    else w.easyStreak = 0;
    w.retired = next.retired;

    noteReview(grade !== "again", first);

    /* Một từ được tính là XONG khi nó rời khỏi hôm nay — tức trả lời đúng và
       hạn mới đã sang ngày khác. Bấm Again hay đang ở bước học lần đầu thì
       chưa tính, vì từ vẫn còn nằm đó chờ. Con số này chỉ tăng, không bao giờ
       giảm, nên vòng tiến độ không bao giờ tụt ngược. */
    if (grade !== "again" && w.due > todayKey()) state.log[todayKey()].done += 1;

    save();
    return {
      up: next.level > before,
      down: grade === "again",
      retired: !wasRetired && next.retired,   // vừa được rút
      kept: wasRetired && next.retired,       // kiểm tra lại: vẫn nhớ, rút tiếp
      back: wasRetired && !next.retired       // kiểm tra lại: phải quay về vòng ôn
    };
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
     chỉ là chốt lại điều đã đúng trên thực tế. */
  var EASY_TO_RETIRE = 3;

  /* TỪ ĐÃ RÚT VẪN ĐƯỢC HỎI LẠI
     Ba lần Easy liên tiếp là bằng chứng tốt, nhưng trí nhớ dài hạn vẫn phai,
     chỉ là chậm. Rút vĩnh viễn thì không bao giờ biết từ đã rơi mất. Nên từ
     rút được hẹn một kỳ kiểm tra sau 3 tháng:
       • Good/Easy → vẫn rút, kỳ sau cách gấp đôi (6 tháng, rồi 1 năm).
       • Hard/Again → quay lại vòng ôn theo luật thường (Again về hộp 1).
     Kỳ kiểm tra nằm ngay trong w.due và w.interval, không cần thêm cột nào. */
  var RECHECK_FIRST = 90;
  var RECHECK_MAX = 365;

  /* Trần từ mới. Ôn tập là nợ đã vay, từ mới là vay thêm. Ngày nào nợ còn dày
     thì không vay nữa — đây là cơ chế chống vỡ trận quan trọng nhất của mọi
     hệ lặp ngắt quãng, và là lý do phần lớn người bỏ Anki sau hai tuần. */
  var NEW_PER_SESSION = 9;
  var NEW_HOLD_AT = 30;

  /* Từ đã rút cũng dùng chung luật này: hạn của nó chính là kỳ kiểm tra lại,
     cách 3–12 tháng, nên ngày thường nó không chen vào phiên ôn. */
  function isDue(w) { return w.due <= todayKey(); }
  function isOverdue(w) { return w.due < todayKey(); }

  /* Độ trễ TƯƠNG ĐỐI: số ngày trễ chia cho khoảng cách đã hẹn (0 = đúng hạn).
     Dùng để xếp hàng khi đang nợ. Từ trễ ít so với khoảng cách của nó thì vẫn
     còn nhớ, ôn ngay là giữ lại được. Từ trễ gấp chục lần khoảng cách thì gần
     như đã quên rồi, để thêm một hai ngày cũng không mất gì thêm. Nên "sắp
     quên" đi trước, "đã quên hẳn" đi sau. */
  function slipRatio(w) {
    return Math.max(0, daysBetween(todayKey(), w.due)) / Math.max(1, w.interval || 0);
  }

  /* =========================================================================
     MỤC TIÊU NGÀY — chốt một lần, không đổi

     Trước đây mẫu số là "đã ôn + còn đến hạn". Bấm Again làm vế sau tăng lên,
     nên càng làm việc thì phần trăm càng tụt. Đó là kiểu phản hồi khiến người
     ta bỏ cuộc: nỗ lực bị trừng phạt.

     Giờ khối lượng của ngày được CHỐT ngay lần đầu mở app trong ngày, rồi
     không đổi nữa dù sau đó có bao nhiêu từ rơi lại. Vòng tròn chỉ đi tới.

     TRẢ NỢ DẦN
     Nghỉ vài tuần là quay lại với cả trăm từ quá hạn. Mục tiêu "ôn hết 133
     hôm nay" thì chắc chắn bỏ cuộc. Nên kế hoạch một ngày nhận tối đa
     REVIEW_PER_DAY lượt ôn, phần còn lại dời sang các ngày sau, và phiên ôn
     lấy từ "sắp quên" trước (slipRatio). Từ mới vẫn theo NEW_HOLD_AT: còn nợ
     dày thì chưa vay thêm.
     ========================================================================= */
  var REVIEW_PER_DAY = 35;

  function dayPlan() {
    var due = dueWords(), reviews = 0;
    due.forEach(function (w) { if (w.reps > 0) reviews++; });
    var fresh = due.length - reviews;
    var newOk = reviews >= NEW_HOLD_AT ? 0 : Math.min(fresh, NEW_PER_SESSION);
    return { reviews: reviews, fresh: fresh, newOk: newOk, goal: Math.min(reviews, REVIEW_PER_DAY) + newOk };
  }

  function dayGoal() {
    var k = todayKey();
    if (!state.log[k]) state.log[k] = { reviews: 0, correct: 0, goal: 0, done: 0, learn: 0 };
    var e = state.log[k];
    if (e.goal === undefined) e.goal = 0;
    if (e.done === undefined) e.done = 0;
    // Chốt lúc chưa làm gì. Trước lượt ôn đầu tiên thì chỉ được HẠ xuống (vd.
    // vừa xoá bớt từ, hay mục tiêu còn tính theo luật cũ "ôn hết").
    if (!e.reviews) {
      var g = dayPlan().goal;
      if (!e.goal || g < e.goal) e.goal = g;
    }
    // dayPlan() không bao giờ vượt mức này, nên số lớn hơn chắc chắn là mục
    // tiêu theo luật cũ (máy khác chốt trước) — kể cả khi đã ôn dở.
    if (e.goal > REVIEW_PER_DAY + NEW_PER_SESSION) e.goal = REVIEW_PER_DAY + NEW_PER_SESSION;
    return e;
  }

  /* Số từ còn lại trong kế hoạch hôm nay. Không vượt số từ đang đến hạn. */
  function planLeft() {
    var e = dayGoal();
    return Math.max(0, Math.min(dueWords().length, e.goal - e.done));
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
    var diff = daysBetween(w.due, todayKey());
    if (w.retired) return diff <= 0 ? "re-check" : "retired";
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

