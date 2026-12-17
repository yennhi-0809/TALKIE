/**
 * js/speech.js
 * Bọc Web Speech API:
 * 1) speechSynthesis: Đọc tiếng Anh (en-US) với tốc độ 0.8x (chậm) và 1.0x (bình thường).
 * 2) SpeechRecognition: Nhận diện giọng nói tiếng Anh (lang="en-US") thành văn bản.
 */
(function (window) {
  "use strict";

  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;

  let cachedVoices = [];
  let activeSpeechId = null;
  let activeSpeechCallbacks = null;

  let recognition = null;
  let isListening = false;
  let recognitionSessionId = 0;
  let activeOnStateChange = null;

  function loadVoices() {
    if (!synth) return;
    cachedVoices = synth.getVoices() || [];
  }

  if (synth) {
    loadVoices();
    if (typeof synth.onvoiceschanged !== "undefined") {
      synth.onvoiceschanged = loadVoices;
    }
  }

  /**
   * Chọn giọng đọc tiếng Anh tự nhiên nhất có sẵn trên trình duyệt/thiết bị.
   */
  function pickBestEnglishVoice() {
    if (!cachedVoices || cachedVoices.length === 0) {
      loadVoices();
    }
    if (!cachedVoices || cachedVoices.length === 0) return null;

    const preferredKeywords = [
      "Google US English",
      "Microsoft Aria",
      "Microsoft Jenny",
      "Microsoft Guy",
      "Samantha",
      "Microsoft Zira",
      "Microsoft David"
    ];

    for (let i = 0; i < preferredKeywords.length; i++) {
      const keyword = preferredKeywords[i].toLowerCase();
      const found = cachedVoices.find(
        (v) =>
          v.lang &&
          v.lang.toLowerCase().startsWith("en") &&
          v.name.toLowerCase().includes(keyword)
      );
      if (found) return found;
    }

    const enUs = cachedVoices.find(
      (v) => v.lang && v.lang.toLowerCase() === "en-us"
    );
    if (enUs) return enUs;

    const anyEn = cachedVoices.find(
      (v) => v.lang && v.lang.toLowerCase().startsWith("en")
    );
    return anyEn || null;
  }

  function isSynthesisSupported() {
    return Boolean(synth && "SpeechSynthesisUtterance" in window);
  }

  function stopSpeaking() {
    const prevId = activeSpeechId;
    const prevCb = activeSpeechCallbacks;
    activeSpeechId = null;
    activeSpeechCallbacks = null;

    if (synth) {
      try {
        synth.cancel();
      } catch (e) {
        // Bỏ qua lỗi trình duyệt khi cancel
      }
    }

    if (prevId && prevCb && typeof prevCb.onEnd === "function") {
      prevCb.onEnd(prevId);
    }
  }

  /**
   * Đọc to đoạn tiếng Anh. Nếu bấm lại đúng tin nhắn đang đọc (và không ép đọc lại) thì dừng.
   */
  function speakEnglish({ id, text, rate = 1.0, forceRestart = false, onStart, onEnd, onError }) {
    if (!isSynthesisSupported()) {
      if (typeof onError === "function") {
        onError("Trình duyệt này chưa hỗ trợ tính năng đọc phát âm (Text-to-Speech).");
      }
      return;
    }

    if (!text || !text.trim()) return;

    // Nếu người dùng bấm lại nút Loa của chính tin nhắn đang phát -> dừng đọc
    if (!forceRestart && activeSpeechId === id && synth.speaking) {
      stopSpeaking();
      return;
    }

    stopSpeaking();

    // Nếu đang mở Micro nghe học sinh nói thì tạm dừng Micro để không thu tiếng Loa của Bot
    if (isListening) {
      stopListening();
    }

    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = "en-US";
    utterance.rate = Number(rate) === 0.8 ? 0.8 : 1.0;
    utterance.pitch = 1.03;

    const voice = pickBestEnglishVoice();
    if (voice) {
      utterance.voice = voice;
    }

    activeSpeechId = id;
    activeSpeechCallbacks = { onEnd };

    utterance.onstart = function () {
      if (typeof onStart === "function") {
        onStart(id);
      }
    };

    utterance.onend = function () {
      if (activeSpeechId === id) {
        activeSpeechId = null;
        activeSpeechCallbacks = null;
      }
      if (typeof onEnd === "function") {
        onEnd(id);
      }
    };

    utterance.onerror = function (event) {
      if (activeSpeechId === id) {
        activeSpeechId = null;
        activeSpeechCallbacks = null;
      }
      if (typeof onEnd === "function") {
        onEnd(id);
      }
      // 'interrupted' hoặc 'canceled' xảy ra bình thường khi chuyển câu đọc
      if (
        event &&
        event.error &&
        event.error !== "interrupted" &&
        event.error !== "canceled" &&
        typeof onError === "function"
      ) {
        onError("Không thể phát âm thanh lúc này. Bạn hãy thử bấm nút Loa lại nhé!");
      }
    };

    // Một số trình duyệt Chromium cần resume() nếu bị kẹt trạng thái paused
    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utterance);
    } catch (err) {
      activeSpeechId = null;
      activeSpeechCallbacks = null;
      if (typeof onError === "function") {
        onError("Trình duyệt gặp trục trặc khi phát âm thanh.");
      }
    }
  }

  function getActiveSpeechId() {
    return activeSpeechId;
  }

  // ================= SPEECH RECOGNITION (STT) =================

  function isRecognitionSupported() {
    return Boolean(SpeechRecognitionCtor);
  }

  function translateSpeechError(code) {
    switch (code) {
      case "not-allowed":
      case "service-not-allowed":
        return "Trình duyệt chưa được cấp quyền Micro. Bạn hãy bấm biểu tượng ổ khóa/cài đặt trên thanh địa chỉ để cho phép Micro nhé!";
      case "no-speech":
        return "Mình chưa nghe thấy giọng nói. Bạn hãy bấm Micro 🎤 và nói gần mic hơn một chút nhé!";
      case "audio-capture":
        return "Không tìm thấy Micro trên thiết bị của bạn. Bạn có thể gõ câu trả lời vào ô chat nhé!";
      case "network":
        return "Tính năng nhận diện giọng nói cần kết nối mạng ổn định. Bạn hãy thử lại hoặc gõ phím nhé!";
      case "aborted":
        return "";
      default:
        return "Không nhận diện được giọng nói lúc này. Bạn hãy thử lại hoặc gõ câu trả lời nhé!";
    }
  }

  function stopListening(options) {
    const discardPending = Boolean(options && options.discardPending);
    recognitionSessionId += 1;

    const currentRec = recognition;
    const stateCb = activeOnStateChange;
    recognition = null;
    activeOnStateChange = null;
    isListening = false;

    if (currentRec) {
      // Gỡ các sự kiện ngay lập tức để kết quả trễ (late onresult) không ghi đè lại ô nhập liệu đã xóa
      currentRec.onresult = null;
      currentRec.onerror = null;
      currentRec.onend = null;
      currentRec.onstart = null;
      try {
        if (discardPending && typeof currentRec.abort === "function") {
          currentRec.abort();
        } else {
          currentRec.stop();
        }
      } catch (e) {
        // Bỏ qua lỗi trình duyệt khi dừng
      }
    }

    if (typeof stateCb === "function") {
      stateCb(false);
    }
  }

  function toggleListening({ getCurrentInput, onTranscript, onStateChange, onError }) {
    if (!isRecognitionSupported()) {
      if (typeof onError === "function") {
        onError(
          "Trình duyệt của bạn chưa hỗ trợ nhận diện giọng nói qua Micro. Hãy mở bằng Google Chrome hoặc Microsoft Edge để luyện nói nhé!"
        );
      }
      return;
    }

    if (isListening) {
      stopListening({ discardPending: false });
      return;
    }

    // Dừng tiếng Loa của Bot và mọi phiên Micro cũ trước khi bắt đầu phiên mới
    stopSpeaking();
    stopListening({ discardPending: true });

    const currentSession = ++recognitionSessionId;
    const baseText =
      typeof getCurrentInput === "function" ? (getCurrentInput() || "").trim() : "";

    const rec = new SpeechRecognitionCtor();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    recognition = rec;
    activeOnStateChange = typeof onStateChange === "function" ? onStateChange : null;

    let finalTranscript = "";

    rec.onstart = function () {
      if (currentSession !== recognitionSessionId) return;
      // Reset sạch hoàn toàn biến lưu văn bản mỗi khi bắt đầu lượt ghi âm mới
      finalTranscript = "";
      isListening = true;
      if (typeof onStateChange === "function") {
        onStateChange(true);
      }
    };

    rec.onresult = function (event) {
      if (currentSession !== recognitionSessionId) return;

      // Chỉ gom nội dung của lượt ghi âm hiện tại (không cộng dồn rác từ lượt đã gửi)
      let currentFinal = "";
      let interimTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i][0] ? event.results[i][0].transcript : "";
        if (event.results[i].isFinal) {
          currentFinal += piece + " ";
        } else {
          interimTranscript += piece;
        }
      }

      finalTranscript = currentFinal.trim();
      const spoken = (currentFinal + interimTranscript).trim();
      const combined = baseText ? `${baseText} ${spoken}`.trim() : spoken;

      if (typeof onTranscript === "function") {
        onTranscript(combined, Boolean(finalTranscript));
      }
    };

    rec.onerror = function (event) {
      if (currentSession !== recognitionSessionId) return;
      const msg = translateSpeechError(event && event.error);
      if (msg && typeof onError === "function") {
        onError(msg);
      }
    };

    rec.onend = function () {
      if (currentSession !== recognitionSessionId) return;
      isListening = false;
      recognition = null;
      activeOnStateChange = null;
      finalTranscript = "";
      if (typeof onStateChange === "function") {
        onStateChange(false);
      }
    };

    try {
      rec.start();
    } catch (err) {
      if (currentSession === recognitionSessionId) {
        isListening = false;
        recognition = null;
        activeOnStateChange = null;
      }
      if (typeof onStateChange === "function") {
        onStateChange(false);
      }
      if (typeof onError === "function") {
        onError("Không thể khởi động Micro lúc này. Bạn hãy thử bấm lại nhé!");
      }
    }
  }

  window.ReflexSpeech = {
    isSynthesisSupported,
    speakEnglish,
    stopSpeaking,
    getActiveSpeechId,
    isRecognitionSupported,
    toggleListening,
    stopListening,
    getIsListening: function () {
      return isListening;
    }
  };
})(window);
