/**
 * Questionnaire engine.
 *
 * Everything is driven by data/questionnaire.json: steps, sections, fields and
 * help keys. Adding a question never requires touching this file.
 *
 * Answers are kept in memory and mirrored to localStorage (see store.js).
 * Navigation uses hash routes (see router.js) so the browser back button works.
 */

import { t } from "./i18n.js";
import { loadProgress, saveProgress } from "./store.js";
import { initRouter, parseRoute, replaceRoute } from "./router.js";
import { createElement, renderField, setFieldError, validateField } from "./fields.js";

const DATA_URL = "data/questionnaire.json";
const SAVE_DELAY_MS = 250;

const state = {
  steps: [],
  answers: {},
  currentStepId: null
};

/** @type {Record<string, HTMLElement | null>} */
const dom = {};

let saveTimer = 0;
/** @type {Array<{ field: object, path: string, section: object, wrapper: HTMLElement }>} */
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
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveProgress({ currentStepId: state.currentStepId, answers: state.answers });
  }, SAVE_DELAY_MS);
}

function findStepIndex(stepId) {
  return state.steps.findIndex((step) => step.id === stepId);
}

/* ---------- Loading ---------- */

async function loadData() {
  try {
    const response = await fetch(DATA_URL, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data.steps) || data.steps.length === 0) {
      throw new Error("No steps defined");
    }
    state.steps = data.steps;
    return true;
  } catch (error) {
    console.warn("[questionnaire] Could not load the questionnaire.", error);
    return false;
  }
}

function restoreProgress() {
  const saved = loadProgress();
  if (!saved) {
    return;
  }
  state.answers = saved.answers ?? {};
  state.currentStepId = saved.currentStepId ?? null;
}

function showLoadError() {
  if (!dom.content) {
    return;
  }
  dom.questionnaire?.removeAttribute("hidden");
  dom.landing?.setAttribute("hidden", "");
  dom.content.replaceChildren(
    createElement("p", { class: "notice notice--error", text: t("validation.loadError") })
  );
  dom.prev?.setAttribute("hidden", "");
  dom.next?.setAttribute("hidden", "");
}

/* ---------- Rendering ---------- */

function renderStep(index) {
  const step = state.steps[index];
  state.currentStepId = step.id;
  renderedFields = [];
  dom.content.replaceChildren();

  const heading = createElement("h2", {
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
      sectionEl.append(createElement("h3", { class: "step__section-title", id: sectionId, text: t(section.titleKey) }));
    }

    for (const field of section.fields ?? []) {
      const path = answerPath(step, section, field);
      const api = {
        get: () => getAnswer(path),
        set: (patch) => setAnswer(path, patch)
      };
      const wrapper = renderField(field, path, api);
      sectionEl.append(wrapper);
      renderedFields.push({ field, path, section, wrapper });
    }

    dom.content.append(sectionEl);
  }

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

  if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    window.scrollTo({ top: 0, behavior: "instant" });
  } else {
    window.scrollTo(0, 0);
  }
  heading.focus({ preventScroll: true });
}

function showLanding() {
  dom.questionnaire?.setAttribute("hidden", "");
  dom.landing?.removeAttribute("hidden");
  document.title = t("meta.title");
  state.currentStepId = null;
}

function showEnd() {
  dom.content.replaceChildren(
    createElement("h2", { class: "step__title", tabindex: "-1", text: t("questionnaire.end.title") }),
    createElement("p", { class: "step__intro", text: t("questionnaire.end.text") }),
    createElement("p", {}, [
      createElement("a", { class: "button button--primary", href: "#/", text: t("questionnaire.end.home") })
    ])
  );
  dom.prev.disabled = false;
  dom.next.setAttribute("hidden", "");
  dom.progressBar.value = state.steps.length;
  dom.progressText.textContent = t("questionnaire.progress", {
    current: state.steps.length,
    total: state.steps.length
  });
  dom.content.querySelector("h2")?.focus({ preventScroll: true });
}

/* ---------- Validation ---------- */

function validateCurrentStep() {
  let firstInvalid = null;

  for (const rendered of renderedFields) {
    const error = validateField(rendered.field, getAnswer(rendered.path));
    setFieldError(rendered.wrapper, error);
    if (error && !firstInvalid) {
      firstInvalid = rendered;
    }
  }

  const step = state.steps[findStepIndex(state.currentStepId)];
  for (const section of step?.sections ?? []) {
    if (!Array.isArray(section.requireOneOf)) {
      continue;
    }
    const answered = section.requireOneOf.some((fieldId) => {
      const answer = getAnswer(`${step.id}.${section.id}.${fieldId}`);
      return !answer.unknown && String(answer.value ?? "").trim() !== "";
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
    dom.landing?.setAttribute("hidden", "");
    dom.questionnaire?.removeAttribute("hidden");
    goToStepId(route.stepId);
    return;
  }

  if (route.name === "questionnaire") {
    dom.landing?.setAttribute("hidden", "");
    dom.questionnaire?.removeAttribute("hidden");
    const savedIndex = findStepIndex(state.currentStepId ?? "");
    goToIndex(savedIndex >= 0 ? savedIndex : 0);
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
      showEnd();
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

  document.addEventListener("i18n:change", () => {
    const index = findStepIndex(state.currentStepId ?? "");
    if (index >= 0) {
      renderStep(index);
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