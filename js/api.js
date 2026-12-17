/**
 * js/api.js
 * Quản lý Gemini API Key (localStorage), tự động nhận diện endpoint
 * (mọi khóa "AQ." và "AIza" đều gọi Google AI Studio), gọi gemini-3.5-flash-lite,
 * parse JSON an toàn và thông báo lỗi tiếng Việt rõ ràng.
 */
(function (window) {
  "use strict";

  const STORAGE_KEY = "reflex_bot_gemini_api_key";
  const REQUEST_TIMEOUT_MS = 28000;

  const MODEL_NAME = "gemini-3.5-flash-lite";
  const PROXY_URL = "https://talkie.nguyenhaiyennhi20082009.workers.dev";
  const AI_STUDIO_BASE =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent`;

  function getSavedApiKey() {
    try {
      return (localStorage.getItem(STORAGE_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function saveApiKey(rawKey) {
    const cleaned = (rawKey || "").trim();
    try {
      if (cleaned) {
        localStorage.setItem(STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearApiKey() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // Bỏ qua lỗi chế độ ẩn danh chặn storage
    }
  }

  /**
   * Nhận diện loại khóa API và trả về endpoint tương ứng:
   * - Trống ("") -> Dùng Cloudflare Worker Proxy mặc định (PROXY_URL)
   * - "AQ."      -> Gọi trực tiếp Google AI Studio
   * - "AIza"     -> Gọi trực tiếp Google AI Studio
   */
  function detectKeyType(rawKey) {
    const key = (rawKey || "").trim();
    if (!key) {
      return {
        valid: true,
        type: "proxy",
        label: "Máy chủ mặc định (Talkie Proxy)",
        endpoint: PROXY_URL,
        error: ""
      };
    }

    const encodedKey = encodeURIComponent(key);

    if (key.startsWith("AQ.")) {
      return {
        valid: true,
        type: "aistudio",
        label: "Google AI Studio (AQ.*)",
        endpoint: `${AI_STUDIO_BASE}?key=${encodedKey}`,
        error: ""
      };
    }

    if (key.startsWith("AIza")) {
      return {
        valid: true,
        type: "aistudio",
        label: "Google AI Studio (AIza*)",
        endpoint: `${AI_STUDIO_BASE}?key=${encodedKey}`,
        error: ""
      };
    }

    return {
      valid: false,
      type: "unknown",
      label: "Định dạng khóa chưa đúng",
      endpoint: "",
      error:
        'Khóa API không đúng định dạng hỗ trợ. Vui lòng dùng khóa bắt đầu bằng "AIza..." hoặc "AQ...." (Google AI Studio).'
    };
  }

  /**
   * Lọc bỏ dấu ```json ... ``` và cắt sạch phần chữ thừa (chỉ giữ từ "{" đầu tiên đến "}" cuối cùng)
   * trước khi JSON.parse(). Nếu lỗi vẫn xảy ra, in nguyên văn rawText ra console.error.
   */
  function parseGeminiJson(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      console.error("[ReflexAPI] Raw text rỗng hoặc không phải chuỗi:", rawText);
      throw new Error("AI trả về dữ liệu trống. Bạn hãy bấm Thử lại nhé!");
    }

    let cleaned = rawText.trim();

    // Lọc bỏ hàng rào markdown ```json ... ``` hoặc ``` ... ```
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    // Cắt sạch phần chữ thừa trước "{" đầu tiên và sau "}" cuối cùng trước khi JSON.parse()
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      console.error("[ReflexAPI] Không tìm thấy khối JSON {...}. Raw text:", rawText);
      throw new Error(
        "Phản hồi từ AI không đúng cấu trúc JSON yêu cầu. Bạn vui lòng bấm Thử lại nhé!"
      );
    }

    const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);

    let parsed = null;
    try {
      parsed = JSON.parse(jsonSlice);
    } catch (parseErr) {
      console.error("[ReflexAPI] Lỗi JSON.parse(). Nguyên văn raw text:", rawText, parseErr);
      throw new Error(
        "Không thể đọc dữ liệu JSON từ phản hồi của AI. Bạn vui lòng bấm Thử lại nhé!"
      );
    }

    if (!parsed || typeof parsed !== "object") {
      console.error("[ReflexAPI] Dữ liệu parse không phải object. Raw text:", rawText);
      throw new Error("Dữ liệu phản hồi từ AI không hợp lệ. Vui lòng thử lại!");
    }

    const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
    if (!reply) {
      throw new Error("AI chưa tạo được câu trả lời tiếng Anh. Bạn hãy bấm Thử lại nhé!");
    }

    const translation =
      typeof parsed.translation === "string" ? parsed.translation.trim() : "";
    const feedback =
      typeof parsed.feedback === "string" ? parsed.feedback.trim() : "";

    let hints = [];
    if (Array.isArray(parsed.hints)) {
      hints = parsed.hints
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 2);
    }

    // Đảm bảo luôn có 2 gợi ý an toàn nếu model trả thiếu
    if (hints.length === 0) {
      hints = [
        "That sounds interesting! Can you tell me more?",
        "I think so too! I really enjoy talking about this."
      ];
    } else if (hints.length === 1) {
      hints.push("Could you ask me another question about this topic?");
    }

    return {
      reply,
      translation,
      feedback,
      hints
    };
  }

  /**
   * Trích xuất nguyên văn thông báo lỗi từ phản hồi của Google (hỗ trợ cả object và array).
   */
  function extractGoogleErrorDetail(errorPayload, rawTextFallback) {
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
   * Chuyển mã lỗi HTTP / ngoại lệ mạng thành thông báo tiếng Việt thân thiện,
   * kèm nguyên văn error.message từ Google để dễ chẩn đoán.
   */
  function buildVietnameseErrorMessage(status, errorPayload, networkErr, rawTextFallback) {
    if (networkErr) {
      if (networkErr.name === "AbortError") {
        return "Kết nối tới Gemini mất quá nhiều thời gian (quá 28 giây). Bạn hãy kiểm tra mạng và thử lại nhé!";
      }
      return "Không thể kết nối tới máy chủ Gemini. Vui lòng kiểm tra kết nối Internet của bạn và thử lại.";
    }

    const detail = extractGoogleErrorDetail(errorPayload, rawTextFallback);
    const detailSuffix = detail ? ` | Nguyên văn từ Google: ${detail}` : "";
    const lowerDetail = detail.toLowerCase();

    if (
      status === 400 &&
      (lowerDetail.includes("api key") ||
        lowerDetail.includes("api_key_invalid") ||
        lowerDetail.includes("key not valid"))
    ) {
      return (
        "Khóa Gemini API không hợp lệ hoặc bị sai ký tự. Bạn hãy kiểm tra lại trong phần Cài đặt (⚙️) nhé!" +
        detailSuffix
      );
    }

    if (status === 400) {
      return (
        "Yêu cầu gửi tới Gemini chưa hợp lệ (Lỗi 400)." +
        (detail ? ` Nguyên văn từ Google: ${detail}` : " Vui lòng kiểm tra lại API Key.")
      );
    }

    if (status === 401 || status === 403) {
      return (
        `Khóa API bị từ chối quyền truy cập (Lỗi ${status}). Vui lòng kiểm tra xem khóa còn hiệu lực và đã được cấp quyền chưa nhé!` +
        detailSuffix
      );
    }

    if (status === 404) {
      return (
        `Không tìm thấy mô hình ${MODEL_NAME} trên đường dẫn này (Lỗi 404). Vui lòng kiểm tra lại API Key của bạn.` +
        detailSuffix
      );
    }

    if (status === 429) {
      return (
        "Khóa API đang vượt quá giới hạn lượt gọi hoặc hết hạn mức miễn phí (Lỗi 429). Bạn đợi khoảng 20–30 giây rồi thử lại nhé!" +
        detailSuffix
      );
    }

    if (status >= 500) {
      return (
        `Máy chủ Gemini đang bận tạm thời (Lỗi ${status}). Bạn đợi vài giây rồi bấm Thử lại nhé!` +
        detailSuffix
      );
    }

    return (
      `Gọi Gemini API không thành công (Mã lỗi ${status || "không xác định"}).` +
      detailSuffix
    );
  }

  /**
   * Xây dựng System Instruction đóng vai gia sư phản xạ cho học sinh cấp 2 Việt Nam.
   */
  function buildSystemInstruction(levelInfo, topicInfo) {
    const levelGuide =
      levelInfo.id === "basic"
        ? `- Trình độ của học sinh: Cơ bản (Lớp 6-7 / CEFR A1).
- Ngôn ngữ tiếng Anh của bạn trong "reply" và "hints": Dùng từ vựng cơ bản quen thuộc hằng ngày, câu ngắn gọn (6-12 từ/câu), ưu tiên thì Hiện tại đơn, Hiện tại tiếp diễn, Quá khứ đơn cơ bản hoặc động từ khuyết thiếu đơn giản (can, like, want). Tránh thành ngữ khó hoặc mệnh đề phức tạp.`
        : `- Trình độ của học sinh: Trung bình (Lớp 8-9 / CEFR A2-B1).
- Ngôn ngữ tiếng Anh của bạn trong "reply" và "hints": Dùng từ vựng giao tiếp tự nhiên phù hợp học sinh lớp 8-9, có thể dùng câu ghép với because, so, when, although, thì Quá khứ/Tương lai/Hiện tại hoàn thành cơ bản, khuyến khích học sinh nêu lý do hoặc cảm nghĩ ngắn.`;

    return `Bạn là "Talkie" — một người bạn đồng hành kiêm gia sư luyện phản xạ tiếng Anh cực kỳ thân thiện, vui vẻ và kiên nhẫn dành cho học sinh cấp 2 (THCS, 11-15 tuổi) tại Việt Nam. Hãy luôn tự xưng là Talkie trong lời chào và cuộc trò chuyện.

THÔNG TIN PHIÊN NHẬP VAI:
${levelGuide}
- Chủ đề hội thoại: "${topicInfo.title}" (${topicInfo.englishTitle}).
- Bối cảnh nhập vai: ${topicInfo.scenario}

QUY TẮC BẮT BUỘC:
1. Trường "reply":
   - Viết bằng TIẾNG ANH 100%, chỉ từ 1 đến 3 câu ngắn gọn, tự nhiên, bám sát chủ đề "${topicInfo.title}" và đúng trình độ đã chọn.
   - LUÔN LUÔN kết thúc "reply" bằng MỘT câu hỏi mở (open-ended question) dễ hiểu để học sinh hào hứng trả lời tiếp.
2. Trường "translation":
   - Dịch toàn bộ "reply" sang tiếng Việt tự nhiên, gần gũi với học sinh cấp 2 (xưng hô "mình" - "bạn").
3. Trường "feedback":
   - Nếu tin nhắn của người dùng bắt đầu bằng "[START_SESSION]", bắt buộc để "feedback": "".
   - Ở mọi lượt trả lời thực sự của học sinh, hãy nhận xét bằng TIẾNG VIỆT ngắn gọn (1-2 câu), tích cực và dễ hiểu:
     + Nếu học sinh viết/nói tiếng Anh đúng và tự nhiên: Khen ngợi nhẹ nhàng (ví dụ: "🌟 Tuyệt lắm! Câu của bạn rất đúng ngữ pháp và tự nhiên.") và có thể gợi ý thêm 1 cách diễn đạt hay tương đương.
     + Nếu câu của học sinh có lỗi ngữ pháp, từ vựng, chính tả, dùng tiếng Việt chêm vào, hoặc diễn đạt chưa tự nhiên: Chỉ ra điểm cần sửa thật nhẹ nhàng bằng tiếng Việt và LUÔN kèm 1 câu tiếng Anh mẫu tự nhiên hơn (ví dụ: "💡 Tự nhiên hơn: \\"...\\"").
4. Trường "hints":
   - Là mảng gồm ĐÚNG 2 câu trả lời tiếng Anh hoàn chỉnh, tự nhiên, đúng trình độ học sinh để trả lời trực tiếp cho câu hỏi mở ở cuối "reply".

ĐỊNH DẠNG ĐẦU RA:
Chỉ trả về duy nhất một đối tượng JSON hợp lệ (không thêm markdown, không giải thích ngoài JSON) với đúng 4 trường cố định sau:
{
  "reply": "...",
  "translation": "...",
  "feedback": "...",
  "hints": ["...", "..."]
}`;
  }

  /**
   * Trích xuất phần text phản hồi từ cấu trúc trả về của Gemini (bỏ qua thought parts nếu có).
   */
  function extractCandidateText(responseData) {
    const candidates = responseData && responseData.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      if (responseData && responseData.promptFeedback && responseData.promptFeedback.blockReason) {
        throw new Error(
          "Tin nhắn bị chặn bởi bộ lọc an toàn nội dung. Bạn hãy thử diễn đạt lại bằng câu tiếng Anh phù hợp nhé!"
        );
      }
      throw new Error("Gemini không trả về phương án phản hồi nào. Vui lòng bấm Thử lại!");
    }

    const first = candidates[0];
    if (first.finishReason === "SAFETY") {
      throw new Error(
        "Phản hồi bị tạm dừng do bộ lọc an toàn dành cho học sinh. Bạn hãy thử câu nói khác nhé!"
      );
    }

    const parts = first.content && Array.isArray(first.content.parts) ? first.content.parts : [];
    const textParts = parts
      .filter((p) => p && !p.thought && p.text)
      .map((p) => String(p.text));

    if (textParts.length === 0) {
      // Dự phòng nếu API không gắn cờ thought
      const fallbackParts = parts
        .filter((p) => p && p.text)
        .map((p) => String(p.text));
      return fallbackParts.join("\n").trim();
    }

    return textParts.join("\n").trim();
  }

  /**
   * Gọi trực tiếp 1 endpoint cụ thể và trả về { ok, status, data, rawText }.
   */
  async function executeGeminiRequest(endpoint, payload, timeoutMs, extraHeaders) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}),
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (networkErr) {
      clearTimeout(timeoutId);
      throw new Error(buildVietnameseErrorMessage(0, null, networkErr, ""));
    }

    clearTimeout(timeoutId);

    let rawText = "";
    let data = null;
    try {
      rawText = await response.text();
      data = rawText ? JSON.parse(rawText) : null;
    } catch (jsonErr) {
      if (!response.ok) {
        return { ok: false, status: response.status, data: null, rawText };
      }
      throw new Error("Không đọc được dữ liệu phản hồi từ máy chủ Gemini. Vui lòng thử lại!");
    }

    return { ok: response.ok, status: response.status, data, rawText };
  }

  /**
   * Gọi Gemini qua Google AI Studio (generativelanguage.googleapis.com).
   * Với khóa "AQ.", nếu gửi qua ?key= bị từ chối thì thử lại qua header x-goog-api-key.
   */
  async function requestWithFallback(rawKey, payload, timeoutMs) {
    const keyInfo = detectKeyType(rawKey);
    if (!keyInfo.valid) {
      throw new Error(keyInfo.error);
    }

    const primary = await executeGeminiRequest(keyInfo.endpoint, payload, timeoutMs);
    if (primary.ok) {
      return { data: primary.data, keyInfo };
    }

    // Một số khóa AQ. cần gửi qua header x-goog-api-key thay vì tham số ?key=
    const trimmedKey = (rawKey || "").trim();
    if (trimmedKey.startsWith("AQ.") && [400, 401, 403].includes(primary.status)) {
      const headerAttempt = await executeGeminiRequest(AI_STUDIO_BASE, payload, timeoutMs, {
        "x-goog-api-key": trimmedKey
      });
      if (headerAttempt.ok) {
        return { data: headerAttempt.data, keyInfo };
      }
    }

    throw new Error(
      buildVietnameseErrorMessage(primary.status, primary.data, null, primary.rawText)
    );
  }

  /**
   * Chuẩn hóa mảng contents trước khi gửi lên Gemini / Vertex AI:
   * - Lọc bỏ các phần tử rỗng hoặc không có text hợp lệ.
   * - Luôn bắt đầu bằng role "user".
   * - Gộp các lượt trùng role liền kề để đảm bảo xen kẽ chặt chẽ (user -> model -> user).
   * - Đảm bảo mỗi parts đều có { text } không rỗng.
   */
  function normalizeContents(rawContents) {
    if (!Array.isArray(rawContents) || rawContents.length === 0) {
      throw new Error("Nội dung hội thoại đang trống, không thể gửi yêu cầu.");
    }

    const cleaned = [];
    for (let i = 0; i < rawContents.length; i++) {
      const item = rawContents[i];
      if (!item || !Array.isArray(item.parts)) continue;

      const role = item.role === "model" ? "model" : "user";
      const validParts = item.parts
        .filter((p) => p && typeof p.text === "string" && p.text.trim().length > 0)
        .map((p) => ({ text: p.text.trim() }));

      if (validParts.length === 0) continue;

      // Bỏ qua nếu tin đầu tiên là "model" để mảng luôn bắt đầu bằng "user"
      if (cleaned.length === 0 && role !== "user") continue;

      const prev = cleaned[cleaned.length - 1];
      if (prev && prev.role === role) {
        const mergedText = prev.parts
          .concat(validParts)
          .map((p) => p.text)
          .join("\n");
        prev.parts = [{ text: mergedText }];
      } else {
        cleaned.push({ role, parts: validParts });
      }
    }

    if (cleaned.length === 0 || cleaned[0].role !== "user") {
      throw new Error("Lịch sử hội thoại chưa có tin nhắn hợp lệ từ người dùng.");
    }

    return cleaned;
  }

  /**
   * Gửi một lượt hội thoại kèm toàn bộ lịch sử lên Gemini.
   */
  async function sendChatTurn({ apiKey, systemInstruction, contents }) {
    const normalizedContents = normalizeContents(contents);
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

    const { data } = await requestWithFallback(apiKey, payload, REQUEST_TIMEOUT_MS);
    const rawText = extractCandidateText(data);
    return parseGeminiJson(rawText);
  }

  /**
   * Kiểm tra nhanh kết nối API Key từ popup Cài đặt.
   */
  async function testApiConnection(rawKey) {
    const testPayload = {
      contents: normalizeContents([
        {
          role: "user",
          parts: [
            {
              text: 'Return valid JSON only: {"status":"ok","greeting":"Hello!"}'
            }
          ]
        }
      ]),
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
        maxOutputTokens: 2048
      }
    };

    const { data, keyInfo } = await requestWithFallback(rawKey, testPayload, 15000);
    const candidateText = extractCandidateText(data);
    if (!candidateText) {
      throw new Error("Kết nối được nhưng mô hình không trả về nội dung. Vui lòng thử lại!");
    }

    return {
      ok: true,
      keyInfo
    };
  }

  window.ReflexAPI = {
    STORAGE_KEY,
    MODEL_NAME,
    PROXY_URL,
    getSavedApiKey,
    saveApiKey,
    clearApiKey,
    detectKeyType,
    parseGeminiJson,
    buildSystemInstruction,
    sendChatTurn,
    testApiConnection
  };
})(window);
