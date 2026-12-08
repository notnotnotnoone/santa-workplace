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
      doc: 'Approved live wishes from phones (Stage Live), oldest first: [{ id, username, avatar?, grade?, text, city, lat, lon, tier: "bronze"|"silver"|"gold", at }]. `city` is a shared-world city id when it matches one, else a name; `at` = Date.now() when approved. Wishes left by foyer visitors (core/foyer.js, the Leave a Wish card in Wishlist Globe) join this list too, with an extra `source: "foyer"` (phone wishes may carry `source: "stage"`).'
    },

    /* The Wonderville foyer (core/foyer.js): one visitor identity across the desk, the all-day Claus Street board and
     * the live AI Shield. Offline everything lives on this laptop; online (a foyer server address was given) it syncs
     * across the foyer laptops and home visitors. */
    'visitor.name': {
      owner: 'core',
      default: null,
      type: 'string|null',
      doc: 'The username of the signed-in visitor, or null when nobody is signed in. Ask core to sign someone in with the visitor:sign-in event.'
    },
    'foyer.online': {
      owner: 'core',
      default: false,
      type: 'boolean',
      doc: 'True while this desk is connected to the foyer server (cross-laptop sync and live AI moderation). False offline.'
    },
    'foyer.board': {
      owner: 'core',
      default: { day: '', rows: [] },
      doc: 'The all-day Wolf of Wonderville board: { day: "YYYY-MM-DD", rows: [{ name, worth, ret, at }] }, best first, at most 10. Online it is every foyer laptop and home visitor; offline, this laptop.'
    },
    'foyer.shield': {
      owner: 'core',
      default: null,
      doc: 'Live AI moderation telemetry while online, else null: { screened, allowed, blocked, lastLatencyMs, avgLatencyMs, model }.'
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
    'visitor:sign-in': {
      payload: '{ reason?: string }',
      doc: 'Ask core to open the visitor sign-in sheet (username + optional 4-digit PIN). Watch visitor.name for the result.'
    },
    'foyer:wish': {
      from: ['wishlist-globe', 'santa-tracker'],
      payload: '{ requestId: string, text: string, city: string, lat?: number, lon?: number }',
      doc: 'The signed-in visitor leaves (or edits) their wish. Core moderates it (AI online, a local word guard offline) and answers with foyer:wish-status; approved wishes appear in wishes.live.'
    },
    'foyer:wish-status': {
      from: ['core'],
      payload: '{ requestId: string, phase: "checking"|"done"|"refused", model?: string, online: boolean, tier?: string, latencyMs?: number, code?: string, wish?: object, remainingEdits?: number }',
      doc: 'Progress for a foyer:wish. "checking" arrives first (show "<model> is checking your message..."), then "done" with the approved wish or "refused" with a code (ask_to_change, wish_blocked, signed_out, cooldown, edit_limit, empty).'
    },
    'foyer:score': {
      from: ['claus-street'],
      payload: '{ worth: number, ret: number }',
      doc: 'A Closing Bell net worth for the all-day Wolf of Wonderville entry. Core keeps their best of the day and answers with foyer:score-status.'
    },
    'foyer:score-status': {
      from: ['core'],
      payload: '{ ok: boolean, improved?: boolean, rank?: number, code?: string, online: boolean }',
      doc: 'The result of a foyer:score: where the visitor ranks on the board for today (code signed_out when nobody is signed in).'
    },
    'desk:activity': {
      payload: '{ what?: string }',
      doc: 'Something the visitor is watching is moving on screen (a flight, a replay, a race), so the foyer kiosk must not ask "Still here?" yet. Emit it while the motion lasts (about once a second is plenty). Never for always-moving ambient things.'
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
