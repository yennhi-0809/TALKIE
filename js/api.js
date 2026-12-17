/**
 * js/api.js
 * Gửi yêu cầu hội thoại văn bản & giọng nói (audio inlineData base64) trực tiếp qua PROXY_URL,
 * lọc bỏ phần thought, bóc JSON an toàn (fallback hiển thị văn bản thuần nếu sai cấu trúc)
 * và hiển thị thông báo lỗi tiếng Việt thân thiện mang tên Talkie.
 */
(function (window) {
  "use strict";

  const REQUEST_TIMEOUT_MS = 32000;
  const MODEL_NAME = "gemini-3.5-flash-lite";
  const PROXY_URL = "https://talkie.nguyenhaiyennhi20082009.workers.dev";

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

  /**
   * Lọc bỏ dấu ```json ... ``` và bóc JSON an toàn.
   * Nếu phản hồi bị sai cấu trúc JSON, ghi log console.error và fallback hiển thị văn bản thuần.
   */
  function parseGeminiJson(rawText, options) {
    const isAudioTurn = Boolean(options && options.isAudioTurn);

    if (typeof rawText !== "string" || !rawText.trim()) {
      console.error("[Talkie] Raw text rỗng hoặc không phải chuỗi:", rawText);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    let cleaned = rawText.trim();
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    function buildPlainTextFallback(reason, errObj) {
      console.error("[Talkie] " + reason + " — Fallback văn bản thuần. Raw text:", rawText, errObj || "");
      const fallbackReply = cleaned
        .replace(/^[\{\[\s]+|[\}\]\s]+$/g, "")
        .trim();
      if (!fallbackReply) {
        throw createFriendlyError(MSG_GENERAL_ERROR);
      }
      return {
        transcript: isAudioTurn ? "(Tin nhắn giọng nói)" : "",
        reply: fallbackReply,
        translation: "",
        feedback: "",
        hints: DEFAULT_HINTS.slice()
      };
    }

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      return buildPlainTextFallback("Không tìm thấy khối JSON {...}");
    }

    const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);

    let parsed = null;
    try {
      parsed = JSON.parse(jsonSlice);
    } catch (parseErr) {
      return buildPlainTextFallback("Lỗi JSON.parse()", parseErr);
    }

    if (!parsed || typeof parsed !== "object") {
      return buildPlainTextFallback("Dữ liệu parse không phải object");
    }

    const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
    if (!reply) {
      return buildPlainTextFallback("Thiếu trường reply trong JSON", parsed);
    }

    const transcript =
      typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
    const translation =
      typeof parsed.translation === "string" ? parsed.translation.trim() : "";
    const feedback =
      typeof parsed.feedback === "string" ? parsed.feedback.trim() : "";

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

    return {
      transcript,
      reply,
      translation,
      feedback,
      hints
    };
  }

  /**
   * Trích xuất nguyên văn thông báo lỗi từ phản hồi máy chủ (chỉ dùng cho console.error).
   */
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

  /**
   * Ghi log chi tiết lỗi gốc vào console.error (DevTools F12)
   * và trả về câu thông báo tiếng Việt thân thiện cho học sinh.
   */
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

  /**
   * Xây dựng hướng dẫn cấp độ theo khối lớp Global Success (Lớp 6 - 9).
   */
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
   * Xây dựng System Instruction đóng vai bạn học cùng lớp năng động đúng chất SGK Global Success.
   */
  function buildSystemInstruction(gradeInfo, unitInfo) {
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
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

    return `Bạn tên là "Talkie" — một BẠN HỌC CÙNG LỚP (peer/classmate đồng trang lứa) năng động, tự nhiên, nói chuyện đúng chất các đoạn hội thoại "Getting Started" và "Communication" trong sách giáo khoa Tiếng Anh Global Success cấp 2 Việt Nam.
KHÔNG đóng vai người lớn khen trẻ con, KHÔNG đóng vai thầy cô hay gia sư nói lời sáo rỗng.

BỐI CẢNH BÀI HỌC HIỆN TẠI:
- Khối lớp & Trình độ: ${gradeRule}
- Bài học: Lớp ${gradeNum} • Unit ${unitNumber}: "${unitTitle}" (${unitTitleVi})
- Tình huống nhập vai: ${roleplay}
- Từ vựng trọng tâm của Unit: ${vocabList}
- Ngữ pháp trọng tâm của Unit: ${grammarList}
- Mẫu câu giao tiếp (Everyday English) của Unit: ${everydayList}

QUY TẮC PHẢN HỒI BẮT BUỘC:
1. CẤM TUYỆT ĐỐI các câu khen kiểu người lớn, giả tạo hoặc lan man như: "13 is a great age!", "That's wonderful!", "What a fantastic answer!", "You're doing amazing!", "I'm so proud of you!", "Great job!", "Excellent answer!".
2. Trường "reply":
   - Viết 100% bằng TIẾNG ANH chuẩn trình độ Lớp ${gradeNum}.
   - Phản ứng ngắn gọn, tự nhiên đúng kiểu bạn bè cùng lớp (ví dụ: "Really? I like that too!", "Same here!", "Oh cool, why?", "Wait, seriously?", "Sounds fun!") hoặc lồng ghép tự nhiên mẫu câu trong [${everydayList}] khi hợp ngữ cảnh.
   - TỐI ĐA 1–2 câu ngắn (TỔNG CỘNG DƯỚI 30 TỪ) và LUÔN kết thúc bằng 1 câu hỏi mở nối tiếp bám sát tình huống "${roleplay}", từ vựng và ngữ pháp của Unit.
3. Trường "translation":
   - Dịch "reply" sang tiếng Việt tự nhiên đúng giọng bạn bè cùng lớp (xưng hô "mình" - "cậu" hoặc "mình" - "bạn").
4. Trường "feedback":
   - KHÔNG giảng ngữ pháp dài dòng trong lúc đang chat.
   - Nếu câu của bạn học đã hiểu được, đúng ngữ cảnh và tự nhiên (hoặc tin nhắn bắt đầu bằng "[START_UNIT]"): để chuỗi rỗng "".
   - Nếu bạn học dùng sai ngữ pháp/từ vựng rõ rệt: chỉ ghi 1 dòng gợi ý sửa CỰC NGẮN bằng tiếng Việt, nhẹ nhàng, không chê bai (ví dụ: "💡 Tự nhiên hơn: \\"I usually wear my uniform.\\"").
5. Trường "hints":
   - Mảng gồm 2 câu trả lời mẫu tiếng Anh ngắn gọn, đúng trình độ Lớp ${gradeNum}, ưu tiên dùng từ vựng/ngữ pháp của Unit ${unitNumber} để trả lời cho câu hỏi ở cuối "reply".
6. Khi nhận tin nhắn GIỌNG NÓI (audio):
   - Hiểu giọng tiếng Anh của học sinh THCS Việt Nam: chấp nhận thiếu/mờ âm cuối (-s, -ed, -t, -d, -k), ngập ngừng, "uh/um", và đoán từ phát âm gần giống dựa theo từ vựng Unit [${vocabList}].
   - Trả thêm trường "transcript": ghi lại câu tiếng Anh bạn học vừa nói.

ĐỊNH DẠNG ĐẦU RA:
Chỉ trả về duy nhất một đối tượng JSON hợp lệ (không bọc markdown, không thêm chữ ngoài JSON):
{
  "transcript": "...",
  "reply": "...",
  "translation": "...",
  "feedback": "...",
  "hints": ["...", "..."]
}`;
  }

  /**
   * Hướng dẫn ngắn đi kèm đoạn ghi âm của học sinh THCS Việt Nam theo đúng Unit SGK.
   */
  function buildAudioTurnPrompt(unitInfo, gradeInfo) {
    const gradeNum = gradeInfo && gradeInfo.grade ? gradeInfo.grade : 6;
    const unitLabel = unitInfo
      ? `Lớp ${gradeNum} • Unit ${unitInfo.number}: "${unitInfo.title}"`
      : `Lớp ${gradeNum}`;
    const vocabHint =
      unitInfo && Array.isArray(unitInfo.vocab) ? unitInfo.vocab.join(", ") : "";

    return `[AUDIO_TURN] Nghe đoạn ghi âm tiếng Anh của bạn cùng lớp (${unitLabel}).
- Chú ý giọng học sinh cấp 2 Việt Nam: bỏ qua lỗi mờ/thiếu âm cuối (-s, -ed, -t, -d, -k), ngập ngừng "uh/um", và ưu tiên nhận diện từ phát âm gần giống theo từ vựng bài học [${vocabHint}].
- Nếu âm thanh hoàn toàn im lặng không nghe được chữ nào, đặt "transcript": "(Chưa nghe rõ)" và hỏi lại ngắn gọn như bạn cùng lớp (dưới 20 từ).
- Phản hồi đúng vai bạn cùng lớp năng động (CẤM khen giả tạo kiểu người lớn, reply tối đa 1-2 câu dưới 30 từ, kết bằng 1 câu hỏi mở; feedback chỉ ghi cực ngắn 1 dòng nếu sai hoặc để "" nếu câu đã ổn).
- Trả về JSON hợp lệ:
{ "transcript": "câu bạn học nói", "reply": "câu trả lời tự nhiên <30 từ của Talkie", "translation": "dịch tiếng Việt của reply", "feedback": "gợi ý sửa cực ngắn hoặc chuỗi rỗng", "hints": ["gợi ý 1", "gợi ý 2"] }`;
  }

  /**
   * Trích xuất phần text phản hồi (bỏ qua thought parts nếu có).
   */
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

  /**
   * Chuẩn hóa mảng contents trước khi gửi lên máy chủ:
   * - Luôn bắt đầu bằng role "user", xen kẽ chặt chẽ (user -> model -> user).
   * - Giữ phần text không rỗng; chỉ giữ inlineData ở lượt cuối cùng nếu allowInlineDataOnLast=true
   *   (TUYỆT ĐỐI không bao giờ gửi lại audio base64 cũ trong lịch sử).
   */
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
        // Gộp text của hai lượt trùng role, giữ lại inlineData nếu có ở lượt hiện tại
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

  /**
   * Thực thi POST JSON tới PROXY_URL và trả về đối tượng phản hồi đã bóc tách.
   */
  async function postToProxy(payload, parseOptions) {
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

    const candidateText = extractCandidateText(data);
    return parseGeminiJson(candidateText, parseOptions);
  }

  /**
   * Gửi lượt hội thoại bằng văn bản tới PROXY_URL.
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

    return postToProxy(payload, { isAudioTurn: false });
  }

  /**
   * Gửi lượt hội thoại bằng GIỌNG NÓI (audio base64 inlineData) tới PROXY_URL.
   * Lịch sử các lượt trước chỉ chứa phần chữ (tuyệt đối không gửi lại audio cũ).
   */
  async function sendAudioTurn({
    systemInstruction,
    historyContents,
    audioBase64,
    mimeType,
    gradeInfo,
    unitInfo
  }) {
    if (!audioBase64) {
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const cleanMime = cleanAudioMimeType(mimeType);
    const audioPrompt = buildAudioTurnPrompt(unitInfo, gradeInfo);

    // Lọc lịch sử cũ chỉ còn phần chữ (không bao giờ giữ inlineData từ lượt trước)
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
        temperature: 0.7,
        maxOutputTokens: 2048
      }
    };

    if (typeof systemInstruction === "string" && systemInstruction.trim()) {
      payload.systemInstruction = {
        parts: [{ text: systemInstruction.trim() }]
      };
    }

    return postToProxy(payload, { isAudioTurn: true });
  }

  window.ReflexAPI = {
    MODEL_NAME,
    PROXY_URL,
    cleanAudioMimeType,
    parseGeminiJson,
    buildSystemInstruction,
    sendChatTurn,
    sendAudioTurn
  };
})(window);
