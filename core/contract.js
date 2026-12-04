/*
 * core/contract.js: the ONLY channel between apps. Architect-owned.
 *
 * Every shared state key and every event lives here. Rules:
 *   - Each state key has exactly one `owner` (an app id, or "core"). Only the owner may set it.
 *   - Events may restrict who emits them with `from: [...]`. Anyone may listen.
 *   - Changes are ADD-ONLY. Never rename or reshape something an app already uses.
 *   - Anything undeclared logs a [NOEL] error and fails `npm run check`.
 *
 * Need a new key or event? Ask in your PR or open a "Contract request" issue.
 *
 * State fields: owner, default, doc, and optionally `values` (allowed list) or `type` ("string|null").
 * Event fields: doc, payload (shape, for humans), and optionally `from`.
 */
NOEL.declare({
  state: {
    'world.weather': {
      owner: 'core',
      default: 'clear',
      values: ['clear', 'snow', 'blizzard'],
      doc: 'Weather over the North Pole. Apps can react to it (wind, frost, lighting).'
    }
  },

  events: {
    'app:opened': {
      from: ['core'],
      payload: '{ id: string }',
      doc: 'A window for app `id` was opened.'
    },
    'app:closed': {
      from: ['core'],
      payload: '{ id: string }',
      doc: 'A window for app `id` was closed.'
    },
    'desk:notify': {
      payload: '{ title: string, body?: string }',
      doc: 'Show a toast on the desk. Any app may emit. Keep it short and rare.'
    }
  }
});
