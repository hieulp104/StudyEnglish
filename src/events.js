  /* =========================================================================
     11. EVENTS
     ========================================================================= */
  $$(".nav-item").forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.view); }); });

  $("#theme-btn").addEventListener("click", function () {
    state.settings.theme = effectiveDark() ? "light" : "dark";
    applyTheme(); save();
  });
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onMQ = function () { if (state.settings.theme === "system") applyTheme(); };
    if (mq.addEventListener) mq.addEventListener("change", onMQ); else if (mq.addListener) mq.addListener(onMQ);
  }

  $("#voice-pick").addEventListener("change", function () {
    speech.current = speech.voices.filter(function (v) { return v.name === this.value; }.bind(this))[0] || null;
    // Đã tự tay chọn thì giữ đúng giọng này, không tự nâng lên giọng "tốt nhất" nữa
    state.settings.voice = this.value; state.settings.voicePicked = true; save();
    speak("Recall vault", null);
  });

  $("#stat-vault").addEventListener("click", function () { go("vault"); });
  $("#add-btn").addEventListener("click", function () { openWord(null); });
  $("#add-btn-2").addEventListener("click", function () { openWord(null); });
  $("#data-btn").addEventListener("click", openData);
  $("#data-btn-2").addEventListener("click", openData);
  $("#word-form").addEventListener("submit", submitWord);
  $("#del-word").addEventListener("click", function () {
    var w = wordById(editingId); if (!w) return;
    $("#dlg-word").close();
    confirmThen("Delete this word?", "“" + w.word + "” and its whole review history will be removed. This cannot be undone.", "Delete", function () {
      state.words = state.words.filter(function (x) { return x.id !== editingId; });
      save(); toast("Deleted"); go(currentView);
    });
  });
  $$("[data-close]").forEach(function (b) { b.addEventListener("click", function () { b.closest("dialog").close(); }); });

  $("#copy-json").addEventListener("click", function () {
    var box = $("#export-box");
    box.select();
    var done = function () { $("#copy-note").textContent = "Copied — paste it into a .json file"; toast("Backup copied to clipboard"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(done, function () { try { document.execCommand("copy"); done(); } catch (e) { $("#copy-note").textContent = "Press Ctrl+C to copy the selection"; } });
    } else {
      try { document.execCommand("copy"); done(); } catch (e) { $("#copy-note").textContent = "Press Ctrl+C to copy the selection"; }
    }
  });
  $("#download-json").addEventListener("click", downloadBackup);
  $("#snap-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-restore]"); if (!b) return;
    confirmThen(
      "Restore this snapshot?",
      "The vault goes back to the " + b.dataset.n + " words saved on " + b.dataset.when + ". What you have now is snapshotted first, so this can be undone.",
      "Restore",
      function () { restoreSnapshot(b.dataset.restore); }
    );
  });
  $("#phone-rotate").addEventListener("click", function () {
    confirmThen(
      "Make a new phone code?",
      "Phones that signed in with the old code will be asked for the new one.",
      "New code",
      function () {
        fetch(API + "/access", { method: "POST" }).then(readJSON).then(function (a) {
          showAccess(a); toast("New code ready");
        }, function (err) { toast("Couldn't make a new code: " + err.message); });
      }
    );
  });
  $("#import-file").addEventListener("change", function () {
    var f = this.files && this.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () { $("#import-box").value = String(r.result); $("#err-import").textContent = "File loaded — choose Merge or Replace."; };
    r.readAsText(f);
  });
  $("#import-merge").addEventListener("click", function () { doImport(false); });
  $("#import-replace").addEventListener("click", function () {
    confirmThen("Replace the whole vault?", "Your current " + state.words.length + " words and study history will be overwritten by the backup.", "Replace", function () { doImport(true); });
  });
  $("#reset-demo").addEventListener("click", function () {
    confirmThen(
      "Load the First Job deck?",
      "This replaces everything in your vault with " + STARTER_COUNT + " workplace phrases from Starting Your First Job (B1\u2013C1). B1 opens today, B2 tomorrow and C1 the day after.",
      "Load " + STARTER_COUNT + " phrases",
      function () {
        seed(); $("#dlg-data").close(); toast(STARTER_COUNT + " First Job phrases loaded"); go("today");
      }
    );
  });
  // Bắt đầu từ con số không — dọn bộ từ mẫu để nhường chỗ cho từ của chính mình.
  // Lịch sử học bị xoá theo, vì giữ lại streak của một kho rỗng là nói dối.
  $("#clear-all").addEventListener("click", function () {
    confirmThen(
      "Delete every word?",
      "All " + state.words.length + " words and your whole study history will be removed. Download a backup first if you want them back.",
      "Delete everything",
      function () {
        state.words = []; state.log = {}; state.best = 0;
        markReplace(true);   // server chặn mọi lệnh làm rỗng kho trừ khi nói thẳng là cố ý
        save(); $("#dlg-data").close(); toast("Vault is empty — add your first word"); go("vault");
      }
    );
  });

  // Từ đã rút vẫn nằm trong kho, chỉ là không bao giờ hiện ra ôn nữa. Xoá hẳn
  // là việc một chiều nên phải do người dùng bấm, không tự động.
  $("#purge-retired").addEventListener("click", function () {
    var n = retiredWords().length;
    confirmThen(
      "Delete " + n + " retired words?",
      "These are words you rated Easy three times in a row. They are already out of your reviews — deleting removes them from the vault for good.",
      "Delete " + n,
      function () {
        state.words = activeWords();
        save(); $("#dlg-data").close(); toast(n + " retired words deleted"); go("vault");
      }
    );
  });

  // Today shortcuts
  $("#resume-session").addEventListener("click", resumeSession);
  $("#start-flash").addEventListener("click", function () { quickStart("flash"); });
  $("#start-quiz").addEventListener("click", function () { startStep("quiz"); });
  $("#start-listen").addEventListener("click", function () { startStep("listen"); });
  $("#next-set").addEventListener("click", function () { runFlowStep("nextset"); });

  /* Bước 2 (quiz) và 3 (listening): hỏi lại đúng bộ đang học, trọn bộ, rồi
     đánh dấu bước xong (finishSession → markStep). Ngày trống thì không có bộ
     nào — hai nút này thành luyện thêm như flashcards. */
  function startStep(kind) {
    var flow = dayFlow(speech.supported);
    if (flowIdle(flow)) return quickStart(kind);
    if (!flow.done[0]) { toast("Finish step 1 first — flashcards for today's words"); return; }
    if (kind === "listen" && !flow.done[1]) { toast("Do the quiz first, then the listening drill"); return; }
    startSession(kind, { pool: flow.set, limit: flow.set.length, step: kind, round: flow.round });
  }

  /* Làm bước kế tiếp mà dayFlow chỉ ra — dùng chung cho trang chủ và màn tổng kết. */
  function runFlowStep(next) {
    if (next === "quiz" || next === "listen") return startStep(next);
    if (next === "nextset") {
      var ns = pullNextSet();
      // Bấm từ màn tổng kết phiên thì dọn màn đó trước khi về trang chủ.
      if (!session.active && !$("#review-session").hidden) endSession(true);
      if (!ns) { toast("No more new sets — just reviews from here"); go("today"); return; }
      toast((ns.label ? ns.label + " · " : "") + ns.words.length + " new words moved to today");
      go("today");
      return;
    }
    quickStart(next === "flash" ? "flash" : session.mode || "flash");
  }
  function quickStart(mode) {
    var due = dueWords();
    // Hết từ đến hạn thì ôn trước hạn những từ ĐÃ HỌC. Từ mới của các ngày sau
    // (B2 mai, C1 ngày kia) để yên đúng ngày của nó — kéo ra lúc này là dạy
    // trước bài ngày mai mà người học không hề chọn. Muốn học trước thì bấm
    // chip chủ đề. Kho chưa học từ nào thì mới lấy từ mới.
    var seen = activeWords().filter(function (w) { return w.reps > 0; });
    var pool = due.length ? due : (seen.length ? seen : activeWords());
    // Ôn những từ chưa tới hạn là luyện thêm: nhớ đúng thì lịch giữ nguyên.
    var practice = !due.length && seen.length;
    if (!pool.length) { toast("Add a word first"); return; }
    // Phiên không dài quá phần còn lại của kế hoạch ngày; xong kế hoạch thì
    // vẫn cho ôn tiếp, chỉ nói rõ đó là phần làm thêm.
    var left = planLeft();
    if (practice) toast("Nothing due — practice only, your review dates stay put");
    else if (!due.length) toast("Nothing due — reviewing ahead of schedule");
    else if (!left) toast("Today's plan is done — this one is extra");
    startSession(mode, { pool: pool, limit: left ? Math.min(20, left) : 20, capNew: true });
  }
  $("#topic-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-topic]"); if (!b) return;
    var tag = b.dataset.topic;
    var pool = activeWords().filter(function (w) { return w.tags.indexOf(tag) > -1; });
    var dueIn = pool.filter(isDue);
    // Cùng luật với quickStart: hết từ đến hạn thì ôn trước những từ ĐÃ HỌC của
    // chủ đề này. Chỉ khi chủ đề chưa học từ nào (vd. bấm chip C1 lúc mới xong
    // B1) mới là học trước bài mới — người học đã tự chọn đúng chủ đề đó.
    var seenIn = pool.filter(function (w) { return w.reps > 0; });
    startSession("flash", { pool: dueIn.length ? dueIn : (seenIn.length ? seenIn : pool), limit: 20, capNew: true });
  });

  // Review setup — kiểu ôn chọn lần trước được nhớ lại (pref "mode")
  $("#mode-group").addEventListener("click", function (e) {
    var b = e.target.closest("[data-mode]"); if (!b) return;
    setup.mode = b.dataset.mode;
    setPref("mode", setup.mode);
    $$("#mode-group .mode-card").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
    syncPrefs();
    updateScopeNote();
  });
  ["#scope-pick", "#tag-pick"].forEach(function (s) { $(s).addEventListener("change", updateScopeNote); });
  $("#begin-btn").addEventListener("click", function () { startSession(setup.mode); });

  /* Tuỳ chọn thẻ — một bộ nghe chung cho khung trên trang Review, hộp thoại
     trong phiên và ô Order (mọi điều khiển có data-pref). */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-pref]");
    if (b && b.dataset.pref === "dir") setDir(b.dataset.val);
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (!el.dataset || !el.dataset.pref) return;
    var k = el.dataset.pref;
    setPref(k, el.type === "checkbox" ? el.checked : el.value);
    syncPrefs();
    // Bật/tắt phân loại giữa chừng: chỉ đổi cụm nút, thẻ đang lật vẫn giữ nguyên
    if (k === "track" && session.active && session.mode === "practice") pcControls();
  });

  // Thanh phiên ôn: đổi chiều thẻ, mở hộp tuỳ chọn
  $("#dir-chip").addEventListener("click", cycleDir);
  $("#opts-btn").addEventListener("click", function () { syncPrefs(); $("#dlg-opts").showModal(); });
  $("#pc-shuffle").addEventListener("click", function () { $("#dlg-opts").close(); pcShuffle(); });

  /* Thoát phiên (nút × và Esc). Practice cards quay về chỗ đã mở nó (Review
     hoặc Vocabulary); phiên chấm điểm về Today như trước. */
  function leaveSession() {
    var practice = session.mode === "practice";
    if (!practice && session.stats.n > 0) toast("Session ended — " + session.stats.n + " reviews saved");
    var back = practice ? session.from || "review" : "today";
    endSession(true);
    go(back);
  }
  $("#exit-session").addEventListener("click", leaveSession);
  $("#sum-home").addEventListener("click", function () { endSession(); go("today"); });

  /* Bấm chuột vào một nút trong phiên thì thả focus ra ngay. Không thế thì
     nút còn giữ focus, và phím Space kế tiếp sẽ "bấm" lại nó (ví dụ bấm Know
     bằng chuột rồi nhấn Space để lật → lại xếp thẻ sau vào Know). Dùng bàn
     phím (detail = 0) thì giữ nguyên focus. */
  $("#review-session").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b && e.detail > 0) b.blur();
  });

  // Bấm vào thẻ để lật. Practice cards lật qua lật lại; Flashcards chỉ lật một chiều.
  $("#flip").addEventListener("click", function (e) {
    if (!session.active || e.target.closest("button, a, input")) return;
    if (session.mode === "practice") {
      if (Date.now() - (session.pcDragAt || 0) > 350) pcFlip();
    } else flip();
  });

  // Practice cards
  pcBindSwipe();
  $("#pc-left").addEventListener("click", function (e) { ripple(this, e); pcLeft(); });
  $("#pc-right").addEventListener("click", function (e) { ripple(this, e); pcRight(); });
  $("#pc-undo").addEventListener("click", pcUndo);
  $("#pd-again").addEventListener("click", pcAgain);
  $("#pd-restart").addEventListener("click", pcRestart);
  $("#pd-swap").addEventListener("click", pcSwap);
  $("#pd-hard").addEventListener("click", pcFlagHard);
  $("#pd-done").addEventListener("click", pcDone);
  // Trang Vocabulary: học đúng danh sách đang lọc, giữ nguyên thứ tự đang xếp
  $("#vault-practice").addEventListener("click", function () {
    var list = filteredWords();
    if (!list.length) return;
    startSession("practice", { pool: list, limit: list.length, order: "keep", from: "vault" });
  });
  // Nút chính ở màn tổng kết: đi tiếp đúng bước kế của bộ đang học.
  $("#sum-again").addEventListener("click", function () { runFlowStep(this.dataset.next || "flash"); });

  // Flashcard
  $("#reveal-btn").addEventListener("click", flip);
  $("#fc-speak").addEventListener("click", function (e) { e.stopPropagation(); speak(session.item.word.word, this); });
  $("#fc-speak-ex").addEventListener("click", function (e) { e.stopPropagation(); speak(session.item.word.ex, this); });
  $("#fc-mic").addEventListener("click", function (e) { e.stopPropagation(); pronToggle(); });
  // Mặt sau của thẻ Việt → Anh: loa và micro cho chính từ vừa lộ ra
  $("#fc-speak-back").addEventListener("click", function (e) { e.stopPropagation(); if (session.item) speak(session.item.word.word, this); });
  $("#fc-mic-back").addEventListener("click", function (e) { e.stopPropagation(); pronToggle(); });
  $("#fc-grades").addEventListener("click", function (e) {
    var b = e.target.closest("[data-grade]");
    if (b) { ripple(b, e); gradeCard(b.dataset.grade); }
  });
  $("#fc-tags").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b || !session.item) return;
    var w = session.item.word;
    if (b.dataset.act === "fav-card") { w.fav = !w.fav; b.classList.toggle("is-on", w.fav); }
    if (b.dataset.act === "hard-card") { w.hard = !w.hard; b.classList.toggle("is-on", w.hard); }
    save();
  });

  // Quiz
  $("#q-opts").addEventListener("click", function (e) {
    var b = e.target.closest(".opt"); if (!b || session.answered) return;
    ripple(b, e);
    answerQuiz(b.dataset.val === session.correctText, b);
  });
  $("#q-subject").addEventListener("click", function (e) {
    if (e.target.closest("#listen-orb") && session.item) speak(session.item.word.word, $("#listen-orb"));
  });
  /* GÕ SAI THÌ GỢI TỪNG CHỮ, KHÔNG LỘ ĐÁP ÁN
     Giữ nguyên phần đã gõ đúng, thêm đúng MỘT chữ cái ngay sau chỗ sai đầu
     tiên, rồi để người học tự gõ tiếp. Tự bật ra được phần còn lại mới là
     nhớ; đọc đáp án thì chỉ là nhận ra. Không gõ nổi nữa thì vẫn có nút
     "I don't know". Số chữ đã gợi quyết định nút chấm được gợi ý (answerQuiz). */
  function normTyped(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  $("#q-type-row").addEventListener("submit", function (e) {
    e.preventDefault();
    if (session.answered) return;
    var input = $("#q-input");
    // Ô trống mà vẫn bấm Check = "không nhớ chữ nào" → gợi chữ cái đầu tiên.
    var val = normTyped(input.value);
    var target = normTyped(session.item.word.word);
    session.correctText = session.item.word.word;
    if (val === target || (target.length > 5 && val === target.replace(/s$/, ""))) return answerQuiz(true, null);

    var p = 0;                                   // độ dài phần đúng tính từ đầu
    while (p < val.length && p < target.length && val.charAt(p) === target.charAt(p)) p++;
    // Gợi một dấu cách hay gạch nối chẳng giúp nhớ gì — kèm luôn chữ cái sau nó.
    var add = target.charAt(p);
    while (add && !/[a-z0-9]$/.test(add) && p + add.length < target.length) add += target.charAt(p + add.length);
    session.hints = (session.hints || 0) + 1;
    input.value = target.slice(0, p) + add;
    input.focus();
    try { input.setSelectionRange(input.value.length, input.value.length); } catch (err) { /* bỏ qua */ }

    var wrong = val.slice(p), shown = add.replace(/^[^a-z0-9]+/, "");
    $("#q-hint").innerHTML =
      '<span class="th-try"><span class="th-ok">' + esc(target.slice(0, p)) + "</span>" +
        (wrong ? "<s>" + esc(wrong) + "</s>" : "") + "</span>" +
      '<span class="th-msg">' + (shown
        ? "Next letter <b>" + esc(shown) + "</b> added — keep typing."
        : "Extra letters removed — check again.") + "</span>";
    $("#q-hint").hidden = false;
  });
  $("#q-verdict").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b || !session.item) return;
    var w = session.item.word;
    if (b.dataset.act === "speak-word") speak(w.word, b);
    if (b.dataset.act === "speak-ex") speak(w.ex || w.word, b);
  });
  $("#q-speak").addEventListener("click", function () {
    if (session.item) speak(session.item.word.word, this);
  });
  $("#q-grades").addEventListener("click", function (e) {
    var b = e.target.closest("[data-grade]");
    if (b) { ripple(b, e); gradeQuiz(b.dataset.grade); }
  });
  $("#q-teach-ok").addEventListener("click", finishTeach);
  // Khong bat ai phai doan bua. Bam nut nay la thu that, va app ghi dung nhu the.
  $("#q-dunno").addEventListener("click", function () {
    if (session.answered) return;
    answerQuiz(false, null);
  });

  // Bảng phiên âm. Một bộ nghe chung cho cả trang: phiên âm nằm ở thẻ ôn,
  // quiz, danh sách từ — đều là HTML vẽ lại liên tục nên gắn từng nút không xuể.
  document.addEventListener("click", function (e) {
    var link = e.target.closest(".ipa-link");
    if (link) { e.stopPropagation(); openIpa(link.dataset.ipa, link.dataset.word); return; }
    var say = e.target.closest("[data-say]");
    if (say && say.dataset.say) speak(say.dataset.say, say);
  });
  $("#ipa-chart").addEventListener("click", function () { $("#dlg-ipa").close(); go("sounds"); });

  // Vault interactions
  $("#vault-list").addEventListener("click", function (e) {
    var act = e.target.closest("[data-act]");
    var sortBtn = e.target.closest("[data-sort]");
    if (sortBtn) { $("#f-sort").value = sortBtn.dataset.sort === "az" && $("#f-sort").value === "az" ? "za" : sortBtn.dataset.sort; renderVault(true); return; }
    if (!act) return;
    if (act.dataset.act === "add") { openWord(null); return; }
    if (act.dataset.act === "clear") {
      $("#q-search").value = ""; $("#f-tag").value = ""; $("#f-pos").value = ""; $("#f-flag").value = "";
      renderVault(true); return;
    }
    var row = act.closest(".row"); if (!row) return;
    var w = wordById(row.dataset.id); if (!w) return;
    if (act.dataset.act === "speak") speak(w.word, act);
    if (act.dataset.act === "fav") { w.fav = !w.fav; act.classList.toggle("is-on", w.fav); act.setAttribute("aria-pressed", String(w.fav)); save(); }
    if (act.dataset.act === "hard") { w.hard = !w.hard; act.classList.toggle("is-on", w.hard); act.setAttribute("aria-pressed", String(w.hard)); save(); }
    if (act.dataset.act === "edit") openWord(w.id);
    if (act.dataset.act === "del") {
      confirmThen("Delete “" + w.word + "”?", "The word and its review history will be removed. This cannot be undone.", "Delete", function () {
        state.words = state.words.filter(function (x) { return x.id !== w.id; });
        save(); toast("“" + w.word + "” deleted"); renderVault(true);
      });
    }
  });
  // Typing re-renders without the row cascade — a list that re-animates on
  // every keystroke reads as flicker, not motion.
  // Gõ nhanh thì chỉ vẽ lại một lần khi tay dừng — mỗi lần vẽ là dựng lại
  // HTML của cả trăm hàng.
  var searchTimer = null;
  $("#q-search").addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { renderVault(false); }, 90);
  });
  ["#f-tag", "#f-pos", "#f-flag", "#f-sort"].forEach(function (s) {
    $(s).addEventListener("change", function () { renderVault(true); });
  });

  // Keyboard
  document.addEventListener("keydown", function (e) {
    var tag = (e.target.tagName || "").toLowerCase();
    var typing = tag === "input" || tag === "textarea" || tag === "select";
    if (document.querySelector("dialog[open]")) return;

    if (!session.active || $("#review-session").hidden) {
      if (!typing && (e.key === "a" || e.key === "A")) { e.preventDefault(); openWord(null); }
      return;
    }
    // R = nói thử / dừng ghi âm, ở bất cứ thẻ nào đang có khung luyện nói
    if (!typing && !e.repeat && (e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && pronActive()) {
      e.preventDefault();
      pronToggle();
      return;
    }
    var plain = !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
    // D = đổi chiều thẻ, ở mọi kiểu ôn có mặt chữ (nghe chép thì không)
    if (plain && !e.repeat && (e.key === "d" || e.key === "D") && !$("#dir-chip").hidden) {
      e.preventDefault();
      cycleDir();
      return;
    }
    // S = nghe từ — trừ khi mặt trước đang là tiếng Việt: đọc lên là lộ đáp án
    var canSay = session.item && !(session.askVi && !session.flipped);
    if (session.mode === "practice") {
      if (e.key === "Escape") { leaveSession(); return; }
      // Đang đứng trên một nút (dùng Tab): Space / Enter là bấm nút đó
      if (!plain || (tag === "button" && (e.key === " " || e.key === "Enter"))) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); pcFlip(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); if (!e.repeat) pcRight(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); if (!e.repeat) pcLeft(); }
      else if (e.key === "Backspace" || e.key === "z" || e.key === "Z") { e.preventDefault(); if (pcTracking()) pcUndo(); }
      else if ((e.key === "s" || e.key === "S") && canSay) speak(session.item.word.word, session.askVi ? $("#fc-speak-back") : $("#fc-speak"));
      return;
    }
    if (session.item && session.item.kind === "flash") {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!session.flipped) flip();
      } else if (!typing && ["1", "2", "3", "4"].indexOf(e.key) > -1 && session.flipped) {
        e.preventDefault();
        gradeCard(["again", "hard", "good", "easy"][parseInt(e.key, 10) - 1]);
      } else if (plain && (e.key === "s" || e.key === "S") && canSay) {
        speak(session.item.word.word, session.askVi ? $("#fc-speak-back") : $("#fc-speak"));
      }
    } else if (session.item) {
      if (session.teaching && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); finishTeach(); }
      else if (session.answered && !typing && ["1", "2", "3", "4"].indexOf(e.key) > -1) {
        e.preventDefault();
        gradeQuiz(["again", "hard", "good", "easy"][parseInt(e.key, 10) - 1]);
      }
      else if (!session.answered && !typing && ["1", "2", "3", "4"].indexOf(e.key) > -1) {
        var opts = $$("#q-opts .opt");
        var b = opts[parseInt(e.key, 10) - 1];
        if (b) { e.preventDefault(); answerQuiz(b.dataset.val === session.correctText, b); }
      }
    }
    if (e.key === "Escape") leaveSession();
  });

