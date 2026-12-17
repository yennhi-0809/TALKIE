/**
 * js/speech.js
 * 1) TTS (speechSynthesis): Cache danh sách giọng qua onvoiceschanged, chọn giọng tiếng Anh
 *    tự nhiên nhất (Natural/Neural/Premium/Enhanced -> Google -> Samantha/Karen/Ava -> en-*),
 *    tốc độ mượt (chậm 0.89x, thường 1.0x, pitch 1.03) và luôn cancel() trước khi đọc câu mới.
 * 2) STT: Ưu tiên ghi âm thực tế bằng MediaRecorder (tối đa 20s, ~24kbps, tự chọn webm/mp4,
 *    làm sạch mimeType, chuyển base64). Tự động fallback về Web Speech API (continuous=true,
 *    maxAlternatives=3) nếu trình duyệt không hỗ trợ MediaRecorder.
 */
(function (window) {
  "use strict";

  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;

  const MAX_RECORDING_SECONDS = 20;
  const AUDIO_BITRATE_BPS = 24000;
  const SLOW_SPEECH_RATE = 0.89;
  const NORMAL_SPEECH_RATE = 1.0;
  const NATURAL_SPEECH_PITCH = 1.03;

  const MSG_MIC_ERROR =
    "Chưa mở được Micro. Bạn kiểm tra quyền Micro trên trình duyệt (nên mở bằng Chrome hoặc Safari) rồi thử lại nhé.";
  const MSG_MIC_TOO_SHORT =
    "Talkie chưa nghe kịp tiếng bạn nói. Bạn bấm Micro, nói rõ hơn một chút rồi bấm lại để gửi nhé!";

  // ================= 1. TEXT-TO-SPEECH (TTS) =================

  let cachedVoices = [];
  let activeSpeechId = null;
  let activeSpeechCallbacks = null;

  function loadVoices() {
    if (!synth) return;
    const list = synth.getVoices();
    if (Array.isArray(list) && list.length > 0) {
      cachedVoices = list.slice();
    }
  }

  if (synth) {
    loadVoices();
    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", loadVoices);
    } else if (typeof synth.onvoiceschanged !== "undefined") {
      synth.onvoiceschanged = loadVoices;
    }
  }

  function normalizeLang(lang) {
    return String(lang || "").trim().toLowerCase().replace("_", "-");
  }

  function isPrimaryEnglish(voice) {
    const lang = normalizeLang(voice && voice.lang);
    return lang === "en-us" || lang === "en-gb";
  }

  function isAnyEnglish(voice) {
    const lang = normalizeLang(voice && voice.lang);
    return lang === "en" || lang.startsWith("en-");
  }

  /**
   * Chọn giọng tiếng Anh (en-US / en-GB) tự nhiên nhất theo thứ tự ưu tiên:
   * 1. Chứa "Online (Natural)" / "Natural" / "Neural" / "Premium" / "Enhanced"
   * 2. "Google US English" / "Google UK English Female"
   * 3. Giọng tự nhiên quen thuộc: "Samantha" / "Karen" / "Ava"
   * 4. Giọng en-US / en-GB còn lại
   * 5. Giọng en-* còn lại
   */
  function pickBestEnglishVoice() {
    if (!cachedVoices || cachedVoices.length === 0) {
      loadVoices();
    }
    if (!cachedVoices || cachedVoices.length === 0) return null;

    const primaryEn = cachedVoices.filter(isPrimaryEnglish);
    const allEn = cachedVoices.filter(isAnyEnglish);
    if (allEn.length === 0) return null;

    // Ưu tiên en-US trước en-GB trong cùng bậc chất lượng
    const orderedPrimary = primaryEn.slice().sort(function (a, b) {
      const aUs = normalizeLang(a.lang) === "en-us" ? 0 : 1;
      const bUs = normalizeLang(b.lang) === "en-us" ? 0 : 1;
      return aUs - bUs;
    });

    function findByKeywords(pool, keywords) {
      for (let i = 0; i < keywords.length; i++) {
        const kw = keywords[i].toLowerCase();
        const hit = pool.find(function (v) {
          return v && typeof v.name === "string" && v.name.toLowerCase().includes(kw);
        });
        if (hit) return hit;
      }
      return null;
    }

    // Bậc 1: Giọng chất lượng cao (Natural / Online (Natural) / Neural / Premium / Enhanced)
    const tier1Keywords = [
      "online (natural)",
      "natural",
      "neural",
      "premium",
      "enhanced"
    ];
    const tier1 =
      findByKeywords(orderedPrimary, tier1Keywords) ||
      findByKeywords(allEn, tier1Keywords);
    if (tier1) return tier1;

    // Bậc 2: Giọng Google US / UK Female
    const tier2Keywords = ["google us english", "google uk english female"];
    const tier2 =
      findByKeywords(orderedPrimary, tier2Keywords) ||
      findByKeywords(allEn, tier2Keywords);
    if (tier2) return tier2;

    // Bậc 3: Giọng tự nhiên trên macOS / iOS / hệ thống
    const tier3Keywords = ["samantha", "karen", "ava"];
    const tier3 =
      findByKeywords(orderedPrimary, tier3Keywords) ||
      findByKeywords(allEn, tier3Keywords);
    if (tier3) return tier3;

    // Bậc 4: Giọng en-US / en-GB còn lại
    if (orderedPrimary.length > 0) return orderedPrimary[0];

    // Bậc 5: Giọng en-* còn lại
    return allEn[0];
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
   * Đọc to đoạn tiếng Anh bằng giọng tự nhiên nhất, tốc độ 0.89x (chậm) hoặc 1.0x (thường).
   */
  function speakEnglish({ id, text, rate = 1.0, forceRestart = false, onStart, onEnd, onError }) {
    if (!isSynthesisSupported()) {
      if (typeof onError === "function") {
        onError("Trình duyệt này chưa hỗ trợ tính năng đọc phát âm.");
      }
      return;
    }

    if (!text || !text.trim()) return;

    // Bấm lại đúng nút Loa đang phát -> dừng đọc
    if (!forceRestart && activeSpeechId === id && synth.speaking) {
      stopSpeaking();
      return;
    }

    // Luôn ngắt câu đang đọc dở trước khi đọc câu mới
    stopSpeaking();

    // Nếu đang ghi âm thì không đọc đè lên mic
    if (isRecordingActive() || isFallbackListening) {
      stopAllInput({ discardPending: true });
    }

    const utterance = new SpeechSynthesisUtterance(text.trim());
    const voice = pickBestEnglishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || "en-US";
    } else {
      utterance.lang = "en-US";
    }

    // Chế độ chậm dùng 0.89 để mượt và tự nhiên, tránh méo giọng như 0.8x
    const numericRate = Number(rate);
    utterance.rate = numericRate > 0 && numericRate < 1 ? SLOW_SPEECH_RATE : NORMAL_SPEECH_RATE;
    utterance.pitch = NATURAL_SPEECH_PITCH;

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
      if (
        event &&
        event.error &&
        event.error !== "interrupted" &&
        event.error !== "canceled" &&
        typeof onError === "function"
      ) {
        console.error("[Talkie TTS] Lỗi phát âm:", event.error);
        onError("Talkie chưa phát được âm thanh lúc này. Bạn bấm nút Loa thử lại nhé!");
      }
    };

    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utterance);
    } catch (err) {
      activeSpeechId = null;
      activeSpeechCallbacks = null;
      console.error("[Talkie TTS] Ngoại lệ khi phát âm:", err);
      if (typeof onError === "function") {
        onError("Talkie chưa phát được âm thanh lúc này. Bạn thử lại nhé!");
      }
    }
  }

  function getActiveSpeechId() {
    return activeSpeechId;
  }

  // ================= 2. MEDIARECORDER (STT CHÍNH) =================

  let mediaRecorder = null;
  let mediaStream = null;
  let recordedChunks = [];
  let recordingTimerId = null;
  let recordingStartMs = 0;
  let recordingSessionId = 0;
  let activeRecorderCallbacks = null;
  let discardNextRecording = false;

  function isMediaRecorderSupported() {
    return Boolean(
      navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function" &&
        typeof window.MediaRecorder === "function"
    );
  }

  function isRecordingActive() {
    return Boolean(mediaRecorder && mediaRecorder.state === "recording");
  }

  /**
   * Chọn định dạng ghi âm tốt nhất mà thiết bị hỗ trợ:
   * Ưu tiên audio/webm;codecs=opus -> audio/webm -> audio/mp4 (Safari).
   */
  function pickSupportedRecorderMimeType() {
    if (typeof window.MediaRecorder !== "function") return "";
    if (typeof window.MediaRecorder.isTypeSupported !== "function") return "";

    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4"
    ];

    for (let i = 0; i < candidates.length; i++) {
      try {
        if (window.MediaRecorder.isTypeSupported(candidates[i])) {
          return candidates[i];
        }
      } catch (e) {
        // Bỏ qua nếu trình duyệt ném lỗi kiểm tra định dạng
      }
    }
    return "";
  }

  /**
   * Làm sạch chuỗi mimeType trước khi gửi inlineData:
   * Chỉ giữ "audio/webm" hoặc "audio/mp4" (bỏ phần ";codecs=...").
   */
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

  function releaseMediaStream() {
    if (mediaStream) {
      try {
        mediaStream.getTracks().forEach(function (track) {
          track.stop();
        });
      } catch (e) {
        // Bỏ qua lỗi giải phóng track
      }
      mediaStream = null;
    }
  }

  function clearRecordingTimer() {
    if (recordingTimerId) {
      clearInterval(recordingTimerId);
      recordingTimerId = null;
    }
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onloadend = function () {
        const result = typeof reader.result === "string" ? reader.result : "";
        const commaIndex = result.indexOf(",");
        const base64 = commaIndex !== -1 ? result.slice(commaIndex + 1) : result;
        if (!base64) {
          reject(new Error("Empty base64 audio payload"));
          return;
        }
        resolve(base64);
      };
      reader.onerror = function () {
        reject(reader.error || new Error("FileReader error"));
      };
      reader.readAsDataURL(blob);
    });
  }

  function stopMediaRecording(options) {
    const discard = Boolean(options && options.discardPending);
    clearRecordingTimer();

    if (!mediaRecorder) {
      releaseMediaStream();
      return;
    }

    discardNextRecording = discard;
    const rec = mediaRecorder;

    if (discard) {
      recordingSessionId += 1;
      const cbs = activeRecorderCallbacks;
      activeRecorderCallbacks = null;
      mediaRecorder = null;
      recordedChunks = [];
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      try {
        if (rec.state !== "inactive") {
          rec.stop();
        }
      } catch (e) {
        // Bỏ qua
      }
      releaseMediaStream();
      if (cbs && typeof cbs.onStateChange === "function") {
        cbs.onStateChange(false, "recorder");
      }
      return;
    }

    try {
      if (rec.state === "recording") {
        rec.stop();
      }
    } catch (e) {
      console.error("[Talkie Micro] Lỗi dừng ghi âm:", e);
      releaseMediaStream();
    }
  }

  async function startMediaRecording({ onAudioReady, onStateChange, onTick, onError }) {
    // Ngắt giọng đọc Bot ngay lập tức khi học sinh bắt đầu nói
    stopSpeaking();
    stopFallbackListening({ discardPending: true });

    const sessionId = ++recordingSessionId;
    discardNextRecording = false;
    recordedChunks = [];
    activeRecorderCallbacks = { onAudioReady, onStateChange, onTick, onError };

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch (err) {
      console.error("[Talkie Micro] Không truy cập được Micro:", err);
      if (sessionId === recordingSessionId) {
        activeRecorderCallbacks = null;
        if (typeof onStateChange === "function") {
          onStateChange(false, "recorder");
        }
        if (typeof onError === "function") {
          onError(MSG_MIC_ERROR);
        }
      }
      return;
    }

    // Nếu người dùng hủy trước khi cấp quyền xong
    if (sessionId !== recordingSessionId) {
      stream.getTracks().forEach(function (t) {
        t.stop();
      });
      return;
    }

    mediaStream = stream;
    const preferredMime = pickSupportedRecorderMimeType();

    let rec;
    try {
      const options = { audioBitsPerSecond: AUDIO_BITRATE_BPS };
      if (preferredMime) {
        options.mimeType = preferredMime;
      }
      rec = new window.MediaRecorder(stream, options);
    } catch (optsErr) {
      // Dự phòng nếu Safari/trình duyệt cũ không chấp nhận audioBitsPerSecond
      try {
        rec = preferredMime
          ? new window.MediaRecorder(stream, { mimeType: preferredMime })
          : new window.MediaRecorder(stream);
      } catch (fallbackErr) {
        console.error("[Talkie Micro] Không khởi tạo được MediaRecorder:", optsErr, fallbackErr);
        releaseMediaStream();
        activeRecorderCallbacks = null;
        if (typeof onStateChange === "function") {
          onStateChange(false, "recorder");
        }
        if (typeof onError === "function") {
          onError(MSG_MIC_ERROR);
        }
        return;
      }
    }

    mediaRecorder = rec;
    recordingStartMs = Date.now();

    rec.ondataavailable = function (event) {
      if (sessionId !== recordingSessionId) return;
      if (event && event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    rec.onerror = function (event) {
      if (sessionId !== recordingSessionId) return;
      console.error("[Talkie Micro] Lỗi trong lúc ghi âm:", event && event.error);
      clearRecordingTimer();
      releaseMediaStream();
      mediaRecorder = null;
      activeRecorderCallbacks = null;
      if (typeof onStateChange === "function") {
        onStateChange(false, "recorder");
      }
      if (typeof onError === "function") {
        onError(MSG_MIC_ERROR);
      }
    };

    rec.onstop = async function () {
      clearRecordingTimer();
      releaseMediaStream();

      const wasDiscarded = discardNextRecording || sessionId !== recordingSessionId;
      const chunksCopy = recordedChunks.slice();
      const elapsedSec = Math.max(1, Math.round((Date.now() - recordingStartMs) / 1000));
      const actualMime = rec.mimeType || preferredMime || "audio/webm";

      if (sessionId === recordingSessionId) {
        mediaRecorder = null;
        activeRecorderCallbacks = null;
      }
      recordedChunks = [];

      if (typeof onStateChange === "function") {
        onStateChange(false, "recorder");
      }

      if (wasDiscarded) return;

      const cleanMime = cleanAudioMimeType(actualMime);
      const blob = new Blob(chunksCopy, { type: cleanMime });

      if (blob.size < 250) {
        if (typeof onError === "function") {
          onError(MSG_MIC_TOO_SHORT);
        }
        return;
      }

      try {
        const base64 = await blobToBase64(blob);
        if (typeof onAudioReady === "function") {
          onAudioReady({
            base64: base64,
            mimeType: cleanMime,
            durationSec: Math.min(elapsedSec, MAX_RECORDING_SECONDS)
          });
        }
      } catch (encodeErr) {
        console.error("[Talkie Micro] Lỗi chuyển âm thanh sang base64:", encodeErr);
        if (typeof onError === "function") {
          onError("Talkie gặp trục trặc nhỏ khi xử lý giọng nói. Bạn bấm Micro nói lại nhé!");
        }
      }
    };

    try {
      rec.start(250);
    } catch (startErr) {
      console.error("[Talkie Micro] Không thể bắt đầu ghi âm:", startErr);
      clearRecordingTimer();
      releaseMediaStream();
      mediaRecorder = null;
      activeRecorderCallbacks = null;
      if (typeof onStateChange === "function") {
        onStateChange(false, "recorder");
      }
      if (typeof onError === "function") {
        onError(MSG_MIC_ERROR);
      }
      return;
    }

    if (typeof onStateChange === "function") {
      onStateChange(true, "recorder");
    }
    if (typeof onTick === "function") {
      onTick(0, MAX_RECORDING_SECONDS);
    }

    recordingTimerId = setInterval(function () {
      if (sessionId !== recordingSessionId || !isRecordingActive()) {
        clearRecordingTimer();
        return;
      }
      const elapsed = Math.floor((Date.now() - recordingStartMs) / 1000);
      if (typeof onTick === "function") {
        onTick(Math.min(elapsed, MAX_RECORDING_SECONDS), MAX_RECORDING_SECONDS);
      }
      if (elapsed >= MAX_RECORDING_SECONDS) {
        stopMediaRecording({ discardPending: false });
      }
    }, 500);
  }

  // ================= 3. FALLBACK WEB SPEECH API (STT) =================

  let recognition = null;
  let isFallbackListening = false;
  let recognitionSessionId = 0;
  let activeFallbackStateChange = null;

  function isWebSpeechSupported() {
    return Boolean(SpeechRecognitionCtor);
  }

  function isRecognitionSupported() {
    return isMediaRecorderSupported() || isWebSpeechSupported();
  }

  function translateWebSpeechError(code) {
    if (code === "aborted") {
      return "";
    }
    if (code === "no-speech") {
      return "Talkie chưa nghe thấy giọng nói. Bạn hãy bấm Micro 🎤 và nói gần mic hơn một chút nhé!";
    }
    console.error("[Talkie Micro] Lỗi nhận diện giọng nói dự phòng:", code);
    return MSG_MIC_ERROR;
  }

  function stopFallbackListening(options) {
    const discardPending = Boolean(options && options.discardPending);
    recognitionSessionId += 1;

    const currentRec = recognition;
    const stateCb = activeFallbackStateChange;
    recognition = null;
    activeFallbackStateChange = null;
    isFallbackListening = false;

    if (currentRec) {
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
      stateCb(false, "webspeech");
    }
  }

  function toggleFallbackWebSpeech({ getCurrentInput, onTranscript, onStateChange, onError }) {
    if (!isWebSpeechSupported()) {
      if (typeof onError === "function") {
        onError(MSG_MIC_ERROR);
      }
      return;
    }

    if (isFallbackListening) {
      stopFallbackListening({ discardPending: false });
      return;
    }

    stopSpeaking();
    stopFallbackListening({ discardPending: true });

    const currentSession = ++recognitionSessionId;
    const baseText =
      typeof getCurrentInput === "function" ? (getCurrentInput() || "").trim() : "";

    const rec = new SpeechRecognitionCtor();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 3;

    recognition = rec;
    activeFallbackStateChange = typeof onStateChange === "function" ? onStateChange : null;

    let finalTranscript = "";

    rec.onstart = function () {
      if (currentSession !== recognitionSessionId) return;
      finalTranscript = "";
      isFallbackListening = true;
      if (typeof onStateChange === "function") {
        onStateChange(true, "webspeech");
      }
    };

    rec.onresult = function (event) {
      if (currentSession !== recognitionSessionId) return;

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
      const msg = translateWebSpeechError(event && event.error);
      if (msg && typeof onError === "function") {
        onError(msg);
      }
    };

    rec.onend = function () {
      if (currentSession !== recognitionSessionId) return;
      isFallbackListening = false;
      recognition = null;
      activeFallbackStateChange = null;
      finalTranscript = "";
      if (typeof onStateChange === "function") {
        onStateChange(false, "webspeech");
      }
    };

    try {
      rec.start();
    } catch (err) {
      if (currentSession === recognitionSessionId) {
        isFallbackListening = false;
        recognition = null;
        activeFallbackStateChange = null;
      }
      if (typeof onStateChange === "function") {
        onStateChange(false, "webspeech");
      }
      console.error("[Talkie Micro] Không thể khởi động Micro dự phòng:", err);
      if (typeof onError === "function") {
        onError(MSG_MIC_ERROR);
      }
    }
  }

  // ================= ĐIỀU PHỐI CHUNG =================

  function stopAllInput(options) {
    stopMediaRecording(options);
    stopFallbackListening(options);
  }

  /**
   * Bấm lần 1: bắt đầu ghi âm (MediaRecorder) hoặc nghe (Web Speech fallback).
   * Bấm lần 2: dừng ghi âm và gửi âm thanh (hoặc dừng Web Speech).
   */
  function toggleVoiceInput(callbacks) {
    if (isMediaRecorderSupported()) {
      if (isRecordingActive()) {
        stopMediaRecording({ discardPending: false });
      } else {
        startMediaRecording(callbacks || {});
      }
      return;
    }

    toggleFallbackWebSpeech(callbacks || {});
  }

  window.ReflexSpeech = {
    VOICE_SENDING_LABEL: "Sending...",
    MAX_RECORDING_SECONDS,
    SLOW_SPEECH_RATE,
    NORMAL_SPEECH_RATE,
    isSynthesisSupported,
    pickBestEnglishVoice,
    speakEnglish,
    stopSpeaking,
    getActiveSpeechId,
    isMediaRecorderSupported,
    isWebSpeechSupported,
    isRecognitionSupported,
    cleanAudioMimeType,
    toggleListening: toggleVoiceInput,
    stopListening: stopAllInput,
    getIsListening: function () {
      return isRecordingActive() || isFallbackListening;
    }
  };
})(window);
