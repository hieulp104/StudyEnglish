  /* =========================================================================
     8b. PRACTICE CARDS — lật tự do như một bộ thẻ học

     Khác Flashcards ở chỗ KHÔNG chấm điểm: lật qua lật lại bao nhiêu lần
     cũng được, quay lại thẻ trước được, và mỗi thẻ chỉ được xếp vào một trong
     hai đống — Know / Still learning. Hết vòng thì học tiếp riêng đống Still
     learning cho tới khi sạch. Tắt "Sort as you go" thì chỉ còn lật và đi
     tới / lui, như lật một xấp thẻ giấy.

     Lịch ôn và số liệu (nhật ký ngày, streak, độ chính xác) KHÔNG bị đụng
     tới: nhìn mặt sau rồi tự nhận "biết rồi" không phải bằng chứng để giãn
     cách. Cầu nối duy nhất sang lịch ôn là nút "Mark … as hard" ở cuối vòng,
     và đó là việc người học tự bấm.

     Trạng thái nằm trong session.pc, lưu cùng phiên (F5 không mất):
       all      id các thẻ của vòng đầu — cho nút Restart
       marks    id → "know" | "learning", kết quả của vòng đang chạy
       sides    id → true nếu mặt trước là tiếng Việt. Chiều "both" bốc thăm
                MỘT lần mỗi thẻ, nên quay lại thẻ cũ vẫn thấy đúng mặt ấy.
       round    vòng thứ mấy
       shuffle  vòng sau có xáo lại không (phiên dựng với Order = Shuffled)
     ========================================================================= */
  function pcFresh(ids, shuffled) {
    return { all: ids.slice(), marks: {}, sides: {}, round: 1, shuffle: !!shuffled };
  }
  /* Phiên đọc lại từ localStorage sau F5: dữ liệu có thể cũ hoặc thiếu. */
  function pcRevive(pc, queue) {
    pc = pc || {};
    var obj = function (x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
    return {
      all: Array.isArray(pc.all) ? pc.all.filter(function (id) { return !!wordById(id); }) : queue.slice(),
      marks: obj(pc.marks), sides: obj(pc.sides),
      round: pc.round > 0 ? pc.round : 1, shuffle: !!pc.shuffle
    };
  }

  function pcTracking() { return !!pref("track"); }
  function pcCoarse() { return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); }
  function pcPlural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* Đếm kết quả của vòng đang chạy. Thẻ chưa xếp (bật "Sort as you go" giữa
     chừng) tính là chưa thuộc — vòng sau gặp lại, chẳng mất gì. */
  function pcTally() {
    var know = [], rest = [], marks = session.pc.marks, nLearn = 0;
    session.queue.forEach(function (id) {
      if (marks[id] === "know") know.push(id);
      else { rest.push(id); if (marks[id] === "learning") nLearn++; }
    });
    return { know: know, rest: rest, learning: nLearn };
  }

  /* Mặt trước là tiếng Việt không — theo chiều đang chọn; "both" giữ mặt đã bốc. */
  function pcSide(id) {
    if (session.dir !== "both") return session.dir === "vi-en";
    var s = session.pc.sides;
    if (s[id] === undefined) s[id] = Math.random() < 0.5;
    return s[id];
  }

  /* ---------- vẽ ---------- */
  var PC_ICON = {
    x: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M17 7 7 17M7 7l10 10"/></svg>',
    check: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    prev: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg>',
    next: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg>'
  };

  /* Thẻ đầu tiên của phiên (và sau F5). */
  function pcShow() {
    if (session.pos >= session.queue.length) return pcFinish();
    pcRender();
    pcEnter("in");
  }

  /* Đổ thẻ ở vị trí hiện tại lên màn hình — không hiệu ứng. */
  function pcRender() {
    var id = session.queue[session.pos], w = wordById(id);
    while (!w && session.pos < session.queue.length) {
      // Từ bị xoá (trên máy khác) giữa chừng: rút khỏi vòng
      session.queue.splice(session.pos, 1);
      session.total = session.queue.length;
      id = session.queue[session.pos]; w = wordById(id);
    }
    if (!w) return pcFinish();

    session.item = { word: w, kind: "practice" };
    session.flipped = false;
    session.askVi = pcSide(id);
    session.pcSaid = false;
    $("#stage-quiz").hidden = true;
    $("#stage-done").hidden = true;
    $("#stage-pdone").hidden = true;
    $("#stage-flash").hidden = false;
    $("#stage-flash").classList.toggle("has-more", session.queue.length - session.pos > 1);
    fillCard(w, session.askVi);

    var round = session.pc.round;
    $("#pc-round").hidden = round < 2;
    $("#pc-round").textContent = round < 2 ? "" : "Round " + round + " — " + pcPlural(session.queue.length, "card", "cards") + " you were still learning";

    pcControls();
    pcProgress();
    // Mặt tiếng Anh đang ở trước: gắn sẵn khung luyện nói (đóng) và đọc to nếu bật.
    if (session.askVi) pronDetach();
    else { pronAttach($("#fc-pron"), w, { open: false }); pcSay(w, $("#fc-speak")); }
  }

  /* Đọc to MỘT lần mỗi lần thẻ hiện ra — lật qua lật lại không đọc lặp. */
  function pcSay(w, btn, delay) {
    if (session.pcSaid) return;
    if (pref("autoplay")) session.pcSaid = true;
    autoSay(w, btn, delay);
  }

  function pcControls() {
    var track = pcTracking(), t = pcTally(), first = session.pos === 0;
    var left = $("#pc-left"), right = $("#pc-right");
    if (track) {
      left.innerHTML = PC_ICON.x + '<span class="pc-t"><span class="pc-t-long">Still learning</span><span class="pc-t-short">Learning</span></span>' +
        '<span class="pc-n">' + t.learning + "</span>";
      right.innerHTML = '<span class="pc-n">' + t.know.length + '</span><span class="pc-t">Know</span>' + PC_ICON.check;
      left.setAttribute("aria-label", "Still learning (" + t.learning + " so far)");
      right.setAttribute("aria-label", "Know (" + t.know.length + " so far)");
    } else {
      left.innerHTML = PC_ICON.prev + '<span class="pc-t">Previous</span>';
      right.innerHTML = '<span class="pc-t">Next</span>' + PC_ICON.next;
      left.setAttribute("aria-label", "Previous card");
      right.setAttribute("aria-label", "Next card");
    }
    left.className = "pc-btn pc-left" + (track ? " is-learning" : "");
    right.className = "pc-btn pc-right" + (track ? " is-know" : "");
    left.disabled = !track && first;
    $("#pc-undo").hidden = !track;
    $("#pc-undo").disabled = first;
    $("#pc-hint").innerHTML = pcCoarse()
      ? (track ? "Tap the card to flip · swipe right if you know it, left if not" : "Tap the card to flip · swipe to move")
      : '<span class="kbd">Space</span> flip &nbsp;·&nbsp; ' +
        (track ? '<span class="kbd">&larr;</span> still learning &nbsp;·&nbsp; <span class="kbd">&rarr;</span> know &nbsp;·&nbsp; <span class="kbd">Backspace</span> back'
               : '<span class="kbd">&larr;</span> <span class="kbd">&rarr;</span> move') +
        ' &nbsp;·&nbsp; <span class="kbd">D</span> direction';
  }

  function pcProgress() {
    var total = session.queue.length || 1, pos = Math.min(session.pos, session.queue.length);
    $("#prog-bar").style.width = (pos / total * 100) + "%";
    $("#prog-text").textContent = Math.min(pos + 1, total) + " / " + total;
  }

  /* ---------- hiệu ứng ----------
     Cụm nút đứng yên, chỉ thẻ bay: phải = Know / Next, trái = Still learning,
     "back" = lùi về thẻ trước (thẻ cũ quay lại từ bên trái). */
  function pcEnter(kind) {
    var stage = $(".card-stage");
    stage.classList.remove("pc-in", "pc-in-back");
    if (reduced()) return;
    void stage.offsetWidth;
    stage.classList.add(kind === "back" ? "pc-in-back" : "pc-in");
  }

  function pcFly(how, then) {
    var stage = $(".card-stage");
    if (reduced() || !how) {
      stage.style.transform = ""; stage.style.opacity = "";
      then(); pcEnter("in"); return;
    }
    session.pcBusy = true;
    var sign = how === "back" ? 1 : how;
    var far = Math.max(120, stage.offsetWidth * 0.5);
    stage.classList.remove("pc-in", "pc-in-back");
    stage.style.transition = "transform .2s cubic-bezier(.4,0,.7,.4), opacity .2s ease";
    stage.style.transform = how === "back"
      ? "translateX(36px)"
      : "translateX(" + (sign * far) + "px) rotate(" + (sign * 7) + "deg)";
    stage.style.opacity = "0";
    setTimeout(function () {
      stage.style.transition = "none";
      stage.style.transform = ""; stage.style.opacity = "";
      void stage.offsetWidth;
      stage.style.transition = "";
      session.pcBusy = false;
      then();
      pcEnter(how === "back" ? "back" : "in");
    }, 200);
  }

  /* Sang thẻ kế (hoặc màn tổng kết khi hết vòng). */
  function pcGo(how) {
    saveSessionState();
    pcFly(how, function () {
      if (session.pos >= session.queue.length) pcFinish();
      else pcRender();
    });
  }

  /* ---------- thao tác ---------- */
  function pcReady() { return session.mode === "practice" && session.active && session.item && !session.pcBusy; }

  function pcFlip() {
    if (!pcReady()) return;
    var on = !session.flipped, w = session.item.word;
    session.flipped = on;
    var stage = $(".card-stage");
    stage.classList.add("flipping");
    setTimeout(function () { stage.classList.remove("flipping"); }, 340);
    $("#flip").classList.toggle("flipped", on);
    // Mặt trước tiếng Việt: lật ra mới lộ từ — lúc đó mới gắn micro và đọc to.
    if (session.askVi) {
      if (on) { pronAttach($("#fc-pron"), w, { open: false }); pcSay(w, $("#fc-speak-back"), 360); }
      else pronDetach();
    }
  }

  function pcMark(v) {
    if (!pcReady()) return;
    session.pc.marks[session.item.word.id] = v;
    session.pos++;
    pcGo(v === "know" ? 1 : -1);
  }

  /* Không phân loại: chỉ đi tới / lui. */
  function pcStep(delta) {
    if (!pcReady()) return false;
    if (delta < 0) {
      if (session.pos === 0) return false;
      session.pos--;
      pcGo("back");
    } else {
      session.pos++;
      pcGo(1);
    }
    return true;
  }

  /* Lùi một thẻ và bỏ kết quả đã xếp của thẻ đó. */
  function pcUndo() {
    if (!pcReady() || session.pos === 0) return;
    session.pos--;
    delete session.pc.marks[session.queue[session.pos]];
    pcGo("back");
  }

  function pcLeft() { if (pcTracking()) pcMark("learning"); else pcStep(-1); }
  function pcRight() { if (pcTracking()) pcMark("know"); else pcStep(1); }

  /* Đổi chiều / bật tắt phân loại giữa chừng: vẽ lại thẻ đang xem về mặt trước. */
  function pcRedraw() {
    if (session.mode !== "practice" || !session.active || !session.item) return;
    pcRender();
    pcEnter("in");
  }

  /* Xáo phần còn lại của vòng, tính cả thẻ đang xem. */
  function pcShuffle() {
    if (!pcReady()) return;
    var rest = session.queue.slice(session.pos);
    if (rest.length < 2) { toast("Nothing left to shuffle"); return; }
    session.queue = session.queue.slice(0, session.pos).concat(shuffle(rest));
    saveSessionState();
    pcRender();
    pcEnter("in");
    toast("Shuffled the " + rest.length + " cards left");
  }

  /* ---------- vuốt (điện thoại, và kéo chuột trên máy tính) ----------
     Kéo ngang quá ~1/5 bề rộng thẻ rồi thả = bấm nút bên đó. Kéo chưa tới
     thì thẻ bật về chỗ cũ. Kéo dọc là cuộn trang, không đụng tới. Trong lúc
     kéo, viền thẻ đổi màu để biết thả ra sẽ xếp vào đống nào. */
  function pcBindSwipe() {
    var stage = $(".card-stage"), drag = null;
    stage.addEventListener("pointerdown", function (e) {
      if (!pcReady()) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Bắt đầu trên một nút (phiên âm nằm ngay giữa thẻ) vẫn vuốt được: chạm
      // rồi nhấc tay tại chỗ thì nút nhận cú bấm như thường; kéo đi thì thẻ
      // giữ con trỏ (setPointerCapture) nên nút không nhận được cú bấm nào.
      var onBtn = !!e.target.closest("button, a, input");
      // Kéo chuột mà không chặn thì trình duyệt bôi đen chữ trên thẻ
      if (e.pointerType === "mouse" && !onBtn) e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId, live: false };
    });
    stage.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.live = true;
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
        stage.classList.add("is-dragging");
      }
      drag.dx = dx;
      stage.style.transform = "translateX(" + dx + "px) rotate(" + (dx / 30) + "deg)";
      var lean = pcTracking() && Math.abs(dx) > 48 ? (dx > 0 ? "know" : "learning") : "";
      if (stage.getAttribute("data-lean") !== lean) stage.setAttribute("data-lean", lean);
    });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag;
      drag = null;
      if (!d.live) return;
      session.pcDragAt = Date.now();   // nuốt cú click trình duyệt bắn ra ngay sau khi thả
      stage.classList.remove("is-dragging");
      stage.setAttribute("data-lean", "");
      var far = Math.abs(d.dx) > Math.min(110, stage.offsetWidth * 0.2);
      if (far && e.type !== "pointercancel") {
        if (pcTracking()) return pcMark(d.dx > 0 ? "know" : "learning");
        // Không phân loại: kéo sang trái = thẻ sau (như lật trang), sang phải = thẻ trước
        if (pcStep(d.dx < 0 ? 1 : -1)) return;
      }
      stage.style.transform = "";   // bật về chỗ cũ nhờ transition của .card-stage
    }
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
  }

  /* ---------- hết vòng ---------- */
  function pcFinish() {
    pronDetach();
    clearSessionState();
    var track = pcTracking(), t = pcTally(), total = session.queue.length, round = session.pc.round;
    var nKnow = t.know.length, nRest = t.rest.length;
    session.item = null;
    session.active = false;
    document.body.classList.remove("in-session");

    $("#stage-flash").hidden = true;
    $("#stage-quiz").hidden = true;
    $("#stage-done").hidden = true;
    var box = $("#stage-pdone");
    box.hidden = false;
    box.classList.remove("stage-in");
    void box.offsetWidth;
    box.classList.add("stage-in");
    $("#prog-bar").style.width = "100%";
    $("#prog-text").textContent = total + " / " + total;

    $("#pd-eyebrow").textContent = (round > 1 ? "Round " + round : "Round") + " complete";
    if (track) {
      $("#pd-big").innerHTML = nKnow + '<small> / ' + total + "</small>";
      $("#pd-line").textContent = !nRest
        ? (total === 1 ? "You know this card." : "You know every card in this round.")
        : nKnow ? "cards you know — the rest get another round" : "Nothing sorted into Know yet — that's what the next round is for.";
    } else {
      $("#pd-big").textContent = total;
      $("#pd-line").textContent = total === 1 ? "card flipped through" : "cards flipped through";
    }
    $("#pd-bar").hidden = !track;
    $("#pd-legend").hidden = !track;
    $("#pd-bar-k").style.width = "0";
    $("#pd-bar-l").style.width = "0";
    $("#pd-k").textContent = nKnow;
    $("#pd-l").textContent = nRest;
    if (track) {
      // Thanh chạy sau khi khung hiện ra, cho mắt kịp thấy tỉ lệ đổi
      setTimeout(function () {
        $("#pd-bar-k").style.width = (nKnow / (total || 1) * 100) + "%";
        $("#pd-bar-l").style.width = (nRest / (total || 1) * 100) + "%";
      }, 60);
    }

    // Những từ còn đang học: bấm vào để nghe lại (data-say — bộ nghe chung ở events.js)
    var SHOW = 14, words = track ? t.rest.map(wordById).filter(Boolean) : [];
    $("#pd-words").hidden = !words.length;
    $("#pd-words").innerHTML = words.slice(0, SHOW).map(function (w, i) {
      return '<button type="button" class="pd-chip" data-say="' + esc(w.word) + '" style="--i:' + i + '" title="Play “' + esc(w.word) + '”">' +
        "<b>" + esc(w.word) + "</b><span>" + esc(w.vi) + "</span></button>";
    }).join("") + (words.length > SHOW ? '<span class="pd-more">+' + (words.length - SHOW) + " more</span>" : "");

    // Nút chính: còn thẻ chưa thuộc → học tiếp đống đó; thuộc hết → thử chiều ngược lại.
    var again = $("#pd-again"), restart = $("#pd-restart"), swap = $("#pd-swap");
    var canSwap = session.dir !== "both", other = session.dir === "vi-en" ? "EN → VI" : "VI → EN";
    var all = session.pc.all.filter(function (id) { return !!wordById(id); }).length;
    again.hidden = !(track && nRest);
    again.textContent = "Keep practising " + pcPlural(nRest, "card", "cards");
    restart.textContent = round > 1 || all !== total ? "Restart all " + all : "Go again";
    swap.hidden = !canSwap;
    swap.textContent = "Try it " + other;
    var lead = again.hidden ? (canSwap ? swap : restart) : again;
    [again, restart, swap].forEach(function (b) { b.className = "btn" + (b === lead ? " btn-primary" : ""); });

    var hard = $("#pd-hard"), toFlag = t.rest.filter(function (id) { var w = wordById(id); return w && !w.hard; });
    hard.hidden = !(track && nRest && toFlag.length);
    hard.disabled = false;
    hard.textContent = "Mark " + (toFlag.length === 1 ? "it" : "these " + toFlag.length) + " as hard";
    hard.dataset.ids = toFlag.join(",");
    syncPrefs();
    renderChrome();
  }

  /* Một vòng mới trên các id cho trước (học tiếp đống Still learning, hoặc lại từ đầu). */
  function pcRound(ids, round) {
    ids = ids.filter(function (id) { return !!wordById(id); });
    if (!ids.length) { toast("Those words are no longer in your vault"); return; }
    if (session.pc.shuffle) ids = shuffle(ids);
    session.queue = ids;
    session.pos = 0;
    session.total = ids.length;
    session.pc.marks = {};
    session.pc.sides = {};
    session.pc.round = round;
    session.active = true;
    document.body.classList.add("in-session");
    showSessionStage();
    saveSessionState();
    pcRender();
    pcEnter("in");
  }

  function pcAgain() { pcRound(pcTally().rest, session.pc.round + 1); }
  function pcRestart() { pcRound(session.pc.all, 1); }
  function pcSwap() {
    var next = session.dir === "vi-en" ? "en-vi" : "vi-en";
    setPref("dir", next);
    session.dir = next;
    pcRound(session.pc.all, 1);
    toast("Now " + DIR_SHORT[next] + " — same cards, the other way round");
  }
  /* Cầu nối sang lịch ôn: đánh dấu khó để lọc "Marked hard" mà ôn chấm điểm sau. */
  function pcFlagHard() {
    var b = $("#pd-hard"), n = 0;
    String(b.dataset.ids || "").split(",").forEach(function (id) {
      var w = wordById(id);
      if (w && !w.hard) { w.hard = true; n++; }
    });
    if (n) save();
    b.disabled = true;
    b.textContent = n ? "Marked as hard — review them with Which words → Marked hard" : "Already marked";
  }
  function pcDone() {
    var back = session.from || "review";
    endSession(true);
    go(back);
  }
