/**
 * server.mjs — API + phục vụ trang tĩnh cho Recall Vault.
 *
 * Một cổng duy nhất phục vụ cả trang lẫn API, nên không có CORS, không có
 * biến môi trường trỏ URL, không có gì để cấu hình sai. Mở http://localhost:3100
 * là xong.
 *
 * Chỉ phụ thuộc `pg`. Không Express, không framework — bấy nhiêu route thì
 * thêm một tầng trừu tượng chỉ tổ khó đọc.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

const PORT = Number(process.env.PORT || 3100);
const SITE = process.env.SITE_DIR || "/app/site";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30_000,
});

/* ---------------------------------------------------------------- helpers */

const COLS = `id, word, ipa, pos, en, vi, ex, ex_vi, note, tags, level, ease,
              interval_days, due, reps, lapses, easy_streak, retired, fav, hard,
              added_at, last_review`;

/** Hàng trong DB → đúng hình dạng object mà frontend đang dùng. */
function rowToWord(r) {
  return {
    id: r.id, word: r.word, ipa: r.ipa, pos: r.pos,
    en: r.en, vi: r.vi, ex: r.ex, exVi: r.ex_vi, note: r.note,
    tags: r.tags || [],
    level: r.level, ease: Number(r.ease), interval: r.interval_days,
    due: r.due, reps: r.reps, lapses: r.lapses,
    easyStreak: r.easy_streak, retired: r.retired,
    fav: r.fav, hard: r.hard,
    addedAt: r.added_at, lastReview: r.last_review,
  };
}

/** Object của frontend → mảng tham số cho câu INSERT bên dưới. */
function wordToParams(w) {
  return [
    String(w.id),
    String(w.word || "").trim(),
    w.ipa || "", w.pos || "noun", w.en || "", w.vi || "", w.ex || "", w.exVi || "", w.note || "",
    Array.isArray(w.tags) ? w.tags : [],
    clamp(w.level, 1, 5, 1),
    clamp(w.ease, 1.3, 3.0, 2.5),
    Math.max(0, Math.round(Number(w.interval) || 0)),
    w.due || today(),
    Math.max(0, Math.round(Number(w.reps) || 0)),
    Math.max(0, Math.round(Number(w.lapses) || 0)),
    Math.max(0, Math.round(Number(w.easyStreak) || 0)),
    !!w.retired,
    !!w.fav, !!w.hard,
    w.addedAt || today(),
    w.lastReview || null,
  ];
}
function clamp(v, lo, hi, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}
function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const INSERT = `
  INSERT INTO words (${COLS})
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
  ON CONFLICT (id) DO UPDATE SET
    word=EXCLUDED.word, ipa=EXCLUDED.ipa, pos=EXCLUDED.pos, en=EXCLUDED.en,
    vi=EXCLUDED.vi, ex=EXCLUDED.ex, ex_vi=EXCLUDED.ex_vi, note=EXCLUDED.note, tags=EXCLUDED.tags,
    level=EXCLUDED.level, ease=EXCLUDED.ease, interval_days=EXCLUDED.interval_days,
    due=EXCLUDED.due, reps=EXCLUDED.reps, lapses=EXCLUDED.lapses,
    easy_streak=EXCLUDED.easy_streak, retired=EXCLUDED.retired,
    fav=EXCLUDED.fav, hard=EXCLUDED.hard, added_at=EXCLUDED.added_at,
    last_review=EXCLUDED.last_review, updated_at=now()`;

function json(res, code, body) {
  const s = JSON.stringify(body);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(s),
    "Cache-Control": "no-store",
  });
  res.end(s);
}

async function readBody(req, limitBytes = 12 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limitBytes) throw new Error("Gói dữ liệu quá lớn");
    chunks.push(c);
  }
  if (!chunks.length) return null;
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/* ------------------------------------------------------------------ state */

async function getState() {
  const [words, log, meta] = await Promise.all([
    pool.query(`SELECT ${COLS} FROM words ORDER BY added_at DESC, word ASC`),
    pool.query("SELECT day, reviews, correct, goal, done FROM study_log"),
    pool.query("SELECT k, v FROM meta"),
  ]);
  const logObj = {};
  for (const r of log.rows) logObj[r.day] = { reviews: r.reviews, correct: r.correct, goal: r.goal, done: r.done };
  const metaObj = Object.fromEntries(meta.rows.map((r) => [r.k, r.v]));
  return {
    words: words.rows.map(rowToWord),
    log: logObj,
    best: Number(metaObj.best || 0),
  };
}

/**
 * Ghi đè toàn bộ trạng thái trong MỘT giao dịch.
 * Frontend giữ cả kho trong bộ nhớ nên nó luôn gửi lên bản đầy đủ; cách này
 * khiến DB không bao giờ ở trạng thái nửa vời, và từ bị xoá cũng biến mất
 * thật chứ không sót lại.
 */
async function putState(body) {
  const words = Array.isArray(body?.words) ? body.words.filter((w) => w && w.id && w.word) : [];
  const log = body?.log && typeof body.log === "object" ? body.log : {};

  const before = (await pool.query("SELECT count(*)::int AS n FROM words")).rows[0].n;

  /* CHAN XOA SACH DO NHAM
     Endpoint nay ghi de toan bo, nen mot payload thieu mang words se quet
     sach kho ma khong hoi han gi. Dung chuyen do da xay ra. Muon xoa het thi
     phai noi thang bang allowEmpty, khong duoc vo tinh. */
  if (!words.length && before > 0 && body?.allowEmpty !== true) {
    const err = new Error(
      "Tu choi: yeu cau nay se xoa ca " + before + " tu. Neu that su muon xoa het, gui kem \"allowEmpty\": true."
    );
    err.status = 409;
    throw err;
  }

  /* Chup anh truoc khi kho nho di. Re, va la thu duy nhat cuu duoc khi hong. */
  if (before && words.length < before) {
    const snap = await getState();
    await pool.query("INSERT INTO snapshots (reason, words, payload) VALUES ($1,$2,$3)",
      ["truoc khi giam " + before + " -> " + words.length, before, JSON.stringify(snap)]);
    await pool.query("DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY taken_at DESC LIMIT 10)");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const ids = words.map((w) => String(w.id));
    if (ids.length) await client.query("DELETE FROM words WHERE NOT (id = ANY($1::text[]))", [ids]);
    else await client.query("DELETE FROM words");

    for (const w of words) await client.query(INSERT, wordToParams(w));

    const days = Object.keys(log);
    if (days.length) await client.query("DELETE FROM study_log WHERE NOT (day = ANY($1::text[]))", [days]);
    else await client.query("DELETE FROM study_log");

    for (const d of days) {
      await client.query(
        `INSERT INTO study_log (day, reviews, correct, goal, done) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (day) DO UPDATE SET reviews=EXCLUDED.reviews, correct=EXCLUDED.correct,
           goal=EXCLUDED.goal, done=EXCLUDED.done`,
        [d,
         Math.max(0, Math.round(Number(log[d]?.reviews) || 0)),
         Math.max(0, Math.round(Number(log[d]?.correct) || 0)),
         Math.max(0, Math.round(Number(log[d]?.goal) || 0)),
         Math.max(0, Math.round(Number(log[d]?.done) || 0))]
      );
    }

    await client.query(
      "INSERT INTO meta (k,v) VALUES ('best',$1) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v",
      [String(Math.max(0, Math.round(Number(body?.best) || 0)))]
    );

    await client.query("COMMIT");
    return { words: words.length, days: days.length };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

/* ----------------------------------------------------------------- static */

const TYPES = { html: "text/html; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml" };

async function serveFile(res, relPath) {
  try {
    const buf = await readFile(join(SITE, relPath));
    const ext = relPath.split(".").pop();
    res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(buf);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Không tìm thấy: " + relPath);
  }
}

/* ------------------------------------------------------------------ route */

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  try {
    if (path === "/api/health") {
      const r = await pool.query("SELECT count(*)::int AS n FROM words");
      return json(res, 200, { ok: true, words: r.rows[0].n, time: new Date().toISOString() });
    }

    if (path === "/api/snapshots" && req.method === "GET") {
      const r = await pool.query("SELECT id, taken_at, reason, words FROM snapshots ORDER BY taken_at DESC");
      return json(res, 200, r.rows);
    }
    const snapRestore = path.match(/^\/api\/snapshots\/(\d+)\/restore$/);
    if (snapRestore && req.method === "POST") {
      const r = await pool.query("SELECT payload FROM snapshots WHERE id=$1", [snapRestore[1]]);
      if (!r.rowCount) return json(res, 404, { error: "Khong co ban chup id " + snapRestore[1] });
      const out = await putState(Object.assign({}, r.rows[0].payload, { allowEmpty: true }));
      return json(res, 200, Object.assign({ ok: true, restored: snapRestore[1] }, out));
    }

    if (path === "/api/state") {
      if (req.method === "GET") return json(res, 200, await getState());
      if (req.method === "PUT") return json(res, 200, { ok: true, ...(await putState(await readBody(req))) });
      return json(res, 405, { error: "Chỉ nhận GET hoặc PUT" });
    }

    // Sửa một từ mà không phải gửi lại cả kho — tiện khi thao tác bằng curl.
    const one = path.match(/^\/api\/words\/([^/]+)$/);
    if (one) {
      const id = decodeURIComponent(one[1]);
      if (req.method === "DELETE") {
        const r = await pool.query("DELETE FROM words WHERE id=$1", [id]);
        return json(res, r.rowCount ? 200 : 404, r.rowCount ? { ok: true, deleted: id } : { error: "Không có từ id " + id });
      }
      if (req.method === "GET") {
        const r = await pool.query(`SELECT ${COLS} FROM words WHERE id=$1`, [id]);
        return json(res, r.rowCount ? 200 : 404, r.rowCount ? rowToWord(r.rows[0]) : { error: "Không có từ id " + id });
      }
    }

    if (path === "/api/words" && req.method === "POST") {
      const body = await readBody(req);
      const list = Array.isArray(body) ? body : [body];
      let n = 0;
      for (const w of list) {
        if (!w?.id || !w?.word) continue;
        await pool.query(INSERT, wordToParams(w));
        n++;
      }
      return json(res, 200, { ok: true, upserted: n });
    }

    if (path === "/api/words" && req.method === "GET") {
      const r = await pool.query(`SELECT ${COLS} FROM words ORDER BY word`);
      return json(res, 200, r.rows.map(rowToWord));
    }

    // Trang chính là file do `npm run build` sinh ra, và nó không nằm trong Git.
    // Clone về mà quên build thì phải nói rõ, đừng ném ra 404 trống rỗng.
    if (path === "/" || path === "/index.html") {
      try {
        await readFile(join(SITE, "recall-vault-local.html"));
      } catch {
        res.writeHead(503, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          '<meta charset="utf-8"><div style="font:16px system-ui;max-width:44em;margin:12vh auto;padding:0 24px;line-height:1.6">' +
          "<h1 style='font-size:22px'>Chưa build giao diện</h1>" +
          "<p>Chạy lệnh này trên máy (ngoài container), rồi tải lại trang:</p>" +
          "<pre style='background:#f2f4f3;padding:12px 16px;border-radius:8px'>npm run build</pre>" +
          "<p style='color:#667'>File <code>recall-vault-local.html</code> được sinh ra từ <code>src/</code> nên không nằm trong Git.</p></div>"
        );
      }
      return serveFile(res, "recall-vault-local.html");
    }
    if (path === "/huong-dan" || path === "/docs") return serveFile(res, "docs/huong-dan-su-dung.html");
    if (/^\/docs\/[a-z0-9._-]+$/i.test(path)) return serveFile(res, path.slice(1));

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404");
  } catch (e) {
    console.error(req.method, path, "→", e.message);
    json(res, e.status || 500, { error: e.message });
  }
});

/* Postgres thường sẵn sàng sau app vài giây dù đã có healthcheck. */
async function waitForDb(tries = 30) {
  for (let i = 1; i <= tries; i++) {
    try { await pool.query("SELECT 1"); return; }
    catch (e) {
      console.log(`Chờ Postgres… (${i}/${tries}) ${e.code || e.message}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error("Postgres không phản hồi");
}

await waitForDb();
server.listen(PORT, () => console.log(`Recall Vault đang chạy tại http://localhost:${PORT}`));
