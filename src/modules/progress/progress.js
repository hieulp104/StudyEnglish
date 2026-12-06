  function renderStats() {
    var st = streak();
    $("#p-streak").innerHTML = '<span class="n">0</span> <small>' + (st === 1 ? "day" : "days") + "</small>";
    $("#p-best").innerHTML = '<span class="n">0</span> <small>days</small>';
    countTo($("#p-streak .n"), st);
    countTo($("#p-best .n"), Math.max(st, state.best));
    // Độ chính xác chỉ tính những lượt thật sự phải NHỚ LẠI: lần đầu gặp một
    // từ (learn) đếm vào tổng số lượt, nhưng không vào tử lẫn mẫu.
    var tot = 0, ok = 0, recall = 0;
    Object.keys(state.log).forEach(function (k) {
      var e = state.log[k];
      tot += e.reviews || 0;
      recall += Math.max(0, (e.reviews || 0) - (e.learn || 0));
      ok += e.correct || 0;
    });
    countTo($("#p-reviews"), tot);
    if (recall) countTo($("#p-acc"), Math.min(100, Math.round((ok / recall) * 100)), "%");
    else $("#p-acc").textContent = "—";

    // Leitner distribution
    var buckets = [{ k: "Never reviewed", n: activeWords().filter(function (w) { return w.reps === 0; }).length, gold: false }];
    for (var i = 1; i <= 5; i++) {
      (function (lv) {
        buckets.push({
          k: "Box " + lv + " · " + fmtInterval(BOX[lv]),
          n: activeWords().filter(function (w) { return w.reps > 0 && w.level === lv; }).length,
          gold: lv === 5
        });
      })(i);
    }
    buckets.push({ k: "Retired · đã thuộc", n: retiredWords().length, gold: true });
    var max = Math.max(1, Math.max.apply(null, buckets.map(function (b) { return b.n; })));
    $("#box-chart").innerHTML = buckets.map(function (b) {
      return '<div class="bar-line"><div class="lbl">' + esc(b.k) + '</div>' +
        '<div class="bar-track"><i class="bar-fill' + (b.gold ? " gold" : "") + '" data-w="' + (b.n / max * 100) + '"></i></div>' +
        '<div class="val">' + b.n + "</div></div>";
    }).join("");

    // reviews per day
    var days = [];
    for (var d = 13; d >= 0; d--) { var k = dayOffsetKey(-d); days.push({ k: k, n: (state.log[k] || {}).reviews || 0 }); }
    var dmax = Math.max(1, Math.max.apply(null, days.map(function (x) { return x.n; })));
    $("#day-note").hidden = days.some(function (x) { return x.n > 0; });
    $("#day-chart").innerHTML = days.map(function (x) {
      var dt = new Date(x.k + "T00:00:00");
      var h = x.n ? Math.max(6, Math.round(x.n / dmax * 92)) : 3;
      return '<div class="col" title="' + x.k + ' · ' + x.n + ' reviews"><b>' + (x.n || "") + "</b>" +
        '<i class="' + (x.n ? "" : "zero") + '" data-h="' + h + '" style="height:0"></i>' +
        "<span>" + dt.toLocaleDateString("en-GB", { weekday: "narrow" }) + "</span></div>";
    }).join("");

    // topics
    var tags = allTags();
    var tmax = Math.max(1, tags.length ? tags[0].n : 1);
    $("#tag-chart").innerHTML = tags.length ? tags.slice(0, 8).map(function (t) {
      var dueN = state.words.filter(function (w) { return w.tags.indexOf(t.tag) > -1 && isDue(w); }).length;
      return '<div class="bar-line"><div class="lbl">' + esc(t.tag) + (dueN ? ' <span class="pill pill-due">' + dueN + " due</span>" : "") + "</div>" +
        '<div class="bar-track"><i class="bar-fill" data-w="' + (t.n / tmax * 100) + '"></i></div>' +
        '<div class="val">' + t.n + "</div></div>";
    }).join("") : '<p style="font-size:13px;color:var(--ink-3)">No topics yet.</p>';

    // 30-day forecast — how much work each interval is scheduling for you
    var fc = [], fmax = 0;
    for (var f = 0; f < 30; f++) {
      var fk = dayOffsetKey(f);
      // Từ đã rút không bao giờ đến hạn nữa — đếm vào là thổi phồng cột hôm nay.
      var n = activeWords().filter(function (w) { return f === 0 ? w.due <= fk : w.due === fk; }).length;
      fc.push({ k: fk, n: n, first: f === 0 });
      if (n > fmax) fmax = n;
    }
    fmax = Math.max(1, fmax);
    $("#forecast").innerHTML = fc.map(function (x, i) {
      var d = new Date(x.k + "T00:00:00");
      var h = x.n ? Math.max(5, Math.round(x.n / fmax * 74)) : 3;
      return '<div class="fc-col" title="' + (x.first ? "Due now" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })) + " · " + x.n + ' words"><i class="' +
        (x.first ? "today" : (x.n ? "" : "none")) + '" data-h="' + h + '"></i>' +
        "<span>" + (i % 7 === 0 ? d.getDate() : "") + "</span></div>";
    }).join("");
    stagger($$("#forecast .fc-col i"), 30);
    var peak = fc.slice(1).reduce(function (a, b) { return b.n > a.n ? b : a; }, { n: 0, k: "" });
    $("#forecast-note").textContent = peak.n
      ? "Busiest day ahead: " + new Date(peak.k + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + " with " + peak.n + " words."
      : "Nothing scheduled beyond today yet — review something and the curve will fill in.";

    stagger($$("#box-chart .bar-line .bar-fill"), 8);
    stagger($$("#tag-chart .bar-line .bar-fill"), 8);
    stagger($$("#day-chart .col"), 14);

    // animate from zero on entry
    requestAnimationFrame(function () {
      $$("#view-stats .bar-fill").forEach(function (el) { el.style.width = el.dataset.w + "%"; });
      $$("#day-chart i").forEach(function (el) { el.style.height = el.dataset.h + "px"; });
      $$("#forecast i").forEach(function (el) { el.style.height = el.dataset.h + "px"; });
    });
  }

