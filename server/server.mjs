/**
 * server.mjs — API + phục vụ trang tĩnh cho Recall Vault.
 *
 * HAI CỔNG, HAI MỨC TIN CẬY
 *   PORT (3100)      Chỉ dành cho chính máy này. docker-compose chỉ mở nó trên
 *                    127.0.0.1 nên người ngồi chung Wi-Fi không chạm tới được.
 *                    Không hỏi mật khẩu.
 *   LAN_PORT (3101)  Cho điện thoại trong cùng mạng. Mọi yêu cầu phải mang mã
 *                    truy cập (cookie), thiếu là chỉ thấy trang nhập mã.
 * Server không tự phân biệt được "máy này" với "máy khác" qua địa chỉ IP —
 * sau lớp chuyển cổng của Docker, ai gọi tới cũng mang IP của gateway. Nên
 * ranh giới tin cậy là CỔNG nào nhận yêu cầu, và Docker quyết định ai tới
 * được cổng nào.
 *
 * Chỉ phụ thuộc `pg`. Không Express, không framework — bấy nhiêu route thì
 * thêm một tầng trừu tượng chỉ tổ khó đọc.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { randomBytes, timingSafeEqual } from "node:crypto";
import pg from "pg";

const PORT = Number(process.env.PORT || 3100);
const LAN_PORT = Number(process.env.LAN_PORT || 0);         // 0 = không mở cho mạng LAN
// Chạy thẳng trên máy (không Docker) thì cổng "máy này" chỉ nghe ở loopback.
// Trong container phải nghe 0.0.0.0 để Docker chuyển cổng vào được — lúc đó
// docker-compose giới hạn lại bằng "127.0.0.1:3100:3100".
const BIND = process.env.BIND || "127.0.0.1";
const SITE = process.env.SITE_DIR || "/app/site";
const SNAPSHOTS_KEPT = 20;

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30_000,
  // DB không trả lời thì báo lỗi sau 5 giây, đừng treo yêu cầu vô thời hạn —
  // app trên trình duyệt cần biết sớm để chuyển sang bản sao offline.
  connectionTimeoutMillis: 5_000,
});
/* Postgres khởi động lại thì các kết nối đang nằm chờ trong pool bị cắt, và
   pool phát sự kiện "error". Không ai nghe thì Node coi là lỗi chết người và
   tắt luôn cả server — trang không mở được nữa cho tới khi Docker dựng lại.
   Chỉ cần ghi log: pool tự bỏ kết nối hỏng và mở kết nối mới ở lượt sau. */
pool.on("error", (e) => console.error("Postgres ngắt kết nối:", e.message));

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
/** Cùng phép dọn như wordToParams, nhưng ra object để gửi qua jsonb_to_recordset. */
function wordToRow(w) {
  const p = wordToParams(w);
  return {
    id: p[0], word: p[1], ipa: p[2], pos: p[3], en: p[4], vi: p[5], ex: p[6], ex_vi: p[7], note: p[8],
    tags: p[9].map(String), level: p[10], ease: p[11], interval_days: p[12], due: p[13], reps: p[14],
    lapses: p[15], easy_streak: p[16], retired: p[17], fav: p[18], hard: p[19], added_at: p[20], last_review: p[21],
  };
}
function clamp(v, lo, hi, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}
function int0(v) { return Math.max(0, Math.round(Number(v) || 0)); }
function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Danh sách từ hợp lệ, mỗi id một lần (bản sau cùng thắng). Upsert hàng
    loạt không được phép đụng cùng một hàng hai lần trong một câu lệnh. */
function cleanWords(list) {
  const byId = new Map();
  for (const w of Array.isArray(list) ? list : []) {
    if (w && w.id && w.word) byId.set(String(w.id), w);
  }
  return [...byId.values()];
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

/* Cùng phép upsert như INSERT ở trên, nhưng cho cả mảng một lúc. */
const BULK_WORDS = `
  INSERT INTO words (${COLS})
  SELECT id, word, ipa, pos, en, vi, ex, ex_vi, note, tags, level, ease,
         interval_days, due, reps, lapses, easy_streak, retired, fav, hard,
         added_at, last_review
  FROM jsonb_to_recordset($1::jsonb) AS x(
    id text, word text, ipa text, pos text, en text, vi text, ex text, ex_vi text, note text,
    tags text[], level int, ease real, interval_days int, due text, reps int, lapses int,
    easy_streak int, retired boolean, fav boolean, hard boolean, added_at text, last_review text)
  ON CONFLICT (id) DO UPDATE SET
    word=EXCLUDED.word, ipa=EXCLUDED.ipa, pos=EXCLUDED.pos, en=EXCLUDED.en,
    vi=EXCLUDED.vi, ex=EXCLUDED.ex, ex_vi=EXCLUDED.ex_vi, note=EXCLUDED.note, tags=EXCLUDED.tags,
    level=EXCLUDED.level, ease=EXCLUDED.ease, interval_days=EXCLUDED.interval_days,
    due=EXCLUDED.due, reps=EXCLUDED.reps, lapses=EXCLUDED.lapses,
    easy_streak=EXCLUDED.easy_streak, retired=EXCLUDED.retired,
    fav=EXCLUDED.fav, hard=EXCLUDED.hard, added_at=EXCLUDED.added_at,
    last_review=EXCLUDED.last_review, updated_at=now()`;

/* Nhật ký ngày, ghi ĐÈ — dùng khi thay toàn bộ kho. */
const LOG_SET = `
  INSERT INTO study_log (day, reviews, correct, goal, done, learn, round, pulled, steps, set_ids)
  SELECT day, reviews, correct, goal, done, learn, round, pulled, steps, set_ids
  FROM jsonb_to_recordset($1::jsonb) AS x(day text, reviews int, correct int, goal int, done int, learn int,
                                          round int, pulled int, steps int, set_ids text)
  ON CONFLICT (day) DO UPDATE SET reviews=EXCLUDED.reviews, correct=EXCLUDED.correct,
    goal=EXCLUDED.goal, done=EXCLUDED.done, learn=EXCLUDED.learn,
    round=EXCLUDED.round, pulled=EXCLUDED.pulled, steps=EXCLUDED.steps, set_ids=EXCLUDED.set_ids`;

/* Nhật ký ngày, CỘNG DỒN — dùng khi đồng bộ. Hai máy cùng học một ngày thì
   số lượt ôn của cả hai phải cộng lại, không được bên nào đè bên nào.
   Mục tiêu ngày thì khác: nó được chốt một lần và chỉ được hạ xuống (bản
   cũ của app chốt "ôn hết", bản mới chia nợ ra nhiều ngày), nên giữ số nhỏ
   nhất mà một máy nào đó đã chốt.
   Ba bước + kéo bộ sớm (srs.js → pullNextSet) gửi GIÁ TRỊ chứ không gửi phần
   chênh, và chỉ đi tới: round/pulled lấy số lớn hơn, steps cộng bit (OR),
   set_ids theo bộ mới nhất. Gửi lại y nguyên một gói cũng không sai gì. */
const LOG_ADD = `
  INSERT INTO study_log (day, reviews, correct, goal, done, learn, round, pulled, steps, set_ids)
  SELECT day, reviews, correct, goal, done, learn, round, pulled, steps, set_ids
  FROM jsonb_to_recordset($1::jsonb) AS x(day text, reviews int, correct int, goal int, done int, learn int,
                                          round int, pulled int, steps int, set_ids text)
  ON CONFLICT (day) DO UPDATE SET
    set_ids = CASE WHEN EXCLUDED.set_ids <> '' AND EXCLUDED.round >= study_log.round
                   THEN EXCLUDED.set_ids ELSE study_log.set_ids END,
    round   = GREATEST(study_log.round, EXCLUDED.round),
    pulled  = GREATEST(study_log.pulled, EXCLUDED.pulled),
    steps   = study_log.steps | EXCLUDED.steps,
    reviews = study_log.reviews + EXCLUDED.reviews,
    correct = study_log.correct + EXCLUDED.correct,
    done    = study_log.done    + EXCLUDED.done,
    learn   = study_log.learn   + EXCLUDED.learn,
    goal    = CASE WHEN study_log.goal > 0 AND EXCLUDED.goal > 0 THEN LEAST(study_log.goal, EXCLUDED.goal)
                   WHEN study_log.goal > 0 THEN study_log.goal
                   ELSE EXCLUDED.goal END`;

function logRowsOf(log) {
  if (!log || typeof log !== "object") return [];
  return Object.keys(log).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => ({
    day: d,
    reviews: int0(log[d]?.reviews), correct: int0(log[d]?.correct),
    goal: int0(log[d]?.goal), done: int0(log[d]?.done), learn: int0(log[d]?.learn),
    round: int0(log[d]?.round), pulled: int0(log[d]?.pulled),
    steps: Math.max(0, Math.round(Number(log[d]?.steps) || 0)) & 0x3fffffff,
    set_ids: String(log[d]?.setIds || "").slice(0, 4000),
  }));
}

/* Truyền req vào thì phản hồi lớn được nén — /api/state là cả kho từ. */
function json(res, code, body, req) {
  let out = Buffer.from(JSON.stringify(body), "utf8");
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (req && out.length > 2048 && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    out = gzipSync(out, { level: 6 });
    headers["Content-Encoding"] = "gzip";
    headers.Vary = "Accept-Encoding";
  }
  headers["Content-Length"] = out.length;
  res.writeHead(code, headers);
  res.end(out);
}

async function readRaw(req, limitBytes) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limitBytes) { const e = new Error("Payload too large"); e.status = 413; throw e; }
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function readBody(req, limitBytes = 12 * 1024 * 1024) {
  const raw = await readRaw(req, limitBytes);
  if (!raw) return null;
  try { return JSON.parse(raw); }
  catch { const e = new Error("The request body is not valid JSON"); e.status = 400; throw e; }
}

/* ------------------------------------------------------------ migration */

/* init.sql chỉ chạy một lần lúc volume còn trống, nên mọi thay đổi lược đồ về
   sau phải tự áp ở đây — idempotent, chạy mỗi lần khởi động cũng không sao. */
async function migrate() {
  await pool.query(`
    ALTER TABLE study_log ADD COLUMN IF NOT EXISTS learn INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE study_log ADD COLUMN IF NOT EXISTS round   INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE study_log ADD COLUMN IF NOT EXISTS pulled  INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE study_log ADD COLUMN IF NOT EXISTS steps   INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE study_log ADD COLUMN IF NOT EXISTS set_ids TEXT    NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS snapshots (
      id       SERIAL PRIMARY KEY,
      taken_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      reason   TEXT NOT NULL,
      words    INTEGER NOT NULL,
      payload  JSONB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS snapshots_taken_idx ON snapshots (taken_at DESC);
    CREATE TABLE IF NOT EXISTS sync_clients (
      client TEXT PRIMARY KEY,
      seq    INTEGER NOT NULL,
      seen   TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    INSERT INTO meta (k, v) VALUES ('rev', '0') ON CONFLICT (k) DO NOTHING;
  `);
  const k = await pool.query("SELECT v FROM meta WHERE k='access_key'");
  if (k.rowCount) accessKey = k.rows[0].v;
  else {
    accessKey = newAccessKey();
    await pool.query("INSERT INTO meta (k, v) VALUES ('access_key', $1) ON CONFLICT (k) DO NOTHING", [accessKey]);
  }
}

/* ------------------------------------------------------------------ state */

/* q là pool hoặc một client đang giữ giao dịch. */
async function getState(q = pool) {
  const words = await q.query(`SELECT ${COLS} FROM words ORDER BY added_at DESC, word ASC`);
  const log = await q.query("SELECT day, reviews, correct, goal, done, learn, round, pulled, steps, set_ids FROM study_log");
  const meta = await q.query("SELECT k, v FROM meta WHERE k IN ('best', 'rev')");
  const logObj = {};
  for (const r of log.rows) {
    logObj[r.day] = { reviews: r.reviews, correct: r.correct, goal: r.goal, done: r.done, learn: r.learn };
    // Chỉ gửi khi có, cho gói trả về của ngày thường gọn như cũ.
    if (r.round) logObj[r.day].round = r.round;
    if (r.pulled) logObj[r.day].pulled = r.pulled;
    if (r.steps) logObj[r.day].steps = r.steps;
    if (r.set_ids) logObj[r.day].setIds = r.set_ids;
  }
  const metaObj = Object.fromEntries(meta.rows.map((r) => [r.k, r.v]));
  return {
    rev: Number(metaObj.rev || 0),
    words: words.rows.map(rowToWord),
    log: logObj,
    best: Number(metaObj.best || 0),
  };
}
async function currentRev(q = pool) {
  const r = await q.query("SELECT v FROM meta WHERE k='rev'");
  return Number(r.rows[0]?.v || 0);
}

/* Mỗi lần dữ liệu đổi, số phiên bản tăng một. Máy nào thấy số này khác với
   số nó đang giữ là biết có máy khác vừa ghi, và phải tải về gộp lại. Khoá
   hàng 'rev' cũng là cách xếp hàng các lượt ghi từ nhiều máy: lượt sau đợi
   lượt trước xong hẳn rồi mới chạy. */
async function lockRev(c) {
  const r = await c.query("SELECT v FROM meta WHERE k='rev' FOR UPDATE");
  return Number(r.rows[0]?.v || 0);
}
async function bumpRev(c, from) {
  await c.query("UPDATE meta SET v=$1 WHERE k='rev'", [String(from + 1)]);
  return from + 1;
}

/* Ảnh chụp toàn bộ kho — thứ duy nhất cứu được khi dữ liệu hỏng. Rẻ: 133 từ
   chỉ khoảng 60KB. Giữ SNAPSHOTS_KEPT bản gần nhất. */
async function snapshot(c, reason) {
  const snap = await getState(c);
  if (!snap.words.length) return;
  await c.query("INSERT INTO snapshots (reason, words, payload) VALUES ($1,$2,$3)",
    [reason, snap.words.length, JSON.stringify(snap)]);
  await c.query(`DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY taken_at DESC LIMIT ${SNAPSHOTS_KEPT})`);
}
/* Một bản mỗi ngày, kể cả khi không xoá gì: chấm nhầm cả trăm thẻ cũng là hỏng
   dữ liệu, và chỉ ảnh chụp của hôm qua mới cứu được. */
async function dailySnapshot(c) {
  const r = await c.query("SELECT 1 FROM snapshots WHERE taken_at > now() - interval '20 hours' LIMIT 1");
  if (!r.rowCount) await snapshot(c, "daily");
}

async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Thay TOÀN BỘ kho bằng body (nạp bộ mẫu, xoá hết, khôi phục bản sao lưu).
 * Chạy bên trong giao dịch c, rev đã khoá sẵn.
 */
async function replaceAll(c, body, reason) {
  const words = cleanWords(body?.words);
  const logRows = logRowsOf(body?.log);
  const before = (await c.query("SELECT count(*)::int AS n FROM words")).rows[0].n;

  /* CHẶN XOÁ SẠCH DO NHẦM
     Một payload thiếu mảng words sẽ quét sạch kho mà không hỏi han gì. Chuyện
     đó đã xảy ra. Muốn xoá hết thì phải nói thẳng bằng allowEmpty. */
  if (!words.length && before > 0 && body?.allowEmpty !== true) {
    const err = new Error(`Refused: this would delete all ${before} words. To really empty the vault, send "allowEmpty": true.`);
    err.status = 409;
    throw err;
  }
  if (before) await snapshot(c, reason);

  const ids = words.map((w) => String(w.id));
  if (ids.length) await c.query("DELETE FROM words WHERE NOT (id = ANY($1::text[]))", [ids]);
  else await c.query("DELETE FROM words");
  if (words.length) await c.query(BULK_WORDS, [JSON.stringify(words.map(wordToRow))]);

  const days = logRows.map((r) => r.day);
  if (days.length) await c.query("DELETE FROM study_log WHERE NOT (day = ANY($1::text[]))", [days]);
  else await c.query("DELETE FROM study_log");
  if (logRows.length) await c.query(LOG_SET, [JSON.stringify(logRows)]);

  await c.query("INSERT INTO meta (k,v) VALUES ('best',$1) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v", [String(int0(body?.best))]);
  return { words: words.length, days: days.length };
}

/**
 * ĐỒNG BỘ — mỗi máy chỉ gửi những gì NÓ đã đổi.
 *
 * Trước đây mỗi lần lưu là gửi đè cả kho. Máy tính mở từ sáng, điện thoại
 * thêm 5 từ, máy tính chấm một thẻ → 5 từ kia biến mất, vì bản của máy tính
 * không có chúng. Giờ gói gửi lên chỉ gồm:
 *   words   các từ máy này đã thêm/sửa/chấm   → upsert từng từ
 *   remove  các id máy này đã xoá             → xoá đúng những id đó
 *   log     phần CHÊNH của nhật ký ngày        → cộng dồn
 *   best    chuỗi ngày dài nhất               → lấy số lớn hơn
 * Từ máy khác vừa thêm không nằm trong gói nào của máy này, nên không ai đụng tới.
 *
 * client + seq chống gửi trùng: mạng rớt đúng lúc server đã ghi xong nhưng
 * chưa kịp trả lời thì máy sẽ gửi lại y nguyên gói đó. Không chặn thì số lượt
 * ôn bị cộng hai lần.
 */
async function applySync(body) {
  const client = String(body?.client || "");
  const seq = Math.round(Number(body?.seq) || 0);
  if (!/^[a-z0-9-]{6,48}$/i.test(client) || seq < 1) {
    const e = new Error("Missing a valid client/seq"); e.status = 400; throw e;
  }
  return tx(async (c) => {
    const prev = await lockRev(c);
    const seen = await c.query("SELECT seq FROM sync_clients WHERE client=$1", [client]);
    if (seen.rowCount && seen.rows[0].seq >= seq) return { rev: prev, prev, dup: true };

    await dailySnapshot(c);
    let touched = false;

    if (body.replace === true) {
      await replaceAll(c, body, "before-replace");
      touched = true;
    } else {
      const remove = (Array.isArray(body.remove) ? body.remove : []).map(String).filter(Boolean);
      if (remove.length) {
        await snapshot(c, "before-delete");
        await c.query("DELETE FROM words WHERE id = ANY($1::text[])", [remove]);
        touched = true;
      }
      const words = cleanWords(body.words);
      if (words.length) {
        await c.query(BULK_WORDS, [JSON.stringify(words.map(wordToRow))]);
        touched = true;
      }
      const logRows = logRowsOf(body.log);
      if (logRows.length) {
        await c.query(LOG_ADD, [JSON.stringify(logRows)]);
        touched = true;
      }
      const best = int0(body.best);
      if (best) {
        await c.query(`INSERT INTO meta (k,v) VALUES ('best',$1) ON CONFLICT (k) DO UPDATE
                       SET v = GREATEST(meta.v::int, EXCLUDED.v::int)::text`, [String(best)]);
        touched = true;
      }
    }

    await c.query(`INSERT INTO sync_clients (client, seq, seen) VALUES ($1,$2,now())
                   ON CONFLICT (client) DO UPDATE SET seq=EXCLUDED.seq, seen=now()`, [client, seq]);
    // Mỗi lần tải trang là một client mới, nên dọn bớt những client đã im lâu.
    await c.query("DELETE FROM sync_clients WHERE seen < now() - interval '45 days'");
    const rev = touched ? await bumpRev(c, prev) : prev;
    return { rev, prev, dup: false };
  });
}

/* ----------------------------------------------------------- access key */

/* Mã truy cập cho cổng LAN. 12 ký tự từ bảng 31 chữ (bỏ 0/O, 1/I/L cho khỏi
   nhầm khi gõ trên điện thoại) ≈ 59 bit — đoán mò qua mạng là vô vọng, nhất là
   khi mỗi phút chỉ được sai vài lần. */
const KEY_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
let accessKey = "";
function newAccessKey() {
  let s = "";
  for (const b of randomBytes(12)) s += KEY_ABC[b % KEY_ABC.length];
  return s;
}
const prettyKey = (k) => k.replace(/(.{4})(?=.)/g, "$1-");
const normKey = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function keyMatches(input) {
  const a = Buffer.from(normKey(input)), b = Buffer.from(accessKey);
  return a.length === b.length && b.length > 0 && timingSafeEqual(a, b);
}
function cookieOf(req, name) {
  const m = (req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : "";
}
const COOKIE = "rv_access";

/* Giới hạn số lần nhập sai cho CẢ cổng LAN (sau NAT của Docker mọi máy đều
   chung một IP, nên đếm theo IP là vô nghĩa). */
let failWindow = { start: 0, n: 0 };
function tooManyFails() {
  if (Date.now() - failWindow.start > 60_000) failWindow = { start: Date.now(), n: 0 };
  return failWindow.n >= 8;
}
function noteFail() {
  if (Date.now() - failWindow.start > 60_000) failWindow = { start: Date.now(), n: 0 };
  failWindow.n++;
}

function loginPage(res, msg, code = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Recall Vault — access code</title>
<style>
  :root{--bg:#EDF0EF;--surface:#fff;--ink:#111A19;--ink-3:#566563;--line:#DCE3E1;--accent:#0F7A70;--bad:#B0402C}
  @media (prefers-color-scheme:dark){:root{--bg:#0E1413;--surface:#161E1D;--ink:#E8EFED;--ink-3:#9AAAA7;--line:#26302F;--accent:#3FBFAF;--bad:#E8806C}}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:20px}
  form{width:min(380px,100%);background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:28px 24px}
  h1{font-size:21px;margin:0 0 6px}
  p{color:var(--ink-3);margin:0 0 18px;font-size:14.5px}
  input{width:100%;font:600 20px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}
  button{margin-top:14px;width:100%;font:600 16px system-ui,sans-serif;padding:12px;border:0;border-radius:12px;background:var(--accent);color:#fff}
  .err{color:var(--bad);font-size:14px;margin-top:10px}
</style></head><body>
<form method="post" action="/login">
  <h1>Recall Vault</h1>
  <p>Enter the access code. Find it in the app on your computer: <b>Backup</b> → <b>Use on your phone</b>.</p>
  <input name="key" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required autofocus>
  <button type="submit">Open</button>
  ${msg ? `<div class="err">${msg}</div>` : ""}
</form></body></html>`;
  res.writeHead(code, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(html);
}

/* ----------------------------------------------------------------- static */

const TYPES = { html: "text/html; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml" };

/* Trang chính ~210KB văn bản, nén gzip còn khoảng 1/4. Bản nén được giữ
   trong bộ nhớ theo mtime nên chỉ nén lại khi `npm run build` sinh file mới.
   "no-cache" + ETag: trình duyệt vẫn hỏi lại mỗi lần (sửa src/ xong F5 là
   thấy ngay) nhưng file chưa đổi thì chỉ nhận về 304 rỗng. */
const fileCache = new Map();   // relPath → { mtime, etag, raw, gz }
const COMPRESSIBLE = new Set(["html", "json", "css", "js", "svg"]);

async function serveFile(req, res, relPath) {
  try {
    const full = join(SITE, relPath);
    const st = await stat(full);
    let entry = fileCache.get(relPath);
    if (!entry || entry.mtime !== st.mtimeMs) {
      const raw = await readFile(full);
      const ext = relPath.split(".").pop().toLowerCase();
      entry = {
        mtime: st.mtimeMs,
        etag: `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`,
        type: TYPES[ext] || (ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : "application/octet-stream"),
        raw,
        gz: COMPRESSIBLE.has(ext) ? gzipSync(raw, { level: 6 }) : null,
      };
      fileCache.set(relPath, entry);
    }
    const headers = { "Content-Type": entry.type, "Cache-Control": "no-cache", ETag: entry.etag, Vary: "Accept-Encoding" };
    if (req.headers["if-none-match"] === entry.etag) {
      res.writeHead(304, headers);
      return res.end();
    }
    const useGz = entry.gz && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
    const body = useGz ? entry.gz : entry.raw;
    if (useGz) headers["Content-Encoding"] = "gzip";
    headers["Content-Length"] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found: " + relPath);
  }
}

/* ------------------------------------------------------------------ route */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const hostName = (h) => String(h || "").toLowerCase().replace(/:\d+$/, "");

function makeHandler({ lan }) {
  return async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    const writes = req.method !== "GET" && req.method !== "HEAD";

    try {
      /* CHỐNG TRANG LẠ GỌI VÀO
         Cổng máy này không có mật khẩu, nên một trang web bất kỳ đang mở
         trong trình duyệt có thể thử POST tới localhost:3100 để xoá kho.
         Trình duyệt luôn gửi kèm Origin cho những yêu cầu như vậy — khác máy
         chủ là từ chối. Host lạ (DNS rebinding: tên miền lạ trỏ về 127.0.0.1)
         cũng bị chặn. curl không gửi Origin nên vẫn dùng được bình thường. */
      if (!lan && !LOCAL_HOSTS.has(hostName(req.headers.host))) {
        return json(res, 403, { error: "Host not allowed on the local port" });
      }
      const origin = req.headers.origin;
      if (writes && origin) {
        let oh = "";
        try { oh = new URL(origin).host; } catch { /* "null" hoặc rác */ }
        if (oh !== String(req.headers.host || "")) return json(res, 403, { error: "Origin not allowed" });
      }

      if (lan) {
        if (path === "/login" && req.method === "POST") {
          if (tooManyFails()) return loginPage(res, "Too many wrong tries. Wait a minute and try again.", 429);
          const form = new URLSearchParams(await readRaw(req, 4096));
          if (!keyMatches(form.get("key"))) { noteFail(); return loginPage(res, "That code is not right.", 401); }
          res.writeHead(303, {
            Location: "/",
            "Set-Cookie": `${COOKIE}=${normKey(form.get("key"))}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`,
          });
          return res.end();
        }
        if (!keyMatches(cookieOf(req, COOKIE))) {
          if (path.startsWith("/api/")) return json(res, 401, { error: "Access code needed — reload the page to enter it" });
          return loginPage(res, "");
        }
      }

      if (path === "/api/health") {
        const r = await pool.query("SELECT count(*)::int AS n FROM words");
        return json(res, 200, { ok: true, words: r.rows[0].n, rev: await currentRev(), time: new Date().toISOString() });
      }

      // Mã truy cập chỉ đưa ra ở cổng máy này — người đang ngồi trước máy.
      if (path === "/api/access" && !lan) {
        if (req.method === "GET") return json(res, 200, { key: prettyKey(accessKey), lanPort: LAN_PORT || null });
        if (req.method === "POST") {
          accessKey = newAccessKey();
          await pool.query("UPDATE meta SET v=$1 WHERE k='access_key'", [accessKey]);
          return json(res, 200, { key: prettyKey(accessKey), lanPort: LAN_PORT || null });
        }
      }

      if (path === "/api/snapshots" && req.method === "GET") {
        const r = await pool.query("SELECT id, taken_at, reason, words FROM snapshots ORDER BY taken_at DESC");
        return json(res, 200, r.rows);
      }
      const snapRestore = path.match(/^\/api\/snapshots\/(\d+)\/restore$/);
      if (snapRestore && req.method === "POST") {
        const r = await pool.query("SELECT payload FROM snapshots WHERE id=$1", [snapRestore[1]]);
        if (!r.rowCount) return json(res, 404, { error: "No snapshot with id " + snapRestore[1] });
        const out = await tx(async (c) => {
          const prev = await lockRev(c);
          const done = await replaceAll(c, Object.assign({}, r.rows[0].payload, { allowEmpty: true }), "before-restore");
          return Object.assign(done, { rev: await bumpRev(c, prev) });
        });
        return json(res, 200, Object.assign({ ok: true, restored: Number(snapRestore[1]) }, out));
      }

      if (path === "/api/sync" && req.method === "POST") {
        return json(res, 200, Object.assign({ ok: true }, await applySync(await readBody(req))));
      }

      if (path === "/api/state") {
        if (req.method === "GET") {
          // Máy đã có phiên bản mới nhất thì khỏi tải lại cả kho.
          const since = url.searchParams.get("since");
          if (since !== null) {
            const rev = await currentRev();
            if (String(rev) === since) return json(res, 200, { rev, same: true });
          }
          return json(res, 200, await getState(), req);
        }
        /* Ghi đè cả kho. Giữ lại cho curl và công cụ ngoài, nhưng phải nói rõ
           mình đang ghi đè phiên bản nào (base) hoặc cố ý ép (force). Bản app
           cũ còn mở ở tab nào đó gửi đè không kèm base — bị chặn ở đây, thay vì
           âm thầm xoá những gì máy khác vừa thêm. */
        if (req.method === "PUT" || req.method === "POST") {
          const body = await readBody(req);
          const out = await tx(async (c) => {
            const prev = await lockRev(c);
            const forced = body?.force === true || url.searchParams.get("force") === "1";
            if (!forced && Number(body?.base) !== prev) {
              const e = new Error("The data on the server has changed (or this is an old copy of the app) — reload the page and try again.");
              e.status = 409; throw e;
            }
            const done = await replaceAll(c, body, "before-replace");
            return Object.assign(done, { rev: await bumpRev(c, prev) });
          });
          return json(res, 200, Object.assign({ ok: true }, out));
        }
        return json(res, 405, { error: "Only GET, PUT or POST" });
      }

      // Sửa một từ mà không phải gửi lại cả kho — tiện khi thao tác bằng curl.
      const one = path.match(/^\/api\/words\/([^/]+)$/);
      if (one) {
        const id = decodeURIComponent(one[1]);
        if (req.method === "DELETE") {
          const n = await tx(async (c) => {
            const prev = await lockRev(c);
            await snapshot(c, "before-delete");
            const r = await c.query("DELETE FROM words WHERE id=$1", [id]);
            if (r.rowCount) await bumpRev(c, prev);
            return r.rowCount;
          });
          return json(res, n ? 200 : 404, n ? { ok: true, deleted: id } : { error: "No word with id " + id });
        }
        if (req.method === "GET") {
          const r = await pool.query(`SELECT ${COLS} FROM words WHERE id=$1`, [id]);
          return json(res, r.rowCount ? 200 : 404, r.rowCount ? rowToWord(r.rows[0]) : { error: "No word with id " + id });
        }
      }

      if (path === "/api/words" && req.method === "POST") {
        const body = await readBody(req);
        const list = cleanWords(Array.isArray(body) ? body : [body]);
        await tx(async (c) => {
          const prev = await lockRev(c);
          for (const w of list) await c.query(INSERT, wordToParams(w));
          if (list.length) await bumpRev(c, prev);
        });
        return json(res, 200, { ok: true, upserted: list.length });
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
        return serveFile(req, res, "recall-vault-local.html");
      }
      if (path === "/huong-dan" || path === "/docs") return serveFile(req, res, "docs/huong-dan-su-dung.html");
      if (/^\/docs\/[a-z0-9._-]+$/i.test(path)) return serveFile(req, res, path.slice(1));

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404");
    } catch (e) {
      console.error(req.method, path, "→", e.message);
      json(res, e.status || 500, { error: e.message });
    }
  };
}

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
await migrate();
createServer(makeHandler({ lan: false })).listen(PORT, BIND, () =>
  console.log(`Recall Vault đang chạy tại http://localhost:${PORT}`));
if (LAN_PORT) {
  createServer(makeHandler({ lan: true })).listen(LAN_PORT, "0.0.0.0", () =>
    console.log(`Cổng cho điện thoại: http://<IP máy này>:${LAN_PORT} — mã truy cập: ${prettyKey(accessKey)}`));
}
