/**
 * make-tech-deck.mjs — sinh file JSON nhập vào Recall Vault.
 *
 *   node scripts/make-tech-deck.mjs
 *
 * Bộ từ chủ đề Technology cho IELTS Speaking. Mỗi mục có đủ 7 trường vì:
 *  · pos    → quiz chọn đáp án nhiễu cùng loại từ, không lẫn danh từ với động từ
 *  · en     → mặt sau thẻ có định nghĩa tiếng Anh
 *  · ex     → dạng câu hỏi ĐIỀN TỪ lấy thẳng câu này làm đề bài rồi khoét chỗ
 *  · tags   → chip chủ đề ở trang chủ, để ôn từng cụm nhỏ
 *
 * LƯU Ý KHI VIẾT CÂU VÍ DỤ CHO CỤM TỪ
 * Bộ khoét chỗ trống chỉ chia dạng cho TỪ ĐẦU của cụm, phần đuôi phải khớp
 * nguyên văn. "run out of battery" khớp được "ran out of battery" nhưng
 * "electronic device" KHÔNG khớp "electronic devices" — nên câu ví dụ của cụm
 * phải giữ đúng đuôi như trong tiêu đề.
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { EX_VI } from "./example-translations.mjs";

// [từ, IPA, nghĩa tiếng Việt, loại từ, nghĩa tiếng Anh, câu ví dụ, nhóm]
const W = [
["technology","/tekˈnɒlədʒi/","công nghệ","noun","machines and systems developed from scientific knowledge","Technology has completely changed the way we study.","Core"],
["information","/ˌɪnfəˈmeɪʃən/","thông tin","noun","facts or details about somebody or something","You can find information on almost any subject online.","Core"],
["entertainment","/ˌentəˈteɪnmənt/","sự giải trí","noun","films, music and games that people enjoy","My phone is my main source of entertainment on the bus.","Core"],
["convenience","/kənˈviːniəns/","sự tiện lợi","noun","the quality of being easy to use and saving effort","The convenience of paying by phone is hard to beat.","Core"],
["experience","/ɪkˈspɪəriəns/","trải nghiệm, kinh nghiệm","noun","something that happens to you, or skill gained over time","Losing my phone abroad was a stressful experience.","Core"],
["situation","/ˌsɪtʃuˈeɪʃən/","tình huống","noun","the set of conditions at a particular moment","In that situation I had no way to contact anyone.","Core"],
["problem","/ˈprɒbləm/","vấn đề","noun","something that causes difficulty","The main problem with older phones is the battery.","Core"],
["solution","/səˈluːʃən/","giải pháp","noun","a way of dealing with a difficulty","The simplest solution was to restart it.","Core"],
["memorable","/ˈmemərəbl/","đáng nhớ","adjective","worth remembering because it is special","The most memorable call I ever got was from my brother abroad.","Core"],

["device","/dɪˈvaɪs/","thiết bị","noun","a machine made for a particular purpose","I keep all my notes on one device.","Devices"],
["electronic device","/ɪˌlekˈtrɒnɪk dɪˈvaɪs/","thiết bị điện tử","noun","a device that runs on electricity or a battery","No electronic device is allowed in the exam room.","Devices"],
["mobile phone","/ˈməʊbaɪl fəʊn/","điện thoại di động","noun","a phone you can carry with you","I have had the same mobile phone for three years.","Devices"],
["smartphone","/ˈsmɑːtfəʊn/","điện thoại thông minh","noun","a mobile phone that runs apps and connects to the internet","Almost everyone in my class owns a smartphone.","Devices"],
["cell phone","/ˈsel fəʊn/","điện thoại di động (cách nói của người Mỹ)","noun","the American word for a mobile phone","Americans say cell phone where the British say mobile.","Devices"],
["handheld device","/ˌhændˈheld dɪˈvaɪs/","thiết bị cầm tay","noun","a device small enough to hold in one hand","A handheld device is far easier to use on the move.","Devices"],
["computer","/kəmˈpjuːtə(r)/","máy tính","noun","an electronic machine for storing and processing data","I still prefer a computer for writing long essays.","Devices"],
["laptop","/ˈlæptɒp/","máy tính xách tay","noun","a computer small enough to carry","My laptop is light enough to bring to class every day.","Devices"],
["tablet","/ˈtæblət/","máy tính bảng","noun","a flat computer you control by touching the screen","I read books on a tablet before I go to sleep.","Devices"],

["screen","/skriːn/","màn hình","noun","the flat surface that shows the picture","The screen cracked when I dropped it on the pavement.","Parts"],
["keyboard","/ˈkiːbɔːd/","bàn phím","noun","the set of keys you type on","Typing on a real keyboard is much faster for me.","Parts"],
["camera","/ˈkæmərə/","máy ảnh, camera","noun","the part that takes photos and videos","The camera on this phone is surprisingly good at night.","Parts"],
["battery","/ˈbætəri/","pin","noun","the part that stores power","The battery only lasts half a day now.","Parts"],
["charger","/ˈtʃɑːdʒə(r)/","bộ sạc","noun","the cable and plug that refill the battery","I left my charger at home and regretted it all day.","Parts"],
["earphones","/ˈɪəfəʊnz/","tai nghe","noun","small speakers you put in your ears","I wear earphones on the bus so I can listen to podcasts.","Parts"],

["application","/ˌæplɪˈkeɪʃən/","ứng dụng","noun","a program you run on a phone or computer","I downloaded an application to track my spending.","Apps"],
["app","/æp/","ứng dụng (dạng viết tắt)","noun","the short, everyday word for an application","There is an app for almost everything these days.","Apps"],
["social media","/ˌsəʊʃəl ˈmiːdiə/","mạng xã hội","noun","websites and apps where people share things","I spend too much time on social media at night.","Apps"],
["website","/ˈwebsaɪt/","trang web","noun","a set of pages on the internet","The website loads slowly on my old laptop.","Apps"],
["internet","/ˈɪntənet/","Internet","noun","the global network that connects computers","The internet makes it possible to learn almost anything.","Apps"],
["online","/ˌɒnˈlaɪn/","trực tuyến","adjective","connected to or done through the internet","I do most of my shopping online now.","Apps"],
["network","/ˈnetwɜːk/","mạng","noun","a system of connected computers or phones","The network in my building is unreliable in the evening.","Apps"],
["signal","/ˈsɪɡnəl/","tín hiệu, sóng","noun","the radio waves that carry a phone connection","The signal drops completely inside the lift.","Apps"],
["service","/ˈsɜːvɪs/","dịch vụ, sóng dịch vụ","noun","the network coverage a phone company provides","There is no service once you leave the city.","Apps"],
["connection","/kəˈnekʃən/","kết nối","noun","a link between two devices or networks","A stable connection matters more to me than raw speed.","Apps"],
["internet connection","/ˈɪntənet kəˌnekʃən/","kết nối Internet","noun","the link that lets a device reach the internet","My internet connection is fast enough for video calls.","Apps"],

["message","/ˈmesɪdʒ/","tin nhắn","noun","a short piece of writing sent to someone","I sent her a message but she never replied.","Comms"],
["text message","/ˈtekst ˌmesɪdʒ/","tin nhắn văn bản","noun","a written message sent from a phone","A short text message is quicker than a call.","Comms"],
["phone call","/ˈfəʊn kɔːl/","cuộc gọi điện thoại","noun","a conversation on the telephone","I got a phone call from an unknown number.","Comms"],
["video call","/ˈvɪdiəʊ kɔːl/","cuộc gọi video","noun","a call where you can see the other person","We have a video call with my grandparents every Sunday.","Comms"],
["contact","/ˈkɒntækt/","liên lạc","noun","communication with somebody","I lost contact with most of my old classmates.","Comms"],
["face-to-face communication","/ˌfeɪs tə ˈfeɪs kəˌmjuːnɪˈkeɪʃən/","giao tiếp trực tiếp","noun","talking to someone in the same room","Face-to-face communication is still better for serious topics.","Comms"],
["communication skills","/kəˌmjuːnɪˈkeɪʃən skɪlz/","kỹ năng giao tiếp","noun","the ability to express yourself clearly to others","Good communication skills matter more than technical ones.","Comms"],
["social interaction","/ˌsəʊʃəl ˌɪntərˈækʃən/","tương tác xã hội","noun","the way people meet and deal with each other","Too much screen time reduces social interaction.","Comms"],

["feature","/ˈfiːtʃə(r)/","tính năng","noun","something a product can do","My favourite feature is the night mode.","Features"],
["function","/ˈfʌŋkʃən/","chức năng","noun","the particular job something does","This button has more than one function.","Features"],
["tool","/tuːl/","công cụ","noun","something you use to do a job","A translation tool helps me read English news.","Features"],
["program","/ˈprəʊɡræm/","chương trình","noun","a set of instructions a computer runs","I installed a program to edit my photos.","Features"],
["game","/ɡeɪm/","trò chơi","noun","an activity you play for fun","I only play one game and it is a puzzle.","Features"],
["photo","/ˈfəʊtəʊ/","ảnh","noun","a picture taken with a camera","I take a photo of the whiteboard after every lesson.","Features"],
["video","/ˈvɪdiəʊ/","video","noun","a recording of moving pictures","I watch a short video while I eat lunch.","Features"],
["account","/əˈkaʊnt/","tài khoản","noun","an arrangement that lets you use a service","I had to create an account before I could use it.","Features"],
["password","/ˈpɑːswɜːd/","mật khẩu","noun","a secret word that lets you in","I changed my password after the security warning.","Features"],
["notification","/ˌnəʊtɪfɪˈkeɪʃən/","thông báo","noun","a message a device shows to get your attention","I turn every notification off while I study.","Features"],

["useful","/ˈjuːsfəl/","hữu ích","adjective","helpful for a particular purpose","The offline map is the most useful thing on my phone.","Describe"],
["useful feature","/ˈjuːsfəl ˈfiːtʃə(r)/","tính năng hữu ích","noun","a part of a product that really helps you","The most useful feature for me is voice search.","Describe"],
["convenient","/kənˈviːniənt/","tiện lợi","adjective","easy to use and saving you trouble","Paying by phone is far more convenient than carrying cash.","Describe"],
["popular","/ˈpɒpjələ(r)/","phổ biến, được ưa chuộng","adjective","liked by a lot of people","Short videos are extremely popular with younger people.","Describe"],
["common","/ˈkɒmən/","thường gặp","adjective","happening often or found everywhere","It is common to see people staring at their phones.","Describe"],
["modern","/ˈmɒdən/","hiện đại","adjective","belonging to the present time","Modern phones are really small computers.","Describe"],
["expensive","/ɪkˈspensɪv/","đắt","adjective","costing a lot of money","Flagship phones are far too expensive for students.","Describe"],
["affordable","/əˈfɔːdəbl/","có giá phải chăng","adjective","cheap enough that most people can pay for it","I chose an affordable model with a good camera.","Describe"],
["fast","/fɑːst/","nhanh","adjective","moving or working at high speed","A fast connection makes online lessons much easier.","Describe"],
["slow","/sləʊ/","chậm","adjective","taking a long time","My old phone became so slow that I replaced it.","Describe"],
["easy to use","/ˌiːzi tə ˈjuːz/","dễ sử dụng","adjective","simple enough that anyone can work it out","The interface is easy to use even for my parents.","Describe"],
["difficult to use","/ˈdɪfɪkəlt tə ˈjuːz/","khó sử dụng","adjective","hard to work out how to operate","The editing app is difficult to use at first.","Describe"],
["user-friendly","/ˌjuːzə ˈfrendli/","thân thiện với người dùng","adjective","designed so people can use it without help","The design is user-friendly and refreshingly clean.","Describe"],
["reliable","/rɪˈlaɪəbl/","đáng tin cậy","adjective","working well and not failing","I need a reliable phone for work.","Describe"],
["portable","/ˈpɔːtəbl/","có thể mang theo","adjective","light and easy to carry around","A tablet is portable enough to carry every day.","Describe"],
["powerful","/ˈpaʊəfəl/","mạnh, hiệu năng cao","adjective","able to do difficult work quickly","This laptop is powerful enough for video editing.","Describe"],
["addictive","/əˈdɪktɪv/","gây nghiện","adjective","hard to stop doing once you start","Short video apps are dangerously addictive.","Describe"],
["distracting","/dɪˈstræktɪŋ/","gây xao nhãng","adjective","taking your attention away from what matters","Notifications are distracting when I am trying to study.","Describe"],
["dependent on","/dɪˈpendənt ɒn/","phụ thuộc vào (dạng tính từ)","adjective","needing something in order to manage","We have become completely dependent on our phones.","Describe"],
["different from","/ˈdɪfrənt frəm/","khác với","adjective","not the same as something else","This model is quite different from the old one.","Describe"],
["similar to","/ˈsɪmələ tə/","tương tự với","adjective","almost the same as something else","The two phones are very similar to each other.","Describe"],

["spend time on","/spend taɪm ɒn/","dành thời gian cho","phrase","to use hours doing a particular thing","I spend time on my phone the moment I wake up.","Actions"],
["browse the Internet","/braʊz ði ˈɪntənet/","lướt Internet","phrase","to look at web pages without a fixed purpose","I browse the Internet whenever I am bored.","Actions"],
["surf the Internet","/sɜːf ði ˈɪntənet/","lướt web (cách nói cũ hơn)","phrase","an older way of saying browse the internet","My parents still say they surf the Internet.","Actions"],
["check messages","/tʃek ˈmesɪdʒɪz/","kiểm tra tin nhắn","phrase","to look at what people have sent you","I check messages the moment I wake up.","Actions"],
["send messages","/send ˈmesɪdʒɪz/","gửi tin nhắn","phrase","to write to somebody electronically","We send messages instead of calling each other.","Actions"],
["make a phone call","/meɪk ə ˈfəʊn kɔːl/","gọi điện thoại","phrase","to telephone somebody","I had to make a phone call to confirm the booking.","Actions"],
["receive a call","/rɪˈsiːv ə kɔːl/","nhận cuộc gọi","phrase","to get a call from somebody","I receive a call from my mother every evening.","Actions"],
["answer a call","/ˈɑːnsə(r) ə kɔːl/","nghe máy, bắt máy","phrase","to pick up the phone when it rings","I never answer a call from an unknown number.","Actions"],
["talk on the phone","/tɔːk ɒn ðə fəʊn/","nói chuyện qua điện thoại","phrase","to have a conversation by telephone","I do not enjoy talking on the phone for very long.","Actions"],
["keep in touch","/kiːp ɪn tʌtʃ/","giữ liên lạc","phrase","to go on communicating with somebody","We keep in touch through a group chat.","Actions"],
["stay connected","/steɪ kəˈnektɪd/","duy trì kết nối","phrase","to remain in contact with people","Video calls help families stay connected across countries.","Actions"],
["stay in contact with","/steɪ ɪn ˈkɒntækt wɪð/","giữ liên lạc với","phrase","to keep communicating with a particular person","I stay in contact with friends abroad through video calls.","Actions"],
["communicate with","/kəˈmjuːnɪkeɪt wɪð/","giao tiếp với","phrase","to exchange information with somebody","I communicate with my team mostly by message.","Actions"],
["take photos","/teɪk ˈfəʊtəʊz/","chụp ảnh","phrase","to use a camera to record pictures","I take photos of everything when I travel.","Actions"],
["watch videos","/wɒtʃ ˈvɪdiəʊz/","xem video","phrase","to look at moving pictures for entertainment","I watch videos to relax after class.","Actions"],
["play games","/pleɪ ɡeɪmz/","chơi game","phrase","to spend time playing on a device","I play games on my phone during long trips.","Actions"],
["use social media","/juːz ˌsəʊʃəl ˈmiːdiə/","sử dụng mạng xã hội","phrase","to spend time on sharing platforms","I use social media mostly to follow the news.","Actions"],
["post on social media","/pəʊst ɒn ˌsəʊʃəl ˈmiːdiə/","đăng bài trên mạng xã hội","phrase","to publish something for others to see","I rarely post on social media myself.","Actions"],
["download an app","/ˌdaʊnˈləʊd ən æp/","tải ứng dụng","phrase","to copy a program onto your device","It only takes a second to download an app.","Actions"],
["install an app","/ɪnˈstɔːl ən æp/","cài đặt ứng dụng","phrase","to set a program up so it will run","I had to install an app just to open the file.","Actions"],
["charge the phone","/tʃɑːdʒ ðə fəʊn/","sạc điện thoại","phrase","to refill the battery with power","I charge the phone every night before bed.","Actions"],
["save time","/seɪv taɪm/","tiết kiệm thời gian","phrase","to make something take fewer hours","Online banking saves time every single month.","Actions"],
["make life easier","/meɪk laɪf ˈiːziə(r)/","làm cuộc sống dễ dàng hơn","phrase","to remove effort from everyday tasks","Small apps like this really make life easier.","Actions"],
["make communication easier","/meɪk kəˌmjuːnɪˈkeɪʃən ˈiːziə(r)/","làm giao tiếp dễ dàng hơn","phrase","to remove barriers between people","The internet has made communication easier than ever.","Actions"],
["develop communication skills","/dɪˈveləp kəˌmjuːnɪˈkeɪʃən skɪlz/","phát triển kỹ năng giao tiếp","phrase","to get better at expressing yourself","Group work helps students develop communication skills.","Actions"],
["maintain relationships","/meɪnˈteɪn rɪˈleɪʃənʃɪps/","duy trì các mối quan hệ","phrase","to keep friendships and family ties alive","Technology helps us maintain relationships over long distances.","Actions"],
["depend on","/dɪˈpend ɒn/","phụ thuộc vào","phrasal verb","to need somebody or something to manage","It depends on how much you actually use it.","Actions"],
["depend heavily on","/dɪˈpend ˈhevɪli ɒn/","phụ thuộc nhiều vào","phrase","to rely on something a great deal","Young people depend heavily on their phones.","Actions"],
["turn on","/tɜːn ɒn/","bật","phrasal verb","to make a device start working","I turn on aeroplane mode when I need to focus.","Actions"],
["turn off","/tɜːn ɒf/","tắt","phrasal verb","to make a device stop working","I turn off my phone completely during exams.","Actions"],
["turn down","/tɜːn daʊn/","giảm (âm lượng)","phrasal verb","to reduce the volume or level","Could you turn down the volume a little?","Actions"],
["turn up","/tɜːn ʌp/","tăng (âm lượng)","phrasal verb","to increase the volume or level","He turned up the volume so everyone could hear.","Actions"],
["compare","/kəmˈpeə(r)/","so sánh","verb","to look at how two things differ","I compare prices carefully before I buy anything.","Choices"],
["recommend","/ˌrekəˈmend/","giới thiệu, đề xuất","verb","to say that something is good and worth having","I would recommend this model to any student.","Choices"],
["recommendation","/ˌrekəmenˈdeɪʃən/","lời giới thiệu, đề xuất","noun","advice about what to choose","Her recommendation convinced me to buy it.","Choices"],
["choose a phone","/tʃuːz ə fəʊn/","chọn điện thoại","phrase","to decide which handset to get","It is hard to choose a phone with so many options.","Choices"],
["buy a new phone","/baɪ ə njuː fəʊn/","mua điện thoại mới","phrase","to purchase a replacement handset","I only buy a new phone when the old one breaks.","Choices"],
["upgrade","/ʌpˈɡreɪd/","nâng cấp","verb","to replace something with a better version","I upgrade my laptop every four or five years.","Choices"],

["run out of battery","/rʌn aʊt əv ˈbætəri/","hết pin","phrase","to use all the power the battery had","I ran out of battery in the middle of the trip.","Problems"],
["have no signal","/hæv nəʊ ˈsɪɡnəl/","không có sóng","phrase","to be somewhere the network cannot reach","We had no signal for the whole journey.","Problems"],
["lose connection","/luːz kəˈnekʃən/","mất kết nối","phrase","to be cut off from the network","I lost connection halfway through the meeting.","Problems"],
["crash","/kræʃ/","bị treo, bị sập","verb","to stop working suddenly and completely","The app crashed every time I opened it.","Problems"],
["stop working","/stɒp ˈwɜːkɪŋ/","ngừng hoạt động","phrase","to break down and no longer function","My charger stopped working after only a month.","Problems"],
["fix a problem","/fɪks ə ˈprɒbləm/","khắc phục sự cố","phrase","to repair what has gone wrong","The technician fixed a problem I had struggled with for days.","Problems"],
["solve a problem","/sɒlv ə ˈprɒbləm/","giải quyết vấn đề (trang trọng hơn)","phrase","to find an answer to a difficulty","Restarting it solved a problem I had ignored for weeks.","Problems"],
["solve","/sɒlv/","giải quyết","verb","to find a way out of a difficulty","It took an hour to solve the issue.","Problems"],
["deal with","/diːl wɪð/","xử lý, đối phó với","phrasal verb","to take action about a problem","I never know how to deal with a cracked screen.","Problems"],
["restart the phone","/ˌriːˈstɑːt ðə fəʊn/","khởi động lại điện thoại","phrase","to switch a handset off and on again","Restarting the phone usually clears it up.","Problems"],
["repair","/rɪˈpeə(r)/","sửa chữa","verb","to mend something that is broken","It was cheaper to repair the screen than buy a new handset.","Problems"],
["replace","/rɪˈpleɪs/","thay thế","verb","to put a new one in place of the old","I had to replace the battery after two years.","Problems"],

["change over time","/tʃeɪndʒ ˈəʊvə taɪm/","thay đổi theo thời gian","phrase","to become different as the years pass","The way we communicate has changed over time.","Time"],
["in the past","/ɪn ðə pɑːst/","trong quá khứ","phrase","at an earlier period","In the past we had to share one landline.","Time"],
["nowadays","/ˈnaʊədeɪz/","ngày nay","adverb","at the present time, in contrast with the past","Nowadays almost everyone owns a smartphone.","Time"],
["these days","/ðiːz deɪz/","dạo này","phrase","recently, in the current period","These days I hardly ever switch on my computer.","Time"],
["five years ago","/faɪv jɪəz əˈɡəʊ/","5 năm trước","phrase","at a point five years in the past","Five years ago I was still using a very basic phone.","Time"],
["at that time","/ət ðæt taɪm/","vào thời điểm đó","phrase","during that particular period","At that time nobody I knew had internet at home.","Time"],
["recently","/ˈriːsəntli/","gần đây","adverb","not long ago","I recently switched to a much cheaper plan.","Time"],
["face-to-face","/ˌfeɪs tə ˈfeɪs/","trực tiếp, mặt đối mặt","adjective","with both people in the same place","I still prefer a face-to-face conversation.","Time"],
["in person","/ɪn ˈpɜːsən/","trực tiếp, gặp tận nơi","phrase","by going somewhere yourself rather than online","Some things are better explained in person.","Time"],
];

/* Rải hạn ôn ra thay vì dồn tất cả vào hôm nay. Nạp 137 từ cùng lúc thì ba
   ngày nữa bạn có 137 từ đến hạn trong một buổi, và sẽ bỏ cuộc. */
const PER_DAY = 9;

const pad = (n) => (n < 10 ? "0" + n : "" + n);
const dayKey = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const words = W.map(([word, ipa, vi, pos, en, ex, group], i) => ({
  id: "tech" + pad(i + 1),
  word, ipa, pos, en, vi, ex,
  exVi: EX_VI[word] || "",
  note: "",
  tags: ["Tech", group],
  level: 1,
  ease: 2.5,
  interval: 0,
  due: dayKey(Math.floor(i / PER_DAY)),
  reps: 0,
  lapses: 0,
  fav: false,
  hard: false,
  addedAt: dayKey(0),
  lastReview: null,
}));

/* --- kiểm tra chất lượng trước khi xuất ---------------------------------- */
const problems = [];

const seen = new Map();
for (const w of words) {
  const k = w.word.toLowerCase();
  if (seen.has(k)) problems.push(`từ trùng: ${w.word}`);
  seen.set(k, true);
}

/* Nghĩa tiếng Việt trùng nhau làm câu trắc nghiệm có hai đáp án đều đúng. */
const viSeen = new Map();
for (const w of words) {
  const k = w.vi.toLowerCase();
  if (viSeen.has(k)) problems.push(`nghĩa trùng: "${w.vi}" — ${viSeen.get(k)} / ${w.word}`);
  viSeen.set(k, w.word);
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
for (const w of words) if (!w.exVi) problems.push(`thiếu bản dịch câu ví dụ: "${w.word}"`);

let cloze = 0;
for (const w of words) {
  if (formsRegex(w.word).test(w.ex)) cloze++;
  else problems.push(`câu ví dụ không khớp từ: "${w.word}" → "${w.ex}"`);
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
await writeFile(
  join(ROOT, "technology-vocab.json"),
  JSON.stringify({ version: 1, exported: new Date().toISOString(), words }, null, 2),
  "utf8"
);

const groups = {};
for (const w of words) groups[w.tags[1]] = (groups[w.tags[1]] || 0) + 1;

console.log(`technology-vocab.json — ${words.length} từ`);
console.log(`hạn ôn rải ${PER_DAY} từ/ngày trong ${Math.ceil(words.length / PER_DAY)} ngày`);
console.log(`câu ví dụ dùng được cho dạng điền từ: ${cloze}/${words.length}`);
console.log("nhóm: " + Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(" · "));
if (problems.length) {
  console.log("\n⚠ CẦN SỬA:");
  for (const p of problems) console.log("  " + p);
} else {
  console.log("\nkhông có từ trùng, nghĩa trùng, hay câu ví dụ lệch.");
}

/* ---------------------------------------------------------------------------
   Sinh luôn src/modules/vocabulary/sample-deck.js để bộ từ này trở thành bộ
   KHỞI ĐỘNG của app. Nhờ vậy chỉ cần bấm một nút trong hộp Backup là có đủ
   133 từ, không phải qua bước chọn file JSON nữa.
   --------------------------------------------------------------------------- */
const tuples = W.map((r) => "      " + JSON.stringify(r)).join(",\n");

const deckJs = `  /* =========================================================================
     3. BỘ TỪ KHỞI ĐỘNG — ${W.length} từ chủ đề Technology cho IELTS Speaking.

     FILE NÀY SINH TỰ ĐỘNG — đừng sửa tay. Sửa danh sách trong
     scripts/make-tech-deck.mjs rồi chạy lại:
         node scripts/make-tech-deck.mjs && npm run build
     ========================================================================= */
  var STARTER_PER_DAY = ${PER_DAY};   // rải hạn ôn, tránh dồn hết vào một ngày

  function seed() {
    // [từ, IPA, nghĩa Việt, loại từ, nghĩa Anh, câu ví dụ, nhóm, dịch câu ví dụ]
    var S = [
${tuples}
    ];

    // Hạn ôn rải đều: ${PER_DAY} từ mỗi ngày trong ${Math.ceil(W.length / PER_DAY)} ngày. Nạp hết cùng lúc thì
    // vài ngày sau sẽ có ${W.length} từ đến hạn trong một buổi, và người học bỏ cuộc.
    state.words = S.map(function (r, i) {
      return normalise({
        word: r[0], ipa: r[1], vi: r[2], pos: r[3], en: r[4], ex: r[5],
        exVi: r[7],
        tags: ["Tech", r[6]],
        level: 1,
        ease: 2.5,
        interval: 0,
        due: dayOffsetKey(Math.floor(i / STARTER_PER_DAY)),
        reps: 0,
        addedAt: todayKey(),
        lastReview: null
      });
    });

    // Kho thật của người học thì không dựng lịch sử giả — streak bắt đầu từ 0.
    state.log = {};
    state.best = 0;
    save();
  }
`;

await writeFile(join(ROOT, "src/modules/vocabulary/sample-deck.js"), deckJs, "utf8");
console.log(`\nđã ghi src/modules/vocabulary/sample-deck.js — ${W.length} từ làm bộ khởi động`);
