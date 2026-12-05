/**
 * Local persistence of the questionnaire progress.
 * Everything stays in the visitor's browser; nothing is ever sent anywhere.
 *
 * Rules (see docs/cadrage.md):
 * - one storage key, versioned, so a future format change can be ignored safely;
 * - progress older than 30 days is discarded on load;
 * - any storage error (private mode, quota) is ignored: the site keeps working.
 */

const STORAGE_KEY = "briefmypc.answers";
const STORAGE_VERSION = 1;
const MAX_AGE_DAYS = 30;

/**
 * @typedef {Object} StoredProgress
 * @property {number} version
 * @property {string} savedAt ISO date
 * @property {string | null} currentStepId
 * @property {Record<string, { value?: unknown, unknown?: boolean }>} answers
 */

function isUsable(data) {
  if (!data || data.version !== STORAGE_VERSION || typeof data.answers !== "object" || data.answers === null) {
    return false;
  }
  const savedAt = Date.parse(data.savedAt);
  if (Number.isNaN(savedAt)) {
    return false;
  }
  const ageInDays = (Date.now() - savedAt) / 86_400_000;
  return ageInDays <= MAX_AGE_DAYS;
}

/**
 * Reads the stored progress.
 * @returns {StoredProgress | null} null when absent, unreadable, from another version or too old.
 */
export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!isUsable(parsed)) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Saves the progress. Failures are silent: losing the save must never break the form.
 * @param {{ currentStepId: string | null, answers: Record<string, unknown> }} progress
 */
export function saveProgress(progress) {
  /** @type {StoredProgress} */
  const payload = {
    version: STORAGE_VERSION,
    savedAt: new Date().toISOString(),
    currentStepId: progress.currentStepId ?? null,
    answers: progress.answers ?? {}
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/** Removes every stored answer. */
export function clearProgress() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do: the data is already unreachable.
  }
}