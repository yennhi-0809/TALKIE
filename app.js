/**
 * js/app.js
 * Điều phối giao diện, trạng thái hội thoại 8 lượt, gợi ý trả lời (Hints),
 * góc góp ý của gia sư, cài đặt Gemini API Key và bảng tổng kết phiên học.
 */
(function (window, document) {
  "use strict";

  const MAX_TURNS = 8;
  const AUTO_READ_STORAGE_KEY = "talkie_auto_read_enabled";

  const LEVELS = [
    {
      id: "basic",
      name: "Cơ bản (Lớp 6-7 / A1)",
      badge: "🌱 Cơ bản (Lớp 6-7 / A1)"
    },
    {
      id: "intermediate",
      name: "Trung bình (Lớp 8-9 / A2-B1)",
      badge: "🚀 Trung bình (Lớp 8-9 / A2-B1)"
    }
  ];

  const TOPICS = [
    {
      id: "self-intro",
      emoji: "👋",
      title: "Giới thiệu bản thân",
      englishTitle: "Self-Introduction",
      desc: "Làm quen bạn mới, giới thiệu tên, lớp, quê quán và gia đình.",
      scenario:
        "Bạn là một học sinh quốc tế mới tham gia câu lạc bộ tiếng Anh của trường cấp 2 và đang làm quen với bạn học Việt Nam."
    },
    {
      id: "school-friends",
      emoji: "🏫",
      title: "Trường học & Bạn bè",
      englishTitle: "School & Friends",
      desc: "Kể về môn học yêu thích, thầy cô giáo và hoạt động giờ ra chơi.",
      scenario:
        "Hai người bạn cùng khối đang trò chuyện vui vẻ ở sân trường về các môn học, bài kiểm tra và những người bạn thân."
    },
    {
      id: "favorite-food",
      emoji: "🍕",
      title: "Đồ ăn yêu thích",
      englishTitle: "Favorite Food",
      desc: "Chia sẻ món ăn sáng, đồ ăn vặt hấp dẫn và thói quen ăn uống.",
      scenario:
        "Hai người bạn đang bàn về các món ăn ngon, món ăn truyền thống Việt Nam và đồ ăn vặt yêu thích sau giờ học."
    },
    {
      id: "weekend-hobbies",
      emoji: "🎮",
      title: "Sở thích cuối tuần",
      englishTitle: "Weekend Hobbies",
      desc: "Nói về thể thao, âm nhạc, đọc truyện, xem phim hay chơi game.",
      scenario:
        "Trò chuyện hào hứng về cách thư giãn vào ngày nghỉ cuối tuần, các môn thể thao, bộ phim hoặc sở thích cá nhân."
    },
    {
      id: "going-shopping",
      emoji: "🛍️",
      title: "Đi mua sắm",
      englishTitle: "Going Shopping",
      desc: "Thực hành hỏi giá, chọn màu sắc, kích cỡ và mua đồ dùng/quà tặng.",
      scenario:
        "Bạn đóng vai nhân viên bán hàng thân thiện tại một cửa hàng quần áo & quà lưu niệm đang tư vấn nhiệt tình cho học sinh."
    },
    {
      id: "asking-directions",
      emoji: "🗺️",
      title: "Hỏi đường",
      englishTitle: "Asking for Directions",
      desc: "Tập hỏi và chỉ đường tới nhà sách, công viên, rạp chiếu phim, trạm xe.",
      scenario:
        "Bạn đóng vai một du khách nước ngoài lịch sự đang hỏi đường học sinh (hoặc cùng học sinh tìm đường) tới các địa điểm quen thuộc trong thành phố."
    }
  ];

  // Trạng thái ứng dụng
  const state = {
    selectedLevelId: "basic",
    selectedTopicId: "self-intro",
    sessionToken: 0,
    isBusy: false,
    completedTurns: 0,
    systemInstruction: "",
    apiContents: [],
    reviewItems: [],
    currentHints: [],
    hintsExpanded: false,
    preferredSpeechRate: 1.0,
    autoReadEnabled: true,
    botMsgSeq: 0,
    pendingRetryFn: null,
    pendingStartAfterKeySave: false,
    autoSummaryOpenedForSession: false
  };

  // Tham chiếu phần tử DOM
  const els = {};

  function cacheElements() {
    els.apiStatusPill = document.getElementById("api-status-pill");
    els.apiStatusText = document.getElementById("api-status-text");
    els.openSettingsBtn = document.getElementById("open-settings-btn");

    // Màn hình Khởi đầu
    els.setupScreen = document.getElementById("setup-screen");
    els.levelGrid = document.getElementById("level-grid");
    els.topicGrid = document.getElementById("topic-grid");
    els.startChatBtn = document.getElementById("start-chat-btn");

    // Màn hình Chat
    els.chatScreen = document.getElementById("chat-screen");
    els.backToSetupBtn = document.getElementById("back-to-setup-btn");
    els.activeTopicBadge = document.getElementById("active-topic-badge");
    els.activeLevelBadge = document.getElementById("active-level-badge");
    els.turnCounterText = document.getElementById("turn-counter-text");
    els.starsTrack = document.getElementById("stars-track");
    els.autoReadToggle = document.getElementById("auto-read-toggle");
    els.finishSessionBtn = document.getElementById("finish-session-btn");
    els.chatMessages = document.getElementById("chat-messages");

    // Lỗi trong chat
    els.chatErrorBanner = document.getElementById("chat-error-banner");
    els.chatErrorMessage = document.getElementById("chat-error-message");
    els.retryTurnBtn = document.getElementById("retry-turn-btn");
    els.dismissErrorBtn = document.getElementById("dismiss-error-btn");

    // Hints
    els.toggleHintsBtn = document.getElementById("toggle-hints-btn");
    els.hintsChevron = document.getElementById("hints-chevron");
    els.hintsDrawer = document.getElementById("hints-drawer");
    els.hintsList = document.getElementById("hints-list");

    // Nhập liệu & Micro
    els.chatComposer = document.getElementById("chat-composer");
    els.speechNotice = document.getElementById("speech-notice");
    els.micBtn = document.getElementById("mic-btn");
    els.studentInput = document.getElementById("student-input");
    els.sendBtn = document.getElementById("send-btn");

    // Modal Cài đặt API Key
    els.settingsModal = document.getElementById("settings-modal");
    els.closeSettingsBtn = document.getElementById("close-settings-btn");
    els.apiKeyInput = document.getElementById("api-key-input");
    els.toggleKeyVisibilityBtn = document.getElementById("toggle-key-visibility-btn");
    els.detectedKeyBadge = document.getElementById("detected-key-badge");
    els.connectionTestResult = document.getElementById("connection-test-result");
    els.clearKeyBtn = document.getElementById("clear-key-btn");
    els.testConnectionBtn = document.getElementById("test-connection-btn");
    els.saveKeyBtn = document.getElementById("save-key-btn");

    // Modal Tổng kết
    els.summaryModal = document.getElementById("summary-modal");
    els.closeSummaryBtn = document.getElementById("close-summary-btn");
    els.summaryTrophy = document.getElementById("summary-trophy");
    els.summarySubtitle = document.getElementById("summary-subtitle");
    els.summaryTopicName = document.getElementById("summary-topic-name");
    els.summaryLevelName = document.getElementById("summary-level-name");
    els.summaryTurnScore = document.getElementById("summary-turn-score");
    els.summaryReviewList = document.getElementById("summary-review-list");
    els.reviewChatBtn = document.getElementById("review-chat-btn");
    els.newTopicBtn = document.getElementById("new-topic-btn");
  }

  function getSelectedLevel() {
    return LEVELS.find((l) => l.id === state.selectedLevelId) || LEVELS[0];
  }

  function getSelectedTopic() {
    return TOPICS.find((t) => t.id === state.selectedTopicId) || TOPICS[0];
  }

  // ==================== RENDER MÀN HÌNH KHỞI ĐẦU ====================

  function renderTopicCards() {
    els.topicGrid.innerHTML = "";
    TOPICS.forEach((topic) => {
      const isSelected = topic.id === state.selectedTopicId;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "topic-card" + (isSelected ? " is-selected" : "");
      card.setAttribute("role", "radio");
      card.setAttribute("aria-checked", isSelected ? "true" : "false");
      card.dataset.topicId = topic.id;

      const emojiBox = document.createElement("div");
      emojiBox.className = "topic-emoji";
      emojiBox.setAttribute("aria-hidden", "true");
      emojiBox.textContent = topic.emoji;

      const titleEl = document.createElement("div");
      titleEl.className = "topic-title";
      titleEl.textContent = topic.title;

      const enEl = document.createElement("div");
      enEl.className = "topic-en";
      enEl.textContent = topic.englishTitle;

      const descEl = document.createElement("p");
      descEl.className = "topic-desc";
      descEl.textContent = topic.desc;

      const checkEl = document.createElement("span");
      checkEl.className = "check-circle";
      checkEl.setAttribute("aria-hidden", "true");
      checkEl.textContent = "✓";

      card.appendChild(emojiBox);
      card.appendChild(titleEl);
      card.appendChild(enEl);
      card.appendChild(descEl);
      card.appendChild(checkEl);

      card.addEventListener("click", function () {
        selectTopic(topic.id);
      });

      els.topicGrid.appendChild(card);
    });
  }

  function selectLevel(levelId) {
    state.selectedLevelId = levelId;
    const cards = els.levelGrid.querySelectorAll(".level-card");
    cards.forEach((card) => {
      const active = card.dataset.levelId === levelId;
      card.classList.toggle("is-selected", active);
      card.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  function selectTopic(topicId) {
    state.selectedTopicId = topicId;
    const cards = els.topicGrid.querySelectorAll(".topic-card");
    cards.forEach((card) => {
      const active = card.dataset.topicId === topicId;
      card.classList.toggle("is-selected", active);
      card.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  // ==================== QUẢN LÝ CÀI ĐẶT API KEY ====================

  function refreshTopbarApiStatus() {
    const savedKey = window.ReflexAPI.getSavedApiKey();
    const info = window.ReflexAPI.detectKeyType(savedKey);

    if (info.valid) {
      els.apiStatusPill.classList.remove("is-missing");
      els.apiStatusPill.classList.add("is-ready");
      els.apiStatusText.textContent =
        info.type === "proxy" ? "Sẵn sàng (Mặc định)" : "Đã lưu: AI Studio";
    } else {
      els.apiStatusPill.classList.remove("is-ready");
      els.apiStatusPill.classList.add("is-missing");
      els.apiStatusText.textContent = "Khóa API chưa hợp lệ";
    }
  }

  function updateDetectedKeyBadge(rawKey) {
    const info = window.ReflexAPI.detectKeyType(rawKey);
    els.detectedKeyBadge.className = "detected-badge";

    if (info.type === "proxy") {
      els.detectedKeyBadge.classList.add("is-valid");
      els.detectedKeyBadge.textContent = "Mặc định (Talkie Proxy — không cần khóa)";
    } else if (info.valid) {
      els.detectedKeyBadge.classList.add("is-valid");
      els.detectedKeyBadge.textContent = info.label;
    } else {
      els.detectedKeyBadge.classList.add("is-invalid");
      els.detectedKeyBadge.textContent = "Sai tiền tố (cần AIza... hoặc AQ....)";
    }
  }

  function showConnectionResult(type, message) {
    els.connectionTestResult.className = "connection-result";
    if (!message) {
      els.connectionTestResult.classList.add("is-hidden");
      els.connectionTestResult.textContent = "";
      return;
    }
    if (type === "success") {
      els.connectionTestResult.classList.add("is-success");
    } else if (type === "loading") {
      els.connectionTestResult.classList.add("is-loading");
    } else {
      els.connectionTestResult.classList.add("is-error");
    }
    els.connectionTestResult.textContent = message;
  }

  function openSettingsModal(promptMessage) {
    const savedKey = window.ReflexAPI.getSavedApiKey();
    els.apiKeyInput.value = savedKey;
    els.apiKeyInput.type = "password";
    els.toggleKeyVisibilityBtn.textContent = "👁️";
    updateDetectedKeyBadge(savedKey);

    if (promptMessage) {
      showConnectionResult("loading", promptMessage);
    } else {
      showConnectionResult("", "");
    }

    els.settingsModal.classList.remove("is-hidden");
    setTimeout(() => {
      els.apiKeyInput.focus();
    }, 60);
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add("is-hidden");
    state.pendingStartAfterKeySave = false;
  }

  async function handleTestConnection() {
    const rawKey = els.apiKeyInput.value.trim();
    const info = window.ReflexAPI.detectKeyType(rawKey);
    if (!info.valid) {
      showConnectionResult("error", "❌ " + info.error);
      return;
    }

    els.testConnectionBtn.disabled = true;
    els.saveKeyBtn.disabled = true;
    showConnectionResult(
      "loading",
      `⏳ Đang kiểm tra kết nối tới ${info.label} (mô hình ${window.ReflexAPI.MODEL_NAME})...`
    );

    try {
      const res = await window.ReflexAPI.testApiConnection(rawKey);
      showConnectionResult(
        "success",
        `✅ Kết nối thành công với ${res.keyInfo.label}! Bạn có thể bấm "Lưu khóa API" để bắt đầu học.`
      );
    } catch (err) {
      showConnectionResult("error", "❌ " + (err.message || "Kiểm tra kết nối thất bại."));
    } finally {
      els.testConnectionBtn.disabled = false;
      els.saveKeyBtn.disabled = false;
    }
  }

  function handleSaveApiKey() {
    const rawKey = els.apiKeyInput.value.trim();
    const info = window.ReflexAPI.detectKeyType(rawKey);
    if (!info.valid) {
      showConnectionResult("error", "❌ " + info.error);
      return;
    }

    window.ReflexAPI.saveApiKey(rawKey);
    refreshTopbarApiStatus();
    showConnectionResult(
      "success",
      info.type === "proxy"
        ? "✅ Đã chuyển sang chế độ dùng máy chủ mặc định (Talkie Proxy)!"
        : `✅ Đã lưu khóa (${info.label}) vào trình duyệt!`
    );

    const shouldAutoStart = state.pendingStartAfterKeySave;
    setTimeout(() => {
      closeSettingsModal();
      if (shouldAutoStart) {
        startNewSession();
      }
    }, 380);
  }

  function handleClearApiKey() {
    window.ReflexAPI.clearApiKey();
    els.apiKeyInput.value = "";
    updateDetectedKeyBadge("");
    refreshTopbarApiStatus();
    showConnectionResult("loading", "🗑️ Đã xóa khóa API khỏi trình duyệt.");
  }

  // ==================== TIẾN ĐỘ 8 NGÔI SAO & HINTS ====================

  function initStarsTrack() {
    els.starsTrack.innerHTML = "";
    for (let i = 1; i <= MAX_TURNS; i++) {
      const star = document.createElement("span");
      star.className = "star-item";
      star.dataset.starIndex = String(i);
      star.textContent = "★";
      els.starsTrack.appendChild(star);
    }
    updateProgressUI();
  }

  function updateProgressUI() {
    const capped = Math.min(state.completedTurns, MAX_TURNS);
    els.turnCounterText.textContent = `${capped} / ${MAX_TURNS} lượt`;
    const stars = els.starsTrack.querySelectorAll(".star-item");
    stars.forEach((star, idx) => {
      star.classList.toggle("is-earned", idx < capped);
    });
  }

  function setHintsExpanded(expanded) {
    state.hintsExpanded = Boolean(expanded);
    els.hintsDrawer.classList.toggle("is-hidden", !state.hintsExpanded);
    els.toggleHintsBtn.setAttribute("aria-expanded", state.hintsExpanded ? "true" : "false");
    els.hintsChevron.textContent = state.hintsExpanded ? "▴ Ẩn gợi ý" : "▾ Hiện gợi ý";
  }

  function renderHints(hintsArray) {
    state.currentHints = Array.isArray(hintsArray) ? hintsArray.slice(0, 2) : [];
    els.hintsList.innerHTML = "";

    if (state.currentHints.length === 0) {
      const emptyNote = document.createElement("div");
      emptyNote.className = "hints-tip";
      emptyNote.textContent = "Gợi ý sẽ xuất hiện ngay sau khi Talkie đặt câu hỏi.";
      els.hintsList.appendChild(emptyNote);
      return;
    }

    state.currentHints.forEach((hintText) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hint-chip";

      const spanText = document.createElement("span");
      spanText.textContent = `“${hintText}”`;

      const useTag = document.createElement("span");
      useTag.className = "hint-use-tag";
      useTag.textContent = "+ Điền mẫu";

      btn.appendChild(spanText);
      btn.appendChild(useTag);

      btn.addEventListener("click", function () {
        els.studentInput.value = hintText;
        autoResizeTextarea();
        els.studentInput.focus();
      });

      els.hintsList.appendChild(btn);
    });
  }

  // ==================== BONG BÓNG TIN NHẮN & TYPING ====================

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    });
  }

  function createTypingIndicatorRow() {
    const row = document.createElement("div");
    row.className = "msg-row is-bot typing-row";

    const avatar = document.createElement("div");
    avatar.className = "bot-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "🌞";

    const box = document.createElement("div");
    box.className = "typing-indicator";
    box.setAttribute("aria-label", "Gia sư Talkie đang soạn phản hồi");

    for (let i = 0; i < 3; i++) {
      const dot = document.createElement("span");
      dot.className = "typing-dot";
      box.appendChild(dot);
    }

    row.appendChild(avatar);
    row.appendChild(box);
    return row;
  }

  /**
   * Tạo bong bóng tin nhắn của Bot kèm:
   * - Nút Loa phát âm tiếng Anh (speechSynthesis)
   * - Nút chọn nhanh tốc độ 0.8x (chậm) và 1.0x (bình thường)
   * - Nút "Xem dịch" để ẩn/hiện bản dịch tiếng Việt ngay bên dưới
   */
  function appendBotMessage({ reply, translation }) {
    state.botMsgSeq += 1;
    const messageId = `bot-msg-${state.sessionToken}-${state.botMsgSeq}`;
    let messageRate = state.preferredSpeechRate;

    const row = document.createElement("div");
    row.className = "msg-row is-bot";

    const avatar = document.createElement("div");
    avatar.className = "bot-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "🌞";

    const wrap = document.createElement("div");
    wrap.className = "bot-bubble-wrap";

    const bubble = document.createElement("div");
    bubble.className = "bot-bubble";

    const englishP = document.createElement("p");
    englishP.className = "bot-english-text";
    englishP.textContent = reply;
    bubble.appendChild(englishP);

    // Thanh điều khiển âm thanh & dịch
    const controls = document.createElement("div");
    controls.className = "bot-controls";

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "speak-btn";
    speakBtn.dataset.speechId = messageId;
    speakBtn.innerHTML = '<span aria-hidden="true">🔊</span> <span class="speak-label">Nghe</span>';

    // Cụm chọn tốc độ 0.8x | 1.0x
    const speedSwitch = document.createElement("div");
    speedSwitch.className = "speed-switch";
    speedSwitch.setAttribute("role", "group");
    speedSwitch.setAttribute("aria-label", "Chọn tốc độ đọc tiếng Anh");

    const btnSlow = document.createElement("button");
    btnSlow.type = "button";
    btnSlow.className = "speed-option-btn" + (messageRate === 0.8 ? " is-active" : "");
    btnSlow.textContent = "0.8x";
    btnSlow.title = "Đọc chậm (0.8x) dễ nghe";

    const btnNormal = document.createElement("button");
    btnNormal.type = "button";
    btnNormal.className = "speed-option-btn" + (messageRate === 1.0 ? " is-active" : "");
    btnNormal.textContent = "1.0x";
    btnNormal.title = "Đọc tốc độ bình thường (1.0x)";

    function triggerSpeak(forceRestart) {
      // Xóa trạng thái is-speaking trên mọi nút khác
      document.querySelectorAll(".speak-btn.is-speaking").forEach((el) => {
        if (el !== speakBtn) {
          el.classList.remove("is-speaking");
          const lbl = el.querySelector(".speak-label");
          if (lbl) lbl.textContent = "Nghe";
        }
      });

      window.ReflexSpeech.speakEnglish({
        id: messageId,
        text: reply,
        rate: messageRate,
        forceRestart: Boolean(forceRestart),
        onStart: function () {
          speakBtn.classList.add("is-speaking");
          const lbl = speakBtn.querySelector(".speak-label");
          if (lbl) lbl.textContent = "Đang đọc...";
        },
        onEnd: function () {
          speakBtn.classList.remove("is-speaking");
          const lbl = speakBtn.querySelector(".speak-label");
          if (lbl) lbl.textContent = "Nghe";
        },
        onError: function (errMsg) {
          showSpeechNotice(errMsg, "warning");
        }
      });
    }

    speakBtn.addEventListener("click", function () {
      triggerSpeak(false);
    });

    btnSlow.addEventListener("click", function () {
      messageRate = 0.8;
      state.preferredSpeechRate = 0.8;
      btnSlow.classList.add("is-active");
      btnNormal.classList.remove("is-active");
      // Phát luôn ở tốc độ 0.8x để học sinh nghe rõ ngay khi bấm
      triggerSpeak(true);
    });

    btnNormal.addEventListener("click", function () {
      messageRate = 1.0;
      state.preferredSpeechRate = 1.0;
      btnNormal.classList.add("is-active");
      btnSlow.classList.remove("is-active");
      if (window.ReflexSpeech.getActiveSpeechId() === messageId) {
        triggerSpeak(true);
      }
    });

    speedSwitch.appendChild(btnSlow);
    speedSwitch.appendChild(btnNormal);

    controls.appendChild(speakBtn);
    controls.appendChild(speedSwitch);

    // Nút Xem dịch tiếng Việt
    if (translation) {
      const transBtn = document.createElement("button");
      transBtn.type = "button";
      transBtn.className = "translate-toggle-btn";
      transBtn.textContent = "🌐 Xem dịch";

      const transBox = document.createElement("div");
      transBox.className = "bot-translation-box is-hidden";
      transBox.textContent = translation;

      transBtn.addEventListener("click", function () {
        const isHidden = transBox.classList.toggle("is-hidden");
        transBtn.classList.toggle("is-open", !isHidden);
        transBtn.textContent = isHidden ? "🌐 Xem dịch" : "🌐 Ẩn dịch";
        if (!isHidden) {
          scrollToBottom();
        }
      });

      controls.appendChild(transBtn);
      bubble.appendChild(controls);
      bubble.appendChild(transBox);
    } else {
      bubble.appendChild(controls);
    }

    wrap.appendChild(bubble);
    row.appendChild(avatar);
    row.appendChild(wrap);
    els.chatMessages.appendChild(row);
    scrollToBottom();

    // Tự động đọc câu tiếng Anh mới của Talkie nếu nút gạt "Tự động đọc" đang BẬT
    if (state.autoReadEnabled) {
      triggerSpeak(true);
    }
  }

  /**
   * Tạo bong bóng tin nhắn của Học sinh + Hộp màu pastel "Góc góp ý của gia sư" ngay bên dưới.
   */
  function appendStudentMessage(studentText) {
    const row = document.createElement("div");
    row.className = "msg-row is-student";

    const bubble = document.createElement("div");
    bubble.className = "student-bubble";
    bubble.textContent = studentText;

    const feedbackBox = document.createElement("div");
    feedbackBox.className = "tutor-feedback-box is-pending";

    const feedbackTitle = document.createElement("div");
    feedbackTitle.className = "tutor-feedback-title";
    feedbackTitle.textContent = "✨ Góc góp ý của gia sư";

    const feedbackContent = document.createElement("p");
    feedbackContent.className = "tutor-feedback-content";
    feedbackContent.textContent = "Đang xem và nhận xét câu tiếng Anh của bạn...";

    feedbackBox.appendChild(feedbackTitle);
    feedbackBox.appendChild(feedbackContent);

    row.appendChild(bubble);
    row.appendChild(feedbackBox);
    els.chatMessages.appendChild(row);
    scrollToBottom();

    return {
      row,
      updateFeedback: function (feedbackText) {
        feedbackBox.classList.remove("is-pending");
        feedbackContent.textContent =
          feedbackText ||
          "🌟 Tuyệt lắm! Bạn đã phản xạ đúng ngữ cảnh, hãy tiếp tục phát huy nhé!";
        scrollToBottom();
      }
    };
  }

  // ==================== QUẢN LÝ LỖI & TRẠNG THÁI BẬN ====================

  function setBusyState(busy) {
    state.isBusy = Boolean(busy);
    els.sendBtn.disabled = state.isBusy;
    els.studentInput.disabled = state.isBusy;
  }

  function showChatError(message, retryCallback) {
    state.pendingRetryFn = typeof retryCallback === "function" ? retryCallback : null;
    els.chatErrorMessage.textContent = message;
    els.retryTurnBtn.classList.toggle("is-hidden", !state.pendingRetryFn);
    els.chatErrorBanner.classList.remove("is-hidden");
  }

  function hideChatError() {
    state.pendingRetryFn = null;
    els.chatErrorBanner.classList.add("is-hidden");
  }

  // ==================== LUỒNG PHIÊN HỘI THOẠI ====================

  function startNewSession() {
    const apiKey = window.ReflexAPI.getSavedApiKey();
    const keyInfo = window.ReflexAPI.detectKeyType(apiKey);

    if (!keyInfo.valid) {
      state.pendingStartAfterKeySave = true;
      openSettingsModal(
        "🔑 Hãy nhập và lưu Gemini API Key (AIza... hoặc AQ....) để bắt đầu luyện phản xạ cùng Talkie nhé!"
      );
      return;
    }

    window.ReflexSpeech.stopSpeaking();
    window.ReflexSpeech.stopListening();

    const level = getSelectedLevel();
    const topic = getSelectedTopic();

    state.sessionToken += 1;
    state.completedTurns = 0;
    state.apiContents = [];
    state.reviewItems = [];
    state.currentHints = [];
    state.botMsgSeq = 0;
    state.autoSummaryOpenedForSession = false;
    state.systemInstruction = window.ReflexAPI.buildSystemInstruction(level, topic);

    // Cập nhật giao diện Header phòng chat
    els.activeTopicBadge.textContent = `${topic.emoji} ${topic.title}`;
    els.activeLevelBadge.textContent = level.badge;
    els.chatMessages.innerHTML = "";
    els.studentInput.value = "";
    autoResizeTextarea();
    hideChatError();
    setHintsExpanded(false);
    renderHints([]);
    initStarsTrack();

    // Chuyển màn hình
    els.setupScreen.classList.add("is-hidden");
    els.chatScreen.classList.remove("is-hidden");

    // Kiểm tra hỗ trợ Micro để hiển thị thông báo nhẹ nếu cần
    checkInitialMicrophoneSupport();

    // Gọi lượt mở đầu của Bot
    requestBotOpeningTurn(state.sessionToken, level, topic);
  }

  async function requestBotOpeningTurn(token, level, topic) {
    hideChatError();
    setBusyState(true);

    const typingRow = createTypingIndicatorRow();
    els.chatMessages.appendChild(typingRow);
    scrollToBottom();

    const startTriggerText = `[START_SESSION] Bạn là Talkie. Hãy mở đầu cuộc trò chuyện nhập vai chủ đề "${topic.title}" (${topic.englishTitle}) ở trình độ "${level.name}" bằng 1 lời chào ngắn gọn, tươi vui (tự xưng là Talkie) và 1 câu hỏi mở đầu tiên đúng chủ đề. Đặt trường "feedback" là chuỗi rỗng "".`;

    const initialContents = [
      {
        role: "user",
        parts: [{ text: startTriggerText }]
      }
    ];

    try {
      const apiKey = window.ReflexAPI.getSavedApiKey();
      const result = await window.ReflexAPI.sendChatTurn({
        apiKey,
        systemInstruction: state.systemInstruction,
        contents: initialContents
      });

      if (token !== state.sessionToken) return;

      typingRow.remove();

      state.apiContents.push(
        { role: "user", parts: [{ text: startTriggerText }] },
        { role: "model", parts: [{ text: JSON.stringify(result) }] }
      );

      appendBotMessage({
        reply: result.reply,
        translation: result.translation
      });

      renderHints(result.hints);
    } catch (err) {
      if (token !== state.sessionToken) return;
      typingRow.remove();
      showChatError(err.message || "Không thể khởi tạo lời chào từ Bot.", function () {
        requestBotOpeningTurn(token, level, topic);
      });
    } finally {
      if (token === state.sessionToken) {
        setBusyState(false);
        els.studentInput.focus();
      }
    }
  }

  async function submitStudentTurn(rawText) {
    const studentText = (rawText || "").trim();
    if (!studentText || state.isBusy) return;

    const apiKey = window.ReflexAPI.getSavedApiKey();
    const keyInfo = window.ReflexAPI.detectKeyType(apiKey);
    if (!keyInfo.valid) {
      openSettingsModal("🔑 Khóa API chưa hợp lệ. Vui lòng kiểm tra lại khóa của bạn nhé!");
      return;
    }

    // Dừng ngay Micro (hủy mọi kết quả trễ) và xóa trắng ô nhập liệu ngay khi bấm Gửi / Enter
    window.ReflexSpeech.stopListening({ discardPending: true });
    window.ReflexSpeech.stopSpeaking();
    hideChatError();

    const currentToken = state.sessionToken;
    setBusyState(true);

    els.studentInput.value = "";
    autoResizeTextarea();

    const studentMsgHandle = appendStudentMessage(studentText);
    const typingRow = createTypingIndicatorRow();
    els.chatMessages.appendChild(typingRow);
    scrollToBottom();

    const candidateContents = state.apiContents.concat([
      {
        role: "user",
        parts: [{ text: studentText }]
      }
    ]);

    try {
      const result = await window.ReflexAPI.sendChatTurn({
        apiKey,
        systemInstruction: state.systemInstruction,
        contents: candidateContents
      });

      if (currentToken !== state.sessionToken) return;

      typingRow.remove();

      // Lưu chính thức vào lịch sử hội thoại
      state.apiContents.push(
        { role: "user", parts: [{ text: studentText }] },
        { role: "model", parts: [{ text: JSON.stringify(result) }] }
      );

      const finalFeedback =
        result.feedback ||
        "🌟 Tuyệt lắm! Câu trả lời của bạn rất đúng ngữ cảnh.";

      studentMsgHandle.updateFeedback(finalFeedback);

      // Ghi nhận vào sổ tay ôn tập cuối phiên
      state.completedTurns += 1;
      state.reviewItems.push({
        turnNumber: state.completedTurns,
        studentText: studentText,
        feedback: finalFeedback
      });
      updateProgressUI();

      // Đảm bảo micro đã tắt và ô nhập trống hoàn toàn sau khi gửi thành công
      window.ReflexSpeech.stopListening({ discardPending: true });
      els.studentInput.value = "";
      autoResizeTextarea();

      // Hiển thị phản hồi tiếp theo của Bot & cập nhật Hints
      appendBotMessage({
        reply: result.reply,
        translation: result.translation
      });
      renderHints(result.hints);

      // Khi hoàn thành đủ 8 lượt mục tiêu -> tự mở bảng tổng kết để học sinh ôn tập
      if (state.completedTurns >= MAX_TURNS && !state.autoSummaryOpenedForSession) {
        state.autoSummaryOpenedForSession = true;
        setTimeout(() => {
          if (currentToken === state.sessionToken) {
            openSummaryModal();
          }
        }, 1450);
      }
    } catch (err) {
      if (currentToken !== state.sessionToken) return;
      typingRow.remove();
      // Xóa bong bóng tạm để không bị trùng khi thử lại và trả lại chữ vào ô nhập
      studentMsgHandle.row.remove();
      if (!els.studentInput.value.trim()) {
        els.studentInput.value = studentText;
        autoResizeTextarea();
      }
      showChatError(err.message || "Gửi tin nhắn thất bại. Bạn hãy thử lại nhé!", function () {
        const textToRetry = els.studentInput.value.trim() || studentText;
        submitStudentTurn(textToRetry);
      });
    } finally {
      if (currentToken === state.sessionToken) {
        setBusyState(false);
        els.studentInput.focus();
      }
    }
  }

  function returnToSetupScreen() {
    window.ReflexSpeech.stopSpeaking();
    window.ReflexSpeech.stopListening();
    state.sessionToken += 1;
    state.isBusy = false;
    closeSummaryModal();
    els.chatScreen.classList.add("is-hidden");
    els.setupScreen.classList.remove("is-hidden");
  }

  // ==================== BẢNG TỔNG KẾT PHIÊN HỌC ====================

  function openSummaryModal() {
    window.ReflexSpeech.stopSpeaking();
    window.ReflexSpeech.stopListening();

    const topic = getSelectedTopic();
    const level = getSelectedLevel();
    const completed = state.completedTurns;

    els.summaryTopicName.textContent = `${topic.emoji} ${topic.title}`;
    els.summaryLevelName.textContent = level.name;
    els.summaryTurnScore.textContent = `${Math.min(completed, MAX_TURNS)} / ${MAX_TURNS} ⭐`;

    if (completed >= MAX_TURNS) {
      els.summaryTrophy.textContent = "🏆";
      els.summarySubtitle.textContent =
        "Xuất sắc! Bạn đã hoàn thành trọn vẹn mục tiêu 8 lượt phản xạ tiếng Anh hôm nay!";
    } else if (completed > 0) {
      els.summaryTrophy.textContent = "🌟";
      els.summarySubtitle.textContent = `Bạn đã hoàn thành ${completed} lượt phản xạ. Cùng ôn lại các góp ý của gia sư Talkie nhé!`;
    } else {
      els.summaryTrophy.textContent = "📒";
      els.summarySubtitle.textContent =
        "Bạn chưa gửi câu trả lời nào trong phiên này. Hãy thử nói hoặc chọn một chủ đề khác nhé!";
    }

    els.summaryReviewList.innerHTML = "";

    if (state.reviewItems.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "empty-review-box";
      emptyBox.textContent =
        "Chưa có câu trả lời nào được ghi nhận trong phiên này. Đừng ngại bấm Gợi ý (Hints) hoặc Micro 🎤 để bắt đầu nói nhé!";
      els.summaryReviewList.appendChild(emptyBox);
    } else {
      state.reviewItems.forEach((item) => {
        const card = document.createElement("div");
        card.className = "review-card";

        const tag = document.createElement("span");
        tag.className = "review-turn-tag";
        tag.textContent = `Lượt ${item.turnNumber}`;

        const studentLine = document.createElement("p");
        studentLine.className = "review-student-line";
        studentLine.textContent = `🗣️ Bạn nói: “${item.studentText}”`;

        const feedbackLine = document.createElement("p");
        feedbackLine.className = "review-feedback-line";
        feedbackLine.textContent = item.feedback;

        card.appendChild(tag);
        card.appendChild(studentLine);
        card.appendChild(feedbackLine);
        els.summaryReviewList.appendChild(card);
      });
    }

    els.summaryModal.classList.remove("is-hidden");
  }

  function closeSummaryModal() {
    els.summaryModal.classList.add("is-hidden");
  }

  // ==================== MICRO & NHẬP LIỆU ====================

  function showSpeechNotice(text, mode) {
    if (!text) {
      els.speechNotice.className = "speech-notice is-hidden";
      els.speechNotice.textContent = "";
      return;
    }

    els.speechNotice.className = "speech-notice";
    if (mode === "listening") {
      els.speechNotice.classList.add("is-listening-notice");
    } else if (mode === "warning") {
      els.speechNotice.classList.add("is-warning-notice");
    }
    els.speechNotice.textContent = text;
  }

  function checkInitialMicrophoneSupport() {
    if (!window.ReflexSpeech.isRecognitionSupported()) {
      els.micBtn.classList.add("is-unsupported");
      showSpeechNotice(
        "💡 Trình duyệt này chưa hỗ trợ thu âm giọng nói (Micro). Bạn vẫn có thể gõ phím bình thường, hoặc mở bằng Google Chrome / Microsoft Edge để luyện nói nhé!",
        "warning"
      );
    } else {
      els.micBtn.classList.remove("is-unsupported");
      showSpeechNotice("", "");
    }
  }

  function handleMicButtonClick() {
    if (state.isBusy) return;

    // Lập tức dừng giọng đọc của Talkie trước khi mở Micro để tránh thu nhầm tiếng Bot
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // Bỏ qua lỗi trình duyệt
      }
    }
    window.ReflexSpeech.stopSpeaking();

    window.ReflexSpeech.toggleListening({
      getCurrentInput: function () {
        return els.studentInput.value;
      },
      onTranscript: function (combinedText) {
        els.studentInput.value = combinedText;
        autoResizeTextarea();
      },
      onStateChange: function (listening) {
        els.micBtn.classList.toggle("is-listening", listening);
        if (listening) {
          showSpeechNotice(
            "🎙️ Đang nghe bạn nói tiếng Anh (en-US)... Hãy nói tự nhiên rồi bấm Gửi (hoặc bấm lại 🎤 để dừng).",
            "listening"
          );
        } else if (
          els.speechNotice.classList.contains("is-listening-notice")
        ) {
          showSpeechNotice("", "");
          els.studentInput.focus();
        }
      },
      onError: function (vietnameseMsg) {
        showSpeechNotice("⚠️ " + vietnameseMsg, "warning");
      }
    });
  }

  function autoResizeTextarea() {
    const el = els.studentInput;
    el.style.height = "auto";
    const targetHeight = Math.min(Math.max(el.scrollHeight, 46), 112);
    el.style.height = targetHeight + "px";
  }

  // ==================== GẮN SỰ KIỆN ====================

  function bindEvents() {
    // Chọn trình độ
    const levelCards = els.levelGrid.querySelectorAll(".level-card");
    levelCards.forEach((card) => {
      card.addEventListener("click", function () {
        selectLevel(card.dataset.levelId);
      });
    });

    // Bắt đầu luyện tập
    els.startChatBtn.addEventListener("click", startNewSession);

    // Nút điều hướng trên phòng Chat
    els.backToSetupBtn.addEventListener("click", returnToSetupScreen);
    els.finishSessionBtn.addEventListener("click", openSummaryModal);

    // Nút gạt "Tự động đọc" (lưu vào localStorage)
    if (els.autoReadToggle) {
      els.autoReadToggle.addEventListener("change", function () {
        state.autoReadEnabled = Boolean(els.autoReadToggle.checked);
        try {
          localStorage.setItem(AUTO_READ_STORAGE_KEY, state.autoReadEnabled ? "true" : "false");
        } catch (e) {
          // Bỏ qua lỗi storage
        }
        if (!state.autoReadEnabled) {
          window.ReflexSpeech.stopSpeaking();
        }
      });
    }

    // Banner lỗi & Thử lại
    els.retryTurnBtn.addEventListener("click", function () {
      const fn = state.pendingRetryFn;
      hideChatError();
      if (typeof fn === "function") {
        fn();
      }
    });
    els.dismissErrorBtn.addEventListener("click", hideChatError);

    // Bật/tắt thanh gợi ý Hints
    els.toggleHintsBtn.addEventListener("click", function () {
      setHintsExpanded(!state.hintsExpanded);
    });

    // Nhập liệu & Gửi tin nhắn
    els.studentInput.addEventListener("input", autoResizeTextarea);
    els.studentInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitStudentTurn(els.studentInput.value);
      }
    });

    els.chatComposer.addEventListener("submit", function (e) {
      e.preventDefault();
      submitStudentTurn(els.studentInput.value);
    });

    // Micro SpeechRecognition
    els.micBtn.addEventListener("click", handleMicButtonClick);

    // Modal Cài đặt API Key
    els.openSettingsBtn.addEventListener("click", function () {
      state.pendingStartAfterKeySave = false;
      openSettingsModal("");
    });
    els.closeSettingsBtn.addEventListener("click", closeSettingsModal);
    els.settingsModal.addEventListener("click", function (e) {
      if (e.target === els.settingsModal) {
        closeSettingsModal();
      }
    });

    els.apiKeyInput.addEventListener("input", function () {
      updateDetectedKeyBadge(els.apiKeyInput.value);
    });

    els.toggleKeyVisibilityBtn.addEventListener("click", function () {
      const isPassword = els.apiKeyInput.type === "password";
      els.apiKeyInput.type = isPassword ? "text" : "password";
      els.toggleKeyVisibilityBtn.textContent = isPassword ? "🙈" : "👁️";
    });

    els.testConnectionBtn.addEventListener("click", handleTestConnection);
    els.saveKeyBtn.addEventListener("click", handleSaveApiKey);
    els.clearKeyBtn.addEventListener("click", handleClearApiKey);

    // Modal Tổng kết phiên học
    els.closeSummaryBtn.addEventListener("click", closeSummaryModal);
    els.reviewChatBtn.addEventListener("click", closeSummaryModal);
    els.newTopicBtn.addEventListener("click", returnToSetupScreen);
    els.summaryModal.addEventListener("click", function (e) {
      if (e.target === els.summaryModal) {
        closeSummaryModal();
      }
    });

    // Phím Escape đóng modal đang mở
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!els.settingsModal.classList.contains("is-hidden")) {
          closeSettingsModal();
        } else if (!els.summaryModal.classList.contains("is-hidden")) {
          closeSummaryModal();
        }
      }
    });
  }

  function loadAutoReadPreference() {
    let enabled = true; // Mặc định BẬT
    try {
      const saved = localStorage.getItem(AUTO_READ_STORAGE_KEY);
      if (saved === "false") {
        enabled = false;
      }
    } catch (e) {
      enabled = true;
    }
    state.autoReadEnabled = enabled;
    if (els.autoReadToggle) {
      els.autoReadToggle.checked = enabled;
    }
  }

  function init() {
    cacheElements();
    loadAutoReadPreference();
    renderTopicCards();
    refreshTopbarApiStatus();
    bindEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window, document);
