/*
 * core/contract.js: the ONLY channel between apps. Daniel-owned.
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
    // Declare shared state keys here as needed (owner, default, doc, and optional values/type).

    /* The shared world's wish story (core/world/): the crowd sends wishes in Wishlist Globe, Santa Tracker
     * delivers them, and delivered cities glow gold back in the Globe. Offline both lists stay empty and the
     * apps use the pretend wishes in core/world (NoelWorld.places.pretendWishes...). Always set a NEW array:
     * watchers only fire when the value changes identity. */
    'wishes.live': {
      owner: 'core',
      default: [],
      doc: 'Approved live wishes from phones (Stage Live), oldest first: [{ id, username, avatar?, grade?, text, city, lat, lon, tier: "bronze"|"silver"|"gold", at }]. `city` is a shared-world city id when it matches one, else a name; `at` = Date.now() when approved.'
    },
    'tracker.delivered': {
      owner: 'santa-tracker',
      default: [],
      doc: 'Cities Santa Tracker has delivered to, in order, no duplicates: [{ city, lat, lon, at, round? }]. `city` is a shared-world city id (or a name if off the list). Wishlist Globe turns wishes in these cities gold ("Granted").'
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
    },

    /* Stage Live (audience interactivity) — add-only signals; dormant when offline.
     * `from` is intentionally left open so apps' ?devcrowd=1 local simulators can fire them before Core is wired. */
    'stage:status': {
      payload: '{ active: boolean, connectedCount: number }',
      doc: 'Stage Mode turned on/off (Kill-Switch) or connected phone count changed.'
    },
    'stage:tracker-vote': {
      payload: '{ kind: "detour"|"boost", choice?: string, userId: string }',
      doc: 'Crowd co-pilot vote or sleigh boost in Santa Tracker.'
    },
    'stage:mode-hint': {
      payload: '{ appId: string, phase: string, payload?: object }',
      doc: 'Optional hint emitted by an app when its internal stage phase changes (e.g. guess -> react).'
    }
  }
});
