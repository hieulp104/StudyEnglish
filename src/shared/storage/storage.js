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
  function addDaysKey(key, n) { var d = new Date(key + "T00:00:00"); d.setDate(d.getDate() + n); return todayKey(d); }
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

  function serverPossible() {
    return location.protocol === "http:" || location.protocol === "https:";
  }

  function setBackendBadge(status) {
    var el = $("#store-badge");
    if (!el) return;
    var n = status === "offline" ? pendingCount() : 0;
    var map = {
      server:  ["Postgres", "ok",   "Saved to Postgres (Docker)"],
      saving:  ["Saving…",  "busy", "Writing to Postgres…"],
      offline: ["Offline",  "bad",  n
        ? "Server unreachable — " + n + (n === 1 ? " change is" : " changes are") + " kept in this browser and will be sent when it's back"
        : "Server unreachable — retrying"],
      error:   ["Not saved", "bad", "The server refused the save — your changes are still kept in this browser"],
      local:   ["Browser",  "warn", "Saved in this browser only. Start Docker to use Postgres."]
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

  /* TUỲ CHỌN HỌC — chiều thẻ, thứ tự từ, đọc to, phân loại Know/Still learning,
     kiểu ôn chọn lần trước. Cũng là sở thích của máy này như sáng/tối, nên đi
     cùng state.settings. Giá trị lạ (bản cũ, sửa tay) thì coi như mặc định. */
  var PREF_DEFAULTS = { dir: "en-vi", order: "smart", autoplay: false, track: true, mode: "flash" };
  var PREF_OK = {
    dir: ["en-vi", "vi-en", "both"],
    order: ["smart", "shuffle", "newest", "oldest", "az", "hardest"],
    mode: ["flash", "practice", "quiz", "listen", "mixed"]
  };
  function pref(k) {
    var v = state.settings[k];
    if (v === undefined || v === null) return PREF_DEFAULTS[k];
    if (PREF_OK[k] && PREF_OK[k].indexOf(v) < 0) return PREF_DEFAULTS[k];
    return v;
  }
  function setPref(k, v) {
    state.settings[k] = v;
    // Chế độ server: tuỳ chọn không lên Postgres, khỏi gọi save() kẻo đánh
    // thức cả vòng đồng bộ chỉ để thấy không có gì để gửi.
    if (backend === "server") saveSettingsLocally();
    else save();
  }

  function save() {
    if (backend === "server") {
      saveSettingsLocally();
      persistMirror();
      if (!sync.offline) setBackendBadge("saving");
      // Gộp 400ms: chấm liền tay 5 thẻ chỉ thành một lượt gửi.
      clearTimeout(sync.timer);
      sync.timer = setTimeout(kick, 400);
      return;
    }
    if (!storageOK) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) {
      storageOK = false;
      var b = $("#storage-warn"); if (b) b.hidden = false;
      toast("Storage is full or blocked — this was not saved");
    }
  }

  /* =========================================================================
     ĐỒNG BỘ VỚI SERVER — gửi phần THAY ĐỔI, không gửi đè cả kho

     Trước đây mỗi lần lưu là PUT nguyên kho trong bộ nhớ của tab. Máy tính
     mở từ sáng, điện thoại thêm 5 từ, máy tính chấm một thẻ → 5 từ mới biến
     mất, vì bản của máy tính không có chúng. Và server mà rớt giữa buổi thì
     mọi lượt chấm chưa gửi chỉ nằm trong RAM — đóng tab là mất.

     Giờ máy này nhớ thêm một thứ: "server đang giữ gì, theo hiểu biết gần
     nhất của mình" (base). So kho hiện tại với base là biết chính xác mình
     đã đổi gì:
       từ có dấu vân tay khác base   → mình đã sửa/chấm → gửi từ đó
       từ có ở base mà kho không có  → mình đã xoá       → gửi lệnh xoá id
       nhật ký ngày lớn hơn base     → gửi phần chênh để server CỘNG vào
     Server chỉ đụng tới đúng những thứ đó, nên thay đổi của máy khác còn nguyên.

     Kho, base và gói đang gửi dở đều được chép xuống localStorage sau mỗi
     thay đổi. Mất mạng, đóng tab, tắt máy — lần mở sau gửi tiếp từ đó.
     ========================================================================= */
  var SYNC_KEY = "recall-vault-sync";
  var sync = {
    client: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10),   // mỗi lần tải trang là một client
    seq: 0,             // số thứ tự gói gửi của client này
    rev: 0,             // phiên bản kho trên server mà máy này đã thấy
    base: {},           // id → dấu vân tay của từ, đúng như server đang giữ
    baseLog: {},        // ngày → số liệu nhật ký server đang giữ
    baseBest: 0,
    replace: false,     // lượt gửi tới phải THAY cả kho (nạp bộ mẫu, xoá hết, thay bằng bản sao lưu)
    allowEmpty: false,
    outbox: null,       // gói đang gửi dở — gửi lại Y NGUYÊN (cùng client/seq) cho tới khi server nhận
    busy: false, wantPull: false, timer: null, retryMs: 0, offline: false, lastToast: 0,
    paused: false       // đang khởi động / khôi phục ảnh chụp — vòng đồng bộ đứng yên
  };

  /* Dấu vân tay của một từ: đủ để biết từ có đổi không, mà không phải cất cả
     bản sao. Liệt kê trường theo thứ tự cố định — thứ tự khoá trong object
     không đáng tin. ease làm tròn vì Postgres giữ nó dạng REAL (float4). */
  var PRINT_FIELDS = ["word", "ipa", "pos", "en", "vi", "ex", "exVi", "note", "tags", "level", "ease", "interval",
    "due", "reps", "lapses", "easyStreak", "retired", "fav", "hard", "addedAt", "lastReview"];
  function wordPrint(w) {
    var parts = [];
    for (var i = 0; i < PRINT_FIELDS.length; i++) {
      var f = PRINT_FIELDS[i], v = w[f];
      if (f === "ease") v = Math.round((Number(v) || 0) * 100);
      else if (f === "tags") v = (v || []).join("\u001f");
      parts.push(v == null ? "" : String(v));
    }
    var s = parts.join("\u001e"), h = 2166136261;
    for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + "." + s.length.toString(36);
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  /* Phần nhật ký máy này có mà server (theo base) chưa có. Số lượt chỉ tăng,
     nên phần chênh luôn ≥ 0 và server chỉ việc cộng vào.
     Mục tiêu ngày thì chỉ được HẠ (xem dayGoal): gửi khi server chưa có, hoặc
     khi máy này chốt thấp hơn — server giữ số nhỏ nhất. */
  function logDelta(e, o) {
    e = e || {}; o = o || {};
    var d = {
      reviews: Math.max(0, (e.reviews || 0) - (o.reviews || 0)),
      correct: Math.max(0, (e.correct || 0) - (o.correct || 0)),
      done:    Math.max(0, (e.done || 0) - (o.done || 0)),
      learn:   Math.max(0, (e.learn || 0) - (o.learn || 0)),
      goal:    e.goal && (!o.goal || e.goal < o.goal) ? e.goal : 0,
      /* Ba bước + kéo bộ sớm: gửi GIÁ TRỊ, không phải phần chênh — server
         lấy số lớn hơn / cộng bit, nên gửi trùng cũng không sao. setIds luôn
         đi kèm round của nó để server biết đó là bộ mới hay cũ. */
      round:   (e.round || 0) > (o.round || 0) ? e.round : 0,
      pulled:  (e.pulled || 0) > (o.pulled || 0) ? e.pulled : 0,
      steps:   (e.steps || 0) & ~(o.steps || 0) ? e.steps : 0,
      setIds:  e.setIds && e.setIds !== o.setIds ? e.setIds : ""
    };
    if (d.setIds) d.round = e.round || 0;
    return d.reviews || d.correct || d.done || d.learn || d.goal || d.round || d.pulled || d.steps || d.setIds ? d : null;
  }

  /* Gộp phần ba bước của hai bản nhật ký ngày (r = server, m = máy này). */
  function mergeFlow(e, r, m) {
    r = r || {}; m = m || {};
    var round = Math.max(r.round || 0, m.round || 0);
    if (round) e.round = round;
    var pulled = Math.max(r.pulled || 0, m.pulled || 0);
    if (pulled) e.pulled = pulled;
    var steps = (r.steps || 0) | (m.steps || 0);
    if (steps) e.steps = steps;
    var ids = m.setIds && (m.round || 0) >= (r.round || 0) ? m.setIds : r.setIds;
    if (ids) e.setIds = ids;
    return e;
  }

  /* Gói gửi lên: chỉ những gì máy này đã đổi. null = không có gì để gửi. */
  function buildBatch() {
    var b = { client: sync.client, seq: sync.seq + 1, base: sync.rev };
    if (sync.replace) {
      b.replace = true;
      b.allowEmpty = sync.allowEmpty;
      b.words = clone(state.words);
      b.log = clone(state.log);
      b.best = state.best;
      return b;
    }
    var seen = {}, words = [];
    state.words.forEach(function (w) {
      seen[w.id] = true;
      if (sync.base[w.id] !== wordPrint(w)) words.push(w);
    });
    var remove = Object.keys(sync.base).filter(function (id) { return !seen[id]; });
    var log = {}, nLog = 0;
    Object.keys(state.log).forEach(function (d) {
      var x = logDelta(state.log[d], sync.baseLog[d]);
      if (x) { log[d] = x; nLog++; }
    });
    var best = state.best > sync.baseBest ? state.best : 0;
    if (!words.length && !remove.length && !nLog && !best) return null;
    b.words = clone(words);
    b.remove = remove;
    b.log = log;
    b.best = best;
    return b;
  }

  /* Bao nhiêu thay đổi chưa tới được server — chỉ để báo cho người dùng. */
  function pendingCount() {
    if (backend !== "server") return 0;
    var ids = {}, n = 0, logOnly = false;
    [sync.outbox, buildBatch()].forEach(function (b) {
      if (!b) return;
      if (b.replace) { ids["*all"] = 1; return; }
      b.words.forEach(function (w) { ids[w.id] = 1; });
      b.remove.forEach(function (id) { ids[id] = 1; });
      if (!b.words.length && !b.remove.length) logOnly = true;
    });
    for (var k in ids) n++;
    return n || (logOnly ? 1 : 0);
  }

  /* Server đã nhận gói b → base tiến lên đúng bằng những gì vừa gửi. */
  function commitBatch(b, res) {
    if (b.replace) {
      sync.base = {};
      b.words.forEach(function (w) { sync.base[w.id] = wordPrint(w); });
      sync.baseLog = clone(b.log);
      sync.baseBest = b.best || 0;
    } else {
      b.words.forEach(function (w) { sync.base[w.id] = wordPrint(w); });
      b.remove.forEach(function (id) { delete sync.base[id]; });
      Object.keys(b.log).forEach(function (d) {
        var o = sync.baseLog[d] || (sync.baseLog[d] = { reviews: 0, correct: 0, goal: 0, done: 0, learn: 0 });
        var x = b.log[d];
        o.reviews = (o.reviews || 0) + x.reviews;
        o.correct = (o.correct || 0) + x.correct;
        o.done = (o.done || 0) + x.done;
        o.learn = (o.learn || 0) + x.learn;
        if (x.goal && (!o.goal || x.goal < o.goal)) o.goal = x.goal;
        mergeFlow(o, clone(o), x);
      });
      if (b.best > sync.baseBest) sync.baseBest = b.best;
    }
    // Có máy khác ghi xen vào giữa lúc mình gửi → chưa được coi là "đã thấy"
    // phiên bản mới; giữ số cũ để lần tải về lấy đủ những gì họ đã ghi.
    if (res.prev === b.base) sync.rev = res.rev;
    else sync.wantPull = true;
  }

  /* Ghi kho + base + gói dở xuống localStorage. Chỉ ở chế độ server — chế độ
     file:// đã có KEY riêng làm việc này. */
  function persistMirror() {
    if (!storageOK || backend !== "server") return;
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify({
        v: 1, words: state.words, log: state.log, best: state.best,
        rev: sync.rev, base: sync.base, baseLog: sync.baseLog, baseBest: sync.baseBest,
        replace: sync.replace, allowEmpty: sync.allowEmpty, outbox: sync.outbox
      }));
    } catch (e) { /* đầy bộ nhớ: app vẫn chạy, chỉ mất lớp bảo vệ khi offline */ }
  }
  function readMirror() {
    if (!storageOK) return null;
    try {
      var m = JSON.parse(localStorage.getItem(SYNC_KEY) || "null");
      return m && Array.isArray(m.words) ? m : null;
    } catch (e) { return null; }
  }
  function adoptMirror(m) {
    state.words = m.words.map(normalise);
    state.log = m.log || {};
    state.best = m.best || 0;
    sync.rev = m.rev || 0;
    sync.base = m.base || {};
    sync.baseLog = m.baseLog || {};
    sync.baseBest = m.baseBest || 0;
    sync.replace = !!m.replace;
    sync.allowEmpty = !!m.allowEmpty;
    sync.outbox = m.outbox || null;
  }
  /* Lấy nguyên bản server, bỏ mọi thay đổi chưa gửi (dùng sau khi khôi phục ảnh chụp). */
  function adoptRemote(data) {
    state.words = (data.words || []).map(normalise);
    state.log = clone(data.log || {});
    state.best = data.best || 0;
    sync.base = {};
    state.words.forEach(function (w) { sync.base[w.id] = wordPrint(w); });
    sync.baseLog = clone(data.log || {});
    sync.baseBest = state.best;
    sync.rev = data.rev || 0;
    sync.outbox = null; sync.replace = false; sync.allowEmpty = false;
  }

  /* GỘP BA CHIỀU: kho máy này × base × bản server mới tải về.
     Từ nào máy này đã đổi thì giữ bản của máy này (nó sẽ được gửi lên ngay
     sau). Từ nào máy này không đụng tới thì lấy bản server — kể cả khi máy
     khác đã xoá nó. Trả về true nếu có gì trên màn hình cần vẽ lại. */
  function mergeRemote(data) {
    var list = (data.words || []).map(normalise), remote = {}, have = {}, kept = [], changed = false;
    list.forEach(function (w) { remote[w.id] = w; });
    state.words.forEach(function (w) {
      have[w.id] = true;
      var b = sync.base[w.id];
      if (b === undefined || wordPrint(w) !== b) { kept.push(w); return; }   // máy này đã thêm/sửa
      var r = remote[w.id];
      if (!r) { changed = true; return; }                                    // máy khác đã xoá
      // Chép vào ĐÚNG object cũ: phiên ôn đang chạy giữ tham chiếu tới nó.
      if (wordPrint(r) !== b) { for (var k in r) w[k] = r[k]; changed = true; }
      kept.push(w);
    });
    list.forEach(function (r) {
      if (have[r.id] || sync.base[r.id] !== undefined) return;   // đã có, hoặc máy này vừa xoá và đang chờ gửi
      kept.unshift(r);
      changed = true;
    });
    state.words = kept;

    // Nhật ký = bản server + phần máy này chưa gửi.
    var rlog = data.log || {}, days = {}, log = {};
    Object.keys(rlog).concat(Object.keys(state.log)).forEach(function (d) { days[d] = true; });
    Object.keys(days).forEach(function (d) {
      var r = rlog[d], mine = logDelta(state.log[d], sync.baseLog[d]);
      if (!r && !mine) { if (state.log[d]) changed = true; return; }
      r = r || {}; mine = mine || {};
      var goal = r.goal || 0;   // mục tiêu: lấy số nhỏ nhất đã chốt (xem logDelta)
      if (mine.goal && (!goal || mine.goal < goal)) goal = mine.goal;
      var e = {
        reviews: (r.reviews || 0) + (mine.reviews || 0),
        correct: (r.correct || 0) + (mine.correct || 0),
        goal: goal,
        done: (r.done || 0) + (mine.done || 0),
        learn: (r.learn || 0) + (mine.learn || 0)
      };
      mergeFlow(e, r, mine);
      var o = state.log[d] || {};
      if (o.reviews !== e.reviews || o.done !== e.done || o.goal !== e.goal ||
          (o.round || 0) !== (e.round || 0) || (o.pulled || 0) !== (e.pulled || 0) ||
          (o.steps || 0) !== (e.steps || 0)) changed = true;
      log[d] = e;
    });
    state.log = log;

    var pendingBest = state.best > sync.baseBest ? state.best : 0;
    state.best = Math.max(data.best || 0, pendingBest);

    sync.base = {};
    list.forEach(function (w) { sync.base[w.id] = wordPrint(w); });
    sync.baseLog = clone(rlog);
    sync.baseBest = data.best || 0;
    sync.rev = data.rev || 0;
    return changed;
  }

  function readJSON(r) {
    return r.json().catch(function () { return {}; }).then(function (body) {
      if (r.ok) return body;
      var err = new Error(body.error || ("HTTP " + r.status));
      err.status = r.status;
      throw err;
    });
  }
  /* fetch có hạn chót. Một yêu cầu treo (DB không trả lời, Wi-Fi chập chờn)
     sẽ giữ cờ busy mãi mãi và chặn cả vòng đồng bộ. Quá hạn thì huỷ và coi
     như mất mạng; gói đã gửi mà server thực ra có nhận thì lần gửi lại sẽ bị
     server nhận ra là trùng. */
  function fetchT(url, opts, ms) {
    opts = opts || {};
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 12000) : null;
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  function fetchState(since) {
    return fetchT(API + "/state" + (since != null ? "?since=" + since : ""), { headers: { Accept: "application/json" }, cache: "no-store" }, 8000)
      .then(readJSON)
      .then(function (data) {
        if (!data || (!data.same && !Array.isArray(data.words))) throw new Error("Unexpected reply from the server");
        return data;
      });
  }

  function sendOutbox() {
    var b = sync.outbox;
    sync.busy = true;
    if (!sync.offline) setBackendBadge("saving");
    return fetchT(API + "/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b)
    }, 15000).then(readJSON).then(function (res) {
      sync.busy = false;
      if (sync.outbox === b) sync.outbox = null;
      commitBatch(b, res);
      backOnline();
      persistMirror();
    }, function (err) { sync.busy = false; throw err; });
  }

  function pull() {
    sync.busy = true;
    sync.wantPull = false;
    // rev 0 = chưa từng thấy bản nào (hoặc DB chưa ghi lần nào): tải đủ cả kho.
    return fetchState(sync.rev > 0 ? sync.rev : null).then(function (data) {
      sync.busy = false;
      backOnline();
      if (data.same) { sync.rev = data.rev; return; }
      var changed = mergeRemote(data);
      persistMirror();
      if (changed) refreshView();
    }, function (err) { sync.busy = false; sync.wantPull = true; throw err; });
  }

  /* MỘT VÒNG LÀM VIỆC, MỖI LÚC MỘT VIỆC
     Gửi và tải không bao giờ chạy song song: tải về giữa lúc gói đang bay thì
     không biết server đã có gói đó hay chưa, và số lượt ôn bị cộng hai lần.
     Thứ tự ưu tiên: gói dở → thay đổi mới → tải về. */
  function kick() {
    clearTimeout(sync.timer); sync.timer = null;
    if (backend !== "server" || sync.busy || sync.paused) return;
    stageBatch();
    var job = sync.outbox ? sendOutbox() : sync.wantPull ? pull() : null;
    if (!job) { if (!sync.offline) setBackendBadge("server"); return; }
    job.then(kick, syncFailed);
  }

  /* Đóng băng thay đổi hiện có thành gói gửi (nếu chưa có gói nào đang chờ). */
  function stageBatch() {
    if (sync.outbox) return;
    var b = buildBatch();
    if (!b) return;
    sync.seq = b.seq;
    if (b.replace) { sync.replace = false; sync.allowEmpty = false; }
    sync.outbox = b;
    persistMirror();
  }

  /* Gửi nốt mọi thứ đang chờ, một lượt. Dùng trước những thao tác cần server
     có đủ dữ liệu (khôi phục ảnh chụp). */
  function flushPending() {
    if (sync.busy || sync.paused) return Promise.reject(new Error("still saving — try again in a moment"));
    clearTimeout(sync.timer); sync.timer = null;
    stageBatch();
    return sync.outbox ? sendOutbox().then(function () { stageBatch(); return sync.outbox ? sendOutbox() : null; }) : Promise.resolve();
  }

  function requestPull() {
    if (backend !== "server") return;
    sync.wantPull = true;
    kick();
  }

  function backOnline() {
    sync.retryMs = 0;
    if (!sync.offline) return;
    sync.offline = false;
    toast("Back online — server reconnected");
  }

  function syncFailed(err) {
    var status = err && err.status;
    if (status === 401) {
      // Cổng điện thoại: mã truy cập đã đổi hoặc cookie hết hạn.
      sync.offline = true;
      setBackendBadge("offline");
      toast("Access code needed again — reload the page");
      return;
    }
    if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
      // Server từ chối hẳn — thử lại y nguyên cũng vô ích. Giữ gói lại (không
      // bỏ dữ liệu), báo rõ, đợi thao tác sau hoặc lần tải trang sau.
      setBackendBadge("error");
      if (Date.now() - sync.lastToast > 8000) { sync.lastToast = Date.now(); toast("Server refused the save: " + err.message); }
      return;
    }
    // Mất mạng / server sập: thử lại giãn dần 3s → 6s → … → 60s.
    var wasOffline = sync.offline;
    sync.offline = true;
    setBackendBadge("offline");
    if (!wasOffline && (sync.outbox || buildBatch()) && Date.now() - sync.lastToast > 8000) {
      sync.lastToast = Date.now();
      toast("Server unreachable — your reviews are kept in this browser and will be sent later");
    }
    sync.retryMs = Math.min(60000, sync.retryMs ? sync.retryMs * 2 : 3000);
    clearTimeout(sync.timer);
    sync.timer = setTimeout(kick, sync.retryMs);
  }

  /* Vẽ lại trang đang xem sau khi tải được thay đổi của máy khác — nhẹ tay,
     không cuộn lên đầu, không chạy lại hiệu ứng. */
  function refreshView() {
    if (session.active) { renderChrome(); return; }
    if (currentView === "today") renderToday();
    else if (currentView === "vault") renderVault(false);
    else if (currentView === "stats") renderStats();
    else if (currentView === "review") renderSetup();
    else renderChrome();
  }

  /* Thay toàn bộ kho ở lượt gửi tới (nạp bộ mẫu, thay bằng bản sao lưu, xoá hết). */
  function markReplace(allowEmpty) {
    sync.replace = true;
    sync.allowEmpty = !!allowEmpty;
  }

  /* Tab bị ẩn → gửi ngay, khỏi đợi 400ms. Tab sắp chết → bắn gói đi bằng
     keepalive (request sống tiếp sau khi trang đã đi). Kể cả khi nó không tới
     nơi, gói đã nằm sẵn trong localStorage và lần mở sau sẽ gửi lại — server
     nhận ra gói trùng nhờ client/seq nên không cộng hai lần. */
  function flushNow(leaving) {
    if (backend !== "server") return;
    if (!leaving) { kick(); return; }
    clearTimeout(sync.timer); sync.timer = null;
    if (!sync.busy) stageBatch();
    persistMirror();
    // Gói đang bay dở thì thôi: gửi thêm gói sau trước khi gói trước được xác
    // nhận là phá thứ tự. Phần còn lại đã nằm trong localStorage.
    if (sync.busy || !sync.outbox) return;
    try {
      fetch(API + "/sync", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sync.outbox), keepalive: true }).catch(function () { /* lần sau gửi lại */ });
    } catch (e) { /* trình duyệt không hỗ trợ keepalive: lần sau gửi lại */ }
  }
  window.addEventListener("pagehide", function () { flushNow(true); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) requestPull(); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flushNow(false);
    else requestPull();   // quay lại tab: có thể máy khác vừa học
  });
  window.addEventListener("online", function () { kick(); });
  // Tab để mở cả buổi: thỉnh thoảng hỏi server có gì mới. Không có gì thì
  // server chỉ trả về một dòng { rev, same: true }.
  setInterval(function () { if (document.visibilityState === "visible") requestPull(); }, 60000);

  /* KHỞI ĐỘNG Ở CHẾ ĐỘ SERVER
     1. Có bản sao trong trình duyệt → mở app NGAY bằng nó, không bắt người
        học nhìn màn hình trống trong lúc chờ server.
     2. Phía sau: gói dở từ lần trước → gửi trước tiên (server tự bỏ nếu đã
        nhận rồi), rồi tải bản server và gộp vào, vẽ lại nếu có gì khác.
     3. Server không trả lời → cứ học bằng bản sao, tự gửi khi server về.
     Không có bản sao (lần đầu mở trên máy này) thì phải đợi server.
     Trả về (Promise) true nếu cần nạp bộ từ khởi động: DB mới tinh, chưa từng ghi. */
  function loadRemote() {
    if (!serverPossible()) return Promise.resolve(false);
    backend = "server";
    try {
      var s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
      if (!s) s = (JSON.parse(localStorage.getItem(KEY) || "{}") || {}).settings;  // bản cũ
      if (s) state.settings = Object.assign(state.settings, s);
    } catch (e) { /* không có cũng không sao */ }

    var m = readMirror();
    if (m) adoptMirror(m);
    sync.paused = true;
    var first = sync.outbox ? sendOutbox().catch(function (err) {
      // Server từ chối hẳn gói này (4xx): vẫn mở app bình thường, gói được giữ
      // lại và lỗi sẽ hiện ở lượt gửi sau. Mất mạng thì để nhánh dưới lo.
      if (!(err.status >= 400 && err.status < 500)) throw err;
    }) : Promise.resolve();

    var reconcile = first.then(function () { return fetchState(null); }).then(function (data) {
      /* Phiên bản trên server LÙI so với lần trước máy này thấy → DB vừa bị
         tạo lại (docker compose down -v). Đừng để bản sao trong trình duyệt
         chết theo: coi mọi thứ ở đây là "chưa gửi", để nó được đưa lên lại. */
      var reset = m && data.rev < sync.rev;
      if (reset) { sync.base = {}; sync.baseLog = {}; sync.baseBest = 0; sync.outbox = null; sync.replace = false; }
      var changed = m ? mergeRemote(data) : (adoptRemote(data), true);
      if (reset && state.words.length) toast("The server was reset — uploading your " + state.words.length + " words from this browser");
      sync.paused = false;
      persistMirror();
      setBackendBadge("server");
      // Có thay đổi chưa gửi (từ lần offline trước) → gửi ngay.
      setTimeout(kick, 0);
      // Đợi app vẽ xong rồi mới hỏi về dữ liệu offline của bản cũ (backup.js).
      setTimeout(offerLegacyMerge, 1200);
      return { changed: changed, needsSeed: !data.words.length && !data.rev && !state.words.length };
    }, function () {
      sync.paused = false;
      // Không tới được server. KHÔNG nạp bộ mẫu: nạp là thay cả kho, và lượt
      // gửi đầu tiên khi server về sẽ xoá sạch dữ liệu thật trên đó.
      sync.offline = true;
      sync.wantPull = true;
      setBackendBadge("offline");
      toast(m ? "Can't reach the server — studying from this browser's copy" : "Can't reach the server — trying again");
      sync.retryMs = 3000;
      sync.timer = setTimeout(kick, sync.retryMs);
      return { changed: false, needsSeed: false };
    });

    if (!m) return reconcile.then(function (r) { return r.needsSeed; });
    // Đã mở app bằng bản sao; đối chiếu xong mới biết có cần vẽ lại không.
    reconcile.then(function (r) {
      if (r.needsSeed) { seed(); refreshView(); }
      else if (r.changed) refreshView();
    });
    return Promise.resolve(false);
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
    var retired = !!w.retired, interval = w.interval || 0, due = w.due || todayKey();
    /* Từ rút theo luật cũ thì bị rút vĩnh viễn, hạn còn để ở mức ~1 tháng.
       Giờ từ rút có kỳ kiểm tra lại (srs.js, RECHECK_FIRST): hẹn tính từ lần
       ôn cuối. Chỉ phụ thuộc dữ liệu của chính từ đó, nên máy nào chuyển
       cũng ra cùng một kết quả. */
    if (retired && interval < RECHECK_FIRST) {
      interval = RECHECK_FIRST;
      due = addDaysKey(w.lastReview || w.addedAt || due, RECHECK_FIRST);
    }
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
      interval: interval,
      due: due,
      reps: w.reps || 0,
      lapses: w.lapses || 0,
      easyStreak: w.easyStreak || 0,
      retired: retired,
      fav: !!w.fav,
      hard: !!w.hard,
      addedAt: w.addedAt || todayKey(),
      lastReview: w.lastReview || null
    };
  }

