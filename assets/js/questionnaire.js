/**
 * Questionnaire engine.
 *
 * Everything is driven by data/questionnaire.json: steps, sections, fields and
 * help keys. Adding a question never requires touching this file.
 *
 * Answers are kept in memory and mirrored to localStorage (see store.js).
 * Navigation uses hash routes (see router.js) so the browser back button works.
 */

import { t, tRaw, formatCurrency, formatDate } from "./i18n.js";
import {
  loadContactAnswers,
  loadSessionAnswers,
  saveProgress,
  clearProgress,
  takeLegacyAnswers
} from "./store.js";
import { initRouter, parseRoute, replaceRoute, navigate } from "./router.js";
import { createElement, renderField, setFieldError, validateField } from "./fields.js";
import { createSheetPdf, sheetFileName } from "./pdf.js";

const DATA_URL = "/data/questionnaire.json";
const PRESETS_URL = "/data/presets.json";
const SAVE_DELAY_MS = 250;

const state = {
  steps: [],
  answers: {},
  currentStepId: null,
  presets: [],
  presetsUpdatedAt: null,
  presetsProvisional: false
};

/** @type {Record<string, HTMLElement | null>} */
const dom = {};

let saveTimer = 0;
/** @type {Array<{ field: object, path: string, section: object, step: object, wrapper: HTMLElement }>} */
let renderedFields = [];

function cacheDom() {
  dom.landing = document.querySelector("#view-landing");
  dom.questionnaire = document.querySelector("#view-questionnaire");
  dom.content = document.querySelector("#step-content");
  dom.progressBar = document.querySelector("#progress-bar");
  dom.progressText = document.querySelector("#progress-text");
  dom.prev = document.querySelector("#btn-prev");
  dom.next = document.querySelector("#btn-next");
  dom.announcer = document.querySelector("#step-announcer");
  dom.form = document.querySelector("#questionnaire-form");
  dom.summary = document.querySelector("#view-summary");
  dom.summaryContent = document.querySelector("#summary-content");
  dom.print = document.querySelector("#summary-print");
  dom.download = document.querySelector("#summary-download");
  dom.share = document.querySelector("#summary-share");
  dom.email = document.querySelector("#summary-email");
  dom.copy = document.querySelector("#summary-copy");
  dom.clear = document.querySelector("#summary-clear");
  dom.footerClear = document.querySelector("#clear-data");
  dom.confirm = document.querySelector("#confirm-dialog");
}

function answerPath(step, section, field) {
  return `${step.id}.${section.id}.${field.id}`;
}

function getAnswer(path) {
  return state.answers[path] ?? {};
}

function setAnswer(path, patch) {
  state.answers[path] = { ...getAnswer(path), ...patch };
  scheduleSave();
  refreshVisibility();
}

/**
 * Evaluates a `showIf` condition against the current answers.
 * Supported clauses: `in`, `equals`, `not`, `containsAny`, combined with `any`.
 */
function isVisible(field, step, section) {
  const condition = field.showIf;
  if (!condition) {
    return true;
  }

  const clauses = Array.isArray(condition.any) ? condition.any : [condition];

  return clauses.some((clause) => {
    const answer = getAnswer(`${step.id}.${section.id}.${clause.field}`);
    const value = answer.value;

    if ("not" in clause) {
      return value !== clause.not;
    }
    if ("equals" in clause) {
      return value === clause.equals;
    }
    if (Array.isArray(value)) {
      if (Array.isArray(clause.containsAny)) {
        return clause.containsAny.some((item) => value.includes(item));
      }
      if (Array.isArray(clause.in)) {
        return value.some((item) => clause.in.includes(item));
      }
      return false;
    }
    if (Array.isArray(clause.in)) {
      return clause.in.includes(value);
    }
    if (Array.isArray(clause.containsAny)) {
      return clause.containsAny.includes(value);
    }
    return false;
  });
}

/** Hides or shows the fields whose condition changed, without re-rendering. */
function refreshVisibility() {
  for (const rendered of renderedFields) {
    if (!rendered.field.showIf) {
      continue;
    }
    const visible = isVisible(rendered.field, rendered.step, rendered.section);
    if (rendered.wrapper.hidden === visible) {
      rendered.wrapper.hidden = !visible;
      if (!visible) {
        setFieldError(rendered.wrapper, null);
      }
    }
  }
}

/**
 * Copies a preset into the target step, only where the visitor has not answered
 * yet: changing a preset never overwrites a deliberate choice.
 */
function applyPreset(presetId, targetStepId) {
  if (!targetStepId) {
    return;
  }
  const preset = state.presets.find((item) => item.id === presetId);
  const step = state.steps.find((item) => item.id === targetStepId);
  if (!preset || !step) {
    return;
  }

  for (const section of step.sections ?? []) {
    for (const field of section.fields ?? []) {
      const value = preset.values?.[field.id];
      if (value === undefined) {
        continue;
      }
      const path = `${step.id}.${section.id}.${field.id}`;
      const existing = getAnswer(path);
      const untouched =
        existing.value === undefined || existing.value === "" || existing.unknown === true;
      if (untouched) {
        setAnswer(path, { value, unknown: false });
      }
    }
  }
}

/**
 * Splits the answers between the two storages: the steps flagged
 * `"persistent": true` (contact details) stay on the device, everything else
 * only lives as long as the tab.
 */
function splitAnswers() {
  const contactAnswers = {};
  const sessionAnswers = {};

  for (const [answerPath, answer] of Object.entries(state.answers)) {
    if (isPersistentPath(answerPath)) {
      contactAnswers[answerPath] = answer;
    } else {
      sessionAnswers[answerPath] = answer;
    }
  }

  return { contactAnswers, sessionAnswers };
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveProgress({
      currentStepId: state.currentStepId,
      ...splitAnswers()
    });
  }, SAVE_DELAY_MS);
}

function findStepIndex(stepId) {
  return state.steps.findIndex((step) => step.id === stepId);
}

/* ---------- Loading ---------- */

async function loadData() {
  try {
    const [questionnaireResponse, presetsResponse] = await Promise.all([
      fetch(DATA_URL, { cache: "no-cache" }),
      fetch(PRESETS_URL, { cache: "no-cache" }).catch(() => null)
    ]);

    if (!questionnaireResponse.ok) {
      throw new Error(`HTTP ${questionnaireResponse.status}`);
    }

    const data = await questionnaireResponse.json();
    if (!Array.isArray(data.steps) || data.steps.length === 0) {
      throw new Error("No steps defined");
    }
    state.steps = data.steps;
    refreshPersistentPrefixes();

    // The preset list is optional: without it the visitor can still answer freely.
    if (presetsResponse?.ok) {
      try {
        const presetsData = await presetsResponse.json();
        state.presets = Array.isArray(presetsData.presets) ? presetsData.presets : [];
        state.presetsUpdatedAt = presetsData.updatedAt ?? null;
        state.presetsProvisional = presetsData.provisional === true;
      } catch {
        state.presets = [];
      }
    }

    return true;
  } catch (error) {
    console.warn("[questionnaire] Could not load the questionnaire.", error);
    return false;
  }
}

/** Answer paths belonging to a step flagged `"persistent": true`. */
const persistentPrefixes = [];

function isPersistentPath(answerPath) {
  return persistentPrefixes.some((prefix) => answerPath.startsWith(prefix));
}

function refreshPersistentPrefixes() {
  persistentPrefixes.length = 0;
  for (const step of state.steps) {
    if (step.persistent === true) {
      persistentPrefixes.push(`${step.id}.`);
    }
  }
}

function restoreProgress() {
  // Former single-storage format: split it into the two current storages once.
  takeLegacyAnswers(isPersistentPath);

  const contactAnswers = loadContactAnswers() ?? {};
  const session = loadSessionAnswers();

  state.answers = { ...(session?.answers ?? {}), ...contactAnswers };
  state.currentStepId = session?.currentStepId ?? null;
  dropStaleUnknownAnswers();
}

/**
 * Older saves may contain `unknown: true` on fields that no longer offer the
 * option (contact details, free text, presets…). Those flags are discarded so
 * that validation and the sheet never show "I don't know" for them.
 */
function dropStaleUnknownAnswers() {
  for (const step of state.steps) {
    for (const section of step.sections ?? []) {
      for (const field of section.fields ?? []) {
        if (field.unknownAllowed !== false || field.type === "repeat") {
          continue;
        }
        const path = `${step.id}.${section.id}.${field.id}`;
        const answer = state.answers[path];
        if (answer?.unknown) {
          state.answers[path] = { ...answer, unknown: false, value: "" };
        }
      }
    }
  }
}

function showLoadError() {
  if (!dom.content) {
    return;
  }
  showView("questionnaire");
  dom.content.replaceChildren(
    createElement("p", { class: "notice notice--error", text: t("validation.loadError") })
  );
  dom.prev?.setAttribute("hidden", "");
  dom.next?.setAttribute("hidden", "");
}

/* ---------- Views ---------- */

/** Name of the view currently on screen: "landing", "questionnaire" or "summary". */
let currentView = "landing";

/**
 * Shows exactly one view and hides the other two. This is the only function
 * allowed to change view visibility, so a view can never stay on screen after
 * the route changed (that was the summary bug).
 * @param {"landing" | "questionnaire" | "summary"} name
 */
function showView(name) {
  const views = {
    landing: dom.landing,
    questionnaire: dom.questionnaire,
    summary: dom.summary
  };

  for (const [key, element] of Object.entries(views)) {
    if (!element) {
      continue;
    }
    if (key === name) {
      element.removeAttribute("hidden");
    } else {
      element.setAttribute("hidden", "");
    }
  }

  currentView = name;
}

/* ---------- Rendering ---------- */

function renderStep(index, { focus = true, scroll = true } = {}) {
  const step = state.steps[index];
  state.currentStepId = step.id;
  renderedFields = [];
  dom.content.replaceChildren();

  const heading = createElement("h1", {
    class: "step__title",
    id: "step-title",
    tabindex: "-1",
    text: t(step.titleKey)
  });
  dom.content.append(heading);

  if (step.introKey) {
    dom.content.append(createElement("p", { class: "step__intro", text: t(step.introKey) }));
  }

  for (const section of step.sections ?? []) {
    const sectionId = `section-${step.id}-${section.id}`;
    const sectionEl = createElement("section", {
      class: "step__section",
      "aria-labelledby": section.titleKey ? sectionId : null
    });

    if (section.titleKey) {
      sectionEl.append(createElement("h2", { class: "step__section-title", id: sectionId, text: t(section.titleKey) }));
    }

    for (const field of section.fields ?? []) {
      const path = answerPath(step, section, field);
      const api = {
        get: () => getAnswer(path),
        set: (patch) => setAnswer(path, patch)
      };
      const wrapper = renderField(field, path, api, {
        presets: state.presets,
        presetsUpdatedAt: state.presetsUpdatedAt,
        presetsProvisional: state.presetsProvisional,
        onPresetChosen: (presetId) => applyPreset(presetId, field.applyToStep)
      });
      sectionEl.append(wrapper);
      renderedFields.push({ field, path, section, step, wrapper });
    }

    dom.content.append(sectionEl);
  }

  refreshVisibility();

  dom.progressBar.max = state.steps.length;
  dom.progressBar.value = index + 1;

  const progressLabel = t("questionnaire.progress", { current: index + 1, total: state.steps.length });
  dom.progressText.textContent = progressLabel;
  dom.progressBar.setAttribute("aria-label", progressLabel);

  dom.prev.disabled = index === 0;
  dom.prev.textContent = t("questionnaire.back");
  // The end screen hides "Next": put it back when a real step is rendered again.
  dom.next.removeAttribute("hidden");
  dom.next.textContent = index === state.steps.length - 1 ? t("questionnaire.finish") : t("questionnaire.next");

  document.title = `${t(step.titleKey)} · BriefMyPC`;
  dom.announcer.textContent = progressLabel;

  scheduleSave();

  if (scroll) {
    window.scrollTo(0, 0);
  }
  if (focus) {
    heading.focus({ preventScroll: true });
  }
}

function showLanding() {
  showView("landing");
  document.title = t("meta.title");
  state.currentStepId = null;
}

/* ---------- Summary and exports ---------- */

/** Human-readable label of one option value. */
function optionLabel(field, value) {
  const options = tRaw(field.optionsKey);
  if (options && typeof options === "object" && options[value] !== undefined) {
    return String(options[value]);
  }
  return String(value);
}

/** Turns one stored answer into readable text. */
function answerText(field, answer) {
  if (!answer) {
    return "";
  }
  if (answer.unknown) {
    // A stale "I don't know" flag on a field that no longer offers it is ignored.
    return field.unknownAllowed === false ? "" : t("questionnaire.unknown");
  }
  if (answer.value === undefined || answer.value === null || answer.value === "") {
    return "";
  }

  switch (field.type) {
    case "slider":
      return answer.noMaximum ? t("questionnaire.noMaximum") : formatCurrency(answer.value);
    case "boolean":
      // A false checkbox adds nothing to the sheet: only the ticked state is reported.
      return answer.value === true ? t("summary.yes") : "";
    case "radio":
    case "select":
      return optionLabel(field, answer.value);
    case "checkbox-group":
      return (Array.isArray(answer.value) ? answer.value : [])
        .map((value) => optionLabel(field, value))
        .join(", ");
    case "preset": {
      const preset = state.presets.find((item) => item.id === answer.value);
      return preset ? t(preset.nameKey) : t("steps.preset.custom");
    }
    case "repeat": {
      return (Array.isArray(answer.value) ? answer.value : [])
        .map((item, index) => {
          const parts = (field.fields ?? [])
            .map((subField) => {
              const text = answerText(subField, item?.[subField.id]);
              return text ? `${t(subField.labelKey)}: ${text}` : "";
            })
            .filter(Boolean)
            .join(", ");
          return parts ? `${t("questionnaire.screenNumber", { number: index + 1 })} — ${parts}` : "";
        })
        .filter(Boolean)
        .join("\n");
    }
    default:
      return String(answer.value);
  }
}

/** Collects the answered fields, step by step. */
function collectRows() {
  const groups = [];

  for (const step of state.steps) {
    const rows = [];
    for (const section of step.sections ?? []) {
      for (const field of section.fields ?? []) {
        if (field.type === "notice" || !isVisible(field, step, section)) {
          continue;
        }
        const text = answerText(field, getAnswer(`${step.id}.${section.id}.${field.id}`));
        if (!text) {
          continue;
        }
        rows.push({ label: t(field.labelKey), value: text });
      }
    }
    if (rows.length > 0) {
      groups.push({ step, rows });
    }
  }

  return groups;
}

/** Plain-text sheet, used for the clipboard and the mailto: link. */
function buildSummaryText() {
  const lines = [
    t("summary.title"),
    t("summary.createdOn", { date: formatDate(new Date()) }),
    t("summary.nonContractual"),
    ""
  ];

  for (const { step, rows } of collectRows()) {
    lines.push(t(step.titleKey), "");
    for (const row of rows) {
      const value = row.value.includes("\n")
        ? `\n${row.value
            .split("\n")
            .map((line) => `  ${line}`)
            .join("\n")}`
        : ` ${row.value}`;
      lines.push(`${row.label}:${value}`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

function renderSummary({ focus = true } = {}) {
  const container = dom.summaryContent;
  if (!container) {
    return;
  }

  container.replaceChildren(
    createElement("div", { class: "summary__head" }, [
      createElement("h1", { class: "summary__title", tabindex: "-1", text: t("summary.title") }),
      createElement("p", {
        class: "summary__meta",
        text: t("summary.createdOn", { date: formatDate(new Date()) })
      }),
      createElement("p", { class: "summary__meta", text: t("summary.nonContractual") })
    ])
  );

  const groups = collectRows();

  if (groups.length === 0) {
    container.append(createElement("p", { class: "notice", text: t("summary.empty") }));
  }

  for (const { step, rows } of groups) {
    const list = createElement("dl", { class: "summary__list" });
    for (const row of rows) {
      list.append(
        createElement("div", { class: "summary__row" }, [
          createElement("dt", { class: "summary__term", text: row.label }),
          createElement("dd", { class: "summary__value", text: row.value })
        ])
      );
    }

    container.append(
      createElement("section", { class: "summary__section" }, [
        createElement("div", { class: "summary__section-head" }, [
          createElement("h2", { class: "summary__section-title", text: t(step.titleKey) }),
          createElement("a", {
            class: "summary__edit",
            href: `#/step/${step.id}`,
            text: t("summary.edit")
          })
        ]),
        list
      ])
    );
  }

  document.title = `${t("summary.title")} · BriefMyPC`;
  if (focus) {
    container.querySelector(".summary__title")?.focus({ preventScroll: true });
  }
}

function showSummary() {
  showView("summary");
  showShareButton();
  renderSummary();
}

/** Prints the sheet. The document title becomes the suggested PDF file name. */
function printSummary() {
  const previousTitle = document.title;
  const date = new Date().toISOString().slice(0, 10);
  document.title = `briefmypc-sheet-${date}`;
  window.print();
  document.title = previousTitle;
}

async function copySummary() {
  const text = buildSummaryText();
  try {
    await navigator.clipboard.writeText(text);
    dom.announcer.textContent = t("summary.copyDone");
    return;
  } catch {
    // Fallback for browsers without the async clipboard API.
  }

  const area = createElement("textarea", { class: "visually-hidden" });
  area.value = text;
  document.body.append(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  dom.announcer.textContent = copied ? t("summary.copyDone") : t("summary.copyFailed");
}

/** Rows of the sheet, grouped by step, ready for the text and PDF exports. */
function buildSheetGroups() {
  return collectRows().map(({ step, rows }) => ({ title: t(step.titleKey), rows }));
}

/** Builds the PDF blob from the current answers. */
async function createSheetBlob() {
  return createSheetPdf({
    title: t("summary.title"),
    dateLine: t("summary.createdOn", { date: formatDate(new Date()) }),
    disclaimer: t("summary.nonContractual"),
    footer: t("summary.pdfFooter"),
    groups: buildSheetGroups()
  });
}

/** Saves the PDF. The file name never contains personal data. */
async function downloadSheet() {
  try {
    const blob = await createSheetBlob();
    const url = URL.createObjectURL(blob);
    const link = createElement("a", { href: url, download: sheetFileName(), class: "visually-hidden" });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    dom.announcer.textContent = t("summary.pdfReady");
  } catch (error) {
    console.warn("[pdf] The sheet could not be generated.", error);
    dom.announcer.textContent = t("summary.pdfFailed");
  }
}

/** Shares the PDF through the system sheet when the browser supports it. */
async function shareSheet() {
  try {
    const blob = await createSheetBlob();
    const file = new File([blob], sheetFileName(), { type: "application/pdf" });

    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: t("summary.title"),
        text: t("summary.shareText")
      });
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      return; // The visitor closed the share sheet: nothing to do.
    }
    console.warn("[pdf] Sharing failed, falling back to the download.", error);
  }

  await downloadSheet();
}

function showShareButton() {
  // The share sheet is mostly a mobile feature: hide the button elsewhere.
  const supported =
    typeof navigator.canShare === "function" && typeof navigator.share === "function";
  dom.share?.toggleAttribute("hidden", !supported);
}

/**
 * Opens the mail client. The PDF cannot be attached by a `mailto:` link, so the
 * message asks for it; when the text sheet is too long for such a link, the
 * full text is copied instead and the message stays short.
 */
function sendByEmail() {
  const subject = encodeURIComponent(t("summary.mailSubject"));
  const fullText = buildSummaryText();
  const tooLong = encodeURIComponent(fullText).length > 1800;

  const body = tooLong
    ? `${t("summary.mailIntro")}\n\n${t("summary.mailAttachNote")}`
    : `${fullText}\n\n${t("summary.mailAttachNote")}`;

  window.location.href = `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;

  if (tooLong) {
    copySummary();
    dom.announcer.textContent = t("summary.mailCopied");
  }
}

/**
 * Asks for confirmation before deleting everything.
 * Uses the in-page <dialog> when available, and falls back to the native
 * confirm box on pages that do not carry the dialog (the legal pages).
 * @returns {Promise<boolean>}
 */
function askConfirmation() {
  const dialog = dom.confirm;

  if (!dialog || typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(t("summary.clearConfirm")));
  }

  // A second click while the dialog is already open must not open it twice.
  if (dialog.open) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const finish = (confirmed) => {
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("cancel", onEscape);
      dialog.removeEventListener("close", onEscape);
      if (dialog.open) {
        dialog.close();
      }
      resolve(confirmed);
    };

    // The answer is decided on the click itself: more dependable than reading
    // dialog.returnValue when the dialog closes.
    const onClick = (event) => {
      const button = event.target instanceof Element ? event.target.closest("button[value]") : null;
      if (!button) {
        return;
      }
      event.preventDefault();
      finish(button.value === "confirm");
    };

    const onEscape = () => finish(false);

    dialog.addEventListener("click", onClick);
    dialog.addEventListener("cancel", onEscape);
    dialog.addEventListener("close", onEscape);

    try {
      dialog.showModal();
    } catch {
      finish(false);
    }
  });
}

/**
 * Deletes every stored answer.
 * @param {{ confirmFirst?: boolean }} [options]
 */
export async function clearAllData(options = {}) {
  const { confirmFirst = true } = options;

  if (confirmFirst && !(await askConfirmation())) {
    return false;
  }

  clearProgress();
  state.answers = {};
  state.currentStepId = null;

  if (currentView === "summary") {
    renderSummary({ focus: false });
  }
  if (dom.announcer) {
    dom.announcer.textContent = t("summary.cleared");
  }

  if (dom.form) {
    window.location.hash = "#/";
  } else {
    // On a legal page there is nothing left to show: reload the empty page.
    window.location.reload();
  }
  return true;
}

/* ---------- Validation ---------- */

function validateCurrentStep() {
  let firstInvalid = null;

  for (const rendered of renderedFields) {
    if (rendered.wrapper.hidden) {
      continue;
    }
    const error = validateField(rendered.field, getAnswer(rendered.path));
    setFieldError(rendered.wrapper, error);
    if (error && !firstInvalid) {
      firstInvalid = rendered;
    }
  }

  const step = state.steps[findStepIndex(state.currentStepId)];
  for (const section of step?.sections ?? []) {
    if (Array.isArray(section.requireOneOf)) {
      const answered = section.requireOneOf.some((fieldId) => {
        const answer = getAnswer(`${step.id}.${section.id}.${fieldId}`);
        return String(answer.value ?? "").trim() !== "";
      });
      if (!answered) {
        const target = renderedFields.find(
          (rendered) => rendered.section === section && section.requireOneOf.includes(rendered.field.id)
        );
        if (target) {
          setFieldError(target.wrapper, "validation.oneContactRequired");
          firstInvalid = firstInvalid ?? target;
        }
      }
    }

    // The preferred contact method must match a filled detail: "email" needs an
    // address, "phone" and "sms" need a phone number.
    if (section.requireTogether) {
      const { field: controllerId, map, messageKey } = section.requireTogether;
      const chosen = String(getAnswer(`${step.id}.${section.id}.${controllerId}`).value ?? "").trim();
      const requiredId = map?.[chosen];

      if (requiredId) {
        const detail = getAnswer(`${step.id}.${section.id}.${requiredId}`);
        if (String(detail.value ?? "").trim() === "") {
          const target = renderedFields.find(
            (rendered) => rendered.section === section && rendered.field.id === controllerId
          );
          if (target) {
            setFieldError(target.wrapper, messageKey);
            firstInvalid = firstInvalid ?? target;
          }
        }
      }
    }
  }

  if (firstInvalid) {
    const control = firstInvalid.wrapper.querySelector("input, select, textarea");
    control?.focus();
    firstInvalid.wrapper.scrollIntoView({ block: "center" });
    dom.announcer.textContent = t("validation.summary");
    return false;
  }

  return true;
}

/* ---------- Navigation ---------- */

function goToIndex(index) {
  const step = state.steps[index];
  if (!step) {
    return;
  }
  replaceRoute(`#/step/${step.id}`);
  renderStep(index);
}

function goToStepId(stepId) {
  const index = findStepIndex(stepId);
  goToIndex(index >= 0 ? index : 0);
}

function handleRoute(route) {
  if (route.name === "step") {
    showView("questionnaire");
    goToStepId(route.stepId);
    return;
  }

  if (route.name === "questionnaire") {
    showView("questionnaire");
    const savedIndex = findStepIndex(state.currentStepId ?? "");
    goToIndex(savedIndex >= 0 ? savedIndex : 0);
    return;
  }

  if (route.name === "summary") {
    showSummary();
    return;
  }

  showLanding();
}

/**
 * Boots the questionnaire: loads the data, restores the progress, wires the
 * buttons and starts the router. Does nothing on pages without the markup.
 */
export async function initQuestionnaire() {
  cacheDom();

  // The footer button exists on every page, including the legal ones.
  dom.footerClear?.addEventListener("click", () => clearAllData());

  if (!dom.questionnaire || !dom.content || !dom.form) {
    return;
  }

  const loaded = await loadData();
  if (!loaded) {
    showLoadError();
    return;
  }

  restoreProgress();

  dom.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateCurrentStep()) {
      return;
    }
    const index = findStepIndex(state.currentStepId);
    if (index === state.steps.length - 1) {
      navigate("#/summary");
    } else {
      goToIndex(index + 1);
    }
  });

  dom.prev.addEventListener("click", () => {
    const index = findStepIndex(state.currentStepId);
    if (index > 0) {
      goToIndex(index - 1);
    }
  });

  dom.print?.addEventListener("click", printSummary);
  dom.download?.addEventListener("click", downloadSheet);
  dom.share?.addEventListener("click", shareSheet);
  dom.copy?.addEventListener("click", copySummary);
  dom.email?.addEventListener("click", sendByEmail);
  dom.clear?.addEventListener("click", () => clearAllData());

  // Every text built by JavaScript must follow a language change too: the
  // static markup is updated by applyTranslations, and the visible dynamic view
  // is re-rendered here, without stealing focus or scrolling. The hidden views
  // are not touched: they are rebuilt when they are shown again.
  document.addEventListener("i18n:change", () => {
    if (currentView === "summary") {
      renderSummary({ focus: false });
      return;
    }
    const index = findStepIndex(state.currentStepId ?? "");
    if (index >= 0) {
      renderStep(index, { focus: false, scroll: false });
    }
  });

  initRouter(handleRoute);

  // A direct link without step (or a first visit) lands on the first step.
  if (parseRoute().name === "questionnaire") {
    const index = findStepIndex(state.currentStepId ?? "");
    if (index < 0) {
      replaceRoute(`#/step/${state.steps[0].id}`);
    }
  }
}