  /* =========================================================================
     10. BACKUP
     ========================================================================= */
  function backupJSON() {
    return JSON.stringify({ version: 1, exported: new Date().toISOString(), words: state.words, log: state.log, best: state.best }, null, 2);
  }
  // Ngày học = ngày có ít nhất một lượt ôn. Mở app ra rồi đóng (chỉ chốt mục
  // tiêu ngày) không tính.
  function studyDays() {
    return Object.keys(state.log).filter(function (k) { return (state.log[k].reviews || 0) > 0; }).length;
  }

  function openData() {
    $("#export-box").value = backupJSON();
    $("#import-box").value = "";
    $("#err-import").textContent = "";
    var server = backend === "server";
    $("#data-sub").textContent = server
      ? "Your vault lives in Postgres on this computer. A downloaded copy is still the safest backup."
      : "Everything lives in this browser only. Keep a copy somewhere safe.";
    var days = studyDays();
    $("#copy-note").textContent = state.words.length + " words · " + days + (days === 1 ? " study day" : " study days") + " · " +
      (server ? "saved in Postgres" : storageOK ? "saved in this browser" : "NOT saved — this copy is all you have");
    var ret = retiredWords().length;
    $("#purge-retired").hidden = !ret;
    $("#purge-retired").textContent = "Delete " + ret + " retired";
    $("#snap-wrap").hidden = true;
    $("#phone-wrap").hidden = true;
    $("#dlg-data").showModal();
    if (server) { loadSnapshots(); loadPhoneAccess(); }
  }

  function downloadBackup() {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([backupJSON()], { type: "application/json" }));
    a.download = "recall-vault-" + todayKey() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    $("#copy-note").textContent = "Saved as " + a.download;
  }

  function doImport(replace) {
    var raw = $("#import-box").value.trim();
    $("#err-import").textContent = "";
    if (!raw) { $("#err-import").textContent = "Paste a backup first, or choose a file."; return; }
    var data;
    try { data = JSON.parse(raw); }
    catch (e) { $("#err-import").textContent = "That is not valid JSON — check for a missing bracket."; return; }
    var incoming = Array.isArray(data) ? data : data.words;
    if (!Array.isArray(incoming)) { $("#err-import").textContent = 'No "words" list found in that file.'; return; }

    var clean = incoming.filter(function (w) { return w && w.word; }).map(normalise);
    if (!clean.length) { $("#err-import").textContent = "That backup has no usable words."; return; }

    if (replace) {
      state.words = clean;
      state.log = data.log || {};
      state.best = data.best || 0;
      markReplace(false);
      toast("Replaced with " + clean.length + " words");
    } else {
      var have = {};
      state.words.forEach(function (w) { have[w.word.toLowerCase()] = true; });
      var added = 0;
      clean.forEach(function (w) { if (!have[w.word.toLowerCase()]) { w.id = uid(); state.words.push(w); added++; } });
      /* Lấy số LỚN HƠN của từng ngày chứ không cộng dồn: gộp cùng một file hai
         lần thì lịch sử phải y nguyên, không được nhân đôi số lượt ôn. */
      if (data.log) Object.keys(data.log).forEach(function (k) {
        var inc = data.log[k] || {};
        var cur = state.log[k] || (state.log[k] = { reviews: 0, correct: 0, goal: 0, done: 0, learn: 0 });
        ["reviews", "correct", "goal", "done", "learn"].forEach(function (f) {
          cur[f] = Math.max(cur[f] || 0, inc[f] || 0);
        });
      });
      if (data.best > state.best) state.best = data.best;
      toast(added ? "Merged " + added + " new words" : "No new words to merge");
    }
    save();
    $("#dlg-data").close();
    go(currentView);
  }

  /* ---------- ảnh chụp trên server ---------- */
  var SNAP_WHY = {
    "daily": "daily",
    "before-delete": "before a delete",
    "before-replace": "before a replace",
    "before-restore": "before a restore"
  };
  function loadSnapshots() {
    fetch(API + "/snapshots", { cache: "no-store" }).then(readJSON).then(function (rows) {
      if (!Array.isArray(rows)) return;
      $("#snap-wrap").hidden = false;
      $("#snap-list").innerHTML = rows.length ? rows.map(function (r) {
        var t = new Date(r.taken_at);
        var when = t.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " +
          t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        // Bản chụp cũ ghi lý do bằng câu tự do — hiện nguyên văn.
        var why = SNAP_WHY[r.reason] || r.reason;
        return '<div class="snap-row"><div><b>' + esc(when) + '</b><span class="why">' + r.words + " words · " + esc(why) + "</span></div>" +
          '<button type="button" class="btn" data-restore="' + r.id + '" data-n="' + r.words + '" data-when="' + esc(when) + '">Restore</button></div>';
      }).join("") : '<div class="snap-empty">None yet — the first one is taken today.</div>';
    }, function () { $("#snap-wrap").hidden = true; });
  }

  function restoreSnapshot(id) {
    // Gửi nốt thay đổi đang chờ trước, để ảnh chụp "trước khi khôi phục" mà
    // server tự chụp chứa cả chúng — khôi phục nhầm thì vẫn quay lại được.
    flushPending().then(function () {
      sync.paused = true;
      clearTimeout(sync.timer);
      return fetch(API + "/snapshots/" + id + "/restore", { method: "POST" }).then(readJSON);
    }).then(function () { return fetchState(null); }).then(function (data) {
      sync.paused = false;
      adoptRemote(data);
      persistMirror();
      setBackendBadge("server");
      clearSessionState();
      $("#dlg-data").close();
      toast("Restored — " + state.words.length + " words");
      go("today");
    }).catch(function (err) {
      sync.paused = false;
      toast("Không khôi phục được: " + ((err && err.message) || "lỗi không rõ"));
      kick();
    });
  }

  /* ---------- mã truy cập cho điện thoại ---------- */
  function showAccess(a) {
    if (!a || !a.key || !a.lanPort) { $("#phone-wrap").hidden = true; return; }
    $("#phone-wrap").hidden = false;
    $("#phone-key").textContent = a.key;
    $("#phone-port").textContent = a.lanPort;
  }
  function loadPhoneAccess() {
    // Ở cổng điện thoại, server trả 404 cho địa chỉ này → mục ẩn đi.
    fetch(API + "/access", { cache: "no-store" }).then(readJSON).then(showAccess, function () { $("#phone-wrap").hidden = true; });
  }

  function confirmThen(title, text, okLabel, fn) {
    $("#confirm-title").textContent = title;
    $("#confirm-text").textContent = text;
    $("#confirm-ok").textContent = okLabel;
    var dlg = $("#dlg-confirm");
    function handler() { $("#confirm-ok").removeEventListener("click", handler); dlg.close(); fn(); }
    $("#confirm-ok").addEventListener("click", handler);
    dlg.addEventListener("close", function once() { $("#confirm-ok").removeEventListener("click", handler); dlg.removeEventListener("close", once); });
    dlg.showModal();
  }
