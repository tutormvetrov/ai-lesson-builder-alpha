const authPanel = document.getElementById("auth-panel");
const appShell = document.getElementById("app-shell");
const currentTeacher = document.getElementById("current-teacher");
const logoutButton = document.getElementById("logout-button");
const authForm = document.getElementById("auth-form");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authDisplayName = document.getElementById("auth-display-name");
const authSubmitButton = document.getElementById("auth-submit-button");
const authModeBadge = document.getElementById("auth-mode-badge");
const authDetail = document.getElementById("auth-detail");
const authError = document.getElementById("auth-error");
const privacySummary = document.getElementById("privacy-summary");
const form = document.getElementById("lesson-form");
const topicInput = document.getElementById("topic");
const levelInput = document.getElementById("level");
const goalInput = document.getElementById("goal");
const submitButton = document.getElementById("submit-button");
const regenerateLessonButton = document.getElementById("regenerate-lesson-button");
const statusMessage = document.getElementById("status-message");
const errorMessage = document.getElementById("error-message");
const lessonResult = document.getElementById("lesson-result");
const lessonTitleEditor = document.getElementById("lesson-title-editor");
const lessonOutlineEditor = document.getElementById("lesson-outline-editor");
const lessonExercises = document.getElementById("lesson-exercises");
const lessonAudioScriptEditor = document.getElementById("lesson-audio-script-editor");
const aiHealthBadge = document.getElementById("ai-health-badge");
const aiHealthDetail = document.getElementById("ai-health-detail");
const historyCount = document.getElementById("history-count");
const historyDetail = document.getElementById("history-detail");
const generationBadge = document.getElementById("generation-badge");
const generationDetail = document.getElementById("generation-detail");
const generationDuration = document.getElementById("generation-duration");
const evaluationSummaryBadge = document.getElementById("evaluation-summary-badge");
const evaluationSummary = document.getElementById("evaluation-summary");
const evaluationGrid = document.getElementById("evaluation-grid");
const saveLessonButton = document.getElementById("save-lesson-button");
const editorStatusBadge = document.getElementById("editor-status-badge");
const editorStatusDetail = document.getElementById("editor-status-detail");
const copyLessonButton = document.getElementById("copy-lesson-button");
const copyAudioScriptButton = document.getElementById("copy-audio-script-button");
const exportTextButton = document.getElementById("export-text-button");
const regenerateExerciseButton = document.getElementById("regenerate-exercise-button");
const generateAudioButton = document.getElementById("generate-audio-button");
const audioStatus = document.getElementById("audio-status");
const audioError = document.getElementById("audio-error");
const lessonAudioPlayer = document.getElementById("lesson-audio-player");
const voiceSelect = document.getElementById("voice-select");
const historyList = document.getElementById("history-list");
const historyEmpty = document.getElementById("history-empty");
const refreshHistoryButton = document.getElementById("refresh-history-button");
const historySelectAll = document.getElementById("history-select-all");
const historySelectionCount = document.getElementById("history-selection-count");
const deleteHistoryButton = document.getElementById("delete-history-button");
const historyTopicFilter = document.getElementById("history-topic-filter");
const historyLevelFilter = document.getElementById("history-level-filter");
const historySourceFilter = document.getElementById("history-source-filter");
const historySort = document.getElementById("history-sort");

let currentLesson = null;
let currentRequest = null;
let currentHistoryId = null;
let currentEditedAt = null;
let currentAudio = null;
let visibleHistoryIds = [];
let selectedHistoryIds = new Set();
let currentEditorDirty = false;
let currentSession = {
  authenticated: false,
  bootstrapRequired: false
};

function setBadgeState(element, state, label) {
  element.className = "status-badge";
  element.classList.add(`status-${state}`);
  element.textContent = label;
}

function showAuthState(session) {
  currentSession = session;
  authError.hidden = true;
  authError.textContent = "";

  if (session.authenticated && session.teacher) {
    authPanel.hidden = true;
    appShell.hidden = false;
    logoutButton.hidden = false;
    currentTeacher.textContent = `${session.teacher.displayName} (${session.teacher.email})`;
    return;
  }

  appShell.hidden = true;
  authPanel.hidden = false;
  logoutButton.hidden = true;
  currentTeacher.textContent = "Not signed in.";

  if (session.bootstrapRequired) {
    setBadgeState(authModeBadge, "warning", "Create first account");
    authDetail.textContent =
      "This app has no teacher accounts yet. Create the first local teacher account to continue.";
    authSubmitButton.textContent = "Create account";
  } else {
    setBadgeState(authModeBadge, "neutral", "Sign in required");
    authDetail.textContent =
      "Sign in with a teacher account to generate and store lesson drafts.";
    authSubmitButton.textContent = "Sign in";
  }
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, options);

  if (response.status === 401) {
    const session = await fetch("/api/auth/session").then((value) => value.json());
    showAuthState(session);
    throw new Error("Authentication required.");
  }

  return response;
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  regenerateLessonButton.disabled = isLoading || !currentRequest;
  submitButton.textContent = isLoading ? "Generating..." : "Generate lesson";
  statusMessage.hidden = !isLoading;
  statusMessage.textContent = isLoading ? "Building lesson draft..." : "";
}

function setAudioLoading(isLoading) {
  generateAudioButton.disabled = isLoading || !currentLesson;
  voiceSelect.disabled = isLoading;
  generateAudioButton.textContent = isLoading
    ? "Generating audio..."
    : currentAudio
      ? "Regenerate audio"
      : "Generate audio";
  audioStatus.textContent = isLoading ? "Creating local WAV preview..." : "";
}

function setSaveLoading(isLoading) {
  saveLessonButton.disabled =
    isLoading || !currentLesson || (!currentEditorDirty && currentHistoryId);
  saveLessonButton.textContent = isLoading ? "Saving..." : "Save edits";
}

function clearMessages() {
  errorMessage.hidden = true;
  errorMessage.textContent = "";
  statusMessage.hidden = true;
  statusMessage.textContent = "";
}

function showStatus(message) {
  statusMessage.hidden = false;
  statusMessage.textContent = message;
}

function showError(message) {
  errorMessage.hidden = false;
  errorMessage.textContent = message;
}

function formatDuration(durationMs) {
  if (!durationMs && durationMs !== 0) {
    return "Not available";
  }

  if (durationMs < 1000) {
    return `${durationMs} ms`;
  }

  return `${(durationMs / 1000).toFixed(1)} s`;
}

function formatHistoryDate(value) {
  return new Date(value).toLocaleString();
}

function updateHistorySelectionUi() {
  const visibleSelectedCount = visibleHistoryIds.filter((id) =>
    selectedHistoryIds.has(id)
  ).length;
  const allVisibleSelected =
    visibleHistoryIds.length > 0 &&
    visibleHistoryIds.every((id) => selectedHistoryIds.has(id));

  historySelectionCount.textContent = `${selectedHistoryIds.size} selected`;
  deleteHistoryButton.disabled = selectedHistoryIds.size === 0;
  historySelectAll.checked = allVisibleSelected;
  historySelectAll.indeterminate =
    visibleSelectedCount > 0 && !allVisibleSelected;
  historySelectAll.disabled = visibleHistoryIds.length === 0;
}

function updateEditorStatus() {
  if (!currentLesson) {
    setBadgeState(editorStatusBadge, "neutral", "Saved");
    editorStatusDetail.textContent = "";
    saveLessonButton.disabled = true;
    return;
  }

  if (currentEditorDirty) {
    setBadgeState(editorStatusBadge, "warning", "Unsaved");
    editorStatusDetail.textContent = currentHistoryId
      ? "You have manual edits that are not yet saved back to this history entry."
      : "This draft is not yet saved to lesson history.";
  } else if (currentHistoryId) {
    setBadgeState(editorStatusBadge, "success", "Saved");
    editorStatusDetail.textContent = currentEditedAt
      ? `Manual edits saved on ${formatHistoryDate(currentEditedAt)}.`
      : "This generated draft is already stored in lesson history.";
  } else {
    setBadgeState(editorStatusBadge, "neutral", "New Draft");
    editorStatusDetail.textContent =
      "This draft is open in the editor only. Save it to add it to lesson history.";
  }

  saveLessonButton.disabled = !currentLesson || (!currentEditorDirty && currentHistoryId);
}

function markLessonDirty() {
  if (!currentLesson) {
    return;
  }

  currentEditorDirty = true;
  updateEditorStatus();
}

function getCurrentRequestFromForm() {
  return {
    topic: topicInput.value.trim(),
    level: levelInput.value,
    goal: goalInput.value.trim() || undefined
  };
}

function fillFormFromRequest(request) {
  topicInput.value = request.topic || "";
  levelInput.value = request.level || "A1";
  goalInput.value = request.goal || "";
}

function cloneLesson(lesson) {
  return JSON.parse(JSON.stringify(lesson));
}

function renderAIHealth(health) {
  const labelMap = {
    available: "Live Ollama",
    fallback: "Fallback Ready",
    disabled: "Stub Mode",
    unavailable: "Ollama Required"
  };
  const stateMap = {
    available: "success",
    fallback: "warning",
    disabled: "neutral",
    unavailable: "danger"
  };

  setBadgeState(
    aiHealthBadge,
    stateMap[health.status] || "neutral",
    labelMap[health.status] || "Unknown"
  );
  aiHealthDetail.textContent = health.detail;
}

function renderGenerationInfo(lesson) {
  const generation = lesson.generation;
  const labelMap = {
    ollama: "Live Ollama",
    fallback: "Fallback Draft",
    stub: "Stub Draft"
  };
  const stateMap = {
    ollama: "success",
    fallback: "warning",
    stub: "neutral"
  };

  setBadgeState(
    generationBadge,
    stateMap[generation.source] || "neutral",
    labelMap[generation.source] || "Unknown"
  );
  const fallbackLine = lesson.meta?.fallbackReason
    ? ` Fallback reason: ${lesson.meta.fallbackReason}`
    : "";
  generationDetail.textContent =
    `${generation.detail} Mode: ${lesson.meta?.generationMode || "n/a"}. Provider: ${lesson.meta?.providerUsed || "unknown"}.${fallbackLine}`;
  generationDuration.textContent = `Generation time: ${formatDuration(lesson.meta?.durationMs ?? generation.durationMs)}`;
}

function renderEvaluation(evaluation) {
  const average =
    (
      evaluation.relevance +
      evaluation.cefrFit +
      evaluation.teacherUsefulness +
      evaluation.exerciseQuality +
      evaluation.audioClarity
    ) / 5;
  const state = average >= 4.2 ? "success" : average >= 3.3 ? "warning" : "danger";

  setBadgeState(evaluationSummaryBadge, state, `${average.toFixed(1)} / 5`);
  evaluationSummary.textContent = evaluation.summary;
  evaluationGrid.replaceChildren();

  [
    ["Relevance", evaluation.relevance],
    ["CEFR Fit", evaluation.cefrFit],
    ["Teacher Usefulness", evaluation.teacherUsefulness],
    ["Exercise Quality", evaluation.exerciseQuality],
    ["Audio Clarity", evaluation.audioClarity]
  ].forEach(([label, score]) => {
    const card = document.createElement("div");
    card.className = "evaluation-item";
    card.innerHTML = `<strong>${label}</strong><span>${score} / 5</span>`;
    evaluationGrid.appendChild(card);
  });
}

function resetAudioPreview() {
  currentAudio = null;
  audioStatus.textContent = "";
  audioError.hidden = true;
  audioError.textContent = "";
  lessonAudioPlayer.hidden = true;
  lessonAudioPlayer.pause();
  lessonAudioPlayer.removeAttribute("src");
  lessonAudioPlayer.load();
  generateAudioButton.textContent = "Generate audio";
}

function clearLesson() {
  lessonResult.hidden = true;
  currentLesson = null;
  currentHistoryId = null;
  currentEditedAt = null;
  currentEditorDirty = false;
  lessonTitleEditor.value = "";
  lessonOutlineEditor.replaceChildren();
  lessonExercises.replaceChildren();
  lessonAudioScriptEditor.value = "";
  evaluationGrid.replaceChildren();
  evaluationSummary.textContent = "";
  setBadgeState(generationBadge, "neutral", "Unknown");
  generationDetail.textContent = "";
  generationDuration.textContent = "";
  setBadgeState(evaluationSummaryBadge, "neutral", "Pending");
  setBadgeState(editorStatusBadge, "neutral", "Saved");
  editorStatusDetail.textContent = "";
  resetAudioPreview();
  saveLessonButton.disabled = true;
  copyLessonButton.disabled = true;
  copyAudioScriptButton.disabled = true;
  exportTextButton.disabled = true;
  generateAudioButton.disabled = true;
  regenerateExerciseButton.disabled = true;
  regenerateLessonButton.disabled = !currentRequest;
}

function buildOutlineEditorItem(item, index) {
  const wrapper = document.createElement("div");
  wrapper.className = "outline-item";

  const label = document.createElement("label");
  label.className = "field";
  label.innerHTML = `<span>Step ${index + 1}</span>`;

  const textarea = document.createElement("textarea");
  textarea.rows = 2;
  textarea.value = item;
  textarea.addEventListener("input", () => {
    if (currentLesson) {
      currentLesson.outline[index] = textarea.value.trim();
      markLessonDirty();
    }
  });

  label.appendChild(textarea);
  wrapper.appendChild(label);
  return wrapper;
}

function buildExerciseEditor(exercise, index) {
  const wrapper = document.createElement("article");
  wrapper.className = "exercise-card";

  const fields = document.createElement("div");
  fields.className = "exercise-editor-fields";

  const typeField = document.createElement("label");
  typeField.className = "field";
  typeField.innerHTML = "<span>Type</span>";
  const typeInput = document.createElement("input");
  typeInput.value = exercise.type;
  typeInput.addEventListener("input", () => {
    if (currentLesson) {
      currentLesson.exercises[index].type = typeInput.value.trim();
      markLessonDirty();
    }
  });
  typeField.appendChild(typeInput);

  const titleField = document.createElement("label");
  titleField.className = "field";
  titleField.innerHTML = "<span>Title</span>";
  const titleInput = document.createElement("input");
  titleInput.value = exercise.title;
  titleInput.addEventListener("input", () => {
    if (currentLesson) {
      currentLesson.exercises[index].title = titleInput.value.trim();
      markLessonDirty();
    }
  });
  titleField.appendChild(titleInput);

  const contentField = document.createElement("label");
  contentField.className = "field field-wide";
  contentField.innerHTML = "<span>Teacher-facing content</span>";
  const contentInput = document.createElement("textarea");
  contentInput.rows = 4;
  contentInput.value = exercise.content;
  contentInput.addEventListener("input", () => {
    if (currentLesson) {
      currentLesson.exercises[index].content = contentInput.value.trim();
      markLessonDirty();
    }
  });
  contentField.appendChild(contentInput);

  fields.append(typeField, titleField, contentField);
  wrapper.appendChild(fields);
  return wrapper;
}

function renderLesson(lesson, request = currentRequest, options = {}) {
  const nextHistoryId =
    options.historyId !== undefined ? options.historyId : lesson.historyId || null;
  const nextEditedAt =
    options.editedAt !== undefined ? options.editedAt : currentEditedAt;

  clearLesson();

  currentLesson = cloneLesson(lesson);
  currentRequest = request;
  currentHistoryId = nextHistoryId;
  currentEditedAt = nextEditedAt || null;
  currentEditorDirty = false;

  lessonTitleEditor.value = currentLesson.title;
  lessonTitleEditor.oninput = () => {
    if (currentLesson) {
      currentLesson.title = lessonTitleEditor.value.trim();
      markLessonDirty();
    }
  };

  currentLesson.outline.forEach((item, index) => {
    lessonOutlineEditor.appendChild(buildOutlineEditorItem(item, index));
  });

  currentLesson.exercises.forEach((exercise, index) => {
    lessonExercises.appendChild(buildExerciseEditor(exercise, index));
  });

  lessonAudioScriptEditor.value = currentLesson.audioScript;
  lessonAudioScriptEditor.oninput = () => {
    if (currentLesson) {
      currentLesson.audioScript = lessonAudioScriptEditor.value.trim();
      markLessonDirty();
    }
  };

  renderGenerationInfo(currentLesson);
  renderEvaluation(currentLesson.evaluation);
  updateEditorStatus();

  lessonResult.hidden = false;
  copyLessonButton.disabled = false;
  copyAudioScriptButton.disabled = false;
  exportTextButton.disabled = false;
  generateAudioButton.disabled = false;
  regenerateExerciseButton.disabled = false;
  regenerateLessonButton.disabled = false;
}

function formatLessonAsText(lesson, request) {
  const exerciseLines = lesson.exercises.flatMap((exercise, index) => [
    `Exercise ${index + 1}: ${exercise.title}`,
    `Type: ${exercise.type}`,
    exercise.content,
    ""
  ]);

  return [
    lesson.title,
    "",
    `Topic: ${request?.topic || "Not specified"}`,
    `CEFR level: ${request?.level || "Not specified"}`,
    `Goal: ${request?.goal || "Not specified"}`,
    `Generation source: ${lesson.generation.source}`,
    `Generation mode: ${lesson.meta?.generationMode || "n/a"}`,
    `Provider used: ${lesson.meta?.providerUsed || "unknown"}`,
    `Fallback reason: ${lesson.meta?.fallbackReason || "None"}`,
    `Generation time: ${formatDuration(lesson.meta?.durationMs ?? lesson.generation.durationMs)}`,
    "",
    "Outline",
    ...lesson.outline.map((item, index) => `${index + 1}. ${item}`),
    "",
    ...exerciseLines,
    "Audio Script",
    lesson.audioScript
  ].join("\n");
}

function buildCurrentLessonPayload() {
  return {
    ...cloneLesson(currentLesson),
    title: lessonTitleEditor.value.trim(),
    outline: Array.from(lessonOutlineEditor.querySelectorAll("textarea"))
      .map((node) => node.value.trim())
      .filter(Boolean),
    exercises: Array.from(lessonExercises.querySelectorAll(".exercise-card")).map(
      (card) => {
        const inputs = card.querySelectorAll("input, textarea");
        return {
          type: inputs[0].value.trim(),
          title: inputs[1].value.trim(),
          content: inputs[2].value.trim()
        };
      }
    ),
    audioScript: lessonAudioScriptEditor.value.trim()
  };
}

async function saveLessonEdits() {
  if (!currentLesson || !currentRequest) {
    return;
  }

  clearMessages();
  setSaveLoading(true);

  try {
    const response = await apiFetch("/api/history/save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        historyId: currentHistoryId || undefined,
        request: currentRequest,
        lesson: buildCurrentLessonPayload()
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to save lesson edits.");
    }

    currentHistoryId = data.entry.id;
    currentEditedAt = data.entry.editedAt || null;
    currentEditorDirty = false;
    renderLesson(data.entry.lesson, data.entry.request, {
      historyId: data.entry.id,
      editedAt: data.entry.editedAt || null
    });
    await loadHistory();
    showStatus(
      data.entry.editedAt
        ? "Lesson edits saved to history."
        : "Lesson saved to history."
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    showError(error instanceof Error ? error.message : "Unable to save lesson edits.");
  } finally {
    setSaveLoading(false);
  }
}

async function copyText(text, successMessage) {
  if (!text) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    showStatus(successMessage);
  } catch {
    showError("Clipboard access failed in this browser context.");
  }
}

function downloadTextFile(fileName, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function getHistoryQueryString() {
  const params = new URLSearchParams();

  if (historyTopicFilter.value.trim()) {
    params.set("topic", historyTopicFilter.value.trim());
  }

  if (historyLevelFilter.value) {
    params.set("level", historyLevelFilter.value);
  }

  if (historySourceFilter.value) {
    params.set("source", historySourceFilter.value);
  }

  if (historySort.value) {
    params.set("sort", historySort.value);
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

function renderHistory(historyResponse) {
  historyList.replaceChildren();
  historyEmpty.hidden = historyResponse.items.length > 0;
  historyCount.textContent = String(historyResponse.total);
  historyDetail.textContent = `Showing ${historyResponse.items.length} saved lesson drafts for this teacher account.`;
  visibleHistoryIds = historyResponse.items.map((entry) => entry.id);
  selectedHistoryIds = new Set(
    Array.from(selectedHistoryIds).filter((id) => visibleHistoryIds.includes(id))
  );

  historyResponse.items.forEach((entry) => {
    const item = document.createElement("article");
    item.className = "history-card";

    const topRow = document.createElement("div");
    topRow.className = "history-top-row";

    const selectLabel = document.createElement("label");
    selectLabel.className = "history-checkbox";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selectedHistoryIds.has(entry.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        selectedHistoryIds.add(entry.id);
      } else {
        selectedHistoryIds.delete(entry.id);
      }

      updateHistorySelectionUi();
    });

    const checkboxText = document.createElement("span");
    checkboxText.textContent = "Select";
    selectLabel.append(checkbox, checkboxText);

    const heading = document.createElement("h3");
    heading.className = "history-title";
    heading.textContent = entry.lesson.title;

    const meta = document.createElement("p");
    meta.className = "history-meta";
    meta.textContent = `${entry.request.topic} · ${entry.request.level} · ${formatHistoryDate(entry.updatedAt)}${entry.editedAt ? " · edited" : ""}`;

    const source = document.createElement("p");
    source.className = "history-meta";
    source.textContent = `Source: ${entry.generationSource} · Audio: ${entry.audio ? "ready" : "not generated"}`;

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "secondary-button";
    openButton.textContent = "Open";
    openButton.addEventListener("click", () => {
      fillFormFromRequest(entry.request);
      renderLesson(entry.lesson, entry.request, {
        historyId: entry.id,
        editedAt: entry.editedAt || null
      });
      showStatus("Saved lesson opened in the editor.");
    });

    const reuseButton = document.createElement("button");
    reuseButton.type = "button";
    reuseButton.className = "secondary-button";
    reuseButton.textContent = "Reuse";
    reuseButton.addEventListener("click", async () => {
      fillFormFromRequest(entry.request);
      await requestLesson("/api/lessons", entry.request, "Generated a new draft from a saved request.");
    });

    const duplicateButton = document.createElement("button");
    duplicateButton.type = "button";
    duplicateButton.className = "secondary-button";
    duplicateButton.textContent = "Duplicate";
    duplicateButton.addEventListener("click", () => {
      fillFormFromRequest(entry.request);
      renderLesson(
        {
          ...cloneLesson(entry.lesson),
          historyId: undefined
        },
        entry.request,
        { historyId: null, editedAt: null }
      );
      showStatus("Duplicated saved lesson into the editor.");
    });

    actions.append(openButton, reuseButton, duplicateButton);
    topRow.append(selectLabel, heading);
    item.append(topRow, meta, source, actions);
    historyList.appendChild(item);
  });

  updateHistorySelectionUi();
}

async function loadPrivacy() {
  try {
    const response = await fetch("/api/privacy");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load privacy policy.");
    }

    privacySummary.textContent = `${data.summary} Retention window: ${data.retentionDays} days.`;
  } catch {
    privacySummary.textContent =
      "Teacher accounts, lesson drafts, and generated audio stay on this machine.";
  }
}

async function loadAIHealth() {
  try {
    const response = await apiFetch("/api/ai-health");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to check AI health.");
    }

    renderAIHealth(data);
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    setBadgeState(aiHealthBadge, "danger", "Health Check Failed");
    aiHealthDetail.textContent =
      error instanceof Error ? error.message : "Unable to check AI health.";
  }
}

async function loadVoices() {
  voiceSelect.replaceChildren();

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = "Default voice";
  voiceSelect.appendChild(defaultOption);

  try {
    const response = await apiFetch("/api/audio/voices");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load installed voices.");
    }

    data.forEach((voice) => {
      const option = document.createElement("option");
      option.value = voice.id;
      option.textContent = voice.name;
      voiceSelect.appendChild(option);
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    audioStatus.textContent =
      error instanceof Error ? error.message : "Unable to load voices.";
  }
}

async function loadHistory() {
  try {
    const response = await apiFetch(`/api/history${getHistoryQueryString()}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load lesson history.");
    }

    renderHistory(data);
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    historyList.replaceChildren();
    historyEmpty.hidden = false;
    historyCount.textContent = "0";
    historyDetail.textContent = "History is currently unavailable.";
    visibleHistoryIds = [];
    selectedHistoryIds = new Set();
    updateHistorySelectionUi();
    historyEmpty.textContent =
      error instanceof Error ? error.message : "Unable to load lesson history.";
  }
}

async function deleteSelectedHistory() {
  if (selectedHistoryIds.size === 0) {
    return;
  }

  const ids = Array.from(selectedHistoryIds);
  const confirmed = confirm(`Delete ${ids.length} selected lesson draft(s)?`);

  if (!confirmed) {
    return;
  }

  deleteHistoryButton.disabled = true;

  try {
    const response = await apiFetch("/api/history/delete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ids
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to delete selected lessons.");
    }

    if (currentHistoryId && selectedHistoryIds.has(currentHistoryId)) {
      currentHistoryId = null;
      currentEditedAt = null;
    }

    selectedHistoryIds = new Set();
    updateHistorySelectionUi();
    updateEditorStatus();
    await loadHistory();
    showStatus(`Deleted ${data.deletedCount} lesson draft(s).`);
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    showError(
      error instanceof Error ? error.message : "Unable to delete selected lessons."
    );
  } finally {
    deleteHistoryButton.disabled = selectedHistoryIds.size === 0;
  }
}

async function requestLesson(endpoint, payload, successMessage) {
  clearMessages();
  clearLesson();
  setLoading(true);
  currentRequest = payload;

  try {
    const response = await apiFetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to generate lesson.");
    }

    renderLesson(data, payload);
    showStatus(successMessage);
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    showError(error instanceof Error ? error.message : "Unable to generate lesson.");
  } finally {
    setLoading(false);
    if (currentSession.authenticated) {
      await Promise.all([loadAIHealth(), loadHistory()]);
    }
  }
}

async function regenerateExercise(index = 0) {
  if (!currentLesson || !currentRequest) {
    return;
  }

  clearMessages();
  regenerateExerciseButton.disabled = true;
  regenerateExerciseButton.textContent = "Regenerating...";

  try {
    const response = await apiFetch("/api/exercises/regenerate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        request: currentRequest,
        lesson: {
          title: lessonTitleEditor.value.trim(),
          outline: Array.from(
            lessonOutlineEditor.querySelectorAll("textarea")
          )
            .map((node) => node.value.trim())
            .filter(Boolean),
          exercises: currentLesson.exercises,
          audioScript: lessonAudioScriptEditor.value.trim()
        }
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to regenerate exercise.");
    }

    currentLesson.exercises[index] = data.exercise;
    currentLesson.generation = data.generation;
    currentLesson.meta = data.meta;
    currentLesson.evaluation = data.evaluation;
    renderLesson(currentLesson, currentRequest, { historyId: currentHistoryId });
    showStatus("Exercise regenerated.");
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    showError(
      error instanceof Error ? error.message : "Unable to regenerate exercise."
    );
  } finally {
    regenerateExerciseButton.disabled = false;
    regenerateExerciseButton.textContent = "Regenerate first exercise";
  }
}

async function generateAudioPreview() {
  if (!currentLesson) {
    return;
  }

  resetAudioPreview();
  setAudioLoading(true);

  try {
    const response = await apiFetch("/api/audio", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: lessonAudioScriptEditor.value.trim(),
        voice: voiceSelect.value || undefined,
        historyId: currentHistoryId || undefined
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to generate audio preview.");
    }

    currentAudio = data;
    audioStatus.textContent = `Audio ready in ${formatDuration(data.meta?.durationMs ?? data.durationMs)} using ${data.voice || "the default voice"}.`;
    lessonAudioPlayer.src = data.audioUrl;
    lessonAudioPlayer.hidden = false;
    lessonAudioPlayer.load();
    generateAudioButton.textContent = "Regenerate audio";
    await loadHistory();
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return;
    }

    audioError.hidden = false;
    audioError.textContent =
      error instanceof Error ? error.message : "Unable to generate audio preview.";
  } finally {
    setAudioLoading(false);
  }
}

async function loadSessionAndProtectedData() {
  const response = await fetch("/api/auth/session");
  const session = await response.json();
  showAuthState(session);

  if (!session.authenticated) {
    return;
  }

  await Promise.all([loadAIHealth(), loadHistory(), loadVoices()]);
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.hidden = true;
  authError.textContent = "";
  authSubmitButton.disabled = true;

  try {
    const endpoint = currentSession.bootstrapRequired
      ? "/api/auth/register"
      : "/api/auth/login";
    const payload = currentSession.bootstrapRequired
      ? {
          email: authEmail.value.trim(),
          password: authPassword.value,
          displayName: authDisplayName.value.trim() || undefined
        }
      : {
          email: authEmail.value.trim(),
          password: authPassword.value
        };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to complete authentication.");
    }

    authPassword.value = "";
    showAuthState(data);
    await Promise.all([loadAIHealth(), loadHistory(), loadVoices()]);
  } catch (error) {
    authError.hidden = false;
    authError.textContent =
      error instanceof Error ? error.message : "Unable to complete authentication.";
  } finally {
    authSubmitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  clearLesson();
  showAuthState({
    authenticated: false,
    bootstrapRequired: false
  });
  await loadSessionAndProtectedData();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const request = getCurrentRequestFromForm();
  await requestLesson("/api/lessons", request, "Lesson draft generated.");
});

regenerateLessonButton.addEventListener("click", async () => {
  if (!currentRequest) {
    return;
  }

  const request = getCurrentRequestFromForm();
  await requestLesson("/api/lessons/regenerate", request, "Lesson regenerated.");
});

saveLessonButton.addEventListener("click", saveLessonEdits);

copyLessonButton.addEventListener("click", async () => {
  if (!currentLesson) {
    return;
  }

  await copyText(
    formatLessonAsText(currentLesson, currentRequest),
    "Lesson copied as plain text."
  );
});

copyAudioScriptButton.addEventListener("click", async () => {
  if (!currentLesson) {
    return;
  }

  await copyText(
    lessonAudioScriptEditor.value.trim(),
    "Audio script copied to clipboard."
  );
});

exportTextButton.addEventListener("click", () => {
  if (!currentLesson) {
    return;
  }

  const fileName = `${(lessonTitleEditor.value || "lesson").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.txt`;
  downloadTextFile(fileName, formatLessonAsText(currentLesson, currentRequest));
  showStatus("Text export downloaded.");
});

regenerateExerciseButton.addEventListener("click", () => regenerateExercise(0));
generateAudioButton.addEventListener("click", generateAudioPreview);
refreshHistoryButton.addEventListener("click", loadHistory);
deleteHistoryButton.addEventListener("click", deleteSelectedHistory);
historySelectAll.addEventListener("change", () => {
  if (historySelectAll.checked) {
    visibleHistoryIds.forEach((id) => selectedHistoryIds.add(id));
  } else {
    visibleHistoryIds.forEach((id) => selectedHistoryIds.delete(id));
  }

  historyList
    .querySelectorAll('input[type="checkbox"]')
    .forEach((element) => {
      element.checked = historySelectAll.checked;
    });
  updateHistorySelectionUi();
});

[historyTopicFilter, historyLevelFilter, historySourceFilter, historySort].forEach(
  (element) => {
    const eventName = element.tagName === "INPUT" ? "input" : "change";
    element.addEventListener(eventName, () => {
      if (currentSession.authenticated) {
        loadHistory();
      }
    });
  }
);

copyLessonButton.disabled = true;
copyAudioScriptButton.disabled = true;
exportTextButton.disabled = true;
generateAudioButton.disabled = true;
regenerateExerciseButton.disabled = true;
regenerateLessonButton.disabled = true;
deleteHistoryButton.disabled = true;
historySelectAll.disabled = true;
saveLessonButton.disabled = true;

Promise.all([loadPrivacy(), loadSessionAndProtectedData()]);
