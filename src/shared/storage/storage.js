  /* =========================================================================
     1. STATE + PERSISTENCE
     ========================================================================= */
  var KEY = "recall-vault-v1";
  var state = { words: [], log: {}, settings: { theme: "system", voice: "" }, best: 0 };

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dayOffsetKey(n) { var d = new Date(); d.setDate(d.getDate() + n); return todayKey(d); }
  function daysBetween(aKey, bKey) {
    var a = new Date(aKey + "T00:00:00"), b = new Date(bKey + "T00:00:00");
    return Math.round((a - b) / 86400000);
  }
  function uid() { return "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // Some embedded/private contexts throw the moment localStorage is touched,
  // and others accept a write that never comes back. Probe for a real
  // round-trip once, so the app can say so instead of silently forgetting
  // everything on the next refresh.
  var storageOK = (function () {
    try {
      var k = KEY + "__probe";
      localStorage.setItem(k, "1");
      var back = localStorage.getItem(k);
      localStorage.removeItem(k);
      return back === "1";
    } catch (e) { return false; }
  })();

  /* -------------------------------------------------------------------------
     HAI CHỖ LƯU, TỰ CHỌN

     Mở qua http://localhost:3100  → Postgres trong Docker. Dữ liệu nằm ngoài
     trình duyệt nên đổi máy, đổi trình duyệt vẫn còn, và có thể quản lý bằng SQL.

     Mở bằng double-click (file://) → localStorage như cũ, để app vẫn dùng được
     khi không bật Docker.

     Không có nút gạt nào cả: giao thức của trang quyết định. Người học không
     bao giờ phải chọn, và cũng không bao giờ chọn nhầm.
     ------------------------------------------------------------------------- */
  var backend = "local";                 // "local" | "server"
  var API = "/api";
  var saveTimer = null;
  var pendingSave = false;
  var emptyOnPurpose = false;   // chỉ bật khi người dùng CỐ Ý bấm "Delete every word"

  function serverPossible() {
    return location.protocol === "http:" || location.protocol === "https:";
  }

  function setBackendBadge(status) {
    var el = $("#store-badge");
    if (!el) return;
    var map = {
      server:  ["Postgres", "ok",   "Đang lưu vào Postgres qua Docker"],
      saving:  ["Saving…",  "busy", "Đang ghi xuống Postgres"],
      offline: ["Offline",  "bad",  "Mất kết nối tới server — thay đổi chưa được ghi"],
      local:   ["Browser",  "warn", "Đang lưu trong trình duyệt này. Bật Docker để dùng Postgres."]
    };
    var m = map[status] || map.local;
    el.textContent = m[0];
    el.className = "store-badge is-" + m[1];
    el.title = m[2];
  }

  // Sáng/tối và giọng đọc là sở thích của từng máy chứ không phải dữ liệu học,
  // nên chúng ở lại localStorage kể cả khi kho từ đã nằm trong Postgres.
  var SETTINGS_KEY = "recall-vault-settings";
  function saveSettingsLocally() {
    if (!storageOK) return;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) { /* bỏ qua */ }
  }

  function save() {
    if (backend === "server") { saveSettingsLocally(); queueRemoteSave(); return; }
    if (!storageOK) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) {
      storageOK = false;
      var b = $("#storage-warn"); if (b) b.hidden = false;
      toast("Storage is full or blocked — this was not saved");
    }
  }

  // Chấm điểm một thẻ gọi save() ngay lập tức. Gộp lại 400ms để một phiên ôn
  // 20 thẻ không bắn 20 lượt ghi toàn bộ kho xuống DB.
  function queueRemoteSave() {
    pendingSave = true;
    setBackendBadge("saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; pushRemote(); }, 400);
  }

  /* MỖI LÚC CHỈ MỘT LƯỢT GHI
     Hai lượt PUT bay song song thì không ai hứa lượt nào tới server trước.
     Lượt cũ về sau sẽ ghi đè lượt mới — mất đúng điểm chấm vừa bấm. Nên khi
     đang có một lượt trên đường, lượt sau chỉ đánh dấu "còn nợ" và được gửi
     ngay khi lượt trước xong. Payload luôn lấy trạng thái MỚI NHẤT lúc gửi. */
  var inFlight = false;
  var lastToastAt = 0;

  function remotePayload() {
    // Server chặn mọi payload rỗng trừ khi cờ này bật, để một lỗi lập trình
    // không quét sạch kho được nữa.
    var p = JSON.stringify({ words: state.words, log: state.log, best: state.best, allowEmpty: emptyOnPurpose });
    emptyOnPurpose = false;
    return p;
  }

  function pushRemote() {
    if (inFlight) { pendingSave = true; return; }
    inFlight = true;
    pendingSave = false;
    var failed = false;
    fetch(API + "/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: remotePayload()
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      setBackendBadge(pendingSave ? "saving" : "server");
    }).catch(function () {
      failed = true;
      setBackendBadge("offline");
      // Giữ lại để lần bấm sau (hoặc lúc đóng tab) thử tiếp. Không tự thử lại
      // ngay: server đang sập thì vòng lặp 400ms chỉ tổ dội request.
      pendingSave = true;
      // Không im lặng nuốt lỗi — nhưng cũng đừng xả một tràng toast mỗi lần bấm.
      if (Date.now() - lastToastAt > 8000) {
        lastToastAt = Date.now();
        toast("Không ghi được xuống server — kiểm tra Docker còn chạy không");
      }
    }).then(function () {
      inFlight = false;
      if (pendingSave && !failed && !saveTimer) saveTimer = setTimeout(function () { saveTimer = null; pushRemote(); }, 400);
    });
  }

  /* Tab bị ẩn hoặc đóng khi lượt ghi gộp còn đang chờ → gửi ngay.
     "pagehide"/"visibilitychange" đáng tin hơn "beforeunload", nhất là trên
     điện thoại, nơi tab thường bị hệ điều hành giết chứ không được đóng.
     keepalive cho phép request sống tiếp sau khi trang đã đi; quá 64KB thì
     trình duyệt từ chối, lúc đó lùi về sendBeacon (server nhận cả POST). */
  function flushNow(leaving) {
    if (backend !== "server" || !pendingSave) return;
    clearTimeout(saveTimer); saveTimer = null;
    // Chỉ ẩn tab (trang vẫn sống): giữ luật một-lượt-một-lúc, chuỗi .then()
    // của lượt đang bay sẽ tự gửi tiếp. Trang sắp chết thì không đợi được nữa.
    if (!leaving) { if (!inFlight) pushRemote(); return; }
    pendingSave = false;
    var body = remotePayload();
    try {
      fetch(API + "/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: body, keepalive: true })
        .catch(function () { pendingSave = true; });
    } catch (e) {
      try { navigator.sendBeacon(API + "/state", new Blob([body], { type: "application/json" })); }
      catch (e2) { /* đóng tab rồi thì cũng không báo được cho ai */ }
    }
  }
  window.addEventListener("pagehide", function () { flushNow(true); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flushNow(false); });

  function loadRemote() {
    if (!serverPossible()) return Promise.resolve(false);
    return fetch(API + "/state", { headers: { Accept: "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.words)) throw new Error("Dữ liệu trả về sai định dạng");
        backend = "server";
        state.words = data.words.map(normalise);
        state.log = data.log || {};
        state.best = data.best || 0;
        try {
          var s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
          if (!s) s = (JSON.parse(localStorage.getItem(KEY) || "{}") || {}).settings;  // bản cũ
          if (s) state.settings = Object.assign(state.settings, s);
        } catch (e) { /* không có cũng không sao */ }
        setBackendBadge("server");
        return state.words.length > 0;
      })
      .catch(function () { return false; });   // không có server → dùng localStorage
  }
  function load() {
    if (!storageOK) return false;
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.words)) return false;
      state.words = data.words.map(normalise);
      state.log = data.log || {};
      state.settings = Object.assign({ theme: "system", voice: "" }, data.settings || {});
      state.best = data.best || 0;
      return true;
    } catch (e) { return false; }
  }

  function normalise(w) {
    return {
      id: w.id || uid(),
      word: (w.word || "").trim(),
      ipa: w.ipa || "",
      pos: w.pos || "noun",
      en: w.en || "",
      vi: w.vi || "",
      ex: w.ex || "",
      exVi: w.exVi || "",
      note: w.note || "",
      tags: Array.isArray(w.tags) ? w.tags : String(w.tags || "").split(",").map(function (t) { return t.trim(); }).filter(Boolean),
      level: w.level || 1,
      ease: w.ease || 2.5,
      interval: w.interval || 0,
      due: w.due || todayKey(),
      reps: w.reps || 0,
      lapses: w.lapses || 0,
      easyStreak: w.easyStreak || 0,
      retired: !!w.retired,
      fav: !!w.fav,
      hard: !!w.hard,
      addedAt: w.addedAt || todayKey(),
      lastReview: w.lastReview || null
    };
  }

