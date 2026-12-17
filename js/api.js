/**
 * js/api.js
 * Gửi yêu cầu hội thoại trực tiếp qua Cloudflare Worker Proxy (PROXY_URL),
 * lọc bỏ phần thought, cắt sạch chuỗi JSON an toàn và hiển thị thông báo lỗi tiếng Việt rõ ràng.
 */
(function (window) {
  "use strict";

  const REQUEST_TIMEOUT_MS = 28000;
  const MODEL_NAME = "gemini-3.5-flash-lite";
  const PROXY_URL = "https://talkie.nguyenhaiyennhi20082009.workers.dev";

  const MSG_NETWORK_ERROR =
    "Talkie chưa kết nối được. Bạn kiểm tra lại mạng rồi thử lại nhé.";
  const MSG_RATE_LIMIT =
    "Talkie đang hơi bận một chút vì có nhiều bạn luyện nói. Bạn chờ khoảng 1 phút rồi bấm Thử lại nhé.";
  const MSG_GENERAL_ERROR =
    "Talkie đang gặp trục trặc nhỏ. Bạn bấm Thử lại giúp mình nhé.";

  function createFriendlyError(message) {
    const err = new Error(message);
    err.isUserFriendly = true;
    return err;
  }

  /**
   * Lọc bỏ dấu ```json ... ``` và cắt sạch phần chữ thừa (chỉ giữ từ "{" đầu tiên đến "}" cuối cùng)
   * trước khi JSON.parse(). Nếu lỗi vẫn xảy ra, in nguyên văn rawText ra console.error.
   */
  function parseGeminiJson(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      console.error("[Talkie] Raw text rỗng hoặc không phải chuỗi:", rawText);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    let cleaned = rawText.trim();

    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      console.error("[Talkie] Không tìm thấy khối JSON {...}. Raw text:", rawText);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);

    let parsed = null;
    try {
      parsed = JSON.parse(jsonSlice);
    } catch (parseErr) {
      console.error("[Talkie] Lỗi JSON.parse(). Nguyên văn raw text:", rawText, parseErr);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    if (!parsed || typeof parsed !== "object") {
      console.error("[Talkie] Dữ liệu parse không phải object. Raw text:", rawText);
      throw createFriendlyError(MSG_GENERAL_ERROR);
    }

    const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
    if (!reply) {
      console.error("[Talkie] Thiếu trường reply trong phản hồi:", parsed);
      throw createFriendlyError(MSG_GENERAL_ERROR);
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
   * Trích xuất nguyên văn thông báo lỗi từ phản hồi của máy chủ (hỗ trợ cả object và array).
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
   * Ghi log chi tiết lỗi gốc vào console.error để kiểm tra qua DevTools (F12)
   * và trả về câu thông báo tiếng Việt thân thiện cho người dùng cuối.
   */
  function buildVietnameseErrorMessage(status, errorPayload, networkErr, rawTextFallback) {
    const detail = extractGoogleErrorDetail(errorPayload, rawTextFallback);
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
   * Xây dựng System Instruction đóng vai gia sư phản xạ Talkie cho học sinh cấp 2 Việt Nam.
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
   * - Mỗi parts đều có { text } không rỗng.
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
   * Gửi POST trực tiếp tới Cloudflare Worker Proxy (PROXY_URL) với header duy nhất Content-Type: application/json.
   */
  async function sendChatTurn({ systemInstruction, contents }) {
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
    return parseGeminiJson(candidateText);
  }

  window.ReflexAPI = {
    MODEL_NAME,
    PROXY_URL,
    parseGeminiJson,
    buildSystemInstruction,
    sendChatTurn
  };
})(window);
