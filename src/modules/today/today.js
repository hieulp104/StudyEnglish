  /* =========================================================================
     BA BƯỚC CỦA BỘ ĐANG HỌC (dayFlow trong srs.js)
     Bước kế tiếp là nút chính. Bước đã xong có dấu tích và vẫn bấm được để
     luyện thêm. Bước chưa tới lượt bị khoá — đi đúng thứ tự 1 → 2 → 3.
     Ngày không có gì để học (bộ rỗng) thì ba nút là luyện thêm bình thường,
     không đánh số, không giả vờ là đã "xong".
     ========================================================================= */
  var STEP_CHECK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';

  /* Bộ đang học có việc để làm không, hay hôm nay trống. */
  function flowIdle(flow) { return !flow.set.length && !flow.left; }

  function renderSteps(flow, resuming) {
    var idle = flowIdle(flow), empty = !state.words.length;
    var setN = flow.set.length;
    var steps = [
      { el: $("#start-flash"),  kind: "flash",  label: "Flashcards", sub: flow.left ? flow.left + " left" : "" },
      { el: $("#start-quiz"),   kind: "quiz",   label: "Quiz",       sub: setN ? setN + (setN === 1 ? " word" : " words") : "" },
      { el: $("#start-listen"), kind: "listen", label: "Listening",  sub: setN ? setN + (setN === 1 ? " word" : " words") : "" }
    ];
    steps.forEach(function (s, i) {
      var done = !idle && flow.done[i];
      var current = !idle && flow.next === s.kind;
      var locked = !idle && i > 0 && !flow.done[i - 1];
      // Đang dở một phiên thì nút "Continue" mới là nút chính.
      var main = current && !resuming;
      s.el.className = "btn step" + (main ? " btn-primary btn-lg" : "") + (current ? " is-current" : "") + (done ? " is-done" : "");
      s.el.disabled = empty || locked || (s.kind === "quiz" && state.words.length < 2);
      s.el.title = locked ? "Finish step " + i + " first" : done ? "Done — tap to practise again" : "";
      s.el.innerHTML =
        (idle ? "" : '<span class="step-n" aria-hidden="true">' + (done ? STEP_CHECK : i + 1) + "</span>") +
        '<span class="step-t">' + s.label + (done ? '<span class="sr-only"> (done)</span>' : "") + "</span>" +
        (!idle && !done && s.sub ? '<span class="step-sub">' + s.sub + "</span>" : "");
    });
    $("#start-listen").hidden = !speech.supported;
    // Ngày trống mà không còn bộ nào để mở: flashcards vẫn là lối vào chính.
    if (idle && !flow.nextSet && !resuming && !empty) $("#start-flash").className = "btn step btn-primary btn-lg";

    var ns = flow.next === "nextset" ? flow.nextSet : null, nb = $("#next-set");
    nb.hidden = !ns;
    if (ns) {
      var n = ns.words.length;
      nb.innerHTML = "Start next set<small>" + (ns.label ? esc(ns.label) + " · " : "") + n + " new " + (n === 1 ? "word" : "words") + "</small>";
      nb.className = "btn btn-lg next-set" + (resuming ? "" : " btn-primary");
    }
    var note = $("#step-note");
    note.hidden = !ns;
    note.textContent = ns ? "Later sets move up a day. Words you've learned keep their review dates." : "";
  }

  /* Chữ cho nút "làm tiếp" ở màn tổng kết phiên — cùng một dayFlow với trang chủ. */
  function flowCta(flow) {
    if (flow.next === "flash") return "Keep going — " + flow.left + " left today";
    if (flow.next === "quiz") return "Next: quiz on today's set";
    if (flow.next === "listen") return "Next: listening drill";
    if (flow.next === "nextset" && flow.nextSet) {
      return "Start next set" + (flow.nextSet.label ? " · " + flow.nextSet.label : "");
    }
    return "";
  }

  function renderToday() {
    var due = dueWords();
    var h = new Date().getHours();
    $("#greeting").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("#today-date").textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    /* Khối lượng của ngày được chốt một lần rồi giữ nguyên, nên vòng tròn
       chỉ tiến chứ không bao giờ lùi. Làm thêm ngoài kế hoạch thì vượt 100%,
       và phần vượt được ghi riêng chứ không làm loãng con số chính. */
    var day = dayGoal();
    var goal = planTotal(day);   // phần chốt đầu ngày + các bộ đã kéo về sớm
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
    var flow = dayFlow(speech.supported);
    var setN = flow.set.length;
    countTo($("#due-num"), left);
    $("#due-num").classList.toggle("has-due", left > 0);
    $("#due-cap").textContent = left
      ? (left === 1 ? "word" : "words") + " left in today's plan" +
        (waiting ? " — the other " + waiting + " reviews are spread over the next " + (waitDays === 1 ? "day." : waitDays + " days.") : ".")
      : flow.next === "quiz" ? "Flashcards done. Next, a quiz on today's " + setN + (setN === 1 ? " word." : " words.")
      : flow.next === "listen" ? "Quiz done. Last step: listen and type today's " + setN + (setN === 1 ? " word." : " words.")
      : flow.next === "nextset" && setN ? "Today's set is done — all three steps. The next set is ready when you are."
      : flow.next === "nextset" ? "Nothing is due today. Start the next set, or come back tomorrow."
      : !due.length
        ? "Nothing is due. Your intervals are doing the work — come back tomorrow, or add something new."
        : "Today's plan is done. The other " + due.length + " can wait — or keep going if you have time.";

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
    // Còn bước hay còn bộ để mở thì các nút đã nói rồi — chỉ báo lần gặp tới khi hết việc.
    if (!due.length && !flow.next) {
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
      (pend.mode === "practice" ? "Continue practice cards — " : "Continue where you left off — ") +
      (pend.queue.length - pend.pos) + " left";

    renderSteps(flow, !!pend);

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
