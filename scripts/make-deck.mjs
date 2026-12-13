/**
 * make-deck.mjs — sinh bộ từ khởi động của Recall Vault.
 *
 *   node scripts/make-deck.mjs && npm run build
 *
 * Bộ "Starting Your First Job": 21 cụm từ công sở mức B1–C1, IPA giọng Mỹ và
 * nghĩa tiếng Việt chép đúng từ tờ bài luyện. Mỗi mục có đủ các trường vì:
 *  · pos    → quiz chọn đáp án nhiễu cùng loại từ
 *  · en     → mặt sau thẻ có định nghĩa tiếng Anh
 *  · ex     → dạng câu hỏi ĐIỀN TỪ lấy thẳng câu này làm đề bài rồi khoét chỗ
 *  · mức    → chip chủ đề B1 / B2 / C1 ở trang chủ, và ngày đến hạn đầu tiên
 *
 * LƯU Ý KHI VIẾT CÂU VÍ DỤ CHO CỤM TỪ
 * Bộ khoét chỗ trống chỉ chia dạng cho TỪ ĐẦU của cụm, phần đuôi phải khớp
 * nguyên văn: "make a mistake" khớp "made a mistake", nhưng "keep someone
 * updated" KHÔNG khớp "kept my manager updated" — nên câu ví dụ phải giữ đúng
 * đuôi như trong tiêu đề. Cụm có chỗ trống A/B thì không viết được câu tự
 * nhiên như vậy; cụm đó chỉ ra dạng trắc nghiệm (KHOET_KHONG_DUOC).
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// [cụm từ, IPA Anh–Mỹ, nghĩa tiếng Việt, loại từ, nghĩa tiếng Anh, câu ví dụ, mức, dịch câu ví dụ]
const W = [
["meet a deadline","/miːt ə ˈdedlaɪn/","hoàn thành đúng hạn","phrase","to finish a piece of work by the time it is due","I stayed late on Thursday to meet a deadline for our biggest client.","B1","Tôi ở lại muộn hôm thứ Năm để kịp hạn cho khách hàng lớn nhất của công ty."],
["follow up on something","/ˈfɑloʊ ʌp ɑn ˈsʌmθɪŋ/","liên hệ lại để hỏi hoặc theo dõi tiến độ","phrase","to contact someone again to check progress or get an answer","If you promise to follow up on something, put it in your calendar so you don't forget.","B1","Nếu đã hứa sẽ hỏi lại một việc, hãy ghi nó vào lịch để khỏi quên."],
["ask for feedback","/æsk fər ˈfiːdbæk/","xin nhận xét, góp ý","phrase","to ask people what they think of your work so you can improve","After my first presentation, I asked for feedback from my team lead.","B1","Sau buổi thuyết trình đầu tiên, tôi xin trưởng nhóm nhận xét."],
["make a good impression","/meɪk ə ɡʊd ɪmˈpreʃən/","tạo ấn tượng tốt","phrase","to make people think well of you, especially when they first meet you","I wanted to make a good impression, so I arrived fifteen minutes early.","B1","Tôi muốn tạo ấn tượng tốt nên đã đến sớm mười lăm phút."],
["make a mistake","/meɪk ə mɪˈsteɪk/","mắc lỗi","phrase","to do something wrong without meaning to","I made a mistake in the report and told my manager straight away.","B1","Tôi mắc lỗi trong bản báo cáo và báo ngay cho quản lý."],
["keep someone updated","/kiːp ˈsʌmwʌn ʌpˈdeɪtɪd/","thường xuyên báo tình hình cho ai","phrase","to keep telling someone the latest news about a situation","When a task is running late, keep someone updated, usually your manager.","B1","Khi một việc đang bị chậm, hãy báo tình hình cho một người, thường là quản lý của bạn."],
["get used to something","/ɡet juːst tə ˈsʌmθɪŋ/","dần quen với việc gì","phrase","to become familiar with something new until it no longer feels strange","In a new job, you have to get used to something new almost every day.","B1","Ở chỗ làm mới, gần như ngày nào bạn cũng phải làm quen với một điều mới."],

["manage your workload","/ˈmænɪdʒ jər ˈwɝːkloʊd/","quản lý khối lượng công việc","phrase","to organise the amount of work you have so that you can finish it on time","A simple to-do list helps you manage your workload when the week gets busy.","B2","Một danh sách việc cần làm đơn giản giúp bạn quản lý khối lượng công việc khi tuần trở nên bận rộn."],
["clarify expectations","/ˈklærəfaɪ ˌekspekˈteɪʃənz/","làm rõ những gì người khác mong đợi","phrase","to make clear exactly what other people expect from you","In my first week, I sat down with my manager to clarify expectations for the role.","B2","Tuần đầu tiên, tôi ngồi lại với quản lý để làm rõ vị trí này cần làm được những gì."],
["raise a concern","/reɪz ə kənˈsɝːn/","nêu một điều mình lo ngại","phrase","to mention a worry or a possible problem to the people involved","I raised a concern about the timeline during the team meeting.","B2","Tôi nêu lo ngại về tiến độ trong buổi họp nhóm."],
["take on more responsibility","/teɪk ɑn mɔr rɪˌspɑnsəˈbɪləti/","đảm nhận thêm trách nhiệm","phrase","to accept more duties or a more important role","After six months, she felt ready to take on more responsibility.","B2","Sau sáu tháng, cô ấy thấy mình đã sẵn sàng đảm nhận thêm trách nhiệm."],
["gain hands-on experience","/ɡeɪn ˌhændz ˈɑn ɪkˈspɪriəns/","tích lũy kinh nghiệm trực tiếp","phrase","to learn by actually doing the work, not just reading about it","An internship is the best way to gain hands-on experience before you graduate.","B2","Thực tập là cách tốt nhất để tích lũy kinh nghiệm thực tế trước khi tốt nghiệp."],
["set clear boundaries","/set klɪr ˈbaʊndəriz/","đặt giới hạn rõ ràng","phrase","to make clear what you will and will not accept or do","It's important to set clear boundaries about answering messages after work.","B2","Cần đặt giới hạn rõ ràng về việc trả lời tin nhắn ngoài giờ làm."],
["weigh the pros and cons","/weɪ ðə ˈproʊz ən ˈkɑnz/","cân nhắc ưu và nhược điểm","phrase","to think about the advantages and disadvantages before you decide","I weighed the pros and cons carefully before accepting the job offer.","B2","Tôi cân nhắc kỹ ưu và nhược điểm trước khi nhận lời mời làm việc."],
["work under pressure","/wɝːk ˈʌndər ˈpreʃər/","làm việc dưới áp lực","phrase","to keep working well when time is short or a lot is expected","In this role you'll often work under pressure, especially at the end of the month.","B2","Ở vị trí này bạn sẽ thường phải làm việc dưới áp lực, nhất là vào cuối tháng."],

["manage competing priorities","/ˈmænɪdʒ kəmˈpiːtɪŋ praɪˈɔrətiz/","sắp xếp các việc quan trọng đang cần xử lý cùng lúc","phrase","to decide the order of several important tasks that all need attention at once","A good team lead can manage competing priorities without panicking.","C1","Một trưởng nhóm giỏi có thể sắp xếp nhiều việc quan trọng cùng lúc mà không hoảng."],
["exercise sound judgment","/ˈeksərsaɪz saʊnd ˈdʒʌdʒmənt/","đưa ra phán đoán thấu đáo","phrase","to make sensible, well-considered decisions","When your manager is away, you have to exercise sound judgment on your own.","C1","Khi quản lý vắng mặt, bạn phải tự đưa ra phán đoán thấu đáo."],
["flag a discrepancy","/flæɡ ə dɪˈskrepənsi/","chỉ ra một điểm sai lệch để người khác lưu ý","phrase","to point out that two things which should match do not","I flagged a discrepancy between the invoice and the purchase order.","C1","Tôi chỉ ra một điểm sai lệch giữa hoá đơn và đơn đặt hàng."],
["take ownership of a task","/teɪk ˈoʊnərʃɪp əv ə tæsk/","chủ động chịu trách nhiệm đến cùng cho một việc","phrase","to accept full responsibility for a task until it is finished","When you take ownership of a task, you see it through to the end.","C1","Khi đã nhận trách nhiệm một việc, bạn theo nó đến cùng."],
["strike a balance between A and B","/straɪk ə ˈbæləns bɪˈtwiːn eɪ ən biː/","cân bằng hai nhu cầu hoặc mục tiêu","phrase","to give the right amount of attention to two different needs","In your first job, it's hard to strike a balance between speed and accuracy.","C1","Ở công việc đầu tiên, thật khó để cân bằng giữa tốc độ và độ chính xác."],
["manage stakeholder expectations","/ˈmænɪdʒ ˈsteɪkˌhoʊldər ˌekspekˈteɪʃənz/","thống nhất và điều chỉnh kỳ vọng của các bên liên quan","phrase","to agree on, and adjust, what the people affected by a project expect from it","Part of a project manager's job is to manage stakeholder expectations from day one.","C1","Một phần việc của quản lý dự án là thống nhất kỳ vọng với các bên liên quan ngay từ ngày đầu."],
];

/* Mỗi ngày mở một mức: B1 hôm nay, B2 ngày mai, C1 ngày kia — dễ trước khó
   sau, và mỗi ngày chỉ 6–8 cụm mới, vừa với giới hạn 9 từ mới mỗi buổi. */
const LEVEL_DAY = { B1: 0, B2: 1, C1: 2 };
const TOPIC = "First Job";

/* Cụm có chỗ trống A/B không viết được câu ví dụ khớp nguyên văn. */
const KHOET_KHONG_DUOC = new Set(["strike a balance between A and B"]);

/* --- kiểm tra chất lượng trước khi xuất ---------------------------------- */
const problems = [];

for (const r of W) {
  if (r.length !== 8 || r.some((x) => typeof x !== "string" || !x.trim())) problems.push(`thiếu trường: ${r[0]}`);
  if (!(r[6] in LEVEL_DAY)) problems.push(`mức lạ "${r[6]}": ${r[0]}`);
  if (!/^\/.+\/$/.test(r[1])) problems.push(`IPA thiếu dấu /: ${r[0]}`);
}

const seen = new Map();
for (const [word] of W) {
  const k = word.toLowerCase();
  if (seen.has(k)) problems.push(`từ trùng: ${word}`);
  seen.set(k, true);
}

/* Nghĩa tiếng Việt trùng nhau làm câu trắc nghiệm có hai đáp án đều đúng. */
const viSeen = new Map();
for (const [word, , vi] of W) {
  const k = vi.toLowerCase();
  if (viSeen.has(k)) problems.push(`nghĩa trùng: "${vi}" — ${viSeen.get(k)} / ${word}`);
  viSeen.set(k, word);
}

/* Câu ví dụ phải thật sự chứa từ, nếu không dạng điền từ sẽ không sinh ra.
   Đây chính là formsRegex của app, chép lại để kiểm tra ngay từ đây. */
const IRR = { be:"is are was were been being am", have:"has had having", do:"does did done doing",
  take:"took taken takes taking", run:"ran runs running", get:"got gotten gets getting",
  go:"went gone goes going", make:"made makes making", see:"saw seen sees seeing",
  come:"came comes coming", give:"gave given gives giving", keep:"kept keeps keeping",
  hold:"held holds holding", find:"found finds finding", think:"thought thinks thinking",
  bring:"brought brings bringing", buy:"bought buys buying", catch:"caught catches catching",
  teach:"taught teaches teaching", leave:"left leaves leaving", lose:"lost loses losing",
  meet:"met meets meeting", pay:"paid pays paying", put:"puts putting", read:"reads reading",
  say:"said says saying", sell:"sold sells selling", send:"sent sends sending",
  set:"sets setting", sit:"sat sits sitting", speak:"spoke spoken speaks speaking",
  spend:"spent spends spending", stand:"stood stands standing", tell:"told tells telling",
  understand:"understood understands understanding", write:"wrote written writes writing",
  break:"broke broken breaks breaking", choose:"chose chosen chooses choosing",
  drive:"drove driven drives driving", eat:"ate eaten eats eating", fall:"fell fallen falls falling",
  feel:"felt feels feeling", grow:"grew grown grows growing", know:"knew known knows knowing",
  learn:"learnt learned learns learning", mean:"meant means meaning",
  rise:"rose risen rises rising", show:"showed shown shows showing",
  wear:"wore worn wears wearing", win:"won wins winning", begin:"began begun begins beginning" };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function formsOf(w) {
  w = w.toLowerCase();
  let out = [w];
  if (IRR[w]) out = out.concat(IRR[w].split(" "));
  out.push(w + "s", w + "ed", w + "ing", w + "ly", w + "er", w + "est");
  if (/e$/.test(w)) out.push(w + "d", w.slice(0, -1) + "ing");
  if (/[^aeiou]y$/.test(w)) out.push(w.slice(0, -1) + "ies", w.slice(0, -1) + "ied", w.slice(0, -1) + "ily");
  if (/(s|x|z|ch|sh)$/.test(w)) out.push(w + "es");
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) out.push(w + w.slice(-1) + "ing", w + w.slice(-1) + "ed");
  return out.sort((a, b) => b.length - a.length);
}
function formsRegex(phrase) {
  const parts = phrase.trim().split(/\s+/);
  const head = "(?:" + formsOf(parts[0]).map(esc).join("|") + ")";
  const tail = parts.slice(1).map((p) => "\\s+" + esc(p.toLowerCase())).join("");
  return new RegExp("\\b" + head + tail + "\\b", "i");
}

let cloze = 0;
for (const [word, , , , , ex] of W) {
  if (formsRegex(word).test(ex)) cloze++;
  else if (!KHOET_KHONG_DUOC.has(word)) problems.push(`câu ví dụ không khớp từ: "${word}" → "${ex}"`);
}

const levels = {};
for (const r of W) levels[r[6]] = (levels[r[6]] || 0) + 1;

console.log(`bộ "${TOPIC}" — ${W.length} cụm`);
console.log("theo mức: " + Object.entries(levels).map(([k, v]) => `${k} ${v}`).join(" · "));
console.log(`câu ví dụ dùng được cho dạng điền từ: ${cloze}/${W.length}`);
if (problems.length) {
  console.log("\n⚠ CẦN SỬA:");
  for (const p of problems) console.log("  " + p);
  process.exit(1);
}
console.log("không có từ trùng, nghĩa trùng, hay câu ví dụ lệch.");

/* ---------------------------------------------------------------------------
   Sinh src/modules/vocabulary/sample-deck.js để bộ này là bộ KHỞI ĐỘNG của
   app: kho trống thì tự nạp, và nút trong hộp Backup nạp lại được bất cứ lúc nào.
   --------------------------------------------------------------------------- */
const tuples = W.map((r) => "      " + JSON.stringify(r)).join(",\n");

const deckJs = `  /* =========================================================================
     3. BỘ TỪ KHỞI ĐỘNG — ${W.length} cụm từ "Starting Your First Job", mức B1–C1.

     FILE NÀY SINH TỰ ĐỘNG — đừng sửa tay. Sửa danh sách trong
     scripts/make-deck.mjs rồi chạy lại:
         node scripts/make-deck.mjs && npm run build
     ========================================================================= */
  var STARTER_COUNT = ${W.length};
  // Mỗi ngày mở một mức: B1 hôm nay, B2 ngày mai, C1 ngày kia.
  var STARTER_LEVEL_DAY = ${JSON.stringify(LEVEL_DAY)};

  function seed() {
    // [cụm từ, IPA, nghĩa Việt, loại từ, nghĩa Anh, câu ví dụ, mức, dịch câu ví dụ]
    var S = [
${tuples}
    ];

    state.words = S.map(function (r) {
      return normalise({
        word: r[0], ipa: r[1], vi: r[2], pos: r[3], en: r[4], ex: r[5],
        exVi: r[7],
        tags: [${JSON.stringify(TOPIC)}, r[6]],
        level: 1,
        ease: 2.5,
        interval: 0,
        due: dayOffsetKey(STARTER_LEVEL_DAY[r[6]] || 0),
        reps: 0,
        addedAt: todayKey(),
        lastReview: null
      });
    });

    // Kho thật của người học thì không dựng lịch sử giả — streak bắt đầu từ 0.
    state.log = {};
    state.best = 0;
    markReplace(false);   // thay cả kho trên server, không phải gộp thêm
    save();
  }
`;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
await writeFile(join(ROOT, "src/modules/vocabulary/sample-deck.js"), deckJs, "utf8");
console.log(`\nđã ghi src/modules/vocabulary/sample-deck.js — ${W.length} cụm làm bộ khởi động`);
