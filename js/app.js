/**
 * js/app.js
 * Điều phối SPA 3 màn hình mượt mà (Chọn Lớp -> Chọn Unit HK1/HK2 -> Phòng Chat)
 * kết nối trực tiếp với SGK_DATA (48 Unit Tiếng Anh Lớp 6-9 Global Success),
 * hỗ trợ nút Back / vuốt cạnh điện thoại (history.pushState + popstate),
 * khung Từ khóa Unit, Auto-read, ghi âm với bong bóng "Sending..." và tổng kết 8 lượt.
 */
(function (window, document) {
  "use strict";

  const MAX_TURNS = 8;
  const AUTO_READ_STORAGE_KEY = "talkie_auto_read_enabled";
  const GRADES_ORDER = [6, 7, 8, 9];

  const state = {
    currentScreen: "grade", // "grade" | "unit" | "chat"
    historyDepth: 0,
    selectedGrade: 6,
    selectedSemester: 1,
    selectedUnitId: "g6-u1",
    keywordsExpanded: false,
    hintsExpanded: false,
    sessionToken: 0,
    isBusy: false,
    completedTurns: 0,
    systemInstruction: "",
    apiContents: [],
    reviewItems: [],
    currentHints: [],
    preferredSpeechRate: 1.0,
    autoReadEnabled: true,
    botMsgSeq: 0,
    pendingRetryFn: null,
    autoSummaryOpenedForSession: false
  };

  const els = {};

  function getSgkData() {
    if (typeof SGK_DATA !== "undefined" && SGK_DATA) {
      return SGK_DATA;
    }
    return window.SGK_DATA || {};
  }

  function getGradeObj(gradeNum) {
    const data = getSgkData();
    return data[gradeNum] || data[6] || null;
  }

  function getUnitObj(gradeNum, unitId) {
    const gradeObj = getGradeObj(gradeNum);
    if (!gradeObj || !Array.isArray(gradeObj.units)) return null;
    return (
      gradeObj.units.find(function (u) {
        return u.id === unitId;
      }) || gradeObj.units[0]
    );
  }

  function cacheElements() {
    els.headerContext = document.getElementById("header-context");

    // 3 Màn hình SPA
    els.screenGrade = document.getElementById("screen-grade");
    els.screenUnit = document.getElementById("screen-unit");
    els.screenChat = document.getElementById("screen-chat");

    // Màn 1: Chọn Lớp
    els.gradeGrid = document.getElementById("grade-grid");

    // Màn 2: Chọn Unit
    els.backToGradeBtn = document.getElementById("back-to-grade-btn");
    els.unitScreenTitle = document.getElementById("unit-screen-title");
    els.unitScreenBadge = document.getElementById("unit-screen-badge");
    els.tabSem1 = document.getElementById("tab-sem-1");
    els.tabSem2 = document.getElementById("tab-sem-2");
    els.unitGrid = document.getElementById("unit-grid");

    // Màn 3: Phòng Chat
    els.backToUnitBtn = document.getElementById("back-to-unit-btn");
    els.activeUnitTitle = document.getElementById("active-unit-title");
    els.toggleUnitKeywordsBtn = document.getElementById("toggle-unit-keywords-btn");
    els.unitKeywordsChevron = document.getElementById("unit-keywords-chevron");
    els.unitKeywordsPanel = document.getElementById("unit-keywords-panel");
    els.unitVocabList = document.getElementById("unit-vocab-list");
    els.unitGrammarList = document.getElementById("unit-grammar-list");
    els.unitEverydayList = document.getElementById("unit-everyday-list");

    els.turnCounterText = document.getElementById("turn-counter-text");
    els.starsTrack = document.getElementById("stars-track");
    els.progressBarFill = document.getElementById("progress-bar-fill");
    els.autoReadToggle = document.getElementById("auto-read-toggle");
    els.finishSessionBtn = document.getElementById("finish-session-btn");
    els.chatMessages = document.getElementById("chat-messages");

    // Banner lỗi trong chat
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

  /**
   * Dừng toàn bộ giọng đọc TTS và ghi âm Micro khi chuyển màn hoặc bấm Back.
   */
  function stopAllAudioAndMic() {
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // Bỏ qua lỗi trình duyệt
      }
    }
    if (window.ReflexSpeech) {
      window.ReflexSpeech.stopSpeaking();
      window.ReflexSpeech.stopListening({ discardPending: true });
    }
  }

  // ==================== ĐIỀU HƯỚNG SPA 3 MÀN & HISTORY ====================

  function switchVisibleScreen(targetScreenName, direction) {
    const map = {
      grade: els.screenGrade,
      unit: els.screenUnit,
      chat: els.screenChat
    };

    Object.keys(map).forEach(function (key) {
      const el = map[key];
      if (!el) return;
      el.classList.remove("slide-in-right", "slide-in-left");
      if (key === targetScreenName) {
        el.classList.remove("is-hidden");
        // Reflow nhỏ để tái kích hoạt animation trượt mượt
        void el.offsetWidth;
        if (direction === "forward") {
          el.classList.add("slide-in-right");
        } else if (direction === "back") {
          el.classList.add("slide-in-left");
        }
      } else {
        el.classList.add("is-hidden");
      }
    });

    state.currentScreen = targetScreenName;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showGradeScreen(options) {
    const opts = options || {};
    stopAllAudioAndMic();
    state.sessionToken += 1;
    state.isBusy = false;
    closeSummaryModal();

    switchVisibleScreen("grade", opts.direction || "back");
    if (els.headerContext) {
      els.headerContext.textContent = "Global Success 6–9";
    }

    if (opts.replaceHistory && window.history && window.history.replaceState) {
      window.history.replaceState({ screen: "grade", depth: 0 }, "", window.location.pathname + window.location.search);
      state.historyDepth = 0;
    }
  }

  function showUnitScreen(gradeNum, options) {
    const opts = options || {};
    const gradeObj = getGradeObj(gradeNum);
    if (!gradeObj) return;

    stopAllAudioAndMic();
    state.sessionToken += 1;
    state.isBusy = false;
    closeSummaryModal();

    const changedGrade = state.selectedGrade !== gradeObj.grade;
    state.selectedGrade = gradeObj.grade;
    if (opts.resetSemester || changedGrade) {
      state.selectedSemester = 1; // Mặc định mở Học kỳ 1
    }

    els.unitScreenTitle.textContent = gradeObj.label;
    els.unitScreenBadge.textContent = gradeObj.level || "A1";
    if (els.headerContext) {
      els.headerContext.textContent = `${gradeObj.label} · ${gradeObj.level}`;
    }
    updateSemesterTabUI();
    renderUnitCards();

    switchVisibleScreen("unit", opts.direction || "forward");

    if (opts.pushHistory && window.history && window.history.pushState) {
      state.historyDepth += 1;
      window.history.pushState(
        {
          screen: "unit",
          grade: gradeObj.grade,
          semester: state.selectedSemester,
          depth: state.historyDepth
        },
        "",
        `#grade-${gradeObj.grade}`
      );
    } else if (opts.replaceHistory && window.history && window.history.replaceState) {
      window.history.replaceState(
        {
          screen: "unit",
          grade: gradeObj.grade,
          semester: state.selectedSemester,
          depth: state.historyDepth
        },
        "",
        `#grade-${gradeObj.grade}`
      );
    }
  }

  function showChatScreen(gradeNum, unitId, options) {
    const opts = options || {};
    const gradeObj = getGradeObj(gradeNum);
    const unitObj = getUnitObj(gradeNum, unitId);
    if (!gradeObj || !unitObj) return;

    stopAllAudioAndMic();
    closeSummaryModal();

    state.selectedGrade = gradeObj.grade;
    state.selectedSemester = unitObj.semester || 1;
    state.selectedUnitId = unitObj.id;

    if (opts.pushHistory && window.history && window.history.pushState) {
      state.historyDepth += 1;
      window.history.pushState(
        {
          screen: "chat",
          grade: gradeObj.grade,
          unitId: unitObj.id,
          depth: state.historyDepth
        },
        "",
        `#${unitObj.id}`
      );
    }

    switchVisibleScreen("chat", opts.direction || "forward");
    startUnitConversation(gradeObj, unitObj);
  }

  function navigateBackFromUnit() {
    stopAllAudioAndMic();
    if (state.historyDepth > 0 && window.history) {
      window.history.back();
    } else {
      showGradeScreen({ replaceHistory: true, direction: "back" });
    }
  }

  function navigateBackFromChat() {
    stopAllAudioAndMic();
    closeSummaryModal();
    if (state.historyDepth > 0 && window.history) {
      window.history.back();
    } else {
      showUnitScreen(state.selectedGrade, {
        replaceHistory: true,
        direction: "back",
        resetSemester: false
      });
    }
  }

  function handlePopState(event) {
    stopAllAudioAndMic();
    closeSummaryModal();

    const st = (event && event.state) || { screen: "grade", depth: 0 };
    const nextDepth = typeof st.depth === "number" ? st.depth : 0;
    const dir = nextDepth <= state.historyDepth ? "back" : "forward";
    state.historyDepth = nextDepth;

    if (st.screen === "chat" && st.grade && st.unitId) {
      showChatScreen(st.grade, st.unitId, { pushHistory: false, direction: dir });
    } else if (st.screen === "unit" && st.grade) {
      if (st.semester === 1 || st.semester === 2) {
        state.selectedSemester = st.semester;
      }
      showUnitScreen(st.grade, {
        pushHistory: false,
        direction: dir,
        resetSemester: false
      });
    } else {
      showGradeScreen({ replaceHistory: false, direction: "back" });
    }
  }

  // ==================== MÀN 1: RENDER 4 KHỐI LỚP ====================

  function renderGradeCards() {
    const data = getSgkData();
    els.gradeGrid.innerHTML = "";

    GRADES_ORDER.forEach(function (gradeNum) {
      const gradeObj = data[gradeNum];
      if (!gradeObj) return;

      const unitCount = Array.isArray(gradeObj.units) ? gradeObj.units.length : 12;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "grade-card";
      card.dataset.grade = String(gradeNum);

      const topRow = document.createElement("div");
      topRow.className = "grade-card-top";

      const bigNum = document.createElement("span");
      bigNum.className = "grade-big-num";
      bigNum.textContent = String(gradeNum);

      const levelTag = document.createElement("span");
      levelTag.className = "level-tag";
      levelTag.textContent = gradeObj.level || "A1";

      topRow.appendChild(bigNum);
      topRow.appendChild(levelTag);

      const title = document.createElement("div");
      title.className = "grade-card-title";
      title.textContent = gradeObj.label;

      const meta = document.createElement("div");
      meta.className = "grade-card-meta";
      meta.textContent = `${unitCount} Unit · Học kỳ 1 & 2`;

      card.appendChild(topRow);
      card.appendChild(title);
      card.appendChild(meta);

      card.addEventListener("click", function () {
        showUnitScreen(gradeNum, {
          pushHistory: true,
          direction: "forward",
          resetSemester: true
        });
      });

      els.gradeGrid.appendChild(card);
    });
  }

  // ==================== MÀN 2: RENDER HỌC KỲ & 6 UNIT ====================

  function updateSemesterTabUI() {
    const isSem1 = state.selectedSemester === 1;
    els.tabSem1.classList.toggle("is-active", isSem1);
    els.tabSem1.setAttribute("aria-selected", isSem1 ? "true" : "false");
    els.tabSem2.classList.toggle("is-active", !isSem1);
    els.tabSem2.setAttribute("aria-selected", !isSem1 ? "true" : "false");
  }

  function renderUnitCards() {
    const gradeObj = getGradeObj(state.selectedGrade);
    els.unitGrid.innerHTML = "";
    if (!gradeObj || !Array.isArray(gradeObj.units)) return;

    const units = gradeObj.units.filter(function (u) {
      return Number(u.semester) === Number(state.selectedSemester);
    });

    units.forEach(function (unit) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "unit-card";
      card.dataset.unitId = unit.id;

      const numBox = document.createElement("div");
      numBox.className = "unit-num-box";
      numBox.textContent = String(unit.number).padStart(2, "0");

      const textWrap = document.createElement("div");
      textWrap.className = "unit-card-text";

      const titleEl = document.createElement("div");
      titleEl.className = "unit-card-title";
      titleEl.textContent = unit.title;

      const viEl = document.createElement("div");
      viEl.className = "unit-card-vi";
      viEl.textContent = unit.titleVi;

      textWrap.appendChild(titleEl);
      textWrap.appendChild(viEl);

      card.appendChild(numBox);
      card.appendChild(textWrap);

      card.addEventListener("click", function () {
        showChatScreen(gradeObj.grade, unit.id, {
          pushHistory: true,
          direction: "forward"
        });
      });

      els.unitGrid.appendChild(card);
    });
  }

  // ==================== MÀN 3: TỪ KHÓA UNIT, TIẾN ĐỘ & HINTS ====================

  function setUnitKeywordsExpanded(expanded) {
    state.keywordsExpanded = Boolean(expanded);
    els.unitKeywordsPanel.classList.toggle("is-hidden", !state.keywordsExpanded);
    els.toggleUnitKeywordsBtn.classList.toggle("is-open", state.keywordsExpanded);
    els.toggleUnitKeywordsBtn.setAttribute(
      "aria-expanded",
      state.keywordsExpanded ? "true" : "false"
    );
  }

  function renderUnitKeywords(unitObj) {
    els.unitVocabList.innerHTML = "";
    els.unitGrammarList.innerHTML = "";
    els.unitEverydayList.innerHTML = "";

    const vocab = Array.isArray(unitObj.vocab) ? unitObj.vocab : [];
    vocab.forEach(function (word) {
      const span = document.createElement("span");
      span.className = "vocab-tag";
      span.textContent = word;
      els.unitVocabList.appendChild(span);
    });

    const grammar = Array.isArray(unitObj.grammar) ? unitObj.grammar : [];
    grammar.forEach(function (item) {
      const li = document.createElement("li");
      li.textContent = item;
      els.unitGrammarList.appendChild(li);
    });

    const everyday = Array.isArray(unitObj.everydayEnglish) ? unitObj.everydayEnglish : [];
    everyday.forEach(function (phrase) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "everyday-chip";
      btn.title = "Bấm để chèn nhanh mẫu câu vào ô nhập";
      btn.textContent = `“${phrase}”`;
      btn.addEventListener("click", function () {
        if (state.isBusy) return;
        const cleanPhrase = phrase.replace(/\.\.\./g, "").trim();
        els.studentInput.value = cleanPhrase;
        autoResizeTextarea();
        els.studentInput.focus();
      });
      els.unitEverydayList.appendChild(btn);
    });
  }

  function initStarsTrack() {
    updateProgressUI();
  }

  function updateProgressUI() {
    const capped = Math.min(state.completedTurns, MAX_TURNS);
    const pct = Math.round((capped / MAX_TURNS) * 100);
    els.turnCounterText.textContent = `${capped}/${MAX_TURNS}`;
    if (els.progressBarFill) {
      els.progressBarFill.style.width = `${pct}%`;
    }
    if (els.starsTrack) {
      els.starsTrack.setAttribute("aria-valuenow", String(capped));
    }
  }

  function setHintsExpanded(expanded) {
    state.hintsExpanded = Boolean(expanded);
    els.hintsDrawer.classList.toggle("is-hidden", !state.hintsExpanded);
    els.toggleHintsBtn.setAttribute("aria-expanded", state.hintsExpanded ? "true" : "false");
    els.hintsChevron.textContent = state.hintsExpanded ? "Ẩn" : "Hiện";
  }

  function renderHints(hintsArray) {
    state.currentHints = Array.isArray(hintsArray) ? hintsArray.slice(0, 3) : [];
    els.hintsList.innerHTML = "";

    if (state.currentHints.length === 0) {
      const emptyNote = document.createElement("div");
      emptyNote.className = "hints-empty-note";
      emptyNote.textContent = "Gợi ý sẽ hiển thị sau câu hỏi của Talkie.";
      els.hintsList.appendChild(emptyNote);
      return;
    }

    state.currentHints.forEach(function (hintText) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hint-chip";
      btn.textContent = hintText;

      btn.addEventListener("click", function () {
        if (state.isBusy) return;
        els.studentInput.value = hintText;
        autoResizeTextarea();
        els.studentInput.focus();
      });

      els.hintsList.appendChild(btn);
    });
  }

  // ==================== BONG BÓNG TIN NHẮN & TYPING ====================

  function scrollToBottom() {
    requestAnimationFrame(function () {
      els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    });
  }

  function createTypingIndicatorRow() {
    const row = document.createElement("div");
    row.className = "msg-row is-bot typing-row";

    const box = document.createElement("div");
    box.className = "typing-indicator";
    box.setAttribute("aria-label", "Talkie đang nhập tin nhắn");

    for (let i = 0; i < 3; i++) {
      const dot = document.createElement("span");
      dot.className = "typing-dot";
      box.appendChild(dot);
    }

    row.appendChild(box);
    return row;
  }

  function appendBotMessage({ reply, translation }) {
    state.botMsgSeq += 1;
    const messageId = `bot-msg-${state.sessionToken}-${state.botMsgSeq}`;
    let messageRate = state.preferredSpeechRate;

    const row = document.createElement("div");
    row.className = "msg-row is-bot";

    const bubble = document.createElement("div");
    bubble.className = "bot-bubble";

    const englishP = document.createElement("p");
    englishP.className = "bot-english-text";
    englishP.textContent = reply;
    bubble.appendChild(englishP);

    const controls = document.createElement("div");
    controls.className = "bot-controls";

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "speak-btn";
    speakBtn.dataset.speechId = messageId;
    speakBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg><span class="speak-label">Nghe</span>';

    const speedSwitch = document.createElement("div");
    speedSwitch.className = "speed-switch";
    speedSwitch.setAttribute("role", "group");
    speedSwitch.setAttribute("aria-label", "Chọn tốc độ đọc tiếng Anh");

    const slowRate = window.ReflexSpeech.SLOW_SPEECH_RATE || 0.89;
    const normalRate = window.ReflexSpeech.NORMAL_SPEECH_RATE || 1.0;

    const btnSlow = document.createElement("button");
    btnSlow.type = "button";
    btnSlow.className = "speed-option-btn" + (messageRate < 1 ? " is-active" : "");
    btnSlow.textContent = "0.9x";
    btnSlow.title = "Đọc chậm mượt (0.9x)";

    const btnNormal = document.createElement("button");
    btnNormal.type = "button";
    btnNormal.className = "speed-option-btn" + (messageRate >= 1 ? " is-active" : "");
    btnNormal.textContent = "1.0x";
    btnNormal.title = "Đọc tốc độ bình thường (1.0x)";

    function triggerSpeak(forceRestart) {
      document.querySelectorAll(".speak-btn.is-speaking").forEach(function (el) {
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
          if (lbl) lbl.textContent = "Đang đọc";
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
      messageRate = slowRate;
      state.preferredSpeechRate = slowRate;
      btnSlow.classList.add("is-active");
      btnNormal.classList.remove("is-active");
      triggerSpeak(true);
    });

    btnNormal.addEventListener("click", function () {
      messageRate = normalRate;
      state.preferredSpeechRate = normalRate;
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

    if (translation) {
      const transBtn = document.createElement("button");
      transBtn.type = "button";
      transBtn.className = "translate-toggle-btn";
      transBtn.textContent = "Xem dịch";

      const transBox = document.createElement("div");
      transBox.className = "bot-translation-box is-hidden";
      transBox.textContent = translation;

      transBtn.addEventListener("click", function () {
        const isHidden = transBox.classList.toggle("is-hidden");
        transBtn.classList.toggle("is-open", !isHidden);
        transBtn.textContent = isHidden ? "Xem dịch" : "Ẩn dịch";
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

    row.appendChild(bubble);
    els.chatMessages.appendChild(row);
    scrollToBottom();

    if (state.autoReadEnabled) {
      triggerSpeak(true);
    }
  }

  /**
   * Tạo bong bóng tin nhắn của Học sinh.
   * - Khi đang gửi audio: hiển thị gọn "Sending..." với hiệu ứng mờ nhẹ (.is-sending), không hiện chữ tiếng Việt chờ.
   * - Chỉ hiện hộp góp ý nhỏ bên dưới khi có gợi ý sửa ngắn gọn từ Talkie.
   */
  function appendStudentMessage(initialText, options) {
    const isSendingPlaceholder = Boolean(options && options.isSending);

    const row = document.createElement("div");
    row.className = "msg-row is-student";

    const bubble = document.createElement("div");
    bubble.className = "student-bubble" + (isSendingPlaceholder ? " is-sending" : "");
    bubble.textContent = initialText;

    const feedbackBox = document.createElement("div");
    feedbackBox.className = "tutor-feedback-box is-hidden";

    const feedbackTitle = document.createElement("div");
    feedbackTitle.className = "tutor-feedback-title";
    feedbackTitle.textContent = "Gợi ý nhanh";

    const feedbackContent = document.createElement("p");
    feedbackContent.className = "tutor-feedback-content";

    feedbackBox.appendChild(feedbackTitle);
    feedbackBox.appendChild(feedbackContent);

    row.appendChild(bubble);
    row.appendChild(feedbackBox);
    els.chatMessages.appendChild(row);
    scrollToBottom();

    return {
      row,
      updateStudentText: function (newText) {
        bubble.classList.remove("is-sending");
        bubble.textContent = newText;
        scrollToBottom();
      },
      updateFeedback: function (feedbackText) {
        const trimmed = (feedbackText || "").trim();
        if (trimmed) {
          feedbackContent.textContent = trimmed;
          feedbackBox.classList.remove("is-hidden");
        } else {
          feedbackBox.classList.add("is-hidden");
        }
        scrollToBottom();
      }
    };
  }

  // ==================== QUẢN LÝ LỖI & TRẠNG THÁI BẬN ====================

  function setBusyState(busy) {
    state.isBusy = Boolean(busy);
    els.sendBtn.disabled = state.isBusy;
    els.studentInput.disabled = state.isBusy;
    els.micBtn.disabled = state.isBusy;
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

  // ==================== LUỒNG HỘI THOẠI THEO UNIT SGK ====================

  function startUnitConversation(gradeObj, unitObj) {
    state.sessionToken += 1;
    state.completedTurns = 0;
    state.reviewItems = [];
    state.botMsgSeq = 0;
    state.autoSummaryOpenedForSession = false;
    state.systemInstruction = window.ReflexAPI.buildSystemInstruction(gradeObj, unitObj);

    // Khởi tạo ngữ cảnh mở đầu sạch (chỉ chứa chữ, luân phiên user -> model)
    const contextSeed = `[START_UNIT] Lớp ${gradeObj.grade} (${gradeObj.level}) • Unit ${unitObj.number}: ${unitObj.title} (${unitObj.titleVi}). Bối cảnh: ${unitObj.roleplay}`;
    state.apiContents = [
      { role: "user", parts: [{ text: contextSeed }] },
      { role: "model", parts: [{ text: unitObj.openingQuestion }] }
    ];

    // Tiêu đề: "Lớp X · Unit Y"
    els.activeUnitTitle.textContent = `Lớp ${gradeObj.grade} · Unit ${unitObj.number}`;
    els.activeUnitTitle.title = `Lớp ${gradeObj.grade} · Unit ${unitObj.number}: ${unitObj.title}`;
    if (els.headerContext) {
      els.headerContext.textContent = `Unit ${String(unitObj.number).padStart(2, "0")} · ${unitObj.title}`;
    }
    renderUnitKeywords(unitObj);
    setUnitKeywordsExpanded(false);

    els.chatMessages.innerHTML = "";
    els.studentInput.value = "";
    autoResizeTextarea();
    hideChatError();
    setBusyState(false);
    setHintsExpanded(false);
    initStarsTrack();
    checkInitialMicrophoneSupport();

    // Bắt đầu hội thoại ngay lập tức bằng unit.openingQuestion & unit.starterHints
    appendBotMessage({
      reply: unitObj.openingQuestion,
      translation: ""
    });
    renderHints(unitObj.starterHints || []);
  }

  function commitSuccessfulTurn(currentToken, studentText, result, studentMsgHandle) {
    const cleanFeedback = (result.feedback || "").trim();
    studentMsgHandle.updateFeedback(cleanFeedback);

    // Chỉ lưu phần chữ (transcript/studentText và reply) vào lịch sử
    state.apiContents.push(
      { role: "user", parts: [{ text: studentText }] },
      { role: "model", parts: [{ text: result.reply }] }
    );

    state.completedTurns += 1;
    state.reviewItems.push({
      turnNumber: state.completedTurns,
      studentText: studentText,
      feedback: cleanFeedback || "✓ Câu trả lời tự nhiên, đúng ngữ cảnh bài học."
    });
    updateProgressUI();

    els.studentInput.value = "";
    autoResizeTextarea();

    appendBotMessage({
      reply: result.reply,
      translation: result.translation
    });
    renderHints(result.hints);

    if (state.completedTurns >= MAX_TURNS && !state.autoSummaryOpenedForSession) {
      state.autoSummaryOpenedForSession = true;
      setTimeout(function () {
        if (currentToken === state.sessionToken) {
          openSummaryModal();
        }
      }, 1450);
    }
  }

  async function submitStudentTurn(rawText) {
    const studentText = (rawText || "").trim();
    if (!studentText || state.isBusy) return;

    window.ReflexSpeech.stopListening({ discardPending: true });
    window.ReflexSpeech.stopSpeaking();
    hideChatError();

    const currentToken = state.sessionToken;
    setBusyState(true);

    els.studentInput.value = "";
    autoResizeTextarea();

    const studentMsgHandle = appendStudentMessage(studentText, { isSending: false });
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
        systemInstruction: state.systemInstruction,
        contents: candidateContents
      });

      if (currentToken !== state.sessionToken) return;

      typingRow.remove();
      window.ReflexSpeech.stopListening({ discardPending: true });
      commitSuccessfulTurn(currentToken, studentText, result, studentMsgHandle);
    } catch (err) {
      if (currentToken !== state.sessionToken) return;
      typingRow.remove();
      studentMsgHandle.row.remove();
      if (!els.studentInput.value.trim()) {
        els.studentInput.value = studentText;
        autoResizeTextarea();
      }
      console.error("[Talkie] Lỗi gửi tin nhắn:", err);
      const safeMsg =
        err && err.isUserFriendly
          ? err.message
          : "Talkie đang gặp trục trặc nhỏ. Bạn bấm Thử lại giúp mình nhé.";
      showChatError(safeMsg, function () {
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

  /**
   * Gửi đoạn ghi âm giọng nói với bong bóng tạm "Sending..." gọn gàng (không hiện câu chờ tiếng Việt).
   */
  async function submitStudentAudioTurn({ audioBase64, mimeType, durationSec }) {
    if (!audioBase64 || state.isBusy) return;

    window.ReflexSpeech.stopSpeaking();
    hideChatError();

    const currentToken = state.sessionToken;
    const gradeObj = getGradeObj(state.selectedGrade);
    const unitObj = getUnitObj(state.selectedGrade, state.selectedUnitId);

    setBusyState(true);
    showSpeechNotice("", "");

    const sendingLabel =
      (window.ReflexSpeech && window.ReflexSpeech.VOICE_SENDING_LABEL) || "Sending...";
    const studentMsgHandle = appendStudentMessage(sendingLabel, { isSending: true });
    const typingRow = createTypingIndicatorRow();
    els.chatMessages.appendChild(typingRow);
    scrollToBottom();

    try {
      const result = await window.ReflexAPI.sendAudioTurn({
        systemInstruction: state.systemInstruction,
        historyContents: state.apiContents,
        audioBase64: audioBase64,
        mimeType: mimeType,
        gradeInfo: gradeObj,
        unitInfo: unitObj
      });

      if (currentToken !== state.sessionToken) return;

      typingRow.remove();

      const recognizedTranscript =
        result.transcript && result.transcript.trim()
          ? result.transcript.trim()
          : "(Voice message)";

      studentMsgHandle.updateStudentText(recognizedTranscript);
      commitSuccessfulTurn(currentToken, recognizedTranscript, result, studentMsgHandle);
    } catch (err) {
      if (currentToken !== state.sessionToken) return;
      typingRow.remove();
      studentMsgHandle.row.remove();
      console.error("[Talkie] Lỗi gửi giọng nói:", err);
      const safeMsg =
        err && err.isUserFriendly
          ? err.message
          : "Talkie đang gặp trục trặc nhỏ. Bạn bấm Thử lại giúp mình nhé.";
      showChatError(safeMsg, function () {
        submitStudentAudioTurn({ audioBase64, mimeType, durationSec });
      });
    } finally {
      if (currentToken === state.sessionToken) {
        setBusyState(false);
        els.studentInput.focus();
      }
    }
  }

  // ==================== BẢNG TỔNG KẾT PHIÊN HỌC ====================

  function openSummaryModal() {
    stopAllAudioAndMic();

    const gradeObj = getGradeObj(state.selectedGrade);
    const unitObj = getUnitObj(state.selectedGrade, state.selectedUnitId);
    const completed = state.completedTurns;

    els.summaryTopicName.textContent = unitObj
      ? `Unit ${String(unitObj.number).padStart(2, "0")}: ${unitObj.title}`
      : "—";
    els.summaryLevelName.textContent = gradeObj
      ? `${gradeObj.label} (${gradeObj.level})`
      : "—";
    els.summaryTurnScore.textContent = `${Math.min(completed, MAX_TURNS)}/${MAX_TURNS}`;

    if (completed >= MAX_TURNS) {
      els.summarySubtitle.textContent =
        "Hoàn thành trọn vẹn 8/8 lượt hội thoại cùng Talkie!";
    } else if (completed > 0) {
      els.summarySubtitle.textContent = `Bạn đã nói ${completed}/${MAX_TURNS} lượt trong bài này.`;
    } else {
      els.summarySubtitle.textContent =
        "Bạn chưa gửi câu trả lời nào trong bài này.";
    }

    els.summaryReviewList.innerHTML = "";

    if (state.reviewItems.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "empty-review-box";
      emptyBox.textContent =
        "Chưa có lượt hội thoại nào trong phiên này. Bấm Gợi ý trả lời hoặc nút Micro để bắt đầu nói nhé.";
      els.summaryReviewList.appendChild(emptyBox);
    } else {
      state.reviewItems.forEach(function (item) {
        const card = document.createElement("div");
        card.className = "review-card";

        const tag = document.createElement("span");
        tag.className = "review-turn-tag";
        tag.textContent = `Lượt ${String(item.turnNumber).padStart(2, "0")}`;

        const studentLine = document.createElement("p");
        studentLine.className = "review-student-line";
        studentLine.textContent = `“${item.studentText}”`;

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
        "Chưa mở được Micro. Bạn kiểm tra quyền Micro trên trình duyệt (nên mở bằng Chrome hoặc Safari) rồi thử lại nhé.",
        "warning"
      );
    } else {
      els.micBtn.classList.remove("is-unsupported");
      showSpeechNotice("", "");
    }
  }

  function formatRecordingSeconds(sec) {
    const safe = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${mins}:${rem < 10 ? "0" : ""}${rem}`;
  }

  function showRecordingNotice(elapsed, maxSec) {
    els.speechNotice.className = "speech-notice is-listening-notice";
    els.speechNotice.innerHTML = "";

    const dot = document.createElement("span");
    dot.className = "rec-dot";
    dot.setAttribute("aria-hidden", "true");

    const timer = document.createElement("span");
    timer.className = "rec-timer";
    timer.textContent = `${formatRecordingSeconds(elapsed)} / ${formatRecordingSeconds(maxSec)}`;

    const label = document.createElement("span");
    label.textContent = "Đang ghi âm — Bấm lại Micro để dừng và gửi";

    els.speechNotice.appendChild(dot);
    els.speechNotice.appendChild(timer);
    els.speechNotice.appendChild(label);
  }

  function handleMicButtonClick() {
    if (state.isBusy) return;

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
      onTick: function (elapsed, maxSec) {
        showRecordingNotice(elapsed, maxSec);
      },
      onAudioReady: function (audioPayload) {
        submitStudentAudioTurn({
          audioBase64: audioPayload.base64,
          mimeType: audioPayload.mimeType,
          durationSec: audioPayload.durationSec
        });
      },
      onStateChange: function (active, mode) {
        els.micBtn.classList.toggle("is-listening", active);
        els.micBtn.title = active
          ? mode === "recorder"
            ? "Bấm để dừng và gửi"
            : "Bấm để dừng nghe"
          : "Bấm để nói tiếng Anh";

        if (active && mode === "recorder") {
          els.sendBtn.disabled = true;
          showRecordingNotice(0, window.ReflexSpeech.MAX_RECORDING_SECONDS || 20);
        } else if (active && mode === "webspeech") {
          showSpeechNotice(
            "Đang nghe bạn nói — Nói xong bấm Gửi hoặc bấm lại Micro để dừng.",
            "listening"
          );
        } else {
          if (!state.isBusy) {
            els.sendBtn.disabled = false;
          }
          if (els.speechNotice.classList.contains("is-listening-notice")) {
            showSpeechNotice("", "");
            if (mode === "webspeech") {
              els.studentInput.focus();
            }
          }
        }
      },
      onError: function (vietnameseMsg) {
        if (!state.isBusy) {
          els.sendBtn.disabled = false;
        }
        showSpeechNotice(vietnameseMsg, "warning");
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
    // Điều hướng lùi giữa các màn
    els.backToGradeBtn.addEventListener("click", navigateBackFromUnit);
    els.backToUnitBtn.addEventListener("click", navigateBackFromChat);
    window.addEventListener("popstate", handlePopState);

    // Chuyển tab Học kỳ 1 / Học kỳ 2 trên Màn 2
    [els.tabSem1, els.tabSem2].forEach(function (tabBtn) {
      tabBtn.addEventListener("click", function () {
        const sem = Number(tabBtn.dataset.semester) === 2 ? 2 : 1;
        if (state.selectedSemester === sem) return;
        state.selectedSemester = sem;
        updateSemesterTabUI();
        renderUnitCards();
        if (window.history && window.history.replaceState) {
          window.history.replaceState(
            {
              screen: "unit",
              grade: state.selectedGrade,
              semester: state.selectedSemester,
              depth: state.historyDepth
            },
            "",
            `#grade-${state.selectedGrade}`
          );
        }
      });
    });

    // Mở rộng / thu gọn khung Từ khóa Unit trên Màn 3
    els.toggleUnitKeywordsBtn.addEventListener("click", function () {
      setUnitKeywordsExpanded(!state.keywordsExpanded);
    });

    // Nút Tổng kết phiên học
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

    // Micro
    els.micBtn.addEventListener("click", handleMicButtonClick);

    // Modal Tổng kết
    els.closeSummaryBtn.addEventListener("click", closeSummaryModal);
    els.reviewChatBtn.addEventListener("click", closeSummaryModal);
    els.newTopicBtn.addEventListener("click", navigateBackFromChat);
    els.summaryModal.addEventListener("click", function (e) {
      if (e.target === els.summaryModal) {
        closeSummaryModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!els.summaryModal.classList.contains("is-hidden")) {
          closeSummaryModal();
        }
      }
    });
  }

  function loadAutoReadPreference() {
    let enabled = true;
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
    renderGradeCards();
    bindEvents();

    if (window.history && window.history.replaceState) {
      window.history.replaceState(
        { screen: "grade", depth: 0 },
        "",
        window.location.pathname + window.location.search
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window, document);
