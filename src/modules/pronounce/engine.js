  /* =========================================================================
     5f. PRONOUNCE · ENGINE — tải mô hình, thu âm, chạy mô hình trong máy.

     Mô hình: OpenPronounce/wav2vec2-base-phones-en (bản int8, 123 MB), nhận
     âm tiếng Anh. Chạy bằng ONNX Runtime Web (WebAssembly), không có server
     nào nghe giọng bạn.

     VÌ SAO TỰ CẤT VÀO IndexedDB THAY VÌ ĐỂ TRÌNH DUYỆT CACHE
     Mở app bằng double-click (file://) thì Chrome không giữ cache HTTP cho
     những gì tải về — mỗi lần mở lại sẽ tải lại 135 MB. Nên mọi file (thư
     viện lẫn mô hình) được tải đúng MỘT lần, kiểm mã SHA-256, rồi cất vào
     IndexedDB. Từ đó chạy không cần mạng. Thư viện cũng nạp từ bản đã cất
     (qua blob URL), không chạy thẳng mã từ CDN.

     Đổi phiên bản mô hình hay thư viện = đổi url + sha + size ở dưới. Bản
     cũ trong IndexedDB tự bị thay vì sha không còn khớp.
     ========================================================================= */
  var PRON_ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/";
  var PRON_HF = "https://huggingface.co/OpenPronounce/wav2vec2-base-phones-en/resolve/2e12ec2f203c8bf6019647add921482fa593da21/";
  var PRON_ASSETS = [
    { key: "ort",   url: PRON_ORT + "ort.wasm.min.js",             size: 49926,     type: "text/javascript",
      sha: "c6bc9f8e1d0ecc3983a57910e6a30b2230a512bcd2e0207cd64306459c3de7b4" },
    { key: "mjs",   url: PRON_ORT + "ort-wasm-simd-threaded.mjs",  size: 20321,     type: "text/javascript",
      sha: "90a557d15c02bac4504d95b67f431d8594635ed2a0a62a7f2cd83d090ff91d3e" },
    { key: "wasm",  url: PRON_ORT + "ort-wasm-simd-threaded.wasm", size: 11905541,  type: "application/wasm",
      sha: "45eaee27761ad883742a8d4b8fce1538d60ce43b51adf1726fafccc59b8c1a15" },
    { key: "vocab", url: PRON_HF + "vocab.json",                   size: 4637,      type: "application/json",
      sha: "d732ab2456c0c017930001dc9af0b41b3b93d25b2eb9740bf9d925508d7d87d0" },
    { key: "model", url: PRON_HF + "onnx/model_int8.onnx",         size: 122963394, type: "application/octet-stream",
      sha: "52103da71501481a503681ac90c6d6fcf01e08bfeeb14d155998cbf7dc6ea811" }
  ];
  var PRON_TOTAL = PRON_ASSETS.reduce(function (s, a) { return s + a.size; }, 0);

  var pron = {
    ready: false,      // mô hình đã nằm trong bộ nhớ, chấm được ngay
    loading: null,     // Promise của lần nạp đang chạy
    cached: null,      // đã cất đủ file trong máy chưa (null = chưa dò)
    session: null,
    onProgress: null
  };

  /* ---------- IndexedDB: một kho "files", khoá = tên file ---------- */
  var PRON_DB = "recall-vault-pron";
  function pronDb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("no-idb"));
      var rq;
      try { rq = indexedDB.open(PRON_DB, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore("files"); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error("idb")); };
    });
  }
  function pronDbGet(db, key) {
    return new Promise(function (res) {
      try {
        var rq = db.transaction("files").objectStore("files").get(key);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function pronDbPut(db, key, val) {
    return new Promise(function (res) {
      try {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").put(val, key);
        tx.oncomplete = function () { res(true); };
        tx.onerror = tx.onabort = function () { res(false); };   // hết chỗ: vẫn chạy được, lần sau tải lại
      } catch (e) { res(false); }
    });
  }

  /** Đã có đủ file trong máy chưa — để biết có phải hỏi trước khi tải 135 MB. */
  function pronCheckCached() {
    if (pron.cached !== null) return Promise.resolve(pron.cached);
    return pronDb().then(function (db) {
      return Promise.all(PRON_ASSETS.map(function (a) { return pronDbGet(db, a.key); })).then(function (rows) {
        pron.cached = rows.every(function (r, i) { return r && r.sha === PRON_ASSETS[i].sha && r.blob; });
        return pron.cached;
      });
    }).catch(function () { pron.cached = false; return false; });
  }

  function pronHex(buf) {
    var a = new Uint8Array(buf), s = "";
    for (var i = 0; i < a.length; i++) s += (a[i] < 16 ? "0" : "") + a[i].toString(16);
    return s;
  }
  function pronVerify(blob, sha) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(blob);
    return blob.arrayBuffer()
      .then(function (buf) { return crypto.subtle.digest("SHA-256", buf); })
      .then(function (h) {
        if (pronHex(h) !== sha) { var e = new Error("hash"); e.code = "hash"; throw e; }
        return blob;
      });
  }

  function pronFetch(a, onBytes) {
    return fetch(a.url, { mode: "cors", credentials: "omit" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      if (!r.body || !r.body.getReader) {
        return r.blob().then(function (b) { onBytes(a.size); return new Blob([b], { type: a.type }); });
      }
      var reader = r.body.getReader(), parts = [];
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) return new Blob(parts, { type: a.type });
          parts.push(x.value);
          onBytes(x.value.byteLength);
          return pump();
        });
      }
      return pump();
    });
  }

  /**
   * Nạp mô hình vào bộ nhớ: lấy từ IndexedDB, thiếu gì thì tải. Gọi lại khi
   * đang nạp thì trả về đúng Promise đang chạy.
   * onProgress(phần 0..1, byte đã có, tổng byte, giai đoạn "net" | "init")
   */
  function pronLoad(onProgress) {
    pron.onProgress = onProgress || null;
    if (pron.ready) return Promise.resolve();
    if (pron.loading) return pron.loading;
    var done = 0, files = {}, db = null;
    function tick(n, phase) {
      done += n;
      if (pron.onProgress) pron.onProgress(Math.min(1, done / PRON_TOTAL), done, PRON_TOTAL, phase || "net");
    }
    pron.loading = pronDb().catch(function () { return null; }).then(function (d) {
      db = d;
      // Lần lượt từng file: thanh tiến độ chạy đều, và không bao giờ giữ hai
      // bản 123 MB trong bộ nhớ cùng lúc.
      return PRON_ASSETS.reduce(function (p, a) {
        return p.then(function () {
          return (db ? pronDbGet(db, a.key) : Promise.resolve(null)).then(function (hit) {
            if (hit && hit.sha === a.sha && hit.blob) { files[a.key] = hit.blob; tick(a.size, "disk"); return; }
            return pronFetch(a, tick)
              .then(function (blob) { return pronVerify(blob, a.sha); })
              .then(function (blob) {
                files[a.key] = blob;
                if (db) return pronDbPut(db, a.key, { sha: a.sha, blob: blob, at: Date.now() });
              });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      pron.cached = true;
      // Xin trình duyệt đừng tự xoá 135 MB này khi ổ đầy (Chrome tự quyết, không hỏi)
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* bỏ qua */ }
      if (pron.onProgress) pron.onProgress(1, PRON_TOTAL, PRON_TOTAL, "init");
      return pronStartRuntime(files);
    }).then(function () {
      pron.ready = true;
      pron.loading = null;
    }, function (e) {
      pron.loading = null;
      throw e;
    });
    return pron.loading;
  }

  function pronScript(blob) {
    if (window.ort && window.ort.InferenceSession) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = URL.createObjectURL(blob);
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error("ort-script")); };
      document.head.appendChild(s);
    });
  }

  function pronStartRuntime(files) {
    return pronScript(files.ort).then(function () {
      var ort = window.ort;
      if (!ort || !ort.InferenceSession) throw new Error("ort");
      ort.env.logLevel = "error";
      // Đa luồng cần trang "cross-origin isolated" — file:// và localhost
      // thường không có. Một luồng là đủ: một từ chấm dưới một giây.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = {
        mjs: URL.createObjectURL(new Blob([files.mjs], { type: "text/javascript" })),
        wasm: URL.createObjectURL(new Blob([files.wasm], { type: "application/wasm" }))
      };
      return files.vocab.text();
    }).then(function (txt) {
      pronSetVocab(JSON.parse(txt));
      return files.model.arrayBuffer();
    }).then(function (buf) {
      return window.ort.InferenceSession.create(new Uint8Array(buf), {
        executionProviders: ["wasm"], graphOptimizationLevel: "all"
      });
    }).then(function (s) {
      pron.session = s;
      // Chạy nháp một lần: lần chạy đầu tiên luôn chậm vì phải cấp phát bộ nhớ.
      return pronRun(new Float32Array(8000));
    });
  }

  /** PCM 16 kHz đã chuẩn hoá → logits [T × V] */
  function pronRun(pcm) {
    var ort = window.ort;
    var feeds = { input_values: new ort.Tensor("float32", pcm, [1, pcm.length]) };
    return pron.session.run(feeds, ["logits"]).then(function (out) {
      var L = out.logits;
      return { data: L.data, T: L.dims[1], V: L.dims[2] };
    });
  }

  /* ---------- micro ---------- */

  /** "" nếu dùng được micro, nếu không thì lý do. */
  function pronMicIssue() {
    if (!window.isSecureContext) return "insecure";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return "nomic";
    if (typeof WebAssembly !== "object" || !(window.AudioContext || window.webkitAudioContext) ||
        !(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return "nowasm";
    return "";
  }

  /**
   * Thu MỘT lần nói. Tự dừng khi bạn im khoảng 0,7 giây sau khi đã nói,
   * hoặc khi gọi ctl.stop(). Huỷ bằng ctl.cancel().
   *   h.onStart()            micro đã mở, bắt đầu nói được
   *   h.onLevel(0..1)        độ to, khoảng 20 lần mỗi giây
   *   h.onDone({pcm, rate, voiced})   PCM một kênh ở tần số của máy
   *   h.onError(err)
   *
   * Lấy thẳng mẫu âm thanh qua Web Audio chứ không dùng MediaRecorder: một
   * đường duy nhất vừa đo độ to vừa ghi, không qua nén Opus rồi giải nén.
   * Thời gian tính theo SỐ MẪU đã nhận, nên tab bị trình duyệt hãm bộ hẹn
   * giờ cũng không làm lệch việc tự dừng.
   */
  function pronRecord(h) {
    var ctl = { state: "opening" };
    var stream = null, ctx = null, proc = null, watchdog = null;
    var parts = [], total = 0, rate = 48000, voiced = false;

    function release() {
      if (watchdog) { clearTimeout(watchdog); watchdog = null; }
      if (proc) { proc.onaudioprocess = null; try { proc.disconnect(); } catch (e) { /* đã ngắt */ } proc = null; }
      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
      if (ctx && ctx.state !== "closed") ctx.close().catch(function () {});
    }
    function finish() {
      if (ctl.state !== "recording") return;
      ctl.state = "done";
      release();
      var pcm = new Float32Array(total), o = 0;
      parts.forEach(function (p) { pcm.set(p, o); o += p.length; });
      parts = [];
      if (!total) return h.onError(new Error("silent-device"));
      h.onDone({ pcm: pcm, rate: rate, voiced: voiced });
    }

    ctl.stop = function () {
      if (ctl.state === "opening") ctl.state = "stop-asap";
      else finish();
    };
    ctl.cancel = function () {
      var was = ctl.state;
      ctl.state = "cancelled";
      if (was === "recording") release();
    };

    navigator.mediaDevices.getUserMedia({
      // Tắt lọc ồn và khử vọng: chúng làm mờ đúng những âm cần chấm nhất
      // (s, f, θ ở cuối từ). Giữ tự cân âm lượng.
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 }
    }).then(function (s) {
      stream = s;
      if (ctl.state === "cancelled") { release(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      rate = ctx.sampleRate;
      var src = ctx.createMediaStreamSource(stream);
      proc = ctx.createScriptProcessor(2048, 1, 1);
      // ScriptProcessor chỉ chạy khi nối tới loa — nối qua một nút câm để không vọng tiếng
      var mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(proc);
      proc.connect(mute);
      mute.connect(ctx.destination);

      var floor = -120, floorSet = false, over = 0, lastVoice = 0;
      proc.onaudioprocess = function (ev) {
        if (ctl.state !== "recording") return;
        var x = ev.inputBuffer.getChannelData(0);
        parts.push(new Float32Array(x));
        total += x.length;
        var s = 0;
        for (var i = 0; i < x.length; i++) s += x[i] * x[i];
        var db = 10 * Math.log10(s / x.length + 1e-12);
        var t = total / rate * 1000;
        // 250 ms đầu: đo tiếng ồn nền của phòng
        if (t < 250) { floor = floorSet ? Math.min(floor, db) : db; floorSet = true; }
        var on = Math.max(Math.min(floor, -42) + 12, -52);
        if (db > on) { over++; lastVoice = t; if (over >= 2) voiced = true; } else over = 0;
        if (h.onLevel) h.onLevel(Math.max(0, Math.min(1, (db + 62) / 46)));
        if ((voiced && t - lastVoice > 700) || t > (voiced ? 7000 : 6000)) finish();
      };
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      // Lưới an toàn: âm thanh không chảy vào (thiết bị treo) thì vẫn phải dừng
      watchdog = setTimeout(finish, 9000);

      var stopAsap = ctl.state === "stop-asap";   // bấm dừng trước khi micro kịp mở
      ctl.state = "recording";
      if (h.onStart) h.onStart();
      if (stopAsap) finish();
    }).catch(function (e) {
      release();
      if (ctl.state !== "cancelled") h.onError(e);
    });
    return ctl;
  }

  /** PCM ở tần số bất kỳ → Float32Array 16 kHz (tần số mô hình được học). */
  function pronTo16k(pcm, rate) {
    if (rate === 16000) return Promise.resolve(pcm);
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var off = new OAC(1, Math.max(1, Math.round(pcm.length * 16000 / rate)), 16000);
    var buf = off.createBuffer(1, pcm.length, rate);
    buf.getChannelData(0).set(pcm);
    var src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    return off.startRendering().then(function (b) { return b.getChannelData(0); });
  }

  /* Cắt khoảng lặng hai đầu: chấm nhanh hơn, dóng âm chuẩn hơn, và nghe lại
     không phải chờ. Ngưỡng thấp (−30 dB so với đỉnh) để không xén mất s/f/θ
     ở cuối từ. Trả về null nếu gần như không có tiếng. */
  function pronTrim(x) {
    var F = 320, n = Math.floor(x.length / F), e = new Float32Array(n), peak = 0, i, j;
    for (i = 0; i < n; i++) {
      var s = 0;
      for (j = i * F; j < (i + 1) * F; j++) s += x[j] * x[j];
      e[i] = Math.sqrt(s / F);
      if (e[i] > peak) peak = e[i];
    }
    if (peak < 0.003) return null;
    var th = Math.max(peak * 0.03, 0.0015), a = 0, b = n - 1;
    while (a < n && e[a] < th) a++;
    while (b > a && e[b] < th) b--;
    if (b - a < 4) return null;
    return x.slice(Math.max(0, (a - 10) * F), Math.min(x.length, (b + 15) * F));
  }

  /* Chuẩn hoá như Wav2Vec2FeatureExtractor: trung bình 0, phương sai 1. */
  function pronNorm(x) {
    var y = new Float32Array(x.length), m = 0, v = 0, i;
    for (i = 0; i < x.length; i++) m += x[i];
    m /= x.length;
    for (i = 0; i < x.length; i++) v += (x[i] - m) * (x[i] - m);
    var sd = Math.sqrt(v / x.length + 1e-7);
    for (i = 0; i < x.length; i++) y[i] = (x[i] - m) / sd;
    return y;
  }

  /** PCM → file WAV 16-bit để nghe lại giọng mình. */
  function pronWav(pcm, rate) {
    var n = pcm.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), i;
    function str(o, s) { for (var k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); }
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE");
    str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) {
      var s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  /** Một bản ghi → { result: kết quả của pronScore(), blob: WAV để nghe lại } */
  function pronAssess(rec, ipa, word) {
    return pronTo16k(rec.pcm, rec.rate).then(function (pcm) {
      var cut = pronTrim(pcm);
      if (!cut) return { result: { noSpeech: true, units: [], score: 0, heard: "" }, blob: pronWav(pcm, 16000) };
      var blob = pronWav(cut, 16000);
      return pronRun(pronNorm(cut)).then(function (o) {
        return { result: pronScore(o.data, o.T, o.V, ipa, word), blob: blob };
      });
    });
  }
