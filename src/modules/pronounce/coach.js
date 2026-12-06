  /* =========================================================================
     5g. PRONOUNCE · COACH — khung "nói theo" dưới thẻ từ.

     Cả app chỉ có MỘT khung. Mỗi khi một thẻ mới hiện ra, khung được dời tới
     thẻ đó (flashcard hoặc thẻ từ mới trong quiz) và làm lại từ đầu. Việc
     đang dở của từ trước (đang thu, đang chấm) bị bỏ qua nhờ coach.gen: mọi
     callback so gen của mình với gen hiện tại trước khi đụng vào giao diện.

     Từ mới: khung mở sẵn, mời nói thử. Từ đang ôn: khung ẩn, hiện khi bấm
     micro trên thẻ hoặc phím R.
     ========================================================================= */
  var PRON_ICON = {
    mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/></svg>',
    micSm: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/></svg>',
    stop: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor"/></svg>',
    spin: '<svg class="pron-spin" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="34 60"/></svg>',
    play: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    both: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3.5-3.5"/><path d="M20 16H7l3.5 3.5"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };

  var coach = {
    el: null, host: null, word: null, gen: 0,
    told: false,           // đã báo "trang này không dùng được micro" chưa
    state: "off",          // idle | ask | loading | ready | opening | listening | thinking | result | error
    rec: null,             // lần thu đang chạy (pronRecord)
    url: null,             // blob URL của giọng bạn vừa thu
    audio: null, playGen: 0,
    result: null, err: "", pct: 0, phase: "", got: 0
  };

  function pronIsNew(w) {
    return w.reps === 0 || !!(session.learning && session.learning[w.id] !== undefined);
  }
  function pronActive() { return !!(coach.host && coach.word); }

  /** Dời khung tới host, cho từ w. opts.open = hiện ngay. */
  function pronAttach(host, w, opts) {
    pronDetach();
    if (!host || !w) return;
    if (!coach.el) {
      coach.el = document.createElement("div");
      coach.el.className = "pron";
      coach.el.setAttribute("aria-live", "polite");
      coach.el.addEventListener("click", pronOnClick);
    }
    coach.host = host;
    coach.word = w;
    coach.state = "idle";
    coach.result = null;
    host.appendChild(coach.el);
    var open = !!(opts && opts.open);
    // Trang này không mở được micro (http qua IP, trình duyệt cũ): nói rõ vì
    // sao MỘT lần, sau đó thôi tự mở — bấm micro hoặc R vẫn xem lại được.
    var issue = open ? pronMicIssue() : "";
    if (issue) {
      open = !coach.told;
      coach.told = true;
      coach.state = "error";
      coach.err = issue;
    }
    host.hidden = !open;
    pronRender();
    if (open && !issue) pronWarm();
  }

  function pronDetach() {
    coach.gen++;
    coach.playGen++;
    if (coach.rec) { coach.rec.cancel(); coach.rec = null; }
    if (coach.audio) { coach.audio.pause(); coach.audio = null; }
    if (coach.url) { URL.revokeObjectURL(coach.url); coach.url = null; }
    if (coach.host) coach.host.hidden = true;
    coach.host = null;
    coach.word = null;
    coach.state = "off";
  }

  /* Đã từng tải mô hình thì nạp sẵn ở nền, để lúc bấm micro là thu được ngay.
     Chưa tải bao giờ thì KHÔNG tự tải — 135 MB phải do bạn đồng ý. */
  function pronWarm() {
    if (pron.ready || pron.loading || pronMicIssue()) return;
    var gen = coach.gen;
    pronCheckCached().then(function (cached) {
      if (!cached || gen !== coach.gen) return;
      setTimeout(function () {
        if (!pron.ready && !pron.loading) pronLoad(null).catch(function () { /* báo lỗi khi bấm micro */ });
      }, 700);
    });
  }

  /** Nút micro và phím R: mở micro, hoặc dừng nếu đang thu. */
  function pronToggle() {
    if (!pronActive()) return;
    coach.host.hidden = false;
    var st = coach.state;
    if (st === "listening" || st === "opening") { if (coach.rec) coach.rec.stop(); return; }
    if (st === "thinking" || st === "loading") return;
    var issue = pronMicIssue();
    if (issue) return pronFail(issue);
    if (pron.ready) return pronListen();
    var gen = coach.gen;
    pronCheckCached().then(function (cached) {
      if (gen !== coach.gen) return;
      if (cached || pron.loading) pronStartLoad(true);
      else { coach.state = "ask"; pronRender(); }
    });
  }

  function pronStartLoad(thenListen) {
    var gen = coach.gen;
    coach.state = "loading";
    coach.pct = 0; coach.got = 0;
    coach.phase = pron.cached ? "disk" : "net";
    pronRender();
    pronLoad(function (p, got, total, phase) {
      if (gen !== coach.gen) return;
      coach.pct = p; coach.got = got; coach.phase = phase;
      pronRenderProgress();
    }).then(function () {
      if (gen !== coach.gen) return;
      if (thenListen) pronListen();
      else { coach.state = "ready"; pronRender(); }
    }, function (e) {
      if (gen !== coach.gen) return;
      pronFail(e && e.code === "hash" ? "hash" : "load");
    });
  }

  function pronListen() {
    var gen = coach.gen, w = coach.word;
    try { if (speech.supported) window.speechSynthesis.cancel(); } catch (e) { /* bỏ qua */ }
    coach.playGen++;
    if (coach.audio) coach.audio.pause();
    coach.state = "opening";
    pronRender();
    coach.rec = pronRecord({
      onStart: function () {
        if (gen !== coach.gen) return;
        coach.state = "listening";
        pronRender();
      },
      onLevel: function (v) {
        if (gen === coach.gen && coach.el) coach.el.style.setProperty("--lvl", v.toFixed(3));
      },
      onDone: function (r) {
        if (gen !== coach.gen) return;
        coach.rec = null;
        coach.state = "thinking";
        pronRender();
        pronAssess(r, w.ipa, w.word).then(function (o) {
          if (gen !== coach.gen) return;
          if (coach.url) URL.revokeObjectURL(coach.url);
          coach.url = URL.createObjectURL(o.blob);
          coach.result = o.result;
          coach.state = "result";
          pronRender();
        }, function () {
          if (gen === coach.gen) pronFail("run");
        });
      },
      onError: function (e) {
        if (gen !== coach.gen) return;
        coach.rec = null;
        var n = e && e.name;
        pronFail(n === "NotAllowedError" || n === "SecurityError" ? "denied"
          : n === "NotFoundError" || n === "OverconstrainedError" ? "nomic" : "mic");
      }
    });
  }

  function pronFail(code) {
    coach.state = "error";
    coach.err = code;
    if (coach.host) coach.host.hidden = false;
    pronRender();
  }

  /* ---------- phát lại ---------- */
  function pronPlayMine(btn) {
    if (!coach.url) return;
    try { if (speech.supported) window.speechSynthesis.cancel(); } catch (e) { /* bỏ qua */ }
    if (coach.audio) coach.audio.pause();
    var a = new Audio(coach.url);
    coach.audio = a;
    if (btn) {
      btn.classList.add("is-speaking");
      a.onended = a.onerror = a.onpause = function () { btn.classList.remove("is-speaking"); };
    }
    a.play().catch(function () { if (btn) btn.classList.remove("is-speaking"); });
  }
  // Mẫu trước, giọng bạn ngay sau — tai so sánh tốt nhất khi hai thứ sát nhau.
  function pronCompare(btn) {
    var w = coach.word;
    if (!w || !coach.url) return;
    if (!speech.supported) return pronPlayMine(btn);
    var pg = ++coach.playGen;
    if (coach.audio) coach.audio.pause();
    btn.classList.add("is-speaking");
    speak(w.word, null, {
      onend: function () {
        if (pg !== coach.playGen) { btn.classList.remove("is-speaking"); return; }
        setTimeout(function () {
          if (pg === coach.playGen) pronPlayMine(btn);
          else btn.classList.remove("is-speaking");
        }, 220);
      }
    });
  }

  function pronOnClick(e) {
    var b = e.target.closest("[data-pron]");
    if (!b || !coach.word) return;
    var act = b.dataset.pron;
    if (act === "mic") pronToggle();
    else if (act === "ref") { coach.playGen++; speak(coach.word.word, b); }
    else if (act === "slow") { coach.playGen++; speak(coach.word.word, b, { rate: 0.6 }); }
    else if (act === "get") pronStartLoad(false);
    else if (act === "later") { coach.state = "idle"; pronRender(); }
    else if (act === "mine") { coach.playGen++; pronPlayMine(b); }
    else if (act === "both") pronCompare(b);
  }

  /* ---------- vẽ ---------- */
  /* [tiêu đề, một dòng giải thích, ghi chú dài hơn (nằm ở phần chi tiết)] */
  var PRON_ERR = {
    denied:   ["Micro đang bị chặn", "Bấm biểu tượng ổ khoá cạnh thanh địa chỉ, cho phép Micro, rồi bấm micro lần nữa."],
    nomic:    ["Không tìm thấy micro", "Cắm tai nghe có micro hoặc bật micro của máy, rồi bấm micro để thử lại."],
    mic:      ["Không mở được micro", "Có thể một app khác đang dùng micro. Đóng app đó rồi thử lại."],
    // Hay gặp nhất khi mở app trên điện thoại qua IP trong mạng nhà (http://192.168…)
    insecure: ["Micro bị chặn ở địa chỉ này", "Trình duyệt chỉ cho dùng micro qua https hoặc localhost.",
               "Muốn dùng ở <b>{origin}</b>, trong Chrome (cả trên điện thoại):" +
               '<ol class="pron-steps"><li>Gõ <b>chrome://flags</b> vào thanh địa chỉ, tìm <i>Insecure origins treated as secure</i>.</li>' +
               "<li>Điền <b>{origin}</b> vào ô, chọn <b>Enabled</b>.</li>" +
               "<li>Bấm <b>Relaunch</b> để mở lại Chrome.</li></ol>"],
    nowasm:   ["Trình duyệt này chưa chạy được bộ chấm", "Dùng Chrome, Edge hoặc Firefox bản mới."],
    load:     ["Không tải được bộ chấm", "Kiểm tra mạng rồi bấm micro để thử lại."],
    hash:     ["File tải về bị hỏng", "Bấm micro để tải lại."],
    run:      ["Có lỗi khi chấm", "Bấm micro để thử lại."]
  };

  function pronMB(n) { return Math.round(n / 1e6); }

  function pronHead(title, sub) {
    return '<p class="pron-title">' + title + "</p>" + (sub ? '<p class="pron-sub">' + sub + "</p>" : "");
  }

  /* Khung chia hai phần. Phần đầu (.pron-main) đứng cạnh micro: tiêu đề, hoặc
     vòng điểm. Phần chi tiết (.pron-detail) nằm bên dưới: các ô âm, gợi ý,
     nút bấm, thanh tải. Trên máy tính chi tiết thẳng hàng với chữ; trên
     điện thoại nó trải hết bề ngang, không chừa cột trống dưới micro. */
  function pronRender() {
    var el = coach.el, w = coach.word;
    if (!el || !w) return;
    var st = coach.state;
    var wordHtml = '<span class="pron-w">' + esc(w.word) + "</span>";
    var R = '<span class="kbd">R</span>';
    var cls = "", head = "", detail = "";

    if (st === "idle" || st === "ready") {
      head = pronHead("Nói theo: " + wordHtml,
        st === "ready" ? "Xong rồi! Bấm micro " + R + " và nói, app chấm từng âm."
                       : "Nghe mẫu, rồi bấm micro " + R + " và nói theo.");
    } else if (st === "ask") {
      head = pronHead("Tải bộ chấm phát âm?", "Chỉ một lần, khoảng " + pronMB(PRON_TOTAL) + "&nbsp;MB.");
      detail = '<ul class="pron-points"><li>' + PRON_ICON.check + "Chấm ngay trong máy, không cần mạng</li>" +
        "<li>" + PRON_ICON.check + "Giọng bạn không gửi đi đâu cả</li></ul>" +
        '<div class="pron-acts"><button type="button" class="btn btn-primary" data-pron="get">Tải về</button>' +
        '<button type="button" class="btn btn-ghost" data-pron="later">Để sau</button></div>';
    } else if (st === "loading") {
      head = pronHead(pronLoadTitle(), pronLoadSub());
      detail = '<div class="pron-bar" role="progressbar" aria-label="Tiến độ tải" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        Math.round(coach.pct * 100) + '"><i style="width:' + (coach.pct * 100).toFixed(1) + '%"></i></div>';
    } else if (st === "opening") {
      head = pronHead("Đang mở micro…", "");
    } else if (st === "listening") {
      head = pronHead("Đang nghe… nói " + wordHtml, "Nói xong là tự dừng. Bấm micro để dừng ngay.");
    } else if (st === "thinking") {
      head = pronHead("Đang chấm…", "So từng âm bạn nói với phiên âm chuẩn.");
    } else if (st === "error") {
      var m = PRON_ERR[coach.err] || PRON_ERR.run;
      head = pronHead(m[0], m[1]);
      if (m[2]) detail = '<div class="pron-note">' + m[2].replace(/\{origin\}/g, esc(location.origin)) + "</div>";
      cls = " is-err";
    } else if (st === "result") {
      var o = pronResult(coach.result || {}, w);
      head = o.head;
      detail = o.detail || "";
      cls = o.cls || "";
    }

    var busy = st === "thinking" || st === "loading";
    var rec = st === "listening" || st === "opening";
    var mic = '<button type="button" class="pron-mic" data-pron="mic"' + (busy ? " disabled" : "") +
      ' aria-label="' + (rec ? "Dừng ghi âm" : "Ghi âm và chấm phát âm") + '" title="' + (rec ? "Dừng" : "Nói thử (R)") + '">' +
      (busy ? PRON_ICON.spin : rec ? PRON_ICON.stop : PRON_ICON.mic) + "</button>";
    var tools = speech.supported
      ? '<div class="pron-tools">' +
          '<button type="button" class="icon-btn speak" data-pron="ref" title="Nghe mẫu" aria-label="Nghe mẫu">' + ICON.speak + "</button>" +
          '<button type="button" class="icon-btn speak pron-slow" data-pron="slow" title="Nghe chậm" aria-label="Nghe chậm">0.6×</button>' +
        "</div>"
      : "";

    el.className = "pron is-" + st + cls;
    el.innerHTML = mic + '<div class="pron-main">' + head + "</div>" + tools +
      (detail ? '<div class="pron-detail">' + detail + "</div>" : "");

    // Vòng điểm và các ô âm chạy hiệu ứng sau khi đã nằm trên trang
    if (st === "result") {
      var val = el.querySelector(".pron-ring .val");
      var num = el.querySelector(".pron-ring b");
      if (val) requestAnimationFrame(function () { requestAnimationFrame(function () {
        val.style.strokeDasharray = val.dataset.v + " 100";
      }); });
      if (num) { num.dataset.v = 0; countTo(num, parseInt(num.dataset.to, 10)); }
    }
  }

  function pronLoadTitle() {
    if (coach.phase === "init") return "Đang khởi động bộ chấm…";
    if (coach.phase === "disk") return "Đang mở bộ chấm…";
    return "Đang tải bộ chấm phát âm";
  }
  function pronLoadSub() {
    if (coach.phase === "init") return "Vài giây nữa là xong.";
    if (coach.phase === "disk") return "Lấy từ máy, không cần mạng.";
    return Math.round(coach.pct * 100) + "% · " + pronMB(coach.got) + " / " + pronMB(PRON_TOTAL) + " MB · chỉ tải lần đầu";
  }
  // Tiến độ cập nhật vài chục lần mỗi giây — chỉ sửa đúng vạch và dòng chữ.
  function pronRenderProgress() {
    var el = coach.el;
    if (!el || coach.state !== "loading") return;
    var bar = el.querySelector(".pron-bar"), t = el.querySelector(".pron-title"), s = el.querySelector(".pron-sub");
    if (bar) { bar.firstChild.style.width = (coach.pct * 100).toFixed(1) + "%"; bar.setAttribute("aria-valuenow", Math.round(coach.pct * 100)); }
    if (t) t.textContent = pronLoadTitle();
    if (s) s.textContent = pronLoadSub();
  }

  /** Kết quả chấm → { head, detail, cls } cho pronRender. */
  function pronResult(r, w) {
    if (r.noSpeech) {
      return { head: pronHead("Không nghe thấy gì", "Nói to và gần micro hơn một chút, rồi bấm micro thử lại.") };
    }
    if (r.noIpa) {
      return {
        head: pronHead("Từ này chưa có phiên âm", "Thêm phiên âm trong kho từ để được chấm từng âm."),
        detail: '<p class="pron-heard">Máy nghe được <span class="pron-ipa">' + esc(r.heard) + "</span></p>"
      };
    }
    // Có một âm sai hẳn thì không khen "khá tốt" — sheep đọc thành ship là sai từ.
    var bad = r.units.some(function (u) { return u.verdict === "bad"; });
    var tone = r.score >= 85 && !bad ? "good" : r.score >= 50 ? "mid" : "low";
    var label = !bad && r.score >= 90 ? "Chuẩn rồi!"
      : !bad && r.score >= 70 ? "Khá tốt"
      : r.score >= 50 ? "Gần đúng" : "Chưa đúng";
    var worst = r.units.filter(function (u) { return u.verdict !== "ok"; })
      .sort(function (a, b) { return a.p - b.p; }).slice(0, 2);
    var sub = worst.length
      ? "Sửa " + worst.map(function (u) { return '<b class="pron-ipa">/' + esc(u.sym) + "/</b>"; }).join(" và ") + " rồi nói lại."
      : "Âm nào cũng rõ. Thử nói nhanh, tự nhiên hơn xem.";

    var ring =
      '<div class="pron-ring' + (r.score >= 100 ? " d3" : "") + '">' +
        '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="19"/>' +
        '<circle class="val" cx="22" cy="22" r="19" pathLength="100" data-v="' + r.score + '"/></svg>' +
        '<b data-to="' + r.score + '">' + r.score + "</b></div>";

    var chips = r.units.map(function (u, i) {
      var e = IPA_BY[u.base] || {};
      var say = e.ex ? exPlain(e.ex) : "";
      var tip = "/" + u.sym + "/" + (e.ex ? " như " + exPlain(e.ex) : "") +
        (u.verdict === "ok" ? " — đúng" : u.heard ? " — nghe giống /" + u.heard + "/" : u.heard === "" ? " — bị nuốt mất" : " — chưa rõ");
      return '<button type="button" class="pc is-' + u.verdict + '" style="--i:' + i + '"' +
        (say ? ' data-say="' + esc(say) + '"' : "") + ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
        esc(u.sym) +
        (u.verdict !== "ok" && u.heard !== null ? "<small>" + (u.heard ? esc(u.heard) : "—") + "</small>" : "") +
        "</button>";
    }).join("");

    var tips = worst.map(pronTip).join("");

    return {
      // Có gợi ý bên dưới thì dòng "Sửa /iː/…" chỉ là tóm tắt — màn hẹp ẩn đi
      cls: worst.length ? " has-tips" : "",
      head: '<div class="pron-score tone-' + tone + '">' + ring +
        '<div><p class="pron-title">' + label + '</p><p class="pron-sub">' + sub + "</p></div></div>",
      detail: '<div class="pron-phones">' + chips + "</div>" +
        '<p class="pron-heard">Máy nghe được <span class="pron-ipa">' + esc(r.heard) + "</span> · chuẩn " +
          '<span class="pron-ipa">' + esc(String(w.ipa || "").split(/[,;]/)[0]) + "</span></p>" +
        tips +
        '<div class="pron-acts">' +
          '<button type="button" class="btn" data-pron="mine">' + PRON_ICON.play + "Giọng bạn</button>" +
          (speech.supported ? '<button type="button" class="btn" data-pron="both">' + PRON_ICON.both + "So với mẫu</button>" : "") +
          '<span class="pron-again">' + PRON_ICON.micSm + "Bấm micro để nói lại</span>" +
        "</div>"
    };
  }

  /* Một âm sai → bạn đang đọc thành gì, và cách đọc đúng bằng tiếng Việt,
     lấy từ bảng 44 âm. Nghe giống âm nào thì dẫn luôn từ ví dụ của âm đó,
     để thấy ngay cặp dễ lẫn: sheep / ship, think / tink. */
  function pronTip(u) {
    var e = IPA_BY[u.base] || {};
    var he = u.heard ? IPA_BY[u.heard] : null;
    var sym = '<b class="pron-ipa">/' + esc(u.sym) + "/</b>";
    var what;
    if (u.heard === "") what = "Âm " + sym + " bị nuốt mất, chưa đọc ra.";
    else if (u.heard) what = "Âm " + sym + " đang nghe giống <b class=\"pron-ipa\">/" + esc(u.heard) + "/</b>" +
      (he && he.ex ? " như trong <i>" + esc(exPlain(he.ex)) + "</i>" : "") + ".";
    else what = "Âm " + sym + " chưa rõ.";
    var how = e.vi ? "Cách đọc: " + esc(e.vi) + (e.ex ? ", như <span class=\"pron-ex\">" + exHtml(e.ex) + "</span>" : "") + "." : "";
    var btn = e.ex
      ? '<button type="button" class="icon-btn speak" data-say="' + esc(exPlain(e.ex)) + '" aria-label="Nghe ' + esc(exPlain(e.ex)) + '">' + ICON.speak + "</button>"
      : "";
    return '<div class="pron-tip is-' + u.verdict + '">' +
      '<span class="pron-tip-sym">' + esc(u.base) + "</span>" +
      '<div><p>' + what + "</p>" + (how ? '<p class="pron-how">' + how + "</p>" : "") + "</div>" +
      btn + "</div>";
  }
