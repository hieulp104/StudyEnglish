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
      "Load the Technology deck?",
      "This replaces everything in your vault with the 133 Technology words for IELTS Speaking, spread over 15 days so they do not all fall due at once.",
      "Load 133 words",
      function () {
        seed(); $("#dlg-data").close(); toast("133 Technology words loaded"); go("today");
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
  $("#start-quiz").addEventListener("click", function () { quickStart("quiz"); });
  $("#start-listen").addEventListener("click", function () { quickStart("listen"); });
  function quickStart(mode) {
    var due = dueWords();
    var pool = due.length ? due : activeWords();
    if (!pool.length) { toast("Add a word first"); return; }
    // Phiên không dài quá phần còn lại của kế hoạch ngày; xong kế hoạch thì
    // vẫn cho ôn tiếp, chỉ nói rõ đó là phần làm thêm.
    var left = planLeft();
    if (!due.length) toast("Nothing due — reviewing ahead of schedule");
    else if (!left) toast("Today's plan is done — this one is extra");
    startSession(mode, { pool: pool, limit: left ? Math.min(20, left) : 20, capNew: true, dir: $("#dir-pick").value || "en-vi" });
  }
  $("#topic-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-topic]"); if (!b) return;
    var tag = b.dataset.topic;
    var pool = activeWords().filter(function (w) { return w.tags.indexOf(tag) > -1; });
    var dueIn = pool.filter(isDue);
    startSession("flash", { pool: dueIn.length ? dueIn : pool, limit: 20, capNew: true });
  });

  // Review setup
  $("#mode-group").addEventListener("click", function (e) {
    var b = e.target.closest("[data-mode]"); if (!b) return;
    setup.mode = b.dataset.mode;
    $$("#mode-group .mode-card").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
  });
  ["#scope-pick", "#tag-pick"].forEach(function (s) { $(s).addEventListener("change", updateScopeNote); });
  $("#begin-btn").addEventListener("click", function () { startSession(setup.mode); });
  $("#exit-session").addEventListener("click", function () {
    if (session.stats.n > 0) toast("Session ended — " + session.stats.n + " reviews saved");
    endSession(); go("today");
  });
  $("#sum-home").addEventListener("click", function () { endSession(); go("today"); });
  $("#sum-again").addEventListener("click", function () { quickStart(session.mode || "flash"); });

  // Flashcard
  $("#reveal-btn").addEventListener("click", flip);
  $("#fc-speak").addEventListener("click", function (e) { e.stopPropagation(); speak(session.item.word.word, this); });
  $("#fc-speak-ex").addEventListener("click", function (e) { e.stopPropagation(); speak(session.item.word.ex, this); });
  $("#fc-mic").addEventListener("click", function (e) { e.stopPropagation(); pronToggle(); });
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
  $("#q-type-row").addEventListener("submit", function (e) {
    e.preventDefault();
    if (session.answered) return;
    var val = $("#q-input").value.trim().toLowerCase();
    if (!val) return;
    var target = session.item.word.word.toLowerCase();
    session.correctText = session.item.word.word;
    answerQuiz(val === target || (target.length > 5 && val === target.replace(/s$/, "")), null);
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
    if (session.item && session.item.kind === "flash") {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!session.flipped) flip();
      } else if (!typing && ["1", "2", "3", "4"].indexOf(e.key) > -1 && session.flipped) {
        e.preventDefault();
        gradeCard(["again", "hard", "good", "easy"][parseInt(e.key, 10) - 1]);
      } else if (!typing && (e.key === "s" || e.key === "S")) {
        speak(session.item.word.word, $("#fc-speak"));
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
    if (e.key === "Escape") { endSession(); go("today"); }
  });

