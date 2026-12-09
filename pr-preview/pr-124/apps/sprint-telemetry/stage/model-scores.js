/*
 * apps/sprint-telemetry/model-scores.js
 * The "OVR" badge on each Act IV model card. These scores are NOT in the telemetry data and must never be guessed.
 *
 * Daniel, to fill one in before assembly day:
 *   1. Open the Artificial Analysis Intelligence Index (artificialanalysis.ai, "Intelligence Index").
 *   2. Find the exact model (same name and reasoning level as the display name in names.js).
 *   3. Set `score` to the index number shown (a plain number, e.g. 70), `source` to the page URL you read it
 *      from, and `checked` to today's date as 'YYYY-MM-DD'.
 *   4. Leave a model at `score: null` if it is not listed. The card then shows "OVR —" with an "unverified" note,
 *      and Receipts says the same. Never put in a number you did not read off the index.
 */
window.STX = window.STX || {};

window.STX.MODEL_SCORES = {
  'claude-opus-5-5': { score: null, source: '', checked: '' },
  'claude-sonnet-5-5': { score: null, source: '', checked: '' },
  'claude-haiku-5-5': { score: null, source: '', checked: '' },
  'gemini-4-hydrogen-medium': { score: null, source: '', checked: '' },
  'gemini-4-neon-high': { score: null, source: '', checked: '' },
  'gemini-4-neon-medium': { score: null, source: '', checked: '' },
  'gemini-4-hydrogen-xhigh': { score: null, source: '', checked: '' },
  'gemini-4-hydrogen-tiered-high': { score: null, source: '', checked: '' }
};
