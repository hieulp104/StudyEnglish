  /* =========================================================================
     5b. MOTION HELPERS
     ========================================================================= */
  function reduced() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function stagger(nodes, cap) {
    cap = cap || 18;
    Array.prototype.forEach.call(nodes, function (el, i) { el.style.setProperty("--i", Math.min(i, cap)); });
  }
  // Roll a number up to its new value instead of snapping — the eye follows
  // the change, so a count that moved is never missed.
  function countTo(el, to, suffix) {
    if (!el) return;
    var from = parseInt(el.dataset.v || "0", 10);
    el.dataset.v = to;
    if (reduced() || from === to) { el.textContent = to + (suffix || ""); return; }
    var dur = Math.min(900, 260 + Math.abs(to - from) * 26);
    var t0 = performance.now();
    (function step(t) {
      var p = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (to - from) * e) + (suffix || "");
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  function ripple(host, ev) {
    if (reduced()) return;
    var r = host.getBoundingClientRect();
    var size = Math.max(r.width, r.height);
    var s = document.createElement("span");
    s.className = "ripple";
    s.style.width = s.style.height = size + "px";
    s.style.left = ((ev && ev.clientX ? ev.clientX - r.left : r.width / 2) - size / 2) + "px";
    s.style.top = ((ev && ev.clientY ? ev.clientY - r.top : r.height / 2) - size / 2) + "px";
    host.appendChild(s);
    setTimeout(function () { s.remove(); }, 640);
  }
  function floatBadge(text, down) {
    var host = $(".session-wrap"); if (!host || reduced()) return;
    var b = document.createElement("div");
    b.className = "float-badge" + (down ? " is-down" : "");
    b.textContent = text;
    host.appendChild(b);
    setTimeout(function () { b.remove(); }, 1300);
  }
  // The nav indicator is a single element that travels between items, so the
  // move itself shows where you came from.
  function movePill() {
    var pill = $("#nav-pill");
    var active = $('.nav-item[aria-current="page"]');
    if (!pill || !active) return;
    pill.style.width = active.offsetWidth + "px";
    pill.style.height = active.offsetHeight + "px";
    pill.style.transform = "translate(" + active.offsetLeft + "px," + active.offsetTop + "px)";
    pill.classList.add("ready");
  }
  // Cross-fade one review card out and the next one in, so the session reads
  // as a single moving surface rather than a slideshow of hard cuts.
  function swapStage(build) {
    var showing = [$("#stage-flash"), $("#stage-quiz")].filter(function (el) { return !el.hidden; })[0];
    if (!showing || reduced()) { build(); return; }
    showing.classList.add("stage-out");
    setTimeout(function () {
      showing.classList.remove("stage-out");
      build();
      var next = [$("#stage-flash"), $("#stage-quiz")].filter(function (el) { return !el.hidden; })[0];
      if (next) {
        next.classList.remove("stage-in");
        void next.offsetWidth;
        next.classList.add("stage-in");
        setTimeout(function () { next.classList.remove("stage-in"); }, 480);
      }
    }, 195);
  }

