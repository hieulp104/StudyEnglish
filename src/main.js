  /* =========================================================================
     12. BOOT
     ========================================================================= */
  var pillTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(pillTimer);
    pillTimer = setTimeout(movePill, 90);
  });

  $("#banner-close").addEventListener("click", function () { $("#storage-warn").hidden = true; });
  $("#banner-backup").addEventListener("click", openData);

  // Mở qua http → Postgres (kèm bản sao trong trình duyệt phòng khi mất mạng).
  // Mở bằng file:// → localStorage — app vẫn chạy đủ chức năng.
  function boot(needsSeed) {
  try {
    if (backend === "local") {
      setBackendBadge("local");
      if (!storageOK) $("#storage-warn").hidden = false;
      if (!load()) seed();
    } else if (needsSeed) {
      // DB mới tinh, chưa từng được ghi → nạp bộ từ khởi động. Kho bị cố ý
      // xoá hết thì không tính: lúc đó server đã có phiên bản > 0.
      seed();
    }
    applyTheme();
    if (!("speechSynthesis" in window)) $("#mode-listen").hidden = true;
    // Trang Review mở lại đúng kiểu ôn đã chọn lần trước (mỗi máy nhớ riêng)
    setup.mode = pref("mode");
    if (setup.mode === "listen" && !speech.supported) setup.mode = "flash";
    if (speech.supported) {
      loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = loadVoices;
      setTimeout(loadVoices, 400);
    } else {
      $("#voice-pick").innerHTML = "<option>Not supported here</option>";
      $("#voice-pick").disabled = true;
    }
    syncFilters();
    go("today");
    // The rail's fonts change its metrics, so place the indicator once they land.
    movePill();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);
    setTimeout(movePill, 300);
  } catch (err) {
    // A blank screen tells nobody anything. Show what actually failed.
    var box = document.createElement("div");
    box.className = "crash";
    box.innerHTML = "<b>The app failed to start.</b><p>Please send this line — it says exactly what broke.</p><code>" +
      esc((err && err.message) || String(err)) + "</code>";
    document.body.insertBefore(box, document.body.firstChild);
    throw err;
  }
  }

  loadRemote().then(boot);
