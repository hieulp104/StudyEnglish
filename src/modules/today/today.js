  function renderToday() {
    var due = dueWords();
    var h = new Date().getHours();
    $("#greeting").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("#today-date").textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    /* Khối lượng của ngày được chốt một lần rồi giữ nguyên, nên vòng tròn
       chỉ tiến chứ không bao giờ lùi. Làm thêm ngoài kế hoạch thì vượt 100%,
       và phần vượt được ghi riêng chứ không làm loãng con số chính. */
    var day = dayGoal();
    var goal = day.goal;
    var doneToday = day.done;
    var pct = goal ? Math.min(100, Math.round(doneToday / goal * 100)) : 100;
    var extra = Math.max(0, doneToday - goal);
    var C = 119.4;
    $("#ring-fg").style.strokeDashoffset = C - (C * pct / 100);
    $("#ring-pct").textContent = pct + "%";
    $("#day-ring").classList.toggle("is-done", due.length === 0 && doneToday > 0);
    $("#day-ring").title = goal
      ? "Kế hoạch hôm nay: " + doneToday + "/" + goal + " từ đã xong" + (extra ? " (+" + extra + " ngoài kế hoạch)" : "")
      : "Hôm nay không có từ nào đến hạn";

    countTo($("#due-num"), due.length);
    $("#due-num").classList.toggle("has-due", due.length > 0);
    $("#due-cap").textContent = due.length === 0
      ? "Nothing is due. Your intervals are doing the work — come back tomorrow, or add something new."
      : (due.length === 1 ? "word is due for review today." : "words are due for review today.");

    // Con số lớn gộp ba thứ rất khác nhau. Tách ra thì mới thấy vì sao nó
    // không về 0: từ mới mỗi ngày một đợt, từ quay lại đúng lịch, và từ đang
    // phải học lại vì bấm Again.
    var fresh   = due.filter(function (w) { return w.reps === 0; }).length;
    var relearn = due.filter(function (w) { return w.reps > 0 && w.level === 1; }).length;
    var back    = due.length - fresh - relearn;
    var meta = [];
    if (fresh)   meta.push('<span class="pill pill-new">' + fresh + " new today</span>");
    if (back)    meta.push('<span class="pill pill-due">' + back + " coming back</span>");
    if (relearn) meta.push('<span class="pill pill-relearn">' + relearn + " relearning</span>");
    // Nợ từ những ngày trước. Phải nhìn thấy thì mới biết mình đang tụt lại.
    var late = due.filter(isOverdue).length;
    if (late) meta.push('<span class="pill pill-late">' + late + " carried over</span>");
    if (extra) meta.push('<span class="pill pill-extra">+' + extra + " beyond today's plan</span>");
    if (!due.length) {
      // Chỉ từ còn trong vòng ôn — từ đã rút có hạn cũ nhưng sẽ không bao giờ quay lại.
      var next = activeWords().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0];
      if (next) meta.push('<span class="pill pill-rest">Next up: ' + esc(next.word) + " " + dueLabel(next) + "</span>");
    }
    var hard = activeWords().filter(function (w) { return w.hard; }).length;
    if (hard) meta.push('<span class="pill pill-rest">' + hard + " marked hard</span>");
    $("#due-meta").innerHTML = meta.join("");

    // Phiên còn dang dở thì mời tiếp tục thay vì bắt bắt đầu lại từ đầu
    var pend = readSessionState();
    $("#resume-session").hidden = !pend;
    if (pend) $("#resume-session").textContent =
      "Continue where you left off — " + (pend.queue.length - pend.pos) + " left";

    $("#start-flash").disabled = !state.words.length;
    $("#start-quiz").disabled = state.words.length < 2;
    $("#start-listen").disabled = !state.words.length || !speech.supported;
    $("#start-listen").hidden = !speech.supported;

    var st = streak();
    $("#s-streak").innerHTML = '<span class="n">0</span> <small>' + (st === 1 ? "day" : "days") + "</small>";
    countTo($("#s-streak .n"), st);
    countTo($("#s-learned"), state.words.filter(function (w) { return w.reps > 0 && w.level >= 3; }).length);
    countTo($("#s-total"), state.words.length);
    countTo($("#s-today"), (state.log[todayKey()] || {}).reviews || 0);

    // topic chunks
    var tags = allTags();
    $("#topic-chips").innerHTML = tags.length
      ? tags.slice(0, 10).map(function (t) {
          var n = state.words.filter(function (w) { return w.tags.indexOf(t.tag) > -1 && isDue(w); }).length;
          return '<button class="chip" data-topic="' + esc(t.tag) + '">' + esc(t.tag) +
            (n ? " <b>" + n + " due</b>" : ' <b style="color:var(--ink-3)">' + t.n + "</b>") + "</button>";
        }).join("")
      : '<p style="font-size:13px;color:var(--ink-3)">Tag your words with a topic and they will group themselves here.</p>';

    // 14-day strip
    var cells = [];
    for (var i = 13; i >= 0; i--) {
      var k = dayOffsetKey(-i);
      var e = state.log[k] || { reviews: 0 };
      var d = new Date(k + "T00:00:00");
      cells.push('<div class="streak-cell"><div class="streak-dot' + (e.reviews ? " is-on" : "") + (i === 0 ? " is-today" : "") +
        '" title="' + k + " · " + e.reviews + ' reviews">' + (e.reviews || "") + "</div>" +
        d.toLocaleDateString("en-GB", { weekday: "narrow" }) + "</div>");
    }
    $("#streak-strip").innerHTML = cells.join("");
    stagger($$("#topic-chips .chip"));
    stagger($$("#streak-strip .streak-cell"));
    $("#streak-note").textContent = st > 0
      ? "You have studied " + st + (st === 1 ? " day" : " consecutive days") + ". Best run so far: " + Math.max(st, state.best) + "."
      : "Review anything today to start a streak.";
    renderChrome();
  }

  /* ---------- Vault ---------- */
