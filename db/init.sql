-- Recall Vault — lược đồ cơ sở dữ liệu
-- Chạy tự động lần đầu tiên container postgres khởi tạo volume trống.

-- Ngày tháng để kiểu TEXT chứ không phải DATE là CỐ Ý.
-- Ứng dụng làm việc với chuỗi 'YYYY-MM-DD' theo giờ địa phương của người học.
-- Nếu để DATE, driver sẽ đổi qua lại kiểu Date của JavaScript và múi giờ +07
-- sẽ đẩy hạn ôn lệch một ngày — lỗi âm thầm, rất khó truy. Chuỗi ISO vẫn so
-- sánh và sắp xếp đúng thứ tự nên không mất gì.

CREATE TABLE IF NOT EXISTS words (
  id            TEXT PRIMARY KEY,
  word          TEXT    NOT NULL,
  ipa           TEXT    NOT NULL DEFAULT '',
  pos           TEXT    NOT NULL DEFAULT 'noun',
  en            TEXT    NOT NULL DEFAULT '',
  vi            TEXT    NOT NULL DEFAULT '',
  ex            TEXT    NOT NULL DEFAULT '',
  ex_vi         TEXT    NOT NULL DEFAULT '',   -- bản dịch câu ví dụ
  note          TEXT    NOT NULL DEFAULT '',
  tags          TEXT[]  NOT NULL DEFAULT '{}',

  -- trạng thái lặp ngắt quãng
  level         INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 5),
  ease          REAL    NOT NULL DEFAULT 2.5 CHECK (ease BETWEEN 1.3 AND 3.0),
  interval_days INTEGER NOT NULL DEFAULT 0,
  due           TEXT    NOT NULL,
  reps          INTEGER NOT NULL DEFAULT 0,
  easy_streak   INTEGER NOT NULL DEFAULT 0,   -- so lan bam Easy lien tiep
  retired       BOOLEAN NOT NULL DEFAULT FALSE, -- da thuoc, rut khoi vong on
  lapses        INTEGER NOT NULL DEFAULT 0,

  fav           BOOLEAN NOT NULL DEFAULT FALSE,
  hard          BOOLEAN NOT NULL DEFAULT FALSE,
  added_at      TEXT    NOT NULL,
  last_review   TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS words_due_idx  ON words (due);
CREATE INDEX IF NOT EXISTS words_tags_idx ON words USING GIN (tags);

-- Mỗi ngày học một dòng. Dùng cho streak và biểu đồ số lượt ôn.
CREATE TABLE IF NOT EXISTS study_log (
  day     TEXT PRIMARY KEY,
  reviews INTEGER NOT NULL DEFAULT 0,   -- tong so luot cham, ke ca hoc lai
  correct INTEGER NOT NULL DEFAULT 0,
  goal    INTEGER NOT NULL DEFAULT 0,   -- khoi luong chot luc mo app dau ngay
  done    INTEGER NOT NULL DEFAULT 0,   -- so tu da roi khoi hom nay
  learn   INTEGER NOT NULL DEFAULT 0,   -- luot gap tu moi lan dau: tinh vao reviews, KHONG tinh vao do chinh xac
  -- Ba buoc moi bo + keo bo cua ngay sau ve som (src/modules/srs/srs.js)
  round   INTEGER NOT NULL DEFAULT 0,   -- so bo da keo ve hom nay
  pulled  INTEGER NOT NULL DEFAULT 0,   -- tong so tu da keo ve, cong vao khoi luong ngay
  steps   INTEGER NOT NULL DEFAULT 0,   -- buoc quiz/listening da xong, 2 bit moi bo
  set_ids TEXT    NOT NULL DEFAULT ''   -- id cac tu cua bo vua keo ve
);

-- Vài giá trị lẻ (chuỗi ngày dài nhất...) không đáng dựng bảng riêng.
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- Xem nhanh tình hình kho từ mà không phải viết lại truy vấn:
--   docker compose exec db psql -U recall -d recall_vault -c 'SELECT * FROM vault_summary'
CREATE OR REPLACE VIEW vault_summary AS
SELECT
  count(*)                                              AS total,
  count(*) FILTER (WHERE reps = 0)                      AS never_reviewed,
  count(*) FILTER (WHERE due <= to_char(now(), 'YYYY-MM-DD')) AS due_today,
  count(*) FILTER (WHERE level >= 3 AND reps > 0)       AS learned,
  count(*) FILTER (WHERE level = 5 AND reps > 0)        AS mastered,
  count(*) FILTER (WHERE hard)                          AS marked_hard
FROM words;

-- Anh chup tu dong truoc moi lan xoa tu, truoc moi lan thay ca kho, va mot ban
-- moi ngay. Giu 20 ban gan nhat. Khoi phuc ngay trong app: Backup -> Server snapshots.
CREATE TABLE IF NOT EXISTS snapshots (
  id       SERIAL PRIMARY KEY,
  taken_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason   TEXT NOT NULL,
  words    INTEGER NOT NULL,
  payload  JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_taken_idx ON snapshots (taken_at DESC);

-- Moi tab/may la mot client; seq la so thu tu goi dong bo cuoi cung da ghi.
-- Mang rot dung luc server ghi xong ma chua kip tra loi thi may se gui lai y
-- nguyen goi do — nho bang nay ma so luot on khong bi cong hai lan.
CREATE TABLE IF NOT EXISTS sync_clients (
  client TEXT PRIMARY KEY,
  seq    INTEGER NOT NULL,
  seen   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- So phien ban cua kho: tang mot moi lan du lieu doi. May nao thay so nay khac
-- so minh dang giu la biet co may khac vua ghi.
INSERT INTO meta (k, v) VALUES ('rev', '0') ON CONFLICT (k) DO NOTHING;
