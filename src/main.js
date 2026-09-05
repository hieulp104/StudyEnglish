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

  // Hỏi server trước. Không có server (mở bằng file://, hoặc Docker chưa bật)
  // thì lùi về localStorage — app vẫn chạy đủ chức năng.
  function boot(hasRemoteData) {
  try {
    if (backend === "local") {
      setBackendBadge("local");
      if (!storageOK) $("#storage-warn").hidden = false;
      if (!load()) seed();
    } else if (!hasRemoteData) {
      // Kết nối được Postgres nhưng bảng còn trống → nạp bộ từ khởi động.
      seed();
    }
    applyTheme();
    if (!("speechSynthesis" in window)) $("#mode-listen").hidden = true;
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
