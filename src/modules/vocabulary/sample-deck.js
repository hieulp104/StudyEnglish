  /* =========================================================================
     3. BỘ TỪ KHỞI ĐỘNG — 21 cụm từ "Starting Your First Job", mức B1–C1.

     FILE NÀY SINH TỰ ĐỘNG — đừng sửa tay. Sửa danh sách trong
     scripts/make-deck.mjs rồi chạy lại:
         node scripts/make-deck.mjs && npm run build
     ========================================================================= */
  var STARTER_COUNT = 21;
  // Mỗi ngày mở một mức: B1 hôm nay, B2 ngày mai, C1 ngày kia.
  var STARTER_LEVEL_DAY = {"B1":0,"B2":1,"C1":2};

  function seed() {
    // [cụm từ, IPA, nghĩa Việt, loại từ, nghĩa Anh, câu ví dụ, mức, dịch câu ví dụ]
    var S = [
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
      ["manage stakeholder expectations","/ˈmænɪdʒ ˈsteɪkˌhoʊldər ˌekspekˈteɪʃənz/","thống nhất và điều chỉnh kỳ vọng của các bên liên quan","phrase","to agree on, and adjust, what the people affected by a project expect from it","Part of a project manager's job is to manage stakeholder expectations from day one.","C1","Một phần việc của quản lý dự án là thống nhất kỳ vọng với các bên liên quan ngay từ ngày đầu."]
    ];

    state.words = S.map(function (r) {
      return normalise({
        word: r[0], ipa: r[1], vi: r[2], pos: r[3], en: r[4], ex: r[5],
        exVi: r[7],
        tags: ["First Job", r[6]],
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
