  /* =========================================================================
     8. SESSION ENGINE
     ========================================================================= */
  var session = { active: false, queue: [], pos: 0, total: 0, mode: "flash", dir: "en-vi", requeued: {}, stats: { n: 0, ok: 0, up: 0, down: 0 }, flipped: false, answered: false, item: null };
  var setup = { mode: "flash" };

  function renderSetup() {
    syncFilters();
    $("#review-setup").hidden = session.active;
    $("#review-session").hidden = !session.active;
    updateScopeNote();
  }
  function scopePool() {
    var scope = $("#scope-pick").value, tag = $("#tag-pick").value;
    var pool = state.words.filter(function (w) {
      // Từ đã rút chỉ vào phiên khi tới kỳ kiểm tra lại
      if (w.retired && !isDue(w)) return false;
      if (tag && w.tags.indexOf(tag) < 0) return false;
      if (scope === "due") return isDue(w);
      if (scope === "new") return w.reps === 0;
      if (scope === "hard") return w.hard;
      if (scope === "fav") return w.fav;
      return true;
    });
    return pool;
  }
  function updateScopeNote() {
    var n = scopePool().length;
    $("#scope-note").textContent = n ? n + (n === 1 ? " word matches." : " words match.") : "No words match — widen the scope.";
    $("#begin-btn").disabled = !n;
  }

  function startSession(mode, opts) {
    opts = opts || {};
    var pool;
    if (opts.pool) pool = opts.pool;
    else pool = scopePool();
    if (!pool.length) { toast("Nothing to review with those settings"); return; }

    var limit = opts.limit || parseInt($("#len-pick").value, 10) || 20;

    /* THỨ TỰ ƯU TIÊN — trả nợ trước khi vay thêm
         1. Từ đến hạn (kể cả quá hạn và từ đã rút tới kỳ kiểm tra), "sắp
            quên" trước, "đã quên hẳn" sau — xem slipRatio trong srs.js.
            Khi đang nợ nhiều, kế hoạch ngày chỉ cắt lấy phần đầu hàng này.
         2. Từ mới chưa gặp bao giờ
         3. Chưa tới hạn — chỉ dùng khi học vượt kế hoạch
       Trộn trước rồi mới xếp, để các từ ngang nhau không lặp thứ tự giữa
       các buổi (sort của trình duyệt giữ nguyên thứ tự khi bằng nhau). */
    var dueRev = shuffle(pool.filter(function (w) { return w.reps > 0 && isDue(w); }))
                   .sort(function (a, b) { return slipRatio(a) - slipRatio(b); });
    var fresh  = shuffle(pool.filter(function (w) { return w.reps === 0; }));
    var ahead  = shuffle(pool.filter(function (w) { return w.reps > 0 && !isDue(w); }));

    // Chỉ siết từ mới ở các nút bấm nhanh trên trang chủ. Nếu người học tự
    // dựng phiên và chọn hẳn "Never reviewed" thì đó là chủ ý, đừng cản.
    if (opts.capNew) {
      if (dueRev.length >= NEW_HOLD_AT) {
        if (fresh.length) toast(dueRev.length + " reviews due — new words paused for now");
        fresh = [];
      } else {
        fresh = fresh.slice(0, NEW_PER_SESSION);
      }
    }

    var ordered = dueRev.concat(fresh, ahead).slice(0, limit);

    session.active = true;
    session.queue = ordered.map(function (w) { return w.id; });
    session.pos = 0;
    session.total = session.queue.length;
    session.mode = mode;
    session.dir = opts.dir || $("#dir-pick").value || "en-vi";
    session.requeued = {};
    session.learning = {};
    session.settledIds = {};
    session.settled = 0;
    session.stats = { n: 0, ok: 0, up: 0, down: 0, first: 0 };
    // Bước 2/3 của bộ đang học (dayFlow) — hết phiên thì đánh dấu bước đó xong
    session.step = opts.step || null;
    session.round = opts.round || 0;

    document.body.classList.add("in-session");
    go("review");
    $("#review-setup").hidden = true;
    $("#review-session").hidden = false;
    $("#stage-done").hidden = true;
    nextItem();
  }

  function endSession(silent) {
    pronDetach();
    clearSessionState();
    session.active = false;
    document.body.classList.remove("in-session");
    $("#review-setup").hidden = false;
    $("#review-session").hidden = true;
    if (!silent) renderSetup();
  }

  function wordById(id) {
    for (var i = 0; i < state.words.length; i++) if (state.words[i].id === id) return state.words[i];
    return undefined;
  }

  function nextItem() {
    if (session.pos >= session.queue.length) return finishSession();
    var w = wordById(session.queue[session.pos]);
    if (!w) { session.pos++; return nextItem(); }

    var kind = "flash", forced = null;
    if (session.mode === "quiz") kind = "quiz";
    else if (session.mode === "listen") { kind = "quiz"; forced = "listen"; }
    else if (session.mode === "mixed") {
      // Rotate the shape of the recall so it never becomes a reflex.
      var cycle = speech.supported ? ["flash", "quiz", "flash", "listen"] : ["flash", "quiz"];
      var pick = cycle[session.pos % cycle.length];
      if (pick === "flash") kind = "flash";
      else { kind = "quiz"; forced = pick === "listen" ? "listen" : null; }
    }
    session.item = { word: w, kind: kind };
    session.answered = false;
    session.forceKind = forced;

    updateProgress();
    swapStage(function () {
      $("#stage-done").hidden = true;
      if (kind === "flash") { $("#stage-quiz").hidden = true; $("#stage-flash").hidden = false; showFlash(w); }
      else { $("#stage-flash").hidden = true; $("#stage-quiz").hidden = false; showQuiz(w); }
    });
  }

  /*
   * Mẫu số là số từ trong phiên, CỐ ĐỊNH từ đầu đến cuối.
   * Trước đây nó là max(queue.length, total), mà queue dài thêm mỗi lần bạn
   * bấm Again — nên trả lời xong tổng lại tăng lên, tạo đúng cảm giác "làm
   * mãi không hết". Tử số đếm số từ đã YÊN VỊ (chấm khác Again), còn những
   * từ đang chờ học lại thì hiện riêng ra bên cạnh.
   */
  function updateProgress() {
    var total = session.total || 1;
    var done = session.settled;
    var pending = 0;
    for (var id in session.requeued) if (!session.settledIds[id]) pending++;

    $("#prog-bar").style.width = Math.min(100, done / total * 100) + "%";
    $("#prog-text").textContent = done + " / " + total + (pending ? "  ·  " + pending + " relearning" : "");
  }

  /* =========================================================================
     NHẮC LẠI GIÃN DẦN TRONG BUỔI (Landauer & Bjork, 1978)

     Từ quên xong mà đẩy xuống cuối hàng đợi thì hoặc là quá gần (vẫn còn
     trong trí nhớ ngắn hạn, nhớ lại chẳng tốn công nên chẳng học được gì),
     hoặc quá xa. Cách hiệu quả hơn là giãn dần: gặp lại sau 3 thẻ, nhớ được
     thì lần sau 8 thẻ, rồi 15. Mỗi lần đều phải gắng sức vừa đủ.
     ========================================================================= */
  var RELEARN_GAPS = [3, 8, 15];

  function reinsert(id, gap) {
    var at = Math.min(session.queue.length, session.pos + 1 + gap);
    session.queue.splice(at, 0, id);
  }

  /* Bộ não chung của việc chấm điểm — flashcard và quiz đều đi qua đây, nên
     luật học chỉ tồn tại ở một chỗ duy nhất.
     Trả về { learning, step, up, down } để bên gọi hiển thị cho đúng. */
  function recordAnswer(w, grade) {
    var correct = grade !== "again";
    // Lần đầu gặp: đếm là một lượt, nhưng không tính vào tỉ lệ nhớ đúng.
    var first = w.reps === 0;
    if (first) session.stats.first = (session.stats.first || 0) + 1;
    var steps = session.learning[w.id];
    var inLearning = steps !== undefined || w.reps === 0;
    if (steps === undefined) steps = 0;

    /* --- Chưa tới hạn mà nhớ đúng: chỉ là LUYỆN THÊM ---
       Quiz/nghe lại bộ vừa học, hay ôn trước khi hết việc: nhớ được một từ
       chưa tới ngày thì lịch giữ nguyên. Tính vào lịch là đẩy từ đi xa quá
       sớm — đúng cái lỗi "ôn trước hạn thổi phồng khoảng cách". Sai thì đi
       xuống luật thường bên dưới: quên là quên, dù chưa tới hạn. */
    if (correct && !inLearning && !isDue(w)) {
      noteReview(true, false);
      save();
      session.stats.n++; session.stats.ok++;
      if (!session.settledIds[w.id]) { session.settledIds[w.id] = true; session.settled++; }
      return { learning: false, practice: true, up: false, down: false };
    }

    // --- Từ mới, trả lời đúng nhưng chưa đủ số lần: đây là một bước học ---
    if (inLearning && correct && steps + 1 < LEARN_STEPS) {
      session.learning[w.id] = steps + 1;
      applyLearningStep(w);
      reinsert(w.id, LEARN_GAP);
      session.stats.n++; if (!first) session.stats.ok++;
      return { learning: true, step: steps + 1, of: LEARN_STEPS, up: false, down: false };
    }

    // --- Mọi trường hợp còn lại: chấm điểm thật, có giãn cách ---
    if (inLearning && correct) delete session.learning[w.id];   // tốt nghiệp
    if (inLearning && !correct) session.learning[w.id] = 0;      // học lại từ đầu

    var res = applyGrade(w, grade);
    session.stats.n++;
    if (correct && !first) session.stats.ok++;
    if (res.up) session.stats.up++;

    if (res.down) {
      session.stats.down++;
      var times = session.requeued[w.id] || 0;
      if (times < RELEARN_GAPS.length) {
        session.requeued[w.id] = times + 1;
        reinsert(w.id, RELEARN_GAPS[times]);
      }
    } else if (!session.settledIds[w.id]) {
      session.settledIds[w.id] = true;
      session.settled++;
    }
    return { learning: false, up: res.up, down: res.down, relearned: res.relearned, retired: res.retired, kept: res.kept, back: res.back };
  }

  /* Dòng chữ nổi lên sau khi chấm — flashcard và quiz dùng chung. */
  function gradeBadge(res, w, before) {
    if (res.learning) floatBadge("Recalled " + res.step + "/" + res.of + " — once more later this session");
    else if (res.practice) floatBadge("Practice — next review stays " + dueLabel(w));
    else if (res.relearned) floatBadge("Relearned — back tomorrow");
    else if (res.retired) floatBadge("Mastered — retired · re-check in " + fmtInterval(w.interval));
    else if (res.kept) floatBadge("Still solid — next check in " + fmtInterval(w.interval));
    else if (res.down) floatBadge("Back to box 1", true);
    else if (res.back) floatBadge("Back in rotation · next in " + fmtInterval(w.interval));
    else if (res.up) floatBadge("Box " + before + " → " + w.level + "  ·  back in " + fmtInterval(w.interval));
  }

  /* Nhãn dưới nút chấm: bấm nút này thì bao lâu nữa gặp lại. Từ chưa tới hạn
     mà nhớ đúng thì lịch giữ nguyên (xem recordAnswer) — nói đúng như thế. */
  function gradeHint(w, g) {
    if (g === "again") return "later today";
    var learning = session.learning[w.id] !== undefined || w.reps === 0;
    if (!learning && !isDue(w)) return "stays " + fmtInterval(daysBetween(w.due, todayKey()));
    return fmtInterval(schedulePreview(w, g).interval);
  }

  /* --- Giữ phiên ôn qua F5 ------------------------------------------------
   * Điểm chấm của từng thẻ được ghi xuống Postgres ngay lập tức, nhưng vị trí
   * trong phiên thì chỉ nằm trong bộ nhớ — F5 là mất, và bạn phải bắt đầu lại
   * từ đầu. Cất nó vào localStorage: đây là trạng thái của MÁY này, không phải
   * dữ liệu học, nên không đưa lên server.
   */
  var SESSION_KEY = "recall-vault-session";

  function saveSessionState() {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        day: todayKey(), queue: session.queue, pos: session.pos, total: session.total,
        mode: session.mode, dir: session.dir, requeued: session.requeued,
        learning: session.learning,
        settledIds: session.settledIds, settled: session.settled, stats: session.stats,
        step: session.step, round: session.round
      }));
    } catch (e) { /* hết chỗ thì thôi, không đáng làm hỏng buổi học */ }
  }
  function clearSessionState() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
  }
  /** Trả về phiên còn dở của HÔM NAY, hoặc null. Phiên hôm qua thì bỏ. */
  function readSessionState() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (!s || s.day !== todayKey()) return null;
      if (!Array.isArray(s.queue) || s.pos >= s.queue.length) return null;
      // Từ có thể đã bị xoá kể từ lúc đó
      s.queue = s.queue.filter(function (id) { return !!wordById(id); });
      if (s.pos >= s.queue.length) return null;
      return s;
    } catch (e) { return null; }
  }
  function resumeSession() {
    var s = readSessionState();
    if (!s) { toast("No unfinished session to continue"); renderToday(); return; }
    session.active = true;
    session.queue = s.queue; session.pos = s.pos; session.total = s.total;
    session.mode = s.mode; session.dir = s.dir;
    session.requeued = s.requeued || {};
    session.learning = s.learning || {};
    session.settledIds = s.settledIds || {};
    session.settled = s.settled || 0;
    session.stats = s.stats || { n: 0, ok: 0, up: 0, down: 0 };
    session.step = s.step || null;
    session.round = s.round || 0;
    document.body.classList.add("in-session");
    go("review");
    $("#review-setup").hidden = true;
    $("#review-session").hidden = false;
    $("#stage-done").hidden = true;
    nextItem();
  }

  /* ---------- flashcards ---------- */
  function showFlash(w) {
    session.flipped = false;
    $("#flip").classList.remove("flipped");
    $("#fc-reveal").hidden = false;
    $("#fc-grades").hidden = true;

    var askVi = session.dir === "vi-en" || (session.dir === "both" && Math.random() < 0.5);
    session.askVi = askVi;

    if (askVi) {
      $("#fc-pos").textContent = w.pos;
      $("#fc-word").textContent = w.vi;
      $("#fc-word").style.fontSize = "";
      $("#fc-ipa").textContent = "";
      $("#fc-speak").hidden = true;
      $("#fc-vi").textContent = w.word + (w.ipa ? "  " + w.ipa : "");
      $("#fc-vi").style.fontFamily = "var(--display)";
      $(".face-back .def-k").textContent = "The word";
      $("#fc-en").textContent = w.en || w.vi;
    } else {
      $("#fc-pos").textContent = w.pos;
      $("#fc-word").textContent = w.word;
      $("#fc-ipa").innerHTML = ipaLink(w.ipa, w.word);
      $("#fc-speak").hidden = !speech.supported;
      $("#fc-vi").textContent = w.vi;
      $(".face-back .def-k").textContent = "Vietnamese";
      $("#fc-en").textContent = w.en || "—";
    }

    if (w.ex) {
      $("#fc-ex-wrap").hidden = false;
      $("#fc-ex").innerHTML = highlight(w.ex, w.word);
      $("#fc-ex-vi").textContent = w.exVi || "";
      $("#fc-ex-vi").hidden = !w.exVi;
      $("#fc-speak-ex").hidden = !speech.supported;
    } else $("#fc-ex-wrap").hidden = true;

    // Sai quá nhiều lần thì lặp thêm không giải quyết được gì — phải đổi cách nhớ.
    var leech = $("#fc-leech");
    if (isLeech(w)) {
      leech.hidden = false;
      leech.innerHTML = "<b>You have forgotten this word " + w.lapses + " times</b>" +
        "More repetition won't fix it. Edit the word and give it a hook in Note: " +
        "a picture, a Vietnamese word that sounds alike, or an example sentence of your own.";
    } else leech.hidden = true;

    var chips = w.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("");
    chips += '<span class="tag">box ' + w.level + "/5</span>";
    if (w.note) chips += '<span class="tag" title="' + esc(w.note) + '">note</span>';
    chips += '<button class="icon-btn' + (w.fav ? " is-on" : "") + '" data-act="fav-card" title="Favourite" style="margin-left:auto">' + ICON.star + "</button>";
    chips += '<button class="icon-btn is-flag' + (w.hard ? " is-on" : "") + '" data-act="hard-card" title="Mark as hard">' + ICON.flag + "</button>";
    $("#fc-tags").innerHTML = chips;

    ["again", "hard", "good", "easy"].forEach(function (g) {
      $("#g-" + g + "-t").textContent = gradeHint(w, g);
    });

    // Luyện nói: từ mới thì mở sẵn khung, từ đang ôn thì chờ bấm micro / phím R.
    // Mặt trước đang hiện tiếng Việt thì chưa được lộ từ — đợi lật thẻ.
    $("#fc-mic").hidden = askVi;
    if (askVi) pronDetach();
    else pronAttach($("#fc-pron"), w, { open: pronIsNew(w) });
  }
  function highlight(sentence, word) {
    try { return esc(sentence).replace(formsRegex(word, "ig"), "<em>$&</em>"); }
    catch (e) { return esc(sentence); }
  }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function flip() {
    if (session.flipped || !session.item || session.item.kind !== "flash") return;
    session.flipped = true;
    var stage = $(".card-stage");
    stage.classList.add("flipping");
    setTimeout(function () { stage.classList.remove("flipping"); }, 340);
    $("#flip").classList.add("flipped");
    $("#fc-reveal").hidden = true;
    setTimeout(function () { $("#fc-grades").hidden = false; }, 220);
    if (session.askVi) pronAttach($("#fc-pron"), session.item.word, { open: pronIsNew(session.item.word) });
  }

  function gradeCard(grade) {
    if (!session.flipped || session.answered) return;
    session.answered = true;
    var w = session.item.word;
    var before = w.level;
    var res = recordAnswer(w, grade);
    gradeBadge(res, w, before);
    session.pos++;
    saveSessionState();
    renderChrome();
    setTimeout(nextItem, 130);
  }

  /* ---------- quiz ---------- */
  function showQuiz(w) {
    pronDetach();   // câu đố không được để lộ từ qua khung luyện nói
    $("#q-verdict").innerHTML = "";
    $("#q-grades").hidden = true;
    $("#q-teach-wrap").hidden = true;
    $("#q-dunno").hidden = false;
    $("#q-audio").hidden = true;
    // answerQuiz() tat o nhap de khong sua dap an sau khi da cham. Phai bat lai
    // o day, dau moi cau hoi - neu khong thi tu thu hai tro di go khong duoc.
    $("#q-input").disabled = false;
    $("#q-check").disabled = false;
    session.hints = 0;                 // số chữ cái đã gợi cho câu này
    $("#q-hint").hidden = true;
    $("#q-hint").innerHTML = "";
    session.teaching = false;
    session.graded = false;

    // Chua gap bao gio -> day, dung do.
    if (w.reps === 0 && session.learning[w.id] === undefined) return showTeachCard(w);

    $("#q-opts").innerHTML = "";
    $("#q-type-row").hidden = true;
    $("#q-input").value = "";
    $("#q-sub").textContent = "";

    var others = state.words.filter(function (x) { return x.id !== w.id; });
    var canType = !!w.ex && formsRegex(w.word).test(w.ex);
    var kinds = [];
    if (others.length >= 3) kinds.push("mc-vi", "mc-en");
    if (canType) kinds.push("type", "type");
    if (!kinds.length) kinds.push("reveal");
    if (session.dir === "en-vi") kinds = kinds.filter(function (k) { return k !== "mc-en"; });
    if (session.dir === "vi-en") kinds = kinds.filter(function (k) { return k !== "mc-vi"; });
    if (!kinds.length) kinds = others.length >= 3 ? ["mc-vi"] : ["type"];

    /* =====================================================================
       ĐỘ KHÓ TRUY HỒI TĂNG DẦN THEO HỘP

       Bắt gõ chính tả một từ vừa gặp lần đầu chỉ làm người học nản và bỏ.
       Nhưng cứ cho chọn 1 trong 4 mãi thì mãi chỉ NHẬN RA từ chứ không bao
       giờ TỰ BẬT RA được nó khi nói. Nên nâng dần đòi hỏi theo mức thành thạo:

         hộp 1–2  nhận diện        chọn nghĩa trong 4 đáp án
         hộp 3–4  gợi nhớ có tựa   điền từ vào chỗ trống trong câu
         hộp 5    tự sản sinh      thấy nghĩa tiếng Việt, tự bật ra từ tiếng Anh

       Đây là hiệu ứng generation: càng phải tự tạo ra câu trả lời thì dấu vết
       nhớ càng sâu — nhưng chỉ đúng khi người học đã đủ vốn để tạo ra được.
       ===================================================================== */
    function preferredKinds(level) {
      if (level <= 2) return ["mc-vi", "mc-en", "type"];
      if (level <= 4) return ["type", "mc-en", "mc-vi"];
      return ["mc-en", "type", "mc-vi"];
    }
    var kind = session.forceKind;
    if (!kind) {
      var wanted = preferredKinds(w.level).filter(function (k) { return kinds.indexOf(k) > -1; });
      // Vẫn để 1 phần 4 cơ hội cho kiểu khác, tránh việc đoán trước được đề bài
      kind = (wanted.length && Math.random() > 0.25)
        ? wanted[0]
        : kinds[Math.floor(Math.random() * kinds.length)];
    }
    if (kind === "listen" && !speech.supported) kind = kinds[0];
    session.qKind = kind;

    // Dictation: sound first, spelling second. Nothing on screen gives the
    // word away, so the only route to the answer is through the ear.
    if (kind === "listen") {
      $("#q-prompt").textContent = "Type what you hear";
      $("#q-subject").className = "quiz-subject";
      $("#q-subject").innerHTML =
        '<button type="button" class="listen-orb" id="listen-orb" aria-label="Play the word again">' +
        '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg></button>' +
        '<p class="listen-hint">Tap the speaker to hear it again</p>';
      $("#q-sub").textContent = w.pos + "  ·  " + (w.word.split(/\s+/).length > 1 ? w.word.split(/\s+/).length + " words" : w.word.length + " letters");
      $("#q-type-row").hidden = false;
      $("#q-input").placeholder = "Spell the word you heard";
      session.correctText = w.word;
      setTimeout(function () {
        speak(w.word, $("#listen-orb"));
        $("#q-input").focus();
      }, 260);
      return;
    }

    $("#q-input").placeholder = "Type the missing word";
    if (kind === "type") {
      $("#q-prompt").textContent = "Fill in the blank";
      var blanked = esc(w.ex).replace(formsRegex(w.word, "ig"), '<span class="blank">_____</span>');
      $("#q-subject").className = "quiz-subject small";
      $("#q-subject").innerHTML = blanked;
      $("#q-sub").textContent = w.vi + "  ·  " + w.pos;
      $("#q-type-row").hidden = false;
      setTimeout(function () { $("#q-input").focus(); }, 60);
      return;
    }

    var pool, correctText, subject, sub = "";
    if (kind === "mc-vi") {
      $("#q-prompt").textContent = "What does it mean?";
      subject = w.word; sub = w.ipa || "";
      // Tu dang hien tren man hinh roi, nghe them chi giup nho mat chu gan
      // voi am thanh - khong he lam lo dap an (dap an la nghia tieng Viet).
      $("#q-audio").hidden = !speech.supported;
      correctText = w.vi;
      pool = pickDistractors(w, others, "vi").concat([w.vi]);
      $("#q-subject").className = "quiz-subject";
    } else {
      $("#q-prompt").textContent = "Which word fits this meaning?";
      subject = w.vi; sub = w.pos;
      correctText = w.word;
      pool = pickDistractors(w, others, "word").concat([w.word]);
      $("#q-subject").className = "quiz-subject small";
    }
    $("#q-subject").textContent = subject;
    // mc-vi: dòng phụ là phiên âm của chính từ đang hỏi → cho bấm để tách âm
    $("#q-sub").innerHTML = kind === "mc-vi" ? ipaLink(w.ipa, w.word) : esc(sub);

    var opts = shuffle(pool);
    $("#q-opts").innerHTML = opts.map(function (t, i) {
      return '<button class="opt" data-val="' + esc(t) + '"><span class="opt-key">' + (i + 1) + "</span><span>" + esc(t) + "</span></button>";
    }).join("");
    stagger($$("#q-opts .opt"), 4);
    session.correctText = correctText;
  }

  function pickDistractors(w, others, field) {
    var samePos = shuffle(others.filter(function (x) { return x.pos === w.pos && x[field] && x[field] !== w[field]; }));
    var rest = shuffle(others.filter(function (x) { return samePos.indexOf(x) < 0 && x[field]; }));
    return samePos.concat(rest).slice(0, 3).map(function (x) { return x[field]; });
  }

  /* Tra loi xong KHONG cham diem ngay. May chi biet dung hay sai, con ban moi
     biet minh nho chac hay vua doan mo. Hien dap an roi de ban tu cham bang
     dung bon nut cua flashcard - nho vay quiz va flashcard nuoi chung mot
     thuat toan, va mot cau doan trung khong con day tu di ca tuan. */
  function answerQuiz(correct, chosenEl) {
    if (session.answered) return;
    session.answered = true;
    var w = session.item.word;

    $$("#q-opts .opt").forEach(function (b) {
      b.disabled = true;
      if (b.dataset.val === session.correctText) b.classList.add("correct");
    });
    if (!correct && chosenEl) chosenEl.classList.add("wrong");
    $("#q-input").disabled = true;
    $("#q-check").disabled = true;
    $("#q-dunno").hidden = true;

    /* Gõ ra được nhờ gợi chữ thì vẫn là đúng, nhưng không phải nhớ trọn:
       gợi ít (≤ ¼ số chữ — thường chỉ là sai chính tả) → gợi ý Hard; gợi
       nhiều → gợi ý Again, vì thực ra là chưa nhớ ra. Bấm nút nào vẫn do bạn. */
    var hints = correct ? (session.hints || 0) : 0;
    var letters = (session.correctText || w.word).replace(/[^a-z0-9]/gi, "").length || 1;
    var suggest = !correct ? "again" : !hints ? "good" : hints / letters <= 0.25 ? "hard" : "again";
    $("#q-hint").hidden = true;
    $("#q-verdict").innerHTML =
      '<div class="verdict ' + (correct ? "ok" : "no") + (hints ? " hinted" : "") + '">' +
        '<span class="vi-mark">' + (correct
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>') + "</span>" +
        "<div style='flex:1'><b>" + (correct ? (hints ? "Correct, with " + hints + (hints === 1 ? " letter" : " letters") + " hinted" : "Correct")
          : "The answer is " + esc(session.correctText || w.word)) + "</b>" +
        "<p>" + esc(w.word) + (w.ipa ? " " + esc(w.ipa) + " " : " ") + "&middot; " + esc(w.vi) + "</p>" +
        (w.ex ? '<div class="ex">' + highlight(w.ex, w.word) +
          (w.exVi ? '<div class="ex-vi">' + esc(w.exVi) + "</div>" : "") + "</div>" : "") +
        "</div>" +
        (speech.supported ? '<div class="verdict-audio">' +
          '<button class="icon-btn speak" data-act="speak-word" title="Play the word" aria-label="Play the word">' + ICON.speak + "</button>" +
          (w.ex ? '<button class="icon-btn speak" data-act="speak-ex" title="Play the sentence" aria-label="Play the sentence">' + ICON.speakEx + "</button>" : "") +
        "</div>" : "") +
      "</div>";

    ["again", "hard", "good", "easy"].forEach(function (g) {
      $("#qg-" + g + "-t").textContent = gradeHint(w, g);
    });
    // Goi y nut hop ly nhat, nhung quyet dinh van la cua nguoi hoc.
    $$("#q-grades .grade").forEach(function (b) {
      b.classList.toggle("is-suggested", b.dataset.grade === suggest);
    });
    $("#q-grades").hidden = false;
    renderChrome();
  }

  function gradeQuiz(grade) {
    if (!session.answered || session.graded) return;
    session.graded = true;
    var w = session.item.word;
    var before = w.level;
    var res = recordAnswer(w, grade);
    gradeBadge(res, w, before);
    session.pos++;
    saveSessionState();
    renderChrome();
    setTimeout(nextItem, 130);
  }

  /* DAY TRUOC, DO SAU.
     Nem mot tu chua gap bao gio vao cau trac nghiem thi nguoi hoc chi co nuoc
     doan. Doan trung thi tu leo hop oan, doan truot thi bi danh dau la kho -
     ca hai deu lam hong du lieu va lam nan. Tu moi duoc xem tron ven mot lan
     da, roi moi quay lai duoi dang cau hoi o cuoi buoi. */
  function showTeachCard(w) {
    $("#q-prompt").textContent = "New word — read it first";
    $("#q-subject").className = "quiz-subject";
    $("#q-subject").textContent = w.word;
    $("#q-sub").innerHTML = ipaLink(w.ipa, w.word) + (w.ipa && w.pos ? "  \u00b7  " : "") + esc(w.pos || "");
    $("#q-opts").innerHTML = "";
    $("#q-type-row").hidden = true;
    $("#q-dunno").hidden = true;
    $("#q-grades").hidden = true;
    $("#q-verdict").innerHTML =
      '<div class="verdict ok" style="background:var(--surface-2)">' +
        "<div style='flex:1'><b style='color:var(--ink)'>" + esc(w.vi) + "</b>" +
        (w.en ? "<p>" + esc(w.en) + "</p>" : "") +
        (w.ex ? '<div class="ex">' + highlight(w.ex, w.word) +
          (w.exVi ? '<div class="ex-vi">' + esc(w.exVi) + "</div>" : "") + "</div>" : "") +
        "</div>" +
        (speech.supported ? '<div class="verdict-audio">' +
          '<button class="icon-btn speak" data-act="speak-word" title="Play the word" aria-label="Play the word">' + ICON.speak + "</button>" +
          (w.ex ? '<button class="icon-btn speak" data-act="speak-ex" title="Play the sentence" aria-label="Play the sentence">' + ICON.speakEx + "</button>" : "") +
        "</div>" : "") +
      "</div>";
    $("#q-teach-wrap").hidden = false;
    session.teaching = true;
    if (speech.supported) setTimeout(function () { speak(w.word, null); }, 260);
    // Nghe xong thì nói theo — lúc gặp từ lần đầu là lúc sửa phát âm rẻ nhất.
    pronAttach($("#q-pron"), w, { open: true });
  }

  function finishTeach() {
    if (!session.teaching || session.graded) return;
    session.graded = true;
    session.teaching = false;
    var w = session.item.word;
    var res = recordAnswer(w, "good");
    if (res.learning) floatBadge("Seen — you'll be asked again later this session");
    session.pos++;
    saveSessionState();
    renderChrome();
    setTimeout(nextItem, 130);
  }

  function finishSession() {
    pronDetach();
    clearSessionState();
    // Làm hết phiên quiz/nghe của bộ đang học mới tính là xong bước đó.
    if (session.step) markStep(session.round, session.step);
    var s = session.stats;
    var recalls = s.n - (s.first || 0);   // lượt thật sự phải nhớ lại
    var acc = recalls ? Math.round(s.ok / recalls * 100) : 0;
    $("#stage-flash").hidden = true;
    $("#stage-quiz").hidden = true;
    $("#stage-done").hidden = false;
    $("#stage-done").classList.remove("stage-in");
    void $("#stage-done").offsetWidth;
    $("#stage-done").classList.add("stage-in");
    $("#prog-bar").style.width = "100%";
    $("#prog-text").textContent = s.n + " / " + s.n;
    $("#sum-acc").dataset.v = 0;
    if (recalls) countTo($("#sum-acc"), acc, "%");
    else $("#sum-acc").textContent = "—";
    $("#sum-line").textContent = recalls
      ? s.ok + " of " + recalls + " recalled correctly" + (s.first ? " · " + s.first + " new words seen for the first time" : "")
      : s.n ? "All " + s.n + " were new words — nothing to recall yet" : "No cards reviewed";
    countTo($("#sum-count"), s.n);
    countTo($("#sum-up"), s.up);
    countTo($("#sum-down"), s.down);
    // Nút chính dẫn thẳng sang bước kế của bộ đang học (dayFlow).
    var flow = dayFlow(speech.supported), due = dueWords().length, left = flow.left;
    var nextBtn = $("#sum-again");
    nextBtn.dataset.next = flow.next || "";
    nextBtn.hidden = !flow.next;
    nextBtn.textContent = flowCta(flow);
    $("#sum-next").textContent = left
      ? left + (left === 1 ? " word is" : " words are") + " left in today's plan."
      : flow.next === "quiz" ? "Step 1 of 3 done — next, a quiz on today's " + flow.set.length + " words."
      : flow.next === "listen" ? "Step 2 of 3 done — last, listen and type today's " + flow.set.length + " words."
      : flow.next === "nextset" ? "All three steps done. Start the next set whenever you like — reviews keep their dates."
      : due
        ? "Today's plan is done. The other " + due + " can wait for the next few days."
        : "Nothing else is due today. Tomorrow: " + state.words.filter(function (w) { return w.due === dayOffsetKey(1); }).length + " words.";
    session.active = false;
    document.body.classList.remove("in-session");
    renderChrome();
  }

