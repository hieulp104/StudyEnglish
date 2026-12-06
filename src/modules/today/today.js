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
    var left = planLeft();
    var pct = goal ? Math.min(100, Math.round(doneToday / goal * 100)) : 100;
    var extra = Math.max(0, doneToday - goal);
    var C = 119.4;
    $("#ring-fg").style.strokeDashoffset = C - (C * pct / 100);
    $("#ring-pct").textContent = pct + "%";
    $("#day-ring").classList.toggle("is-done", left === 0 && doneToday > 0);
    $("#day-ring").title = goal
      ? "Today's plan: " + doneToday + " of " + goal + " done" + (extra ? " (+" + extra + " extra)" : "")
      : "Nothing was due when the day started";

    /* Số lớn = phần còn lại của KẾ HOẠCH hôm nay, không phải cả đống nợ.
       Các viên bên dưới chia đúng đống từ đang đến hạn thành từng nhóm rời
       nhau — mỗi từ chỉ nằm trong một viên, cộng lại vừa bằng tổng. */
    var reviewsDue = due.filter(function (w) { return w.reps > 0; }).length;
    var waiting = Math.max(0, reviewsDue - left);   // lượt ôn dời sang ngày sau
    var waitDays = Math.ceil(waiting / REVIEW_PER_DAY);
    countTo($("#due-num"), left);
    $("#due-num").classList.toggle("has-due", left > 0);
    $("#due-cap").textContent = !due.length
      ? "Nothing is due. Your intervals are doing the work — come back tomorrow, or add something new."
      : !left
        ? "Today's plan is done. The other " + due.length + " can wait — or keep going if you have time."
        : (left === 1 ? "word" : "words") + " left in today's plan" +
          (waiting ? " — the other " + waiting + " reviews are spread over the next " + (waitDays === 1 ? "day." : waitDays + " days.") : ".");

    var plan = dayPlan();
    var relearn = 0, overdue = 0, onTime = 0, recheck = 0;
    due.forEach(function (w) {
      if (!w.reps) return;
      if (w.retired) recheck++;
      else if (w.level === 1) relearn++;
      else if (isOverdue(w)) overdue++;
      else onTime++;
    });
    var meta = [];
    if (overdue) meta.push('<span class="pill pill-late">' + overdue + " overdue</span>");
    if (onTime)  meta.push('<span class="pill pill-due">' + onTime + " due today</span>");
    if (relearn) meta.push('<span class="pill pill-relearn">' + relearn + " relearning</span>");
    if (recheck) meta.push('<span class="pill pill-due">' + recheck + " mastered · re-check</span>");
    // Từ mới không phải nợ: chỉ một đợt mỗi phiên, và tạm dừng khi nợ còn dày.
    if (plan.fresh) meta.push(plan.newOk
      ? '<span class="pill pill-new">' + plan.fresh + " new" + (plan.fresh > plan.newOk ? " · " + plan.newOk + " per session" : "") + "</span>"
      : '<span class="pill pill-rest" title="New words resume once fewer than ' + NEW_HOLD_AT + ' reviews are due">' + plan.fresh + " new · on hold</span>");
    if (extra) meta.push('<span class="pill pill-extra">+' + extra + " beyond today's plan</span>");
    if (!due.length) {
      // Kể cả từ đã rút: kỳ kiểm tra lại của nó cũng là một lần "quay lại".
      var next = state.words.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0];
      if (next) meta.push('<span class="pill pill-rest">Next up: ' + esc(next.word) + " " +
        (next.retired ? "re-check in " + fmtInterval(daysBetween(next.due, todayKey())) : dueLabel(next)) + "</span>");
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
