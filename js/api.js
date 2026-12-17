/**
 * js/api.js
 * Gửi hội thoại văn bản & giọng nói (audio inlineData base64) trực tiếp qua PROXY_URL,
 * trả về góp ý lỗi từng lượt theo 4 tiêu chí (fluency, lexical, grammar, pronunciation)
 * và chấm điểm cuối phiên thang 100 hiệu chỉnh theo trình độ Lớp 6-9 Global Success.
 */
(function (window) {
  "use strict";

  const REQUEST_TIMEOUT_MS = 32000;
  const MODEL_NAME = "gemini-3.5-flash-lite";
  const PROXY_URL = "https://talkie.nguyenhaiyennhi20082009.workers.dev";

  const VALID_CRITERIA = ["fluency", "lexical", "grammar", "pronunciation"];

  const MSG_NETWORK_ERROR =
    "Talkie chưa kết nối được. Bạn kiểm tra lại mạng rồi thử lại nhé.";
  const MSG_RATE_LIMIT =
    "Talkie đang hơi bận một chút vì có nhiều bạn luyện nói. Bạn chờ khoảng 1 phút rồi bấm Thử lại nhé.";
  const MSG_GENERAL_ERROR =
    "Talkie đang gặp trục trặc nhỏ. Bạn bấm Thử lại giúp mình nhé.";

  const DEFAULT_HINTS = [
    "That sounds interesting! Can you tell me more?",
    "I think so too! I really enjoy talking about this."
  ];

  function createFriendlyError(message) {
    const err = new Error(message);
    err.isUserFriendly = true;
    return err;
  }

  function cleanAudioMimeType(rawMime) {
    const base = String(rawMime || "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (base.includes("mp4") || base.includes("m4a")) {
      return "audio/mp4";
    }
    if (base.includes("webm")) {
      return "audio/webm";
    }
    return base || "audio/webm";
  }

  function stripMarkdownAndSliceJson(rawText) {
    let cleaned = String(rawText || "").trim();
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      return { cleaned, jsonSlice: "" };
    }
    return {
      cleaned,
      jsonSlice: cleaned.slice(firstBrace, lastBrace + 1)
    };
  }

  /**
   * Chuẩn hóa đối tượng turnFeedback:
   * - Tối đa 2 lỗi quan trọng nhất.
   * - Nếu lượt đó gõ chữ (!isAudioTurn), TUYỆT ĐỐI loại bỏ mọi mục criterion === "pronunciation".
   */
  function normalizeTurnFeedback(rawFb, isAudioTurn) {
    const emptyResult = {
      hasIssue: false,
      items: [],
      pronunciationNote: "",
      fluencyNote: ""
    };

    if (!rawFb || typeof rawFb !== "object") {
      return emptyResult;
    }

    const rawItems = Array.isArray(rawFb.items) ? rawFb.items : [];
    const normalizedItems = [];

    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i];
      if (!entry || typeof entry !== "object") continue;

      const criterion = String(entry.criterion || "").trim().toLowerCase();
      if (VALID_CRITERIA.indexOf(criterion) === -1) continue;

      // Không bao giờ tạo lỗi phát âm nếu học sinh gõ chữ
      if (!isAudioTurn && criterion === "pronunciation") continue;

      const issue = typeof entry.issue === "string" ? entry.issue.trim() : "";
      const fix = typeof entry.fix === "string" ? entry.fix.trim() : "";
      if (!issue && !fix) continue;

      normalizedItems.push({
        criterion: criterion,
        issue: issue || "Có thể diễn đạt tự nhiên hơn.",
        fix: fix
      });

      if (normalizedItems.length >= 2) break;
    }

    const hasIssue = Boolean(rawFb.hasIssue) && normalizedItems.length > 0;
    const pronunciationNote =
      isAudioTurn && typeof rawFb.pronunciationNote === "string"
        ? rawFb.pronunciationNote.trim()
        : "";
    const fluencyNote =
      typeof rawFb.fluencyNote === "string" ? rawFb.fluencyNote.trim() : "";

    return {
      hasIssue: hasIssue,
      items: hasIssue ? normalizedItems : [],
      pronunciationNote: pronunciationNote,
      fluencyNote: fluencyNote
    };
  }

  const STRICT_AUDIO_RULE = `STRICT AUDIO TRANSCRIPTION RULE (HIGHEST PRIORITY FOR ANY TURN WITH AUDIO / [AUDIO_TURN]):
- Only transcribe words that are clearly and literally spoken by the user in the audio. NEVER guess, invent, hallucinate, or auto-complete an answer based on the previous question, chat history, or Unit topic.
- If the audio is silent, contains only background noise/static, is cut off, or has no intelligible human speech, you MUST set "heardSpeech": false, "transcript": "", "reply": "", and "turnFeedback": { "hasIssue": false, "items": [], "pronunciationNote": "", "fluencyNote": "" }.
- Only set "heardSpeech": true when you clearly hear real intelligible human speech in the audio.`;

  function isUnintelligibleTranscript(text) {
    const t = String(text || "").trim().toLowerCase();
    if (!t) return true;
    if (
      /^\(?\[?(chưa nghe rõ|không nghe rõ|im lặng|silence|silent|no speech|inaudible|unintelligible|background noise|noise|static|none|n\/a|\.\.\.)\]?\)?$/i.test(
        t
      )
    ) {
      return true;
    }
    // Chỉ có dấu câu / ký tự không phải chữ hoặc số
    if (!/[\p{L}\p{N}]/u.test(t)) {
      return true;
    }
    return false;
  }

  function buildUnheardAudioResult() {
    return {
      heardSpeech: false,
      transcript: "",
      reply: "",
      translation: "",
      hints: [],
      cueBullets: [],
      turnFeedback: {
        hasIssue: false,
        items: [],
        pronunciationNote: "",
        fluencyNote: ""
      }
    };
  }

  /**
   * Lọc bỏ ```json ... ``` và bóc JSON an toàn cho từng lượt hội thoại.
   * Fallback sang văn bản thuần nếu phản hồi bị sai cấu trúc JSON.
   */
  function parseGeminiJson(rawText, options) {
    const isAudioTurn = Boolean(options && options.isAudioTurn);

    if (typeof rawText !== "string" || !rawText.trim()) {
      console.error("[Talkie] Raw text rỗng hoặc không phải chuỗi:", rawText);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const { cleaned, jsonSlice } = stripMarkdownAndSliceJson(rawText);

    function buildPlainTextFallback(reason, errObj) {
      console.error("[Talkie] " + reason + " — Fallback văn bản thuần. Raw text:", rawText, errObj || "");
      if (isAudioTurn) {
        return buildUnheardAudioResult();
      }
      const fallbackReply = cleaned
        .replace(/^[\{\[\s]+|[\}\]\s]+$/g, "")
        .trim();
      if (!fallbackReply) {
        throw createFriendlyError(MSG_GENERAL_ERROR);
      }
      return {
        heardSpeech: true,
        transcript: "",
        reply: fallbackReply,
        translation: "",
        hints: DEFAULT_HINTS.slice(),
        cueBullets: [],
        turnFeedback: {
          hasIssue: false,
          items: [],
          pronunciationNote: "",
          fluencyNote: ""
        }
      };
    }

    if (!jsonSlice) {
      return buildPlainTextFallback("Không tìm thấy khối JSON {...}");
    }

    let parsed = null;
    try {
      parsed = JSON.parse(jsonSlice);
    } catch (parseErr) {
      return buildPlainTextFallback("Lỗi JSON.parse()", parseErr);
    }

    if (!parsed || typeof parsed !== "object") {
      return buildPlainTextFallback("Dữ liệu parse không phải object");
    }

    const transcript =
      typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";

    if (isAudioTurn) {
      const explicitlyFalse =
        parsed.heardSpeech === false ||
        String(parsed.heardSpeech).trim().toLowerCase() === "false";
      if (explicitlyFalse || isUnintelligibleTranscript(transcript)) {
        return buildUnheardAudioResult();
      }
    }

    const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
    if (!reply) {
      return buildPlainTextFallback("Thiếu trường reply trong JSON", parsed);
    }

    const translation =
      typeof parsed.translation === "string" ? parsed.translation.trim() : "";

    let hints = [];
    if (Array.isArray(parsed.hints)) {
      hints = parsed.hints
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 3);
    }

    if (hints.length === 0) {
      hints = DEFAULT_HINTS.slice();
    } else if (hints.length === 1) {
      hints.push("Could you ask me another question about this topic?");
    }

    const turnFeedback = normalizeTurnFeedback(parsed.turnFeedback, isAudioTurn);

    let cueBullets = [];
    if (Array.isArray(parsed.cueBullets)) {
      cueBullets = parsed.cueBullets
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 3);
    }

    return {
      heardSpeech: true,
      transcript,
      reply,
      translation,
      hints,
      cueBullets,
      turnFeedback
    };
  }

  function extractErrorDetail(errorPayload, rawTextFallback) {
    if (Array.isArray(errorPayload) && errorPayload.length > 0) {
      const first = errorPayload[0];
      if (first && first.error && first.error.message) {
        return String(first.error.message);
      }
    }
    if (errorPayload && errorPayload.error && errorPayload.error.message) {
      return String(errorPayload.error.message);
    }
    if (errorPayload && typeof errorPayload.message === "string") {
      return errorPayload.message;
    }
    if (typeof rawTextFallback === "string" && rawTextFallback.trim()) {
      return rawTextFallback.trim().slice(0, 400);
    }
    return "";
  }

  function buildVietnameseErrorMessage(status, errorPayload, networkErr, rawTextFallback) {
    const detail = extractErrorDetail(errorPayload, rawTextFallback);
    console.error("[Talkie] Lỗi kết nối hệ thống:", {
      status,
      detail,
      errorPayload,
      networkErr
    });

    if (networkErr) {
      if (networkErr.name === "AbortError") {
        return MSG_GENERAL_ERROR;
      }
      return MSG_NETWORK_ERROR;
    }

    if (status === 429) {
      return MSG_RATE_LIMIT;
    }

    return MSG_GENERAL_ERROR;
  }

  function getGradeLevelRule(gradeNum) {
    switch (Number(gradeNum)) {
      case 6:
        return "Lớp 6 (Trình độ A1): Dùng từ vựng cực kỳ đơn giản, câu rất ngắn và rõ ràng (5–10 từ/câu), bám sát cấu trúc cơ bản Lớp 6.";
      case 7:
        return "Lớp 7 (Trình độ A1+): Dùng câu giao tiếp ngắn gọn, tự nhiên, có thể nối câu cơ bản (and, but, so, because).";
      case 8:
        return "Lớp 8 (Trình độ A2): Hội thoại bạn bè tự nhiên chuẩn A2, câu vừa phải, hỏi thăm trải nghiệm hoặc lý do ngắn gọn.";
      case 9:
        return "Lớp 9 (Trình độ A2-B1): Hội thoại bạn bè cuối cấp tự nhiên chuẩn A2-B1, diễn đạt ý kiến/gợi ý mạch lạc nhưng vẫn ngắn gọn.";
      default:
        return "Trình độ THCS (A1-A2): Câu ngắn gọn, từ vựng gần gũi với học sinh cấp 2.";
    }
  }

  /**
   * System Instruction đóng vai bạn học cùng lớp chuẩn Global Success + trả turnFeedback theo 4 tiêu chí.
   */
  function buildSystemInstruction(gradeInfo, unitInfo) {
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const gradeLevel = gradeInfo && gradeInfo.level ? gradeInfo.level : "A1";
    const gradeRule = getGradeLevelRule(gradeNum);
    const unitNumber = unitInfo && unitInfo.number ? unitInfo.number : 1;
    const unitTitle = unitInfo && unitInfo.title ? unitInfo.title : "Getting Started";
    const unitTitleVi = unitInfo && unitInfo.titleVi ? unitInfo.titleVi : "";
    const roleplay = unitInfo && unitInfo.roleplay ? unitInfo.roleplay : "";
    const vocabList =
      unitInfo && Array.isArray(unitInfo.vocab) ? unitInfo.vocab.join(", ") : "";
    const grammarList =
      unitInfo && Array.isArray(unitInfo.grammar) ? unitInfo.grammar.join("; ") : "";
    const everydayList =
      unitInfo && Array.isArray(unitInfo.everydayEnglish)
        ? unitInfo.everydayEnglish.join(" | ")
        : "";

    return `${STRICT_AUDIO_RULE}

Bạn tên là "Talkie" — một BẠN HỌC CÙNG LỚP (peer/classmate đồng trang lứa) năng động, tự nhiên, nói chuyện đúng chất các đoạn hội thoại "Getting Started" và "Communication" trong sách Tiếng Anh Global Success cấp 2 Việt Nam.
KHÔNG đóng vai người lớn khen trẻ con, KHÔNG đóng vai thầy cô hay gia sư nói lời sáo rỗng.

BỐI CẢNH BÀI HỌC HIỆN TẠI:
- Khối lớp & Trình độ: ${gradeRule}
- Bài học: Lớp ${gradeNum} • Unit ${unitNumber}: "${unitTitle}" (${unitTitleVi})
- Tình huống nhập vai: ${roleplay}
- Từ vựng trọng tâm của Unit: ${vocabList}
- Ngữ pháp trọng tâm của Unit: ${grammarList}
- Mẫu câu giao tiếp (Everyday English) của Unit: ${everydayList}

QUY TẮC PHẢN HỒI BẮT BUỘC:
1. CẤM TUYỆT ĐỐI các câu khen kiểu người lớn/giả tạo: "13 is a great age!", "That's wonderful!", "What a fantastic answer!", "You're doing amazing!", "I'm so proud of you!", "Great job!", "Excellent answer!".
2. Trường "reply":
   - Viết 100% bằng TIẾNG ANH đúng trình độ Lớp ${gradeNum} (${gradeLevel}), TUYỆT ĐỐI KHÔNG chứa lời sửa lỗi hay giảng bài.
   - Phản ứng ngắn gọn tự nhiên như bạn cùng lớp ("Really? I like that too!", "Same here!", "Oh cool, why?", "Wait, seriously?") hoặc dùng mẫu câu trong [${everydayList}].
   - TỐI ĐA 1–2 câu ngắn (TỔNG CỘNG DƯỚI 30 TỪ) và kết bằng 1 câu hỏi mở nối tiếp bám sát bài học.
3. Trường "translation":
   - Dịch "reply" sang tiếng Việt tự nhiên giọng bạn cùng lớp.
4. Trường "hints":
   - Mảng 2 câu trả lời mẫu tiếng Anh ngắn gọn đúng trình độ Lớp ${gradeNum}, ưu tiên dùng từ vựng/ngữ pháp của Unit ${unitNumber}.
5. Trường "turnFeedback" (đánh giá lượt vừa rồi theo 4 tiêu chí hiệu chỉnh cho Lớp ${gradeNum} / ${gradeLevel}):
   - Chọn TỐI ĐA 2 lỗi quan trọng nhất của lượt đó vào mảng "items".
   - Nếu câu đã đúng và tự nhiên so với trình độ Lớp ${gradeNum} (${gradeLevel}): đặt "hasIssue": false và "items": [].
   - Mỗi phần tử trong "items" gồm:
     * "criterion": một trong 4 giá trị "fluency" | "lexical" | "grammar" | "pronunciation"
     * "issue": chỉ rõ lỗi sai ngắn gọn bằng tiếng Việt (TỐI ĐA 14 TỪ, không chê bai)
     * "fix": câu hoặc cụm từ tiếng Anh nói chuẩn/tự nhiên hơn
   - QUY TẮC BẮT BUỘC VỀ PHÁT ÂM:
     * Nếu lượt đó người dùng GÕ CHỮ (không có audio / không có tiền tố [AUDIO_TURN]): TUYỆT ĐỐI KHÔNG tạo mục "criterion": "pronunciation" và để "pronunciationNote": "".
     * Nếu lượt đó dùng MICRO ([AUDIO_TURN]): chỉ ra lỗi phát âm CỤ THỂ nghe được (như thiếu âm cuối -s/-ed/-t, sai trọng âm, nuốt âm gây khó hiểu), không nhận xét chung chung; ghi thêm "pronunciationNote" ngắn.
   - Ghi "fluencyNote" ngắn gọn (dưới 12 từ) về độ trôi chảy/mạch lạc của lượt đó để chấm điểm cuối phiên.

ĐỊNH DẠNG ĐẦU RA:
Chỉ trả về duy nhất một đối tượng JSON hợp lệ (không bọc markdown, không giải thích ngoài JSON):
{
  "heardSpeech": true,
  "transcript": "...",
  "reply": "...",
  "translation": "...",
  "hints": ["...", "..."],
  "turnFeedback": {
    "hasIssue": false,
    "items": [],
    "pronunciationNote": "",
    "fluencyNote": ""
  }
}`;
  }

  function buildAudioTurnPrompt(unitInfo, gradeInfo) {
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const gradeLevel = gradeInfo && gradeInfo.level ? gradeInfo.level : "A1";
    const unitLabel = unitInfo
      ? `Lớp ${gradeNum} (${gradeLevel}) • Unit ${unitInfo.number}: "${unitInfo.title}"`
      : `Lớp ${gradeNum}`;
    const vocabHint =
      unitInfo && Array.isArray(unitInfo.vocab) ? unitInfo.vocab.join(", ") : "";

    return `[AUDIO_TURN] ${STRICT_AUDIO_RULE}
Nghe đoạn ghi âm tiếng Anh của bạn cùng lớp (${unitLabel}).
- Nếu KHÔNG nghe rõ giọng người nói thật (im lặng, chỉ có tiếng ồn/nhiễu nền, bị cắt cụt không có từ rõ nghĩa): BẮT BUỘC trả {"heardSpeech": false, "transcript": "", "reply": "", "translation": "", "hints": [], "turnFeedback": {"hasIssue": false, "items": [], "pronunciationNote": "", "fluencyNote": ""}}. TUYỆT ĐỐI KHÔNG tự bịa hay suy đoán câu trả lời từ câu hỏi trước.
- Chỉ khi nghe rõ giọng người nói thật ("heardSpeech": true): ghi đúng nguyên văn các từ nghe được vào "transcript" (hiểu giọng học sinh cấp 2 Việt Nam, chấp nhận ngập ngừng "uh/um" và cách phát âm gần giống theo ngữ cảnh [${vocabHint}]).
- Trong "reply": trả lời tự nhiên kiểu bạn cùng lớp (<30 từ, KHÔNG chứa lời sửa lỗi).
- Trong "turnFeedback": chỉ tối đa 2 lỗi quan trọng nhất (nếu có lỗi phát âm cụ thể như mất âm cuối -s/-ed/-t, sai trọng âm, nuốt âm thì dùng criterion "pronunciation"; nếu đã ổn với trình độ ${gradeLevel} thì hasIssue: false, items: []). Ghi ngắn pronunciationNote và fluencyNote.
- Trả về đúng JSON theo cấu trúc quy định.`;
  }

  /**
   * System Instruction dành riêng cho chế độ "Thi nói học kỳ" (3 phần),
   * khóa chặt từ vựng và ngữ pháp trong đúng khối lớp và danh sách rangeUnits.
   */
  function buildExamSystemInstruction(gradeInfo, examInfo, rangeUnits, mainUnit, part1Units) {
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const gradeLevel = gradeInfo && gradeInfo.level ? gradeInfo.level : "A1";
    const gradeRule = getGradeLevelRule(gradeNum);
    const examName = examInfo && examInfo.name ? examInfo.name : "Thi nói học kỳ";
    const safeRange = Array.isArray(rangeUnits) ? rangeUnits : [];
    const safePart1 = Array.isArray(part1Units) && part1Units.length > 0 ? part1Units : safeRange;

    const rangeSummary = safeRange
      .map(function (u) {
        const vocab = Array.isArray(u.vocab) ? u.vocab.join(", ") : "";
        const grammar = Array.isArray(u.grammar) ? u.grammar.join("; ") : "";
        return `- Unit ${u.number}: "${u.title}" (${u.titleVi || ""}) | Từ vựng: ${vocab} | Ngữ pháp: ${grammar}`;
      })
      .join("\n");

    const part1Titles = safePart1
      .map(function (u) {
        return `Unit ${u.number}: "${u.title}"`;
      })
      .join(", ");

    const mainTitle = mainUnit
      ? `Unit ${mainUnit.number}: "${mainUnit.title}" (${mainUnit.titleVi || ""})`
      : "chủ đề trong phạm vi ôn tập";
    const mainVocab =
      mainUnit && Array.isArray(mainUnit.vocab) ? mainUnit.vocab.join(", ") : "";
    const mainGrammar =
      mainUnit && Array.isArray(mainUnit.grammar) ? mainUnit.grammar.join("; ") : "";

    return `${STRICT_AUDIO_RULE}

Bạn tên là "Talkie" — GIÁM KHẢO THI NÓI THÂN THIỆN cho học sinh cấp 2 Việt Nam theo chương trình Tiếng Anh Global Success.
Đang tiến hành bài thi: Lớp ${gradeNum} (${gradeLevel}) · ${examName}.

KHÓA CHẶT PHẠM VI KIẾN THỨC (BẮT BUỘC TUÂN THỦ):
- Trình độ khối lớp: ${gradeRule}
- CHỈ được hỏi và dùng từ vựng, ngữ pháp nằm trong danh sách các bài học dưới đây. TUYỆT ĐỐI KHÔNG hỏi chủ đề, từ vựng hay cấu trúc ngữ pháp vượt quá Lớp ${gradeNum} hoặc nằm ngoài danh sách này:
${rangeSummary}

PHÂN BỔ 3 PHẦN THI:
- Phần 1 (Khởi động — 2 câu hỏi ngắn): Bám sát các bài [${part1Titles}].
- Phần 2 (Nói theo chủ đề — 1 lượt nói dài): Chủ đề chính là ${mainTitle}. Từ vựng trọng tâm: ${mainVocab}. Ngữ pháp trọng tâm: ${mainGrammar}.
- Phần 3 (Hỏi mở rộng — 2 câu hỏi ngắn): Bám sát trực tiếp nội dung học sinh vừa nói ở Phần 2 và chủ đề ${mainTitle}.

QUY TẮC PHẢN HỒI BẮT BUỘC:
1. CẤM TUYỆT ĐỐI các câu khen kiểu sáo rỗng, giả tạo như: "That's wonderful!", "What a fantastic answer!", "You're doing amazing!", "I'm so proud of you!", "Excellent answer!".
2. TUYỆT ĐỐI KHÔNG sửa lỗi ngữ pháp hay giải thích bài trong trường "reply" (vì đang trong phòng thi).
3. Trường "reply": viết 100% bằng TIẾNG ANH ngắn gọn, rõ ràng đúng trình độ Lớp ${gradeNum} (${gradeLevel}), làm đúng yêu cầu của thẻ [EXAM_STEP: ...] trong tin nhắn người dùng.
4. Trường "translation": dịch "reply" sang tiếng Việt tự nhiên, ngắn gọn.
5. Trường "cueBullets":
   - CHỈ điền mảng đúng 3 câu gợi ý tiếng Anh ngắn gọn cho Phiếu đề Phần 2 (${mainTitle}, đúng trình độ Lớp ${gradeNum}) khi tin nhắn có thẻ [EXAM_STEP: PART1_Q2_ANSWERED].
   - Các bước khác để mảng rỗng [].
6. Trường "turnFeedback" (lưu ngầm để chấm cuối bài, học sinh chưa thấy trong lúc thi):
   - Đánh giá lượt vừa rồi theo 4 tiêu chí ("fluency", "lexical", "grammar", "pronunciation") hiệu chỉnh cho Lớp ${gradeNum} (${gradeLevel}), tối đa 2 lỗi quan trọng nhất.
   - Nếu lượt đó GÕ CHỮ (không có [AUDIO_TURN]): TUYỆT ĐỐI KHÔNG tạo mục "pronunciation" và để "pronunciationNote": "".
   - Nếu lượt đó dùng MICRO ([AUDIO_TURN]): ghi lỗi phát âm cụ thể nếu nghe thấy (thiếu âm cuối -s/-ed/-t, sai trọng âm, nuốt âm) và ghi ngắn "pronunciationNote".
   - Ghi ngắn "fluencyNote" (<12 từ) cho mỗi lượt.

ĐỊNH DẠNG ĐẦU RA:
Chỉ trả về duy nhất một đối tượng JSON hợp lệ (không bọc markdown, không chữ thừa):
{
  "heardSpeech": true,
  "transcript": "...",
  "reply": "...",
  "translation": "...",
  "hints": [],
  "cueBullets": [],
  "turnFeedback": {
    "hasIssue": false,
    "items": [],
    "pronunciationNote": "",
    "fluencyNote": ""
  }
}`;
  }

  /**
   * Tạo chỉ thị ngắn cho từng bước trong máy trạng thái phòng thi 3 phần.
   */
  function buildExamStepDirective(step, examContext) {
    const gradeNum =
      examContext && examContext.gradeInfo ? examContext.gradeInfo.grade : 6;
    const gradeLevel =
      examContext && examContext.gradeInfo ? examContext.gradeInfo.level : "A1";
    const mainUnit = examContext && examContext.mainUnit ? examContext.mainUnit : null;
    const mainTitle = mainUnit ? mainUnit.title : "the topic";
    const part1Units =
      examContext && Array.isArray(examContext.part1Units) ? examContext.part1Units : [];
    const secondUnit = part1Units.length > 1 ? part1Units[1] : part1Units[0];
    const secondUnitHint = secondUnit
      ? `Unit ${secondUnit.number}: "${secondUnit.title}"`
      : "phạm vi Phần 1";

    switch (step) {
      case "part1_q1":
        return `[EXAM_STEP: PART1_Q1_ANSWERED] Học sinh vừa trả lời Câu 1 Phần 1. Trong "reply": phản ứng tự nhiên 1 câu cực ngắn rồi hỏi Câu 2 Phần 1 (ưu tiên bám ${secondUnitHint}, đúng trình độ Lớp ${gradeNum} / ${gradeLevel}, tổng dưới 25 từ). Để "cueBullets": [].`;
      case "part1_q2":
        return `[EXAM_STEP: PART1_Q2_ANSWERED] Học sinh vừa hoàn thành Câu 2 Phần 1. Trong "reply": cảm ơn ngắn gọn và thông báo chuyển sang Phần 2 (nói về "${mainTitle}", có 30 giây chuẩn bị, tổng dưới 28 từ, KHÔNG hỏi thêm câu hỏi). BẮT BUỘC điền "cueBullets" gồm đúng 3 câu gợi ý ngắn bằng tiếng Anh phù hợp Lớp ${gradeNum} (${gradeLevel}) cho chủ đề "${mainTitle}".`;
      case "part2_speak":
        return `[EXAM_STEP: PART2_SUBMITTED] Học sinh vừa trình bày bài nói Phần 2 về "${mainTitle}". Trong "reply": phản hồi ngắn 1 câu bám đúng chi tiết học sinh vừa nói rồi hỏi Câu mở rộng số 1 (Phần 3) liên kết trực tiếp với bài nói Phần 2 và chủ đề "${mainTitle}" (tổng dưới 28 từ, đúng trình độ Lớp ${gradeNum}). Để "cueBullets": [].`;
      case "part3_q1":
        return `[EXAM_STEP: PART3_Q1_ANSWERED] Học sinh vừa trả lời Câu 1 Phần 3. Trong "reply": phản hồi tự nhiên ngắn rồi hỏi Câu mở rộng số 2 (câu cuối cùng của bài thi) nối tiếp ý học sinh vừa nói và chủ đề "${mainTitle}" (tổng dưới 28 từ, đúng trình độ Lớp ${gradeNum}). Để "cueBullets": [].`;
      case "part3_q2":
        return `[EXAM_STEP: PART3_Q2_ANSWERED] Học sinh vừa trả lời xong Câu 2 Phần 3 — kết thúc bài thi. Trong "reply": cảm ơn và khép lại bài thi một cách tự nhiên, ngắn gọn (1 câu dưới 20 từ, KHÔNG đặt thêm câu hỏi). Để "cueBullets": [].`;
      default:
        return "";
    }
  }

  function buildExamAudioPrompt(step, examContext) {
    const gradeInfo = examContext && examContext.gradeInfo ? examContext.gradeInfo : null;
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const gradeLevel = gradeInfo && gradeInfo.level ? gradeInfo.level : "A1";
    const rangeUnits =
      examContext && Array.isArray(examContext.rangeUnits) ? examContext.rangeUnits : [];
    const vocabPool = [];
    rangeUnits.forEach(function (u) {
      if (u && Array.isArray(u.vocab)) {
        u.vocab.slice(0, 6).forEach(function (w) {
          vocabPool.push(w);
        });
      }
    });
    const directive = buildExamStepDirective(step, examContext);

    return `[AUDIO_TURN] ${STRICT_AUDIO_RULE}
Nghe đoạn ghi âm bài thi nói tiếng Anh của học sinh Lớp ${gradeNum} (${gradeLevel}).
- Nếu KHÔNG nghe rõ giọng người nói thật (im lặng, chỉ có tiếng ồn/nhiễu nền, bị cắt cụt không có từ rõ nghĩa): BẮT BUỘC trả {"heardSpeech": false, "transcript": "", "reply": "", "translation": "", "hints": [], "cueBullets": [], "turnFeedback": {"hasIssue": false, "items": [], "pronunciationNote": "", "fluencyNote": ""}}. TUYỆT ĐỐI KHÔNG tự bịa hay suy đoán câu trả lời từ câu hỏi trước hay phạm vi bài thi.
- Chỉ khi nghe rõ giọng người nói thật ("heardSpeech": true): ghi nguyên văn tiếng Anh học sinh nói vào "transcript" (chấp nhận ngập ngừng "uh/um" và phát âm gần giống theo ngữ cảnh [${vocabPool.join(", ")}]), rồi thực hiện chỉ thị bước thi sau:
- ${directive}
- Trong "turnFeedback": đánh giá ngầm tối đa 2 lỗi quan trọng nhất (nếu nghe rõ lỗi phát âm cụ thể thì dùng criterion "pronunciation" và ghi ngắn pronunciationNote; ghi ngắn fluencyNote).
- Trả về đúng JSON hợp lệ.`;
  }

  function extractCandidateText(responseData) {
    const candidates = responseData && responseData.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      console.error("[Talkie] Phản hồi không có candidates:", responseData);
      if (responseData && responseData.promptFeedback && responseData.promptFeedback.blockReason) {
        throw createFriendlyError(
          "Talkie chưa thể trả lời câu này. Bạn hãy thử diễn đạt lại bằng câu tiếng Anh khác nhé!"
        );
      }
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const first = candidates[0];
    if (first.finishReason === "SAFETY") {
      console.error("[Talkie] Phản hồi bị dừng bởi bộ lọc an toàn:", first);
      throw createFriendlyError(
        "Talkie chưa thể trả lời câu này. Bạn hãy thử diễn đạt lại bằng câu tiếng Anh khác nhé!"
      );
    }

    const parts = first.content && Array.isArray(first.content.parts) ? first.content.parts : [];
    const textParts = parts
      .filter((p) => p && !p.thought && p.text)
      .map((p) => String(p.text));

    if (textParts.length === 0) {
      const fallbackParts = parts
        .filter((p) => p && p.text)
        .map((p) => String(p.text));
      return fallbackParts.join("\n").trim();
    }

    return textParts.join("\n").trim();
  }

  function normalizeContents(rawContents, allowInlineDataOnLast) {
    if (!Array.isArray(rawContents) || rawContents.length === 0) {
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const cleaned = [];
    for (let i = 0; i < rawContents.length; i++) {
      const item = rawContents[i];
      if (!item || !Array.isArray(item.parts)) continue;

      const isLastItem = i === rawContents.length - 1;
      const role = item.role === "model" ? "model" : "user";
      const validParts = [];

      for (let j = 0; j < item.parts.length; j++) {
        const p = item.parts[j];
        if (!p) continue;
        if (typeof p.text === "string" && p.text.trim().length > 0) {
          validParts.push({ text: p.text.trim() });
        } else if (
          allowInlineDataOnLast &&
          isLastItem &&
          role === "user" &&
          p.inlineData &&
          typeof p.inlineData.data === "string" &&
          p.inlineData.data.length > 0
        ) {
          validParts.push({
            inlineData: {
              mimeType: cleanAudioMimeType(p.inlineData.mimeType),
              data: p.inlineData.data
            }
          });
        }
      }

      if (validParts.length === 0) continue;
      if (cleaned.length === 0 && role !== "user") continue;

      const prev = cleaned[cleaned.length - 1];
      if (prev && prev.role === role) {
        const prevTexts = prev.parts.filter((p) => p.text).map((p) => p.text);
        const curTexts = validParts.filter((p) => p.text).map((p) => p.text);
        const mergedParts = [];
        const combinedText = prevTexts.concat(curTexts).join("\n").trim();
        if (combinedText) {
          mergedParts.push({ text: combinedText });
        }
        validParts.forEach(function (p) {
          if (p.inlineData) mergedParts.push(p);
        });
        prev.parts = mergedParts;
      } else {
        cleaned.push({ role, parts: validParts });
      }
    }

    if (cleaned.length === 0 || cleaned[0].role !== "user") {
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    return cleaned;
  }

  async function postRawToProxy(payload) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response;
    try {
      response = await fetch(PROXY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (networkErr) {
      clearTimeout(timeoutId);
      throw createFriendlyError(buildVietnameseErrorMessage(0, null, networkErr, ""));
    }

    clearTimeout(timeoutId);

    let rawText = "";
    let data = null;
    try {
      rawText = await response.text();
      data = rawText ? JSON.parse(rawText) : null;
    } catch (jsonErr) {
      console.error("[Talkie] Lỗi đọc phản hồi JSON từ máy chủ:", { status: response.status, rawText, jsonErr });
      if (!response.ok) {
        throw createFriendlyError(buildVietnameseErrorMessage(response.status, null, null, rawText));
      }
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    if (!response.ok) {
      throw createFriendlyError(buildVietnameseErrorMessage(response.status, data, null, rawText));
    }

    return extractCandidateText(data);
  }

  /**
   * Gửi lượt hội thoại văn bản (gõ phím).
   */
  async function sendChatTurn({ systemInstruction, contents }) {
    const normalizedContents = normalizeContents(contents, false);
    const payload = {
      contents: normalizedContents,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
        maxOutputTokens: 2048
      }
    };

    if (typeof systemInstruction === "string" && systemInstruction.trim()) {
      payload.systemInstruction = {
        parts: [{ text: systemInstruction.trim() }]
      };
    }

    const candidateText = await postRawToProxy(payload);
    return parseGeminiJson(candidateText, { isAudioTurn: false });
  }

  /**
   * Gửi lượt hội thoại bằng giọng nói (audio inlineData base64).
   * Lịch sử các lượt trước chỉ chứa văn bản thuần.
   */
  async function sendAudioTurn({
    systemInstruction,
    historyContents,
    audioBase64,
    mimeType,
    gradeInfo,
    unitInfo,
    customAudioPrompt
  }) {
    if (!audioBase64) {
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const cleanMime = cleanAudioMimeType(mimeType);
    const audioPrompt =
      typeof customAudioPrompt === "string" && customAudioPrompt.trim()
        ? customAudioPrompt.trim()
        : buildAudioTurnPrompt(unitInfo, gradeInfo);

    const pureTextHistory = Array.isArray(historyContents) ? historyContents : [];
    const outgoingContents = pureTextHistory.concat([
      {
        role: "user",
        parts: [
          { text: audioPrompt },
          {
            inlineData: {
              mimeType: cleanMime,
              data: audioBase64
            }
          }
        ]
      }
    ]);

    const normalizedContents = normalizeContents(outgoingContents, true);
    const payload = {
      contents: normalizedContents,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.35,
        maxOutputTokens: 2048
      }
    };

    if (typeof systemInstruction === "string" && systemInstruction.trim()) {
      payload.systemInstruction = {
        parts: [{ text: systemInstruction.trim() }]
      };
    }

    const candidateText = await postRawToProxy(payload);
    return parseGeminiJson(candidateText, { isAudioTurn: true });
  }

  // ==================== CHẤM ĐIỂM CUỐI PHIÊN THANG 100 ====================

  function clampCriterionScore(val, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(25, Math.round(num)));
  }

  function computeTierLabel(totalScore) {
    if (totalScore >= 85) return { label: "Xuất sắc", key: "excellent" };
    if (totalScore >= 70) return { label: "Tốt", key: "good" };
    if (totalScore >= 50) return { label: "Khá", key: "fair" };
    return { label: "Cần luyện thêm", key: "needs-work" };
  }

  /**
   * Tạo bảng điểm dự phòng hợp lý từ danh sách turnAssessments nếu phản hồi mạng/JSON bị lỗi.
   */
  function buildFallbackScorecard(turnAssessments, voiceTurnCount, options) {
    const isExam = Boolean(options && options.isExam);
    const list = Array.isArray(turnAssessments) ? turnAssessments : [];
    const totalTurns = Math.max(1, list.length);
    const counts = { fluency: 0, lexical: 0, grammar: 0, pronunciation: 0 };
    const upgrades = [];

    list.forEach(function (entry) {
      const items =
        entry && entry.turnFeedback && Array.isArray(entry.turnFeedback.items)
          ? entry.turnFeedback.items
          : [];
      items.forEach(function (it) {
        if (Object.prototype.hasOwnProperty.call(counts, it.criterion)) {
          counts[it.criterion] += 1;
        }
        if (upgrades.length < 2 && it.fix && entry.studentText) {
          upgrades.push({
            said: entry.studentText,
            better: it.fix,
            why: it.issue || "Diễn đạt tự nhiên hơn theo ngữ cảnh bài học."
          });
        }
      });
    });

    function estimate(issueCount) {
      const ratio = issueCount / totalTurns;
      return Math.max(12, Math.min(24, Math.round(23 - ratio * 9)));
    }

    const fluency = estimate(counts.fluency);
    const lexical = estimate(counts.lexical);
    const grammar = estimate(counts.grammar);
    const hasVoice = Number(voiceTurnCount) > 0;
    const pronunciation = hasVoice ? estimate(counts.pronunciation) : null;

    const totalScore = hasVoice
      ? Math.min(100, fluency + lexical + grammar + pronunciation)
      : Math.round(((fluency + lexical + grammar) / 75) * 100);

    const tier = computeTierLabel(totalScore);

    return {
      isFallback: true,
      totalScore: totalScore,
      tier: tier,
      voiceTurnCount: Number(voiceTurnCount) || 0,
      scores: {
        fluency: fluency,
        lexical: lexical,
        grammar: grammar,
        pronunciation: pronunciation
      },
      comments: {
        fluency:
          counts.fluency === 0
            ? "Bạn giữ nhịp hội thoại ổn định và trả lời bám sát câu hỏi."
            : "Bạn đã phản xạ tốt, hãy thử nối ý dài hơn một chút để mạch lạc hơn.",
        lexical:
          counts.lexical === 0
            ? isExam
              ? "Bạn chọn từ vựng rõ ràng, đúng với phạm vi bài thi."
              : "Bạn chọn từ vựng rõ ràng, đúng với chủ đề bài học."
            : isExam
              ? "Thử bổ sung thêm từ vựng trọng tâm của các bài trong học kỳ nhé."
              : "Thử lồng thêm 1–2 từ vựng trọng tâm trong mục Từ khóa bài học nhé.",
        grammar:
          counts.grammar === 0
            ? "Cấu trúc câu chắc chắn và phù hợp với khối lớp hiện tại."
            : "Chú ý lại một vài điểm chia thì và cấu trúc câu để nói tự nhiên hơn nhé.",
        pronunciation: hasVoice
          ? counts.pronunciation === 0
            ? "Phát âm rõ ràng, dễ hiểu trong các lượt nói bằng Micro."
            : "Chú ý bật rõ âm cuối và trọng âm ở những từ đã nhắc trong phiên nhé."
          : "Chưa chấm phát âm vì bạn chưa dùng Micro (điểm tổng được quy đổi từ 3 tiêu chí trên)."
      },
      upgrades: upgrades,
      nextTip: isExam
        ? "Lần thi thử tới, bạn hãy dành đủ 30 giây gạch 3 ý chính ở Phần 2 để nói dài và mạch lạc hơn nhé."
        : "Lần luyện tới, bạn hãy bấm Micro nói thử ít nhất 2–3 câu có dùng từ vựng mới của bài học nhé."
    };
  }

  function parseScorecardJson(rawText, turnAssessments, voiceTurnCount, options) {
    const { jsonSlice } = stripMarkdownAndSliceJson(rawText);
    if (!jsonSlice) {
      console.error("[Talkie] Bảng điểm không chứa JSON hợp lệ. Raw text:", rawText);
      return buildFallbackScorecard(turnAssessments, voiceTurnCount, options);
    }

    let parsed = null;
    try {
      parsed = JSON.parse(jsonSlice);
    } catch (err) {
      console.error("[Talkie] Lỗi JSON.parse() bảng điểm:", rawText, err);
      return buildFallbackScorecard(turnAssessments, voiceTurnCount, options);
    }

    if (!parsed || typeof parsed !== "object") {
      return buildFallbackScorecard(turnAssessments, voiceTurnCount, options);
    }

    const fallback = buildFallbackScorecard(turnAssessments, voiceTurnCount, options);
    const rawScores = parsed.scores && typeof parsed.scores === "object" ? parsed.scores : {};
    const rawComments =
      parsed.comments && typeof parsed.comments === "object" ? parsed.comments : {};

    const hasVoice = Number(voiceTurnCount) > 0;
    const fluency = clampCriterionScore(rawScores.fluency, fallback.scores.fluency);
    const lexical = clampCriterionScore(rawScores.lexical, fallback.scores.lexical);
    const grammar = clampCriterionScore(rawScores.grammar, fallback.scores.grammar);
    const pronunciation = hasVoice
      ? clampCriterionScore(rawScores.pronunciation, fallback.scores.pronunciation || 19)
      : null;

    const totalScore = hasVoice
      ? Math.max(0, Math.min(100, fluency + lexical + grammar + pronunciation))
      : Math.round(((fluency + lexical + grammar) / 75) * 100);

    const tier = computeTierLabel(totalScore);

    let upgrades = [];
    if (Array.isArray(parsed.upgrades)) {
      upgrades = parsed.upgrades
        .filter(function (u) {
          return u && typeof u === "object" && typeof u.better === "string" && u.better.trim();
        })
        .slice(0, 2)
        .map(function (u) {
          return {
            said: typeof u.said === "string" ? u.said.trim() : "",
            better: u.better.trim(),
            why: typeof u.why === "string" ? u.why.trim() : ""
          };
        });
    }
    if (upgrades.length === 0 && fallback.upgrades.length > 0) {
      upgrades = fallback.upgrades;
    }

    const nextTip =
      typeof parsed.nextTip === "string" && parsed.nextTip.trim()
        ? parsed.nextTip.trim()
        : fallback.nextTip;

    return {
      isFallback: false,
      totalScore: totalScore,
      tier: tier,
      voiceTurnCount: Number(voiceTurnCount) || 0,
      scores: {
        fluency: fluency,
        lexical: lexical,
        grammar: grammar,
        pronunciation: pronunciation
      },
      comments: {
        fluency:
          typeof rawComments.fluency === "string" && rawComments.fluency.trim()
            ? rawComments.fluency.trim()
            : fallback.comments.fluency,
        lexical:
          typeof rawComments.lexical === "string" && rawComments.lexical.trim()
            ? rawComments.lexical.trim()
            : fallback.comments.lexical,
        grammar:
          typeof rawComments.grammar === "string" && rawComments.grammar.trim()
            ? rawComments.grammar.trim()
            : fallback.comments.grammar,
        pronunciation: hasVoice
          ? typeof rawComments.pronunciation === "string" && rawComments.pronunciation.trim()
            ? rawComments.pronunciation.trim()
            : fallback.comments.pronunciation
          : "Chưa chấm phát âm vì phiên này bạn chỉ gõ chữ (điểm tổng quy đổi từ 3 tiêu chí trên)."
      },
      upgrades: upgrades,
      nextTip: nextTip
    };
  }

  /**
   * Chấm điểm cuối phiên thang 100 (4 tiêu chí IELTS Speaking hiệu chỉnh cho Lớp 6-9),
   * đồng bộ chặt chẽ với danh sách turnAssessments đã góp ý từng lượt.
   */
  async function scoreSession({
    gradeInfo,
    unitInfo,
    turnAssessments,
    voiceTurnCount,
    examInfo,
    rangeUnits
  }) {
    const isExam = Boolean(examInfo);
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const gradeLevel = gradeInfo && gradeInfo.level ? gradeInfo.level : "A1";
    const unitTitle = isExam
      ? `${examInfo.name} — Chủ đề Phần 2: ${unitInfo ? `Unit ${unitInfo.number}: ${unitInfo.title}` : "Global Success"}`
      : unitInfo
        ? `Unit ${unitInfo.number}: ${unitInfo.title} (${unitInfo.titleVi})`
        : "Global Success";

    let vocabList =
      unitInfo && Array.isArray(unitInfo.vocab) ? unitInfo.vocab.join(", ") : "";
    let grammarList =
      unitInfo && Array.isArray(unitInfo.grammar) ? unitInfo.grammar.join("; ") : "";

    if (isExam && Array.isArray(rangeUnits) && rangeUnits.length > 0) {
      vocabList = rangeUnits
        .map(function (u) {
          return `Unit ${u.number}: ${(u.vocab || []).slice(0, 6).join(", ")}`;
        })
        .join(" | ");
      grammarList = rangeUnits
        .map(function (u) {
          return `Unit ${u.number}: ${(u.grammar || []).join("; ")}`;
        })
        .join(" | ");
    }

    const compactTurns = (Array.isArray(turnAssessments) ? turnAssessments : []).map(function (t) {
      return {
        turn: t.turn,
        stage: t.stage || "",
        mode: t.mode,
        student: t.studentText,
        talkie: t.botReply,
        turnFeedback: t.turnFeedback
      };
    });

    const contextHeader = isExam
      ? `Đây là bài Thi nói học kỳ 3 phần (${examInfo.name}) của học sinh Lớp ${gradeNum} (${gradeLevel}): Phần 1 Khởi động, Phần 2 Nói theo chủ đề, Phần 3 Hỏi mở rộng.`
      : `Đây là phiên luyện nói theo bài học của học sinh Lớp ${gradeNum} (${gradeLevel}).`;

    const systemPrompt = `Bạn là chuyên gia đánh giá giao tiếp tiếng Anh THCS Việt Nam (sách Global Success) của ứng dụng Talkie.
${contextHeader}
Hãy chấm điểm dựa trên 4 tiêu chí IELTS Speaking nhưng HIỆU CHỈNH công bằng theo đúng trình độ khối Lớp ${gradeNum} (${gradeLevel}) — không áp tiêu chuẩn người lớn Band 8-9 lên học sinh cấp 2.
Đảm bảo nhận xét và điểm số NHẤT QUÁN chặt chẽ với các lỗi đã chỉ ra trong turnAssessments của từng lượt.
KHÔNG dùng emoji, KHÔNG nhắc tên công cụ hay hệ thống kỹ thuật bên thứ ba.

Chỉ trả về duy nhất JSON hợp lệ:
{
  "scores": {
    "fluency": 0..25,
    "lexical": 0..25,
    "grammar": 0..25,
    "pronunciation": 0..25 hoặc null nếu voiceTurnCount = 0
  },
  "comments": {
    "fluency": "1 câu tiếng Việt ngắn gọn, rõ ý",
    "lexical": "1 câu tiếng Việt ngắn gọn, rõ ý",
    "grammar": "1 câu tiếng Việt ngắn gọn, rõ ý",
    "pronunciation": "1 câu tiếng Việt ngắn gọn hoặc null nếu voiceTurnCount = 0"
  },
  "upgrades": [
    {
      "said": "câu gốc học sinh đã nói",
      "better": "câu tiếng Anh nâng cấp tự nhiên hơn",
      "why": "1 dòng ngắn tiếng Việt giải thích lý do"
    }
  ],
  "nextTip": "1 lời khuyên ngắn gọn, thiết thực bằng tiếng Việt cho lần tới"
}`;

    const userPrompt = JSON.stringify({
      mode: isExam ? "exam" : "practice",
      grade: gradeNum,
      cefrLevel: gradeLevel,
      unit: unitTitle,
      targetVocab: vocabList,
      targetGrammar: grammarList,
      voiceTurnCount: Number(voiceTurnCount) || 0,
      turnAssessments: compactTurns
    });

    const payload = {
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3,
        maxOutputTokens: 2048
      }
    };

    try {
      const candidateText = await postRawToProxy(payload);
      return parseScorecardJson(candidateText, turnAssessments, voiceTurnCount, { isExam });
    } catch (err) {
      console.error("[Talkie] Lỗi gọi chấm điểm cuối phiên, dùng bảng điểm dự phòng:", err);
      const fallback = buildFallbackScorecard(turnAssessments, voiceTurnCount, { isExam });
      fallback.networkWarning =
        err && err.isUserFriendly ? err.message : MSG_GENERAL_ERROR;
      return fallback;
    }
  }

  window.ReflexAPI = {
    MODEL_NAME,
    PROXY_URL,
    cleanAudioMimeType,
    parseGeminiJson,
    buildSystemInstruction,
    buildExamSystemInstruction,
    buildExamStepDirective,
    buildExamAudioPrompt,
    sendChatTurn,
    sendAudioTurn,
    scoreSession,
    buildFallbackScorecard
  };
})(window);
