  /* =========================================================================
     7. VIEWS
     ========================================================================= */
  var currentView = "today";
  function go(view) {
    if (session.active && view !== "review") endSession(true);
    currentView = view;
    $$(".view").forEach(function (v) { v.classList.toggle("active", v.id === "view-" + view); });
    $$(".nav-item").forEach(function (b) {
      if (b.dataset.view === view) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    movePill();
    if (view === "today") renderToday();
    if (view === "vault") renderVault(true);
    if (view === "stats") renderStats();
    if (view === "review") renderSetup();
    if (view === "sounds") renderSounds();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderChrome() {
    // Huy hiệu trên menu = phần việc còn lại hôm nay, khớp số lớn ở Today
    var d = planLeft();
    countTo($("#nav-due"), d);
    $("#nav-due").classList.toggle("is-hot", d > 0);
    countTo($("#nav-total"), state.words.length);
  }

  /* ---------- Today ---------- */
