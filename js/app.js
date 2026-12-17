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
  const MIN_TURNS_TO_SCORE = 3;
  const AUTO_READ_STORAGE_KEY = "talkie_auto_read_enabled";
  const THEME_STORAGE_KEY = "talkie-theme";
  const GRADES_ORDER = [6, 7, 8, 9];
  const EXAM_PREP_SECONDS = 30;
  const EXAM_PART2_MAX_SECONDS = 90;

  const EXAMS = [
    {
      id: "mid1",
      tag: "HK1 · Giữa kỳ",
      name: "Giữa học kỳ 1",
      desc: "Ôn bài 1 đến bài 3",
      minUnit: 1,
      maxUnit: 3
    },
    {
      id: "end1",
      tag: "HK1 · Cuối kỳ",
      name: "Cuối học kỳ 1",
      desc: "Ôn bài 1 đến bài 6",
      minUnit: 1,
      maxUnit: 6
    },
    {
      id: "mid2",
      tag: "HK2 · Giữa kỳ",
      name: "Giữa học kỳ 2",
      desc: "Ôn bài 7 đến bài 9",
      minUnit: 7,
      maxUnit: 9
    },
    {
      id: "end2",
      tag: "HK2 · Cuối kỳ",
      name: "Cuối học kỳ 2",
      desc: "Ôn bài 7 đến bài 12",
      minUnit: 7,
      maxUnit: 12
    }
  ];

  const CRITERION_META = {
    pronunciation: { label: "Phát âm", cls: "tag-pronunciation" },
    grammar: { label: "Ngữ pháp", cls: "tag-grammar" },
    lexical: { label: "Từ vựng", cls: "tag-lexical" },
    fluency: { label: "Trôi chảy", cls: "tag-fluency" }
  };

  const state = {
    currentScreen: "grade", // "grade" | "unit" | "chat"
    sessionMode: "practice", // "practice" | "exam"
    historyDepth: 0,
    selectedGrade: 6,
    selectedSemester: 1,
    selectedUnitId: "g6-u1",
    keywordsExpanded: false,
    hintsExpanded: false,
    sessionToken: 0,
    isBusy: false,
    composerLockedForPrep: false,
    completedTurns: 0,
    voiceTurnCount: 0,
    systemInstruction: "",
    apiContents: [],
    turnAssessments: [],
    currentHints: [],
    preferredSpeechRate: 1.0,
    autoReadEnabled: true,
    botMsgSeq: 0,
    miniSpeakSeq: 0,
    pendingRetryFn: null,
    autoSummaryOpenedForSession: false,
    isScoring: false,
    scoredTurnCount: -1,
    lastScorecard: null,
    // Trạng thái & chỉ số cho chế độ Thi nói học kỳ
    examState: null,
    lastExamMainUnitByKey: {},
    questionReadyAt: null,
    reactionCapturedForCurrentQ: false,
    reactionPendingCommit: false,
    reactionTimesSec: [],
    part2WordCount: 0,
    // Các bộ đếm & ghi âm dài Phần 2 cần dọn sạch tuyệt đối khi chuyển trạng thái
    prepTimerId: null,
    speakTimerId: null,
    autoScoreTimerId: null,
    part2Recorder: null,
    part2Stream: null,
    part2LevelMonitor: null,
    part2Chunks: [],
    part2RecSessionId: 0,
    part2DiscardNext: false,
    part2RecStartMs: 0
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
    els.themeToggleBtn = document.getElementById("theme-toggle-btn");

    // 3 Màn hình SPA
    els.screenGrade = document.getElementById("screen-grade");
    els.screenUnit = document.getElementById("screen-unit");
    els.screenChat = document.getElementById("screen-chat");

    // Màn 1: Chọn Lớp
    els.gradeGrid = document.getElementById("grade-grid");

    // Màn 2: Chọn Unit & Thi nói học kỳ
    els.backToGradeBtn = document.getElementById("back-to-grade-btn");
    els.unitScreenTitle = document.getElementById("unit-screen-title");
    els.unitScreenBadge = document.getElementById("unit-screen-badge");
    els.tabSem1 = document.getElementById("tab-sem-1");
    els.tabSem2 = document.getElementById("tab-sem-2");
    els.unitGrid = document.getElementById("unit-grid");
    els.examGrid = document.getElementById("exam-grid");

    // Màn 3: Phòng Chat & Phòng Thi
    els.backToUnitBtn = document.getElementById("back-to-unit-btn");
    els.backToUnitLabel = document.getElementById("back-to-unit-label");
    els.activeUnitTitle = document.getElementById("active-unit-title");
    els.practiceProgressBox = document.getElementById("practice-progress-box");
    els.examStepper = document.getElementById("exam-stepper");
    els.toggleUnitKeywordsBtn = document.getElementById("toggle-unit-keywords-btn");
    els.unitKeywordsChevron = document.getElementById("unit-keywords-chevron");
    els.unitKeywordsPanel = document.getElementById("unit-keywords-panel");
    els.unitVocabList = document.getElementById("unit-vocab-list");
    els.unitGrammarList = document.getElementById("unit-grammar-list");
    els.unitEverydayList = document.getElementById("unit-everyday-list");

    // Phiếu đề Phần 2
    els.examCueCard = document.getElementById("exam-cue-card");
    els.cuePhaseBadge = document.getElementById("cue-phase-badge");
    els.cueTimerDisplay = document.getElementById("cue-timer-display");
    els.cueCardTitle = document.getElementById("cue-card-title");
    els.cueCardBullets = document.getElementById("cue-card-bullets");
    els.cuePrepBar = document.getElementById("cue-prep-bar");
    els.startPart2NowBtn = document.getElementById("start-part2-now-btn");
    els.cueSpeakBar = document.getElementById("cue-speak-bar");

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
    els.hintsBar = document.getElementById("hints-bar");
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

    // Modal Bảng điểm cuối phiên
    els.summaryModal = document.getElementById("summary-modal");
    els.summaryModalTitle = document.getElementById("summary-modal-title");
    els.closeSummaryBtn = document.getElementById("close-summary-btn");
    els.summaryTrophy = document.getElementById("summary-trophy");
    els.summarySubtitle = document.getElementById("summary-subtitle");
    els.scorecardLoading = document.getElementById("scorecard-loading");
    els.scorecardContent = document.getElementById("scorecard-content");
    els.scorecardWarning = document.getElementById("scorecard-warning");
    els.scorecardWarningText = document.getElementById("scorecard-warning-text");
    els.retryScoreBtn = document.getElementById("retry-score-btn");
    els.scorecardTotal = document.getElementById("scorecard-total");
    els.scorecardTier = document.getElementById("scorecard-tier");
    els.summaryTopicLabel = document.getElementById("summary-topic-label");
    els.summaryTopicName = document.getElementById("summary-topic-name");
    els.summaryLevelName = document.getElementById("summary-level-name");
    els.summaryTurnLabel = document.getElementById("summary-turn-label");
    els.summaryTurnScore = document.getElementById("summary-turn-score");
    els.scorecardExamMetrics = document.getElementById("scorecard-exam-metrics");
    els.scorecardCriteriaList = document.getElementById("scorecard-criteria-list");
    els.scorecardUpgradesSection = document.getElementById("scorecard-upgrades-section");
    els.scorecardUpgradesList = document.getElementById("scorecard-upgrades-list");
    els.scorecardNextTip = document.getElementById("scorecard-next-tip");
    els.retryUnitBtn = document.getElementById("retry-unit-btn");
    els.newTopicBtn = document.getElementById("new-topic-btn");
  }

  // ==================== DỌN DẸP & CÔ LẬP TRẠNG THÁI ====================

  function clearAllExamTimers() {
    if (state.prepTimerId) {
      clearInterval(state.prepTimerId);
      state.prepTimerId = null;
    }
    if (state.speakTimerId) {
      clearInterval(state.speakTimerId);
      state.speakTimerId = null;
    }
    if (state.autoScoreTimerId) {
      clearTimeout(state.autoScoreTimerId);
      state.autoScoreTimerId = null;
    }
  }

  function releasePart2Stream() {
    if (state.part2Stream) {
      try {
        state.part2Stream.getTracks().forEach(function (t) {
          t.stop();
        });
      } catch (e) {
        // Bỏ qua lỗi giải phóng track
      }
      state.part2Stream = null;
    }
  }

  function isPart2RecordingActive() {
    return Boolean(state.part2Recorder && state.part2Recorder.state === "recording");
  }

  function cleanupPart2LevelMonitor() {
    if (!state.part2LevelMonitor) return null;
    const mon = state.part2LevelMonitor;
    state.part2LevelMonitor = null;
    try {
      return mon.stop();
    } catch (e) {
      return null;
    }
  }

  function stopPart2Recording(options) {
    const discard = Boolean(options && options.discardPending);
    if (state.speakTimerId) {
      clearInterval(state.speakTimerId);
      state.speakTimerId = null;
    }
    if (discard) {
      state.part2DiscardNext = true;
      state.part2RecSessionId += 1;
    }
    if (isPart2RecordingActive()) {
      try {
        state.part2Recorder.stop();
      } catch (e) {
        cleanupPart2LevelMonitor();
        releasePart2Stream();
        state.part2Recorder = null;
      }
    } else if (discard) {
      cleanupPart2LevelMonitor();
      releasePart2Stream();
      state.part2Recorder = null;
      state.part2Chunks = [];
      if (els.micBtn) {
        els.micBtn.classList.remove("is-listening");
      }
    }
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
    stopPart2Recording({ discardPending: true });
    if (window.ReflexSpeech) {
      window.ReflexSpeech.stopSpeaking();
      window.ReflexSpeech.stopListening({ discardPending: true });
    }
    if (els.micBtn) {
      els.micBtn.classList.remove("is-listening");
    }
  }

  function syncModeUI(mode) {
    const isExam = mode === "exam";

    if (els.toggleUnitKeywordsBtn) {
      els.toggleUnitKeywordsBtn.classList.toggle("is-hidden", isExam);
    }
    if (els.unitKeywordsPanel) {
      els.unitKeywordsPanel.classList.add("is-hidden");
    }
    if (els.hintsBar) {
      els.hintsBar.classList.toggle("is-hidden", isExam);
    }
    if (els.finishSessionBtn) {
      els.finishSessionBtn.classList.toggle("is-hidden", isExam);
    }
    if (els.practiceProgressBox) {
      els.practiceProgressBox.classList.toggle("is-hidden", isExam);
    }
    if (els.examStepper) {
      els.examStepper.classList.toggle("is-hidden", !isExam);
    }
    if (els.examCueCard) {
      els.examCueCard.classList.add("is-hidden");
    }
    if (els.scorecardExamMetrics) {
      els.scorecardExamMetrics.classList.add("is-hidden");
      els.scorecardExamMetrics.innerHTML = "";
    }
    if (els.backToUnitLabel) {
      els.backToUnitLabel.textContent = isExam ? "Thoát bài thi" : "Đổi bài";
    }
    if (els.backToUnitBtn) {
      els.backToUnitBtn.title = isExam
        ? "Thoát bài thi nói hiện tại"
        : "Quay lại chọn bài khác";
    }
    if (els.summaryModalTitle) {
      els.summaryModalTitle.textContent = isExam
        ? "Kết quả thi nói học kỳ"
        : "Bảng điểm phiên học";
    }
    if (els.retryUnitBtn) {
      els.retryUnitBtn.textContent = isExam ? "Bốc đề thi khác" : "Luyện lại bài này";
    }
    if (els.newTopicBtn) {
      els.newTopicBtn.textContent = isExam ? "Về danh sách bài" : "Chọn bài khác";
    }
    if (els.summaryTopicLabel) {
      els.summaryTopicLabel.textContent = isExam ? "Kỳ thi" : "Bài học";
    }
    if (els.summaryTurnLabel) {
      els.summaryTurnLabel.textContent = isExam ? "Hoàn thành" : "Số lượt";
    }
  }

  /**
   * Hàm dọn dẹp tập trung chống rò rỉ state giữa chế độ Luyện từng Unit và Thi nói học kỳ.
   */
  function resetSessionState(targetMode) {
    const resolvedMode = targetMode === "exam" ? "exam" : "practice";
    clearAllExamTimers();
    stopAllAudioAndMic();
    closeSummaryModal();

    state.sessionToken += 1;
    state.sessionMode = resolvedMode;
    state.isBusy = false;
    state.composerLockedForPrep = false;
    state.completedTurns = 0;
    state.voiceTurnCount = 0;
    state.systemInstruction = "";
    state.apiContents = [];
    state.turnAssessments = [];
    state.currentHints = [];
    state.botMsgSeq = 0;
    state.miniSpeakSeq = 0;
    state.pendingRetryFn = null;
    state.autoSummaryOpenedForSession = false;
    state.isScoring = false;
    state.scoredTurnCount = -1;
    state.lastScorecard = null;
    state.examState = null;
    state.questionReadyAt = null;
    state.reactionCapturedForCurrentQ = false;
    state.reactionPendingCommit = false;
    state.reactionTimesSec = [];
    state.part2WordCount = 0;
    state.keywordsExpanded = false;
    state.hintsExpanded = false;

    if (els.chatMessages) {
      els.chatMessages.innerHTML = "";
    }
    if (els.studentInput) {
      els.studentInput.value = "";
      els.studentInput.placeholder = "Nhập câu tiếng Anh hoặc bấm Micro để nói...";
      autoResizeTextarea();
    }
    hideChatError();
    showSpeechNotice("", "");
    syncModeUI(resolvedMode);
    setBusyState(false);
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
    resetSessionState("practice");

    switchVisibleScreen("grade", opts.direction || "back");
    if (els.headerContext) {
      els.headerContext.textContent = "Global Success";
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

    resetSessionState("practice");

    const changedGrade = state.selectedGrade !== gradeObj.grade;
    state.selectedGrade = gradeObj.grade;
    if (opts.resetSemester || changedGrade) {
      state.selectedSemester = 1; // Mặc định mở Học kỳ 1
    }

    els.unitScreenTitle.textContent = gradeObj.label;
    els.unitScreenBadge.textContent = gradeObj.level || "A1";
    if (els.headerContext) {
      els.headerContext.textContent = gradeObj.label;
    }
    updateSemesterTabUI();
    renderUnitCards();
    renderExamCards(gradeObj.grade);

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

    state.selectedGrade = gradeObj.grade;
    state.selectedSemester = unitObj.semester || 1;
    state.selectedUnitId = unitObj.id;

    if (opts.pushHistory && window.history && window.history.pushState) {
      state.historyDepth += 1;
      window.history.pushState(
        {
          screen: "chat",
          mode: "practice",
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

  function showExamScreen(gradeNum, examId, options) {
    const opts = options || {};
    const gradeObj = getGradeObj(gradeNum);
    const examDef = getExamDef(examId);
    if (!gradeObj || !examDef) return;

    state.selectedGrade = gradeObj.grade;

    if (opts.pushHistory && window.history && window.history.pushState) {
      state.historyDepth += 1;
      window.history.pushState(
        {
          screen: "chat",
          mode: "exam",
          grade: gradeObj.grade,
          examId: examDef.id,
          depth: state.historyDepth
        },
        "",
        `#exam-g${gradeObj.grade}-${examDef.id}`
      );
    }

    switchVisibleScreen("chat", opts.direction || "forward");
    startExam(gradeObj.grade, examDef.id);
  }

  function navigateBackFromUnit() {
    resetSessionState("practice");
    if (state.historyDepth > 0 && window.history) {
      window.history.back();
    } else {
      showGradeScreen({ replaceHistory: true, direction: "back" });
    }
  }

  function navigateBackFromChat() {
    resetSessionState("practice");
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
    resetSessionState("practice");

    const st = (event && event.state) || { screen: "grade", depth: 0 };
    const nextDepth = typeof st.depth === "number" ? st.depth : 0;
    const dir = nextDepth <= state.historyDepth ? "back" : "forward";
    state.historyDepth = nextDepth;

    if (st.screen === "chat" && st.mode === "exam" && st.grade && st.examId) {
      showExamScreen(st.grade, st.examId, { pushHistory: false, direction: dir });
    } else if (st.screen === "chat" && st.grade && st.unitId) {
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
      meta.textContent = `${unitCount} bài học theo sách giáo khoa`;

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

  // ==================== LỌC DỮ LIỆU & RENDER KHU THI NÓI HỌC KỲ ====================

  function getExamDef(examId) {
    return (
      EXAMS.find(function (ex) {
        return ex.id === examId;
      }) || null
    );
  }

  /**
   * Lọc chính xác danh sách Unit trong SGK_DATA[grade].units có số thứ tự `number` thuộc [minUnit, maxUnit].
   */
  function getExamUnits(grade, examId) {
    const gradeObj = getGradeObj(grade);
    const examDef = getExamDef(examId);
    if (!gradeObj || !Array.isArray(gradeObj.units) || !examDef) {
      return [];
    }
    return gradeObj.units.filter(function (u) {
      const num = Number(u.number);
      return num >= examDef.minUnit && num <= examDef.maxUnit;
    });
  }

  function renderExamCards(gradeNum) {
    if (!els.examGrid) return;
    els.examGrid.innerHTML = "";

    EXAMS.forEach(function (examDef) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "exam-card";
      card.dataset.examId = examDef.id;

      const tagEl = document.createElement("span");
      tagEl.className = "exam-card-tag";
      tagEl.textContent = examDef.tag;

      const nameEl = document.createElement("div");
      nameEl.className = "exam-card-name";
      nameEl.textContent = examDef.name;

      const descEl = document.createElement("div");
      descEl.className = "exam-card-desc";
      descEl.textContent = examDef.desc;

      card.appendChild(tagEl);
      card.appendChild(nameEl);
      card.appendChild(descEl);

      card.addEventListener("click", function () {
        showExamScreen(gradeNum, examDef.id, {
          pushHistory: true,
          direction: "forward"
        });
      });

      els.examGrid.appendChild(card);
    });
  }

  /**
   * Tạo sẵn 3 gạch đầu dòng gợi ý tiếng Anh dự phòng từ dữ liệu thật của mainUnit,
   * đảm bảo Phiếu đề Phần 2 100% không bao giờ bị trống hay undefined.
   */
  function buildFallbackCueBullets(mainUnit, gradeObj) {
    const gradeNum = gradeObj && gradeObj.grade ? Number(gradeObj.grade) : 6;
    const topicTitle = mainUnit && mainUnit.title ? mainUnit.title : "this topic";
    const vocab =
      mainUnit && Array.isArray(mainUnit.vocab) ? mainUnit.vocab.filter(Boolean) : [];
    const sampleWords = vocab.slice(0, 3).join(", ");

    const bullet1 = `What you know or experience about ${topicTitle.toLowerCase()}.`;
    const bullet2 = sampleWords
      ? `Some key details (you can mention: ${sampleWords}).`
      : `Two or three interesting details about it.`;
    const bullet3 =
      gradeNum >= 8
        ? "Why it matters to you and what you think or hope for the future."
        : "Why you like or dislike it, and how you feel about it.";

    return [bullet1, bullet2, bullet3];
  }

  function shuffleArray(arr) {
    const copy = Array.isArray(arr) ? arr.slice() : [];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function updateExamStepper(step) {
    if (!els.examStepper) return;
    let activePart = 1;
    if (step === "part2_prep" || step === "part2_speak") {
      activePart = 2;
    } else if (step === "part3_q1" || step === "part3_q2") {
      activePart = 3;
    } else if (step === "scoring") {
      activePart = 4;
    }

    els.examStepper.querySelectorAll(".exam-step-pill").forEach(function (pill) {
      const partNum = Number(pill.dataset.part);
      pill.classList.remove("is-active", "is-done");
      if (partNum < activePart) {
        pill.classList.add("is-done");
      } else if (partNum === activePart) {
        pill.classList.add("is-active");
      }
    });
  }

  function formatMmSs(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  function countWords(text) {
    const cleaned = String(text || "")
      .replace(/[^\p{L}\p{N}'-]+/gu, " ")
      .trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  function isReactionTrackedStep(step) {
    return (
      step === "part1_q1" ||
      step === "part1_q2" ||
      step === "part3_q1" ||
      step === "part3_q2"
    );
  }

  function markQuestionReadyForReaction() {
    if (
      state.sessionMode === "exam" &&
      state.examState &&
      isReactionTrackedStep(state.examState.step)
    ) {
      state.questionReadyAt = Date.now();
      state.reactionCapturedForCurrentQ = false;
      state.reactionPendingCommit = false;
    }
  }

  function captureReactionTimeIfApplicable() {
    if (
      state.sessionMode !== "exam" ||
      !state.examState ||
      !isReactionTrackedStep(state.examState.step) ||
      state.reactionCapturedForCurrentQ ||
      !state.questionReadyAt
    ) {
      return;
    }
    const elapsedSec = Math.max(0.2, (Date.now() - state.questionReadyAt) / 1000);
    state.reactionTimesSec.push(elapsedSec);
    state.reactionCapturedForCurrentQ = true;
    state.reactionPendingCommit = true;
  }

  function rollbackPendingReactionForCurrentQ() {
    if (state.reactionPendingCommit && state.reactionTimesSec.length > 0) {
      state.reactionTimesSec.pop();
    }
    state.reactionPendingCommit = false;
    state.reactionCapturedForCurrentQ = false;
  }

  function renderCueCard(mainUnit, bullets, phase) {
    if (!els.examCueCard || !mainUnit) return;
    const cueBox = els.examCueCard.querySelector(".cue-card-box");
    const isSpeak = phase === "speak";

    if (cueBox) {
      cueBox.classList.toggle("is-speaking-phase", isSpeak);
    }
    if (els.cuePhaseBadge) {
      els.cuePhaseBadge.textContent = isSpeak
        ? "Phần 2 · Đang trình bày"
        : "Phiếu đề · Phần 2";
    }
    if (els.cueCardTitle) {
      els.cueCardTitle.textContent = `Talk about ${mainUnit.title}`;
    }
    if (els.cueCardBullets) {
      els.cueCardBullets.innerHTML = "";
      (bullets || []).slice(0, 3).forEach(function (line) {
        const li = document.createElement("li");
        li.textContent = line;
        els.cueCardBullets.appendChild(li);
      });
    }
    if (els.cuePrepBar) {
      els.cuePrepBar.classList.toggle("is-hidden", isSpeak);
    }
    if (els.cueSpeakBar) {
      els.cueSpeakBar.classList.toggle("is-hidden", !isSpeak);
    }
    if (els.cueTimerDisplay) {
      els.cueTimerDisplay.classList.remove("is-urgent");
      els.cueTimerDisplay.textContent = isSpeak
        ? `00:00 / ${formatMmSs(EXAM_PART2_MAX_SECONDS)}`
        : formatMmSs(EXAM_PREP_SECONDS);
    }

    els.examCueCard.classList.remove("is-hidden");
  }

  function enterPart2Prep(aiCueBullets) {
    if (state.sessionMode !== "exam" || !state.examState) return;
    clearAllExamTimers();

    const examSt = state.examState;
    const gradeObj = getGradeObj(examSt.grade);
    const fallbackBullets = buildFallbackCueBullets(examSt.mainUnit, gradeObj);
    const finalBullets =
      Array.isArray(aiCueBullets) && aiCueBullets.length >= 3
        ? aiCueBullets.slice(0, 3)
        : fallbackBullets;

    examSt.step = "part2_prep";
    examSt.cueBullets = finalBullets;
    updateExamStepper("part2_prep");
    renderCueCard(examSt.mainUnit, finalBullets, "prep");

    // Khóa ô nhập & Micro trong 30 giây chuẩn bị để tránh gửi nhầm lượt
    state.composerLockedForPrep = true;
    setBusyState(false);
    if (els.studentInput) {
      els.studentInput.placeholder = "Đang trong thời gian chuẩn bị 30 giây...";
    }

    let remaining = EXAM_PREP_SECONDS;
    const prepSessionToken = state.sessionToken;

    if (els.cueTimerDisplay) {
      els.cueTimerDisplay.textContent = formatMmSs(remaining);
    }

    state.prepTimerId = setInterval(function () {
      if (
        prepSessionToken !== state.sessionToken ||
        state.sessionMode !== "exam" ||
        !state.examState ||
        state.examState.step !== "part2_prep"
      ) {
        clearAllExamTimers();
        return;
      }

      remaining -= 1;
      if (els.cueTimerDisplay) {
        els.cueTimerDisplay.textContent = formatMmSs(remaining);
        els.cueTimerDisplay.classList.toggle("is-urgent", remaining <= 5);
      }

      if (remaining <= 0) {
        enterPart2Speak();
      }
    }, 1000);
  }

  function enterPart2Speak() {
    if (state.sessionMode !== "exam" || !state.examState) return;
    if (state.prepTimerId) {
      clearInterval(state.prepTimerId);
      state.prepTimerId = null;
    }

    const examSt = state.examState;
    examSt.step = "part2_speak";
    updateExamStepper("part2_speak");
    renderCueCard(examSt.mainUnit, examSt.cueBullets, "speak");

    state.composerLockedForPrep = false;
    setBusyState(false);
    if (els.studentInput) {
      els.studentInput.placeholder =
        "Bấm Micro để nói bài Phần 2 (hoặc gõ bài nói nếu không có Micro)...";
    }
    showSpeechNotice(
      "Đã vào Phần 2 — Bấm Micro để bắt đầu trình bày (mục tiêu 30–60 giây, tối đa 90 giây).",
      "listening"
    );
  }

  /**
   * Bắt đầu một bài Thi nói học kỳ 3 phần từ đúng phạm vi Unit trong SGK_DATA.
   */
  function startExam(gradeNum, examId) {
    const gradeObj = getGradeObj(gradeNum);
    const examDef = getExamDef(examId);
    const rangeUnits = getExamUnits(gradeNum, examId);

    if (!gradeObj || !examDef || rangeUnits.length === 0) {
      return;
    }

    resetSessionState("exam");

    const historyKey = `${gradeObj.grade}-${examDef.id}`;
    const prevMainId = state.lastExamMainUnitByKey[historyKey];
    let candidatePool = rangeUnits;
    if (rangeUnits.length > 1 && prevMainId) {
      const withoutPrev = rangeUnits.filter(function (u) {
        return u.id !== prevMainId;
      });
      if (withoutPrev.length > 0) {
        candidatePool = withoutPrev;
      }
    }

    const mainUnit =
      candidatePool[Math.floor(Math.random() * candidatePool.length)] || rangeUnits[0];
    state.lastExamMainUnitByKey[historyKey] = mainUnit.id;

    const remainingUnits = shuffleArray(
      rangeUnits.filter(function (u) {
        return u.id !== mainUnit.id;
      })
    );
    const part1Units = remainingUnits.slice(0, 3);
    if (part1Units.length === 0) {
      part1Units.push(mainUnit);
    }

    console.log("[Talkie Exam]", {
      grade: gradeObj.grade,
      examId: examDef.id,
      rangeUnits: rangeUnits.map(function (u) {
        return `Unit ${u.number}: ${u.title}`;
      }),
      mainUnit: `Unit ${mainUnit.number}: ${mainUnit.title}`
    });

    state.examState = {
      grade: gradeObj.grade,
      examId: examDef.id,
      examDef: examDef,
      rangeUnits: rangeUnits,
      mainUnit: mainUnit,
      part1Units: part1Units,
      cueBullets: buildFallbackCueBullets(mainUnit, gradeObj),
      step: "part1_q1"
    };

    state.systemInstruction = window.ReflexAPI.buildExamSystemInstruction(
      gradeObj,
      examDef,
      rangeUnits,
      mainUnit,
      part1Units
    );

    const firstUnit = part1Units[0] || rangeUnits[0];
    const openingLine = `Hi! Welcome to your ${gradeObj.label === "Lớp 6" ? "Grade 6" : `Grade ${gradeObj.grade}`} speaking test. Let's warm up with two quick questions. ${firstUnit.openingQuestion}`;

    const contextSeed = `[START_EXAM] Lớp ${gradeObj.grade} (${gradeObj.level}) · ${examDef.name}. Phạm vi: ${rangeUnits
      .map(function (u) {
        return `Unit ${u.number} (${u.title})`;
      })
      .join(", ")}. Chủ đề Phần 2: Unit ${mainUnit.number} (${mainUnit.title}).`;

    state.apiContents = [
      { role: "user", parts: [{ text: contextSeed }] },
      { role: "model", parts: [{ text: openingLine }] }
    ];

    els.activeUnitTitle.textContent = `${gradeObj.label} · ${examDef.name}`;
    els.activeUnitTitle.title = `${gradeObj.label} · ${examDef.name} (${examDef.desc})`;
    if (els.headerContext) {
      els.headerContext.textContent = `${gradeObj.label} · ${examDef.name}`;
    }

    updateExamStepper("part1_q1");
    checkInitialMicrophoneSupport();

    markQuestionReadyForReaction();
    appendBotMessage({
      reply: openingLine,
      translation: "",
      onSpeechFinish: function () {
        if (!state.reactionCapturedForCurrentQ) {
          state.questionReadyAt = Date.now();
        }
      }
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
    if (els.finishSessionBtn) {
      const canScore = state.completedTurns >= MIN_TURNS_TO_SCORE;
      els.finishSessionBtn.disabled = !canScore;
      els.finishSessionBtn.classList.toggle("is-ready", canScore);
      els.finishSessionBtn.title = canScore
        ? "Chấm điểm phiên học theo 4 tiêu chí"
        : `Cần hoàn thành ít nhất ${MIN_TURNS_TO_SCORE} lượt để chấm điểm`;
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

  function appendBotMessage({ reply, translation, onSpeechFinish }) {
    state.botMsgSeq += 1;
    const messageId = `bot-msg-${state.sessionToken}-${state.botMsgSeq}`;
    let messageRate = state.preferredSpeechRate;
    let speechFinishNotified = false;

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
      clearAllSpeakingButtons();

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
          if (!speechFinishNotified && typeof onSpeechFinish === "function") {
            speechFinishNotified = true;
            onSpeechFinish();
          }
        },
        onError: function (errMsg) {
          showSpeechNotice(errMsg, "warning");
          if (!speechFinishNotified && typeof onSpeechFinish === "function") {
            speechFinishNotified = true;
            onSpeechFinish();
          }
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
    } else if (typeof onSpeechFinish === "function") {
      speechFinishNotified = true;
      onSpeechFinish();
    }
  }

  function clearAllSpeakingButtons() {
    document.querySelectorAll(".speak-btn.is-speaking").forEach(function (el) {
      el.classList.remove("is-speaking");
      const lbl = el.querySelector(".speak-label");
      if (lbl) lbl.textContent = "Nghe";
    });
    document.querySelectorAll(".mini-speak-btn.is-speaking").forEach(function (el) {
      el.classList.remove("is-speaking");
    });
  }

  function createMiniSpeakButton(textToSpeak, labelHint) {
    state.miniSpeakSeq += 1;
    const speechId = `mini-speak-${state.sessionToken}-${state.miniSpeakSeq}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-speak-btn";
    btn.title = labelHint || "Nghe đọc mẫu";
    btn.setAttribute("aria-label", labelHint || "Nghe đọc mẫu tiếng Anh");
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';

    btn.addEventListener("click", function () {
      clearAllSpeakingButtons();
      window.ReflexSpeech.speakEnglish({
        id: speechId,
        text: textToSpeak,
        rate: state.preferredSpeechRate,
        forceRestart: false,
        onStart: function () {
          btn.classList.add("is-speaking");
        },
        onEnd: function () {
          btn.classList.remove("is-speaking");
        },
        onError: function (errMsg) {
          showSpeechNotice(errMsg, "warning");
        }
      });
    });

    return btn;
  }

  function appendStudentMessage(initialText, options) {
    const isSendingPlaceholder = Boolean(options && options.isSending);

    const row = document.createElement("div");
    row.className = "msg-row is-student";

    const bubble = document.createElement("div");
    bubble.className = "student-bubble" + (isSendingPlaceholder ? " is-sending" : "");
    bubble.textContent = initialText;

    const feedbackWrap = document.createElement("div");
    feedbackWrap.className = "turn-feedback-wrap is-hidden";

    row.appendChild(bubble);
    row.appendChild(feedbackWrap);
    els.chatMessages.appendChild(row);
    scrollToBottom();

    return {
      row,
      updateStudentText: function (newText) {
        bubble.classList.remove("is-sending");
        bubble.textContent = newText;
        scrollToBottom();
      },
      updateTurnFeedback: function (turnFeedback) {
        feedbackWrap.innerHTML = "";
        feedbackWrap.classList.remove("is-hidden");

        const items =
          turnFeedback && Array.isArray(turnFeedback.items) ? turnFeedback.items : [];
        const hasIssue = Boolean(turnFeedback && turnFeedback.hasIssue && items.length > 0);

        if (!hasIssue) {
          const okPill = document.createElement("span");
          okPill.className = "turn-ok-pill";
          okPill.textContent = "Nói chuẩn rồi";
          feedbackWrap.appendChild(okPill);
          scrollToBottom();
          return;
        }

        const card = document.createElement("div");
        card.className = "turn-feedback-card";

        const head = document.createElement("div");
        head.className = "turn-feedback-head";

        const label = document.createElement("span");
        label.className = "turn-feedback-label";
        label.textContent = "Góp ý lượt này";

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "turn-feedback-toggle";
        toggleBtn.textContent = "Thu gọn";

        const itemsBox = document.createElement("div");
        itemsBox.className = "turn-feedback-items";

        toggleBtn.addEventListener("click", function () {
          const collapsed = itemsBox.classList.toggle("is-hidden");
          toggleBtn.textContent = collapsed ? "Xem góp ý" : "Thu gọn";
        });

        items.slice(0, 2).forEach(function (item) {
          const meta = CRITERION_META[item.criterion] || CRITERION_META.grammar;

          const itemEl = document.createElement("div");
          itemEl.className = "turn-feedback-item";

          const top = document.createElement("div");
          top.className = "turn-item-top";

          const pill = document.createElement("span");
          pill.className = `criterion-tag ${meta.cls}`;
          pill.textContent = meta.label;

          const issueSpan = document.createElement("span");
          issueSpan.className = "turn-issue-text";
          issueSpan.textContent = item.issue;

          top.appendChild(pill);
          top.appendChild(issueSpan);
          itemEl.appendChild(top);

          if (item.fix) {
            const fixRow = document.createElement("div");
            fixRow.className = "turn-fix-row";

            const fixText = document.createElement("span");
            fixText.className = "turn-fix-text";
            fixText.textContent = item.fix;

            const speakFixBtn = createMiniSpeakButton(
              item.fix,
              `Nghe đọc mẫu: ${item.fix}`
            );

            fixRow.appendChild(fixText);
            fixRow.appendChild(speakFixBtn);
            itemEl.appendChild(fixRow);
          }

          itemsBox.appendChild(itemEl);
        });

        head.appendChild(label);
        head.appendChild(toggleBtn);
        card.appendChild(head);
        card.appendChild(itemsBox);
        feedbackWrap.appendChild(card);
        scrollToBottom();
      }
    };
  }

  // ==================== QUẢN LÝ LỖI & TRẠNG THÁI BẬN ====================

  function setBusyState(busy) {
    state.isBusy = Boolean(busy);
    const lockControls = state.isBusy || state.composerLockedForPrep;
    if (els.sendBtn) els.sendBtn.disabled = lockControls;
    if (els.studentInput) els.studentInput.disabled = lockControls;
    if (els.micBtn) els.micBtn.disabled = lockControls;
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
    resetSessionState("practice");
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

  function commitSuccessfulTurn(currentToken, studentText, mode, result, studentMsgHandle) {
    state.reactionPendingCommit = false;
    const isExam = state.sessionMode === "exam" && Boolean(state.examState);
    const currentExamStep = isExam ? state.examState.step : "";

    const turnFeedback = result.turnFeedback || {
      hasIssue: false,
      items: [],
      pronunciationNote: "",
      fluencyNote: ""
    };

    // Trong chế độ Thi nói học kỳ: KHÔNG hiện thẻ sửa lỗi từng lượt (vẫn lưu ngầm để chấm cuối bài)
    if (!isExam) {
      studentMsgHandle.updateTurnFeedback(turnFeedback);
    }

    // Chỉ lưu phần chữ (transcript/studentText và reply) vào lịch sử
    state.apiContents.push(
      { role: "user", parts: [{ text: studentText }] },
      { role: "model", parts: [{ text: result.reply }] }
    );

    state.completedTurns += 1;
    if (mode === "voice") {
      state.voiceTurnCount += 1;
    }

    if (isExam && currentExamStep === "part2_speak") {
      state.part2WordCount = countWords(studentText);
    }

    state.turnAssessments.push({
      turn: state.completedTurns,
      stage: currentExamStep,
      mode: mode,
      studentText: studentText,
      botReply: result.reply,
      turnFeedback: turnFeedback
    });

    els.studentInput.value = "";
    autoResizeTextarea();

    if (!isExam) {
      updateProgressUI();
      appendBotMessage({
        reply: result.reply,
        translation: result.translation
      });
      renderHints(result.hints);

      if (state.completedTurns >= MAX_TURNS && !state.autoSummaryOpenedForSession) {
        state.autoSummaryOpenedForSession = true;
        state.autoScoreTimerId = setTimeout(function () {
          if (currentToken === state.sessionToken) {
            openSummaryModal(true);
          }
        }, 1200);
      }
      return;
    }

    // Máy trạng thái phòng thi 3 phần: part1_q1 -> part1_q2 -> part2_prep -> part2_speak -> part3_q1 -> part3_q2 -> scoring
    const examSt = state.examState;
    if (currentExamStep === "part1_q1") {
      examSt.step = "part1_q2";
      updateExamStepper("part1_q2");
      markQuestionReadyForReaction();
      appendBotMessage({
        reply: result.reply,
        translation: result.translation,
        onSpeechFinish: function () {
          if (!state.reactionCapturedForCurrentQ) {
            state.questionReadyAt = Date.now();
          }
        }
      });
    } else if (currentExamStep === "part1_q2") {
      appendBotMessage({
        reply: result.reply,
        translation: result.translation
      });
      enterPart2Prep(result.cueBullets);
    } else if (currentExamStep === "part2_speak") {
      if (els.examCueCard) {
        els.examCueCard.classList.add("is-hidden");
      }
      if (els.studentInput) {
        els.studentInput.placeholder = "Nhập câu tiếng Anh hoặc bấm Micro để nói...";
      }
      examSt.step = "part3_q1";
      updateExamStepper("part3_q1");
      markQuestionReadyForReaction();
      appendBotMessage({
        reply: result.reply,
        translation: result.translation,
        onSpeechFinish: function () {
          if (!state.reactionCapturedForCurrentQ) {
            state.questionReadyAt = Date.now();
          }
        }
      });
    } else if (currentExamStep === "part3_q1") {
      examSt.step = "part3_q2";
      updateExamStepper("part3_q2");
      markQuestionReadyForReaction();
      appendBotMessage({
        reply: result.reply,
        translation: result.translation,
        onSpeechFinish: function () {
          if (!state.reactionCapturedForCurrentQ) {
            state.questionReadyAt = Date.now();
          }
        }
      });
    } else if (currentExamStep === "part3_q2") {
      examSt.step = "scoring";
      updateExamStepper("scoring");
      appendBotMessage({
        reply: result.reply,
        translation: result.translation
      });
      if (!state.autoSummaryOpenedForSession) {
        state.autoSummaryOpenedForSession = true;
        state.autoScoreTimerId = setTimeout(function () {
          if (currentToken === state.sessionToken) {
            openSummaryModal(true);
          }
        }, 1200);
      }
    }
  }

  function buildExamRequestContext() {
    if (state.sessionMode !== "exam" || !state.examState) return null;
    const gradeObj = getGradeObj(state.examState.grade);
    return {
      gradeInfo: gradeObj,
      examDef: state.examState.examDef,
      rangeUnits: state.examState.rangeUnits,
      mainUnit: state.examState.mainUnit,
      part1Units: state.examState.part1Units
    };
  }

  async function submitStudentTurn(rawText) {
    const studentText = (rawText || "").trim();
    if (!studentText || state.isBusy || state.composerLockedForPrep) return;

    captureReactionTimeIfApplicable();

    stopPart2Recording({ discardPending: true });
    window.ReflexSpeech.stopListening({ discardPending: true });
    window.ReflexSpeech.stopSpeaking();
    hideChatError();
    showSpeechNotice("", "");

    const currentToken = state.sessionToken;
    setBusyState(true);

    els.studentInput.value = "";
    autoResizeTextarea();

    const studentMsgHandle = appendStudentMessage(studentText, { isSending: false });
    const typingRow = createTypingIndicatorRow();
    els.chatMessages.appendChild(typingRow);
    scrollToBottom();

    let outgoingUserText = studentText;
    if (state.sessionMode === "exam" && state.examState) {
      const directive = window.ReflexAPI.buildExamStepDirective(
        state.examState.step,
        buildExamRequestContext()
      );
      if (directive) {
        outgoingUserText = `${studentText}\n\n${directive}`;
      }
    }

    const candidateContents = state.apiContents.concat([
      {
        role: "user",
        parts: [{ text: outgoingUserText }]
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
      commitSuccessfulTurn(currentToken, studentText, "text", result, studentMsgHandle);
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
        if (!state.composerLockedForPrep) {
          els.studentInput.focus();
        }
      }
    }
  }

  /**
   * Gửi đoạn ghi âm giọng nói với bong bóng tạm "Sending..." gọn gàng (không hiện câu chờ tiếng Việt).
   */
  async function submitStudentAudioTurn({ audioBase64, mimeType, durationSec }) {
    if (!audioBase64 || state.isBusy || state.composerLockedForPrep) return;

    window.ReflexSpeech.stopSpeaking();
    hideChatError();

    const currentToken = state.sessionToken;
    const gradeObj = getGradeObj(state.selectedGrade);
    const isExam = state.sessionMode === "exam" && Boolean(state.examState);
    const unitObj = isExam
      ? state.examState.mainUnit
      : getUnitObj(state.selectedGrade, state.selectedUnitId);

    setBusyState(true);
    showSpeechNotice("", "");

    const sendingLabel =
      (window.ReflexSpeech && window.ReflexSpeech.VOICE_SENDING_LABEL) || "Sending...";
    const studentMsgHandle = appendStudentMessage(sendingLabel, { isSending: true });
    const typingRow = createTypingIndicatorRow();
    els.chatMessages.appendChild(typingRow);
    scrollToBottom();

    const customAudioPrompt = isExam
      ? window.ReflexAPI.buildExamAudioPrompt(state.examState.step, buildExamRequestContext())
      : "";

    try {
      const result = await window.ReflexAPI.sendAudioTurn({
        systemInstruction: state.systemInstruction,
        historyContents: state.apiContents,
        audioBase64: audioBase64,
        mimeType: mimeType,
        gradeInfo: gradeObj,
        unitInfo: unitObj,
        customAudioPrompt: customAudioPrompt
      });

      if (currentToken !== state.sessionToken) return;

      typingRow.remove();

      const recognizedTranscript =
        result && typeof result.transcript === "string" ? result.transcript.trim() : "";
      const hasHeardSpeech =
        Boolean(result && result.heardSpeech !== false) && recognizedTranscript.length > 0;

      if (!hasHeardSpeech) {
        studentMsgHandle.row.remove();
        rollbackPendingReactionForCurrentQ();
        showSpeechNotice(
          "Talkie chưa nghe rõ câu vừa rồi, bạn thử nói lại nhé.",
          "warning"
        );
        return;
      }

      studentMsgHandle.updateStudentText(recognizedTranscript);
      commitSuccessfulTurn(currentToken, recognizedTranscript, "voice", result, studentMsgHandle);
    } catch (err) {
      if (currentToken !== state.sessionToken) return;
      typingRow.remove();
      studentMsgHandle.row.remove();
      rollbackPendingReactionForCurrentQ();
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
        if (!state.composerLockedForPrep) {
          els.studentInput.focus();
        }
      }
    }
  }

  // ==================== BẢNG ĐIỂM CUỐI PHIÊN THANG 100 ====================

  function renderExamMetricsStrip() {
    if (!els.scorecardExamMetrics) return;
    if (state.sessionMode !== "exam" || !state.examState) {
      els.scorecardExamMetrics.classList.add("is-hidden");
      els.scorecardExamMetrics.innerHTML = "";
      return;
    }

    // Phản xạ trung bình (giây) từ Phần 1 & Phần 3
    let avgReactionText = "—";
    if (state.reactionTimesSec.length > 0) {
      const totalSec = state.reactionTimesSec.reduce(function (acc, n) {
        return acc + n;
      }, 0);
      const avgSec = totalSec / state.reactionTimesSec.length;
      avgReactionText = `${avgSec.toFixed(1).replace(".", ",")} giây`;
    }

    // Độ dài trung bình (từ/lượt) & số từ Phần 2
    const turnCount = Math.max(1, state.turnAssessments.length);
    const totalWords = state.turnAssessments.reduce(function (acc, t) {
      return acc + countWords(t.studentText);
    }, 0);
    const avgWords = Math.round(totalWords / turnCount);
    const p2Words = state.part2WordCount || 0;

    els.scorecardExamMetrics.innerHTML = "";

    const reactItem = document.createElement("span");
    reactItem.className = "exam-metric-item";
    reactItem.textContent = `Phản xạ trung bình: ${avgReactionText}`;

    const wordsItem = document.createElement("span");
    wordsItem.className = "exam-metric-item";
    wordsItem.textContent = `Độ dài trung bình: ${avgWords} từ/lượt (Phần 2: ${p2Words} từ)`;

    els.scorecardExamMetrics.appendChild(reactItem);
    els.scorecardExamMetrics.appendChild(wordsItem);
    els.scorecardExamMetrics.classList.remove("is-hidden");
  }

  function renderScorecard(scorecard, gradeObj, unitObj) {
    const isExam = state.sessionMode === "exam" && Boolean(state.examState);
    const completed = isExam
      ? state.completedTurns
      : Math.min(state.completedTurns, MAX_TURNS);

    els.scorecardTotal.textContent = `${scorecard.totalScore}/100`;
    els.scorecardTier.textContent = scorecard.tier ? scorecard.tier.label : "Tốt";
    els.scorecardTier.className = `scorecard-tier-pill is-${scorecard.tier ? scorecard.tier.key : "good"}`;

    if (isExam && state.examState && state.examState.examDef) {
      els.summaryTopicName.textContent = state.examState.examDef.name;
      els.summaryTurnScore.textContent = "3/3 phần";
    } else {
      els.summaryTopicName.textContent = unitObj
        ? `Unit ${String(unitObj.number).padStart(2, "0")}: ${unitObj.title}`
        : "—";
      els.summaryTurnScore.textContent = `${completed}/${MAX_TURNS}`;
    }
    els.summaryLevelName.textContent = gradeObj ? gradeObj.label : "—";

    els.summarySubtitle.textContent =
      scorecard.voiceTurnCount === 0
        ? "Bạn chưa dùng Micro nên mục Phát âm chưa chấm và điểm tổng được quy đổi từ 3 tiêu chí còn lại."
        : isExam && state.examState && state.examState.mainUnit
          ? `Chủ đề Phần 2: ${state.examState.mainUnit.title} (${gradeObj ? gradeObj.label : "THCS"}).`
          : `Đánh giá 4 tiêu chí theo trình độ ${gradeObj ? gradeObj.label : "THCS"}.`;

    renderExamMetricsStrip();

    if (scorecard.networkWarning || scorecard.isFallback) {
      els.scorecardWarningText.textContent =
        scorecard.networkWarning ||
        "Talkie đang dùng bảng điểm ước lượng từ các lượt đã nói.";
      els.scorecardWarning.classList.remove("is-hidden");
    } else {
      els.scorecardWarning.classList.add("is-hidden");
    }

    const criteriaSpecs = [
      { key: "fluency", name: "Trôi chảy & Mạch lạc" },
      { key: "lexical", name: "Từ vựng" },
      { key: "grammar", name: "Ngữ pháp" },
      { key: "pronunciation", name: "Phát âm" }
    ];

    els.scorecardCriteriaList.innerHTML = "";
    criteriaSpecs.forEach(function (spec) {
      const scoreVal = scorecard.scores ? scorecard.scores[spec.key] : null;
      const commentVal =
        scorecard.comments && scorecard.comments[spec.key]
          ? scorecard.comments[spec.key]
          : "";

      const row = document.createElement("div");
      row.className = "criterion-row";

      const top = document.createElement("div");
      top.className = "criterion-row-top";

      const nameEl = document.createElement("span");
      nameEl.className = "criterion-name";
      nameEl.textContent = spec.name;

      const scoreEl = document.createElement("span");
      scoreEl.className = "criterion-score-val";
      scoreEl.textContent = scoreVal === null || typeof scoreVal === "undefined"
        ? "Chưa dùng Micro"
        : `${scoreVal}/25`;

      top.appendChild(nameEl);
      top.appendChild(scoreEl);

      const track = document.createElement("div");
      track.className = "criterion-bar-track";

      const fill = document.createElement("div");
      if (scoreVal === null || typeof scoreVal === "undefined") {
        fill.className = "criterion-bar-fill is-na";
        fill.style.width = "0%";
      } else {
        const pct = Math.max(0, Math.min(100, Math.round((scoreVal / 25) * 100)));
        const barTone = pct >= 72 ? "" : pct >= 52 ? " is-mid" : " is-low";
        fill.className = `criterion-bar-fill${barTone}`;
        fill.style.width = `${pct}%`;
      }
      track.appendChild(fill);

      const commentEl = document.createElement("p");
      commentEl.className = "criterion-comment";
      commentEl.textContent = commentVal;

      row.appendChild(top);
      row.appendChild(track);
      row.appendChild(commentEl);
      els.scorecardCriteriaList.appendChild(row);
    });

    const upgrades = Array.isArray(scorecard.upgrades) ? scorecard.upgrades : [];
    els.scorecardUpgradesList.innerHTML = "";
    if (upgrades.length === 0) {
      els.scorecardUpgradesSection.classList.add("is-hidden");
    } else {
      els.scorecardUpgradesSection.classList.remove("is-hidden");
      upgrades.slice(0, 2).forEach(function (u) {
        const card = document.createElement("div");
        card.className = "upgrade-card";

        if (u.said) {
          const saidEl = document.createElement("div");
          saidEl.className = "upgrade-said";
          saidEl.textContent = u.said;
          card.appendChild(saidEl);
        }

        const betterRow = document.createElement("div");
        betterRow.className = "upgrade-better-row";

        const betterText = document.createElement("span");
        betterText.className = "upgrade-better-text";
        betterText.textContent = u.better;

        const speakBetterBtn = createMiniSpeakButton(
          u.better,
          `Nghe câu gợi ý: ${u.better}`
        );

        betterRow.appendChild(betterText);
        betterRow.appendChild(speakBetterBtn);
        card.appendChild(betterRow);

        if (u.why) {
          const whyEl = document.createElement("p");
          whyEl.className = "upgrade-why";
          whyEl.textContent = u.why;
          card.appendChild(whyEl);
        }

        els.scorecardUpgradesList.appendChild(card);
      });
    }

    els.scorecardNextTip.textContent =
      scorecard.nextTip ||
      "Hãy tiếp tục luyện nói đều đặn theo từng Unit để tăng độ tự tin nhé.";
  }

  async function openSummaryModal(forceRescore) {
    const isExam = state.sessionMode === "exam" && Boolean(state.examState);
    if (!isExam && state.completedTurns < MIN_TURNS_TO_SCORE) return;
    if (isExam && state.completedTurns === 0) return;

    stopAllAudioAndMic();
    const gradeObj = getGradeObj(state.selectedGrade);
    const unitObj = isExam
      ? state.examState.mainUnit
      : getUnitObj(state.selectedGrade, state.selectedUnitId);
    const modalSessionToken = state.sessionToken;

    els.summaryModal.classList.remove("is-hidden");

    if (!forceRescore && state.lastScorecard && state.scoredTurnCount === state.completedTurns) {
      els.scorecardLoading.classList.add("is-hidden");
      els.scorecardContent.classList.remove("is-hidden");
      renderScorecard(state.lastScorecard, gradeObj, unitObj);
      return;
    }

    if (state.isScoring) return;
    state.isScoring = true;
    els.scorecardContent.classList.add("is-hidden");
    els.scorecardLoading.classList.remove("is-hidden");

    try {
      const scorecard = await window.ReflexAPI.scoreSession({
        gradeInfo: gradeObj,
        unitInfo: unitObj,
        turnAssessments: state.turnAssessments,
        voiceTurnCount: state.voiceTurnCount,
        examInfo: isExam ? state.examState.examDef : null,
        rangeUnits: isExam ? state.examState.rangeUnits : null
      });

      if (modalSessionToken !== state.sessionToken) return;

      state.lastScorecard = scorecard;
      state.scoredTurnCount = state.completedTurns;
      els.scorecardLoading.classList.add("is-hidden");
      els.scorecardContent.classList.remove("is-hidden");
      renderScorecard(scorecard, gradeObj, unitObj);
    } catch (err) {
      if (modalSessionToken !== state.sessionToken) return;
      console.error("[Talkie] Lỗi tổng hợp bảng điểm:", err);
      const fallback = window.ReflexAPI.buildFallbackScorecard(
        state.turnAssessments,
        state.voiceTurnCount,
        { isExam: isExam }
      );
      fallback.networkWarning = "Talkie đang gặp trục trặc nhỏ. Bạn bấm Chấm lại giúp mình nhé.";
      state.lastScorecard = fallback;
      state.scoredTurnCount = state.completedTurns;
      els.scorecardLoading.classList.add("is-hidden");
      els.scorecardContent.classList.remove("is-hidden");
      renderScorecard(fallback, gradeObj, unitObj);
    } finally {
      state.isScoring = false;
    }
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

  function blobToBase64Local(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onloadend = function () {
        const result = String(reader.result || "");
        const commaIdx = result.indexOf(",");
        if (commaIdx === -1) {
          reject(new Error("Không chuyển được dữ liệu ghi âm sang base64."));
          return;
        }
        resolve(result.slice(commaIdx + 1));
      };
      reader.onerror = function () {
        reject(reader.error || new Error("Lỗi đọc dữ liệu ghi âm."));
      };
      reader.readAsDataURL(blob);
    });
  }

  function pickPart2MimeType() {
    if (typeof window.MediaRecorder === "undefined" || typeof window.MediaRecorder.isTypeSupported !== "function") {
      return "";
    }
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4;codecs=mp4a.40.2",
      "audio/mp4"
    ];
    for (let i = 0; i < candidates.length; i++) {
      try {
        if (window.MediaRecorder.isTypeSupported(candidates[i])) {
          return candidates[i];
        }
      } catch (e) {
        // Thử định dạng tiếp theo
      }
    }
    return "";
  }

  /**
   * Ghi âm dài cho Phần 2 bài thi nói (mục tiêu 30-60 giây, tối đa 90 giây).
   */
  async function togglePart2LongRecording() {
    if (isPart2RecordingActive()) {
      stopPart2Recording({ discardPending: false });
      return;
    }

    const micErrMsg =
      "Chưa mở được Micro. Bạn kiểm tra quyền Micro trên trình duyệt (nên mở bằng Chrome hoặc Safari) rồi thử lại nhé.";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showSpeechNotice(micErrMsg, "warning");
      return;
    }

    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
    window.ReflexSpeech.stopSpeaking();
    cleanupPart2LevelMonitor();

    state.part2RecSessionId += 1;
    const recSid = state.part2RecSessionId;
    const ownerSessionToken = state.sessionToken;
    state.part2DiscardNext = false;
    state.part2Chunks = [];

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
      console.error("[Talkie Exam Micro] Không lấy được quyền Micro Phần 2:", err);
      showSpeechNotice(micErrMsg, "warning");
      return;
    }

    if (recSid !== state.part2RecSessionId || ownerSessionToken !== state.sessionToken) {
      stream.getTracks().forEach(function (t) {
        t.stop();
      });
      return;
    }

    state.part2Stream = stream;
    const preferredMime = pickPart2MimeType();
    let rec;
    try {
      const opts = { audioBitsPerSecond: 24000 };
      if (preferredMime) opts.mimeType = preferredMime;
      rec = new window.MediaRecorder(stream, opts);
    } catch (e1) {
      try {
        rec = preferredMime
          ? new window.MediaRecorder(stream, { mimeType: preferredMime })
          : new window.MediaRecorder(stream);
      } catch (e2) {
        console.error("[Talkie Exam Micro] Lỗi khởi tạo MediaRecorder Phần 2:", e1, e2);
        releasePart2Stream();
        showSpeechNotice(micErrMsg, "warning");
        return;
      }
    }

    state.part2Recorder = rec;
    state.part2RecStartMs = Date.now();
    state.part2LevelMonitor = window.ReflexSpeech.createAudioLevelMonitor(stream);

    rec.ondataavailable = function (ev) {
      if (recSid !== state.part2RecSessionId) return;
      if (ev && ev.data && ev.data.size > 0) {
        state.part2Chunks.push(ev.data);
      }
    };

    rec.onerror = function (ev) {
      if (recSid !== state.part2RecSessionId) return;
      console.error("[Talkie Exam Micro] Lỗi trong lúc ghi âm Phần 2:", ev && ev.error);
      stopPart2Recording({ discardPending: true });
      if (!state.isBusy && !state.composerLockedForPrep) {
        els.sendBtn.disabled = false;
      }
      showSpeechNotice(micErrMsg, "warning");
    };

    rec.onstop = async function () {
      if (state.speakTimerId) {
        clearInterval(state.speakTimerId);
        state.speakTimerId = null;
      }
      const levelStats = cleanupPart2LevelMonitor();
      releasePart2Stream();

      const wasDiscarded =
        state.part2DiscardNext ||
        recSid !== state.part2RecSessionId ||
        ownerSessionToken !== state.sessionToken;
      const chunksCopy = state.part2Chunks.slice();
      const durationMs = Math.max(0, Date.now() - state.part2RecStartMs);
      const elapsedSec = Math.max(1, Math.round(durationMs / 1000));
      const actualMime = rec.mimeType || preferredMime || "audio/webm";

      if (recSid === state.part2RecSessionId) {
        state.part2Recorder = null;
      }
      state.part2Chunks = [];

      els.micBtn.classList.remove("is-listening");
      els.micBtn.title = "Bấm để nói tiếng Anh";
      if (!state.isBusy && !state.composerLockedForPrep) {
        els.sendBtn.disabled = false;
      }

      if (wasDiscarded) return;

      const cleanMime = window.ReflexAPI.cleanAudioMimeType(actualMime);
      const blob = new Blob(chunksCopy, { type: cleanMime });

      const gate = window.ReflexSpeech.validateRecordedAudio({
        durationMs: durationMs,
        blobSize: blob.size,
        levelStats: levelStats
      });
      if (!gate.ok) {
        console.log("[Talkie Audio Gate] Chặn gửi ghi âm Phần 2:", {
          reason: gate.reason,
          durationMs: durationMs,
          blobSize: blob.size,
          levelStats: levelStats
        });
        showSpeechNotice(gate.message, "warning");
        return;
      }

      try {
        const base64 = await blobToBase64Local(blob);
        if (ownerSessionToken !== state.sessionToken) return;
        submitStudentAudioTurn({
          audioBase64: base64,
          mimeType: cleanMime,
          durationSec: Math.min(elapsedSec, EXAM_PART2_MAX_SECONDS)
        });
      } catch (encodeErr) {
        console.error("[Talkie Exam Micro] Lỗi mã hóa audio Phần 2:", encodeErr);
        showSpeechNotice("Talkie gặp trục trặc nhỏ khi xử lý giọng nói. Bạn thử nói lại nhé.", "warning");
      }
    };

    try {
      rec.start(250);
    } catch (startErr) {
      console.error("[Talkie Exam Micro] Không thể bắt đầu ghi âm Phần 2:", startErr);
      cleanupPart2LevelMonitor();
      releasePart2Stream();
      state.part2Recorder = null;
      showSpeechNotice(micErrMsg, "warning");
      return;
    }

    els.micBtn.classList.add("is-listening");
    els.micBtn.title = "Bấm để dừng và nộp bài Phần 2";
    els.sendBtn.disabled = true;
    showRecordingNotice(0, EXAM_PART2_MAX_SECONDS);
    if (els.cueTimerDisplay) {
      els.cueTimerDisplay.textContent = `00:00 / ${formatMmSs(EXAM_PART2_MAX_SECONDS)}`;
      els.cueTimerDisplay.classList.remove("is-urgent");
    }

    state.speakTimerId = setInterval(function () {
      if (
        recSid !== state.part2RecSessionId ||
        ownerSessionToken !== state.sessionToken ||
        !isPart2RecordingActive()
      ) {
        if (state.speakTimerId) {
          clearInterval(state.speakTimerId);
          state.speakTimerId = null;
        }
        return;
      }
      const elapsed = Math.min(
        EXAM_PART2_MAX_SECONDS,
        Math.floor((Date.now() - state.part2RecStartMs) / 1000)
      );
      showRecordingNotice(elapsed, EXAM_PART2_MAX_SECONDS);
      if (els.cueTimerDisplay) {
        els.cueTimerDisplay.textContent = `${formatMmSs(elapsed)} / ${formatMmSs(EXAM_PART2_MAX_SECONDS)}`;
        els.cueTimerDisplay.classList.toggle("is-urgent", elapsed >= EXAM_PART2_MAX_SECONDS - 10);
      }
      if (elapsed >= EXAM_PART2_MAX_SECONDS) {
        stopPart2Recording({ discardPending: false });
      }
    }, 500);
  }

  function handleMicButtonClick() {
    if (state.isBusy || state.composerLockedForPrep) return;

    const alreadyListening =
      isPart2RecordingActive() || window.ReflexSpeech.getIsListening();

    if (!alreadyListening) {
      // Tự ẩn thông báo nhắc trước đó khi người dùng bấm Micro nói lại
      showSpeechNotice("", "");
      captureReactionTimeIfApplicable();
    }

    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // Bỏ qua lỗi trình duyệt
      }
    }
    window.ReflexSpeech.stopSpeaking();

    const isPart2Speak =
      state.sessionMode === "exam" &&
      state.examState &&
      state.examState.step === "part2_speak";

    if (isPart2Speak && window.ReflexSpeech.isMediaRecorderSupported()) {
      togglePart2LongRecording();
      return;
    }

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
          if (!state.isBusy && !state.composerLockedForPrep) {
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
        rollbackPendingReactionForCurrentQ();
        if (!state.isBusy && !state.composerLockedForPrep) {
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

    // Nút Chấm điểm phiên học (bật từ lượt thứ 3)
    els.finishSessionBtn.addEventListener("click", function () {
      openSummaryModal(false);
    });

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

    // Nút chuyển chế độ Sáng / Tối (Light / Dark Mode)
    if (els.themeToggleBtn) {
      els.themeToggleBtn.addEventListener("click", function () {
        const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        const next = current === "dark" ? "light" : "dark";
        applyTheme(next, true);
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

    // Bắt đầu nói ngay ở Phần 2 (bỏ qua thời gian chuẩn bị 30 giây)
    if (els.startPart2NowBtn) {
      els.startPart2NowBtn.addEventListener("click", function () {
        if (
          state.sessionMode === "exam" &&
          state.examState &&
          state.examState.step === "part2_prep"
        ) {
          enterPart2Speak();
        }
      });
    }

    // Modal Bảng điểm
    els.closeSummaryBtn.addEventListener("click", closeSummaryModal);
    els.retryScoreBtn.addEventListener("click", function () {
      openSummaryModal(true);
    });
    els.retryUnitBtn.addEventListener("click", function () {
      closeSummaryModal();
      if (state.sessionMode === "exam" && state.examState) {
        const examGrade = state.examState.grade;
        const examId = state.examState.examId;
        startExam(examGrade, examId);
        return;
      }
      const gradeObj = getGradeObj(state.selectedGrade);
      const unitObj = getUnitObj(state.selectedGrade, state.selectedUnitId);
      if (gradeObj && unitObj) {
        startUnitConversation(gradeObj, unitObj);
      }
    });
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

  function applyTheme(theme, saveToStorage) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    if (els.themeToggleBtn) {
      const nextLabel =
        resolved === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối";
      els.themeToggleBtn.setAttribute("aria-checked", resolved === "dark" ? "true" : "false");
      els.themeToggleBtn.setAttribute("aria-label", nextLabel);
      els.themeToggleBtn.setAttribute("title", nextLabel);
    }
    if (saveToStorage) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, resolved);
      } catch (e) {
        // Bỏ qua lỗi storage
      }
    }
  }

  function initThemeToggle() {
    const currentAttr = document.documentElement.getAttribute("data-theme");
    if (currentAttr === "dark" || currentAttr === "light") {
      applyTheme(currentAttr, false);
      return;
    }
    let theme = "light";
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark" || saved === "light") {
        theme = saved;
      } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        theme = "dark";
      }
    } catch (e) {
      theme = "light";
    }
    applyTheme(theme, false);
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
    initThemeToggle();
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
