/*
 * apps/sprint-telemetry/names.js
 * Hand-edited display tables. The telemetry data only knows raw ids ("claude-opus-5-5", "PR #21"), so the
 * friendly names the stage shows live here. Safe to edit; data.js reads them through STX.buildShow.
 *
 *   models        model id -> display name. An id missing here shows as its raw id.
 *   signatureApps person id -> the app that person is known for (Act IV director cards).
 *   prApps        merged PR number -> the app it shipped, checked against the real PR titles on GitHub
 *                 (`gh pr list --state merged`). Only these PRs get an app callout in the Act II speedrun.
 */
window.STX = window.STX || {};

window.STX.NAMES = {
  models: {
    'claude-opus-5-5': 'Claude Opus 5.5',
    'claude-sonnet-5-5': 'Claude Sonnet 5.5',
    'claude-haiku-5-5': 'Claude Haiku 5.5',
    'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen Medium',
    'gemini-4-neon-high': 'Gemini 4 Neon High',
    'gemini-4-neon-medium': 'Gemini 4 Neon Medium',
    'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen XHigh',
    'gemini-4-hydrogen-tiered-high': 'Gemini 4 Hydrogen Tiered High'
  },

  signatureApps: {
    jeramy: 'Polar Observatory',
    gretsky: 'Wishlist Globe',
    kherion: 'Santa Tracker',
    daniel: '3D Desk'
  },

  prApps: {
    10: 'Polar Observatory',
    21: 'Wishlist Globe',
    16: 'Santa Tracker',
    19: '3D Desk',
    28: 'The Outside',
    13: 'Workshop Telemetry'
  }
};
