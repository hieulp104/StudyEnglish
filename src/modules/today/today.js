  function renderToday() {
    var due = dueWords();
    var h = new Date().getHours();
    $("#greeting").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("#today-date").textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    countTo($("#due-num"), due.length);
    $("#due-num").classList.toggle("has-due", due.length > 0);
    $("#due-cap").textContent = due.length === 0
      ? "Nothing is due. Your intervals are doing the work — come back tomorrow, or add something new."
      : (due.length === 1 ? "word is due for review today." : "words are due for review today.");

    var fresh = due.filter(function (w) { return w.reps === 0; }).length;
    var meta = [];
    if (fresh) meta.push('<span class="pill pill-new">' + fresh + " never reviewed</span>");
    if (due.length - fresh > 0) meta.push('<span class="pill pill-due">' + (due.length - fresh) + " coming back</span>");
    if (!due.length) {
      var next = state.words.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0];
      if (next) meta.push('<span class="pill pill-rest">Next up: ' + esc(next.word) + " " + dueLabel(next) + "</span>");
    }
    var hard = state.words.filter(function (w) { return w.hard; }).length;
    if (hard) meta.push('<span class="pill pill-rest">' + hard + " marked hard</span>");
    $("#due-meta").innerHTML = meta.join("");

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
