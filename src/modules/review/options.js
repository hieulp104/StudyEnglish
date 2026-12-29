  /* =========================================================================
     8a. CARD OPTIONS — chiều thẻ, đọc to, phân loại

     Cùng một bộ hàng tuỳ chọn nằm ở hai chỗ: khung "Card options" trên trang
     Review (chọn trước khi học) và hộp thoại mở từ nút trên thanh phiên ôn
     (đổi giữa chừng). Cả hai đọc/ghi thẳng vào pref(), nên đổi ở đâu thì chỗ
     kia cũng thấy, và lần sau mở app vẫn còn (mỗi máy nhớ riêng).
     ========================================================================= */
  var DIR_LIST = ["en-vi", "vi-en", "both"];
  var DIR_SHORT = { "en-vi": "EN → VI", "vi-en": "VI → EN", both: "Both ways" };
  var DIR_NOTE = {
    "en-vi": "See the English word, recall what it means.",
    "vi-en": "See the meaning, recall the English word — harder, and the way you'll need it when you speak.",
    both: "Each card picks a side at random."
  };
  /* Hàng nào có ích với kiểu ôn nào. Listening chỉ có tiếng nên không cần hàng nào. */
  var PREF_FOR = { dir: "flash practice quiz mixed", autoplay: "flash practice mixed", track: "practice" };

  function prefRowsHtml() {
    return '<div class="pref-row is-stack" data-for="' + PREF_FOR.dir + '">' +
        '<div class="pref-k"><b>Direction</b><span class="dir-note"></span></div>' +
        '<div class="seg" role="group" aria-label="Direction">' +
          '<button type="button" data-pref="dir" data-val="en-vi">EN → VI</button>' +
          '<button type="button" data-pref="dir" data-val="vi-en">VI → EN</button>' +
          '<button type="button" data-pref="dir" data-val="both">Both</button>' +
        "</div>" +
      "</div>" +
      '<label class="pref-row" data-for="' + PREF_FOR.autoplay + '">' +
        '<span class="pref-k"><b>Read aloud</b><span>Say the English word as soon as it shows on a card.</span></span>' +
        '<input type="checkbox" class="switch" data-pref="autoplay">' +
      "</label>" +
      '<label class="pref-row" data-for="' + PREF_FOR.track + '">' +
        '<span class="pref-k"><b>Sort as you go</b><span>Mark each card Know or Still learning, then go again on the ones you missed. Off: just flip through.</span></span>' +
        '<input type="checkbox" class="switch" data-pref="track">' +
      "</label>";
  }
  // Vẽ một lần lúc tải trang, vào cả hai chỗ
  $$("[data-prefs]").forEach(function (el) { el.innerHTML = prefRowsHtml(); });

  /* Chỉ hiện hàng có ích với kiểu ôn mode. Trả về số hàng đang hiện. */
  function prefRowsFor(root, mode) {
    var shown = 0;
    $$("[data-for]", root).forEach(function (row) {
      var on = row.dataset.for.split(" ").indexOf(mode) > -1;
      row.hidden = !on;
      if (on) shown++;
    });
    return shown;
  }

  /* Đưa mọi điều khiển tuỳ chọn về đúng giá trị đang lưu. */
  function syncPrefs() {
    var dir = pref("dir");
    $$("[data-pref]").forEach(function (el) {
      var v = pref(el.dataset.pref);
      if (el.type === "checkbox") el.checked = !!v;
      else if (el.tagName === "SELECT") el.value = v;
      else el.setAttribute("aria-pressed", String(el.dataset.val === v));
    });
    $$(".dir-note").forEach(function (el) { el.textContent = DIR_NOTE[dir]; });
    $("#dir-chip-t").textContent = DIR_SHORT[dir];
    $("#dir-chip").setAttribute("aria-label", "Direction: " + DIR_SHORT[dir] + ". Switch direction");
    $("#order-note").textContent = ORDER_NOTE[pref("order")] || "";

    $("#prefs-panel").hidden = !prefRowsFor($("[data-prefs=setup]"), setup.mode);
    var n = prefRowsFor($("[data-prefs=session]"), session.mode);
    var practice = session.mode === "practice";
    $("#opt-shuffle-row").hidden = !practice;
    // Nghe chép không có mặt chữ nào để đổi chiều — giấu luôn hai nút. Màn
    // tổng kết (phiên đã dừng) cũng vậy: ở đó không còn thẻ nào để đổi.
    var live = session.active;
    $("#dir-chip").hidden = !live || PREF_FOR.dir.split(" ").indexOf(session.mode) < 0;
    $("#opts-btn").hidden = !live || (!n && !practice);
  }

  /* Đổi chiều thẻ. Thẻ đang hiện mà chưa lộ đáp án thì đổi ngay; đã lật /
     đã trả lời rồi thì áp từ thẻ sau. */
  function setDir(dir) {
    if (DIR_LIST.indexOf(dir) < 0) return;
    var changed = dir !== pref("dir");
    setPref("dir", dir);
    syncPrefs();
    if (!session.active || !session.item || (!changed && session.dir === dir)) return;
    session.dir = dir;
    saveSessionState();
    var it = session.item;
    if (session.mode === "practice") return pcRedraw();
    if (it.kind === "flash" && !session.flipped) return redrawCard(function () { showFlash(it.word); });
    if (it.kind === "quiz" && !session.answered && !session.teaching && (session.qKind === "mc-vi" || session.qKind === "mc-en")) {
      return redrawCard(function () { showQuiz(it.word); });
    }
    toast("From the next card: " + DIR_SHORT[dir]);
  }

  /* Nút trên thanh phiên / phím D: xoay vòng EN → VI → VI → EN → cả hai. */
  function cycleDir() {
    var i = DIR_LIST.indexOf(pref("dir"));
    setDir(DIR_LIST[(i + 1) % DIR_LIST.length]);
    var chip = $("#dir-chip");
    chip.classList.remove("is-turning");
    void chip.offsetWidth;
    chip.classList.add("is-turning");
  }

  /* Vẽ lại thẻ đang xem, kèm một nhịp chuyển nhẹ để mắt biết là đã đổi. */
  function redrawCard(build) {
    build();
    var st = [$("#stage-flash"), $("#stage-quiz")].filter(function (el) { return !el.hidden; })[0];
    if (!st || reduced()) return;
    st.classList.remove("stage-in");
    void st.offsetWidth;
    st.classList.add("stage-in");
    setTimeout(function () { st.classList.remove("stage-in"); }, 480);
  }
