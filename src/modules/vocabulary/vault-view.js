  function filteredWords() {
    var q = $("#q-search").value.trim().toLowerCase();
    var tag = $("#f-tag").value, pos = $("#f-pos").value, flag = $("#f-flag").value, sort = $("#f-sort").value;
    var out = state.words.filter(function (w) {
      if (q && (w.word + " " + w.vi + " " + w.en + " " + w.ex + " " + w.note).toLowerCase().indexOf(q) < 0) return false;
      if (tag && w.tags.indexOf(tag) < 0) return false;
      if (pos && w.pos !== pos) return false;
      // Từ đã rút không nằm trong danh sách thường — phải chọn đúng bộ lọc
      // "Retired" mới thấy, nếu không chúng sẽ làm nhiễu mọi con số.
      // Riêng bộ lọc "Due" có cả từ đã rút đang tới kỳ kiểm tra lại.
      if (flag === "retired") { if (!w.retired) return false; }
      else if (w.retired && !(flag === "due" && isDue(w))) return false;
      if (flag === "due" && !isDue(w)) return false;
      if (flag === "fav" && !w.fav) return false;
      if (flag === "hard" && !w.hard) return false;
      if (flag === "new" && w.reps > 0) return false;
      return true;
    });
    out.sort(function (a, b) {
      if (sort === "az") return a.word.localeCompare(b.word);
      if (sort === "za") return b.word.localeCompare(a.word);
      if (sort === "level") return a.level - b.level || a.word.localeCompare(b.word);
      if (sort === "due") return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
      return (a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : 0);
    });
    return out;
  }

  function renderVault(animate) {
    syncFilters();
    $("#vault-list").classList.toggle("animate-rows", !!animate);
    var rows = filteredWords();
    // Nút Practise học đúng danh sách này — số trên nút đi theo bộ lọc
    $("#vault-practice-n").textContent = rows.length;
    $("#vault-practice").disabled = !rows.length;
    $("#vault-title").textContent = state.words.length ? "Your words" : "Nothing here yet";
    $("#vault-sub").textContent = rows.length === state.words.length
      ? activeWords().length + " words · " + allTags().length + " topics" + (retiredWords().length ? "  ·  " + retiredWords().length + " retired" : "")
      : rows.length + " of " + state.words.length + " words";

    if (!state.words.length) {
      $("#vault-list").innerHTML = '<div class="empty"><h3>Your vault is empty</h3><p>Add your first word, or restore the sample deck from Backup to see how a full vault behaves.</p><button class="btn btn-primary" data-act="add">Add a word</button></div>';
      renderChrome(); return;
    }
    if (!rows.length) {
      $("#vault-list").innerHTML = '<div class="empty"><h3>No matches</h3><p>Nothing in the vault fits those filters.</p><button class="btn" data-act="clear">Clear filters</button></div>';
      return;
    }

    var head = '<div class="list-head">' +
      '<div><button data-sort="az">Word</button></div><div>Meaning</div><div>Type</div>' +
      '<div><button data-sort="level">Box</button></div><div><button data-sort="due">Next review</button></div>' +
      '<div></div></div>';   // cột thứ 6 giữ chỗ cho cụm nút — thiếu nó là nút rơi xuống hàng dưới

    var body = rows.map(function (w) {
      return '<div class="row" data-id="' + w.id + '">' +
        '<div class="row-word"><b>' + esc(w.word) + "</b>" + (w.ipa ? '<span class="ipa">' + ipaLink(w.ipa, w.word) + "</span>" : "") + "</div>" +
        '<div class="row-mean"><div class="vi">' + esc(w.vi) + '</div><div class="en">' + esc(w.en || w.ex) + "</div></div>" +
        '<div class="row-pos"><span class="pos">' + esc(w.pos) + "</span></div>" +
        '<div class="row-box">' + pips(w.level, w.reps) + "</div>" +
        '<div class="row-due' + (isDue(w) ? " is-due" : "") + '">' + dueLabel(w) +
          (isLeech(w) ? '<div><span class="pill pill-leech">forgot ' + w.lapses + "×</span></div>" : "") + "</div>" +
        '<div class="row-acts">' +
          '<button class="icon-btn speak-btn" data-act="speak" title="Pronounce">' + ICON.speak + "</button>" +
          '<button class="icon-btn' + (w.fav ? " is-on" : "") + '" data-act="fav" title="Favourite" aria-pressed="' + !!w.fav + '">' + ICON.star + "</button>" +
          '<button class="icon-btn is-flag' + (w.hard ? " is-on" : "") + '" data-act="hard" title="Mark as hard" aria-pressed="' + !!w.hard + '">' + ICON.flag + "</button>" +
          '<button class="icon-btn" data-act="edit" title="Edit">' + ICON.edit + "</button>" +
          '<button class="icon-btn is-del" data-act="del" title="Delete">' + ICON.trash + "</button>" +
        "</div></div>";
    }).join("");

    $("#vault-list").innerHTML = head + body;
    if (animate) stagger($$("#vault-list .row"));
    renderChrome();
  }

  function syncFilters() {
    var tags = allTags(), tsel = $("#f-tag"), keep = tsel.value;
    tsel.innerHTML = '<option value="">All topics</option>' + tags.map(function (t) {
      return '<option value="' + esc(t.tag) + '">' + esc(t.tag) + " (" + t.n + ")</option>";
    }).join("");
    tsel.value = tags.some(function (t) { return t.tag === keep; }) ? keep : "";

    var psel = $("#f-pos"), pk = psel.value;
    psel.innerHTML = '<option value="">All types</option>' + allPos().map(function (p) {
      return '<option value="' + esc(p) + '">' + esc(p) + "</option>";
    }).join("");
    psel.value = pk;

    var gsel = $("#tag-pick"), gk = gsel.value;
    gsel.innerHTML = '<option value="">All topics</option>' + tags.map(function (t) {
      return '<option value="' + esc(t.tag) + '">' + esc(t.tag) + " (" + t.n + ")</option>";
    }).join("");
    gsel.value = tags.some(function (t) { return t.tag === gk; }) ? gk : "";
  }

  /* ---------- Progress ---------- */
