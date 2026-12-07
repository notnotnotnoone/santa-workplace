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
    },

    /* Stage Live (audience interactivity) — add-only signals; dormant when offline.
     * `from` is intentionally left open so apps' ?devcrowd=1 local simulators can fire them before Core is wired. */
    'stage:status': {
      payload: '{ active: boolean, connectedCount: number }',
      doc: 'Stage Mode turned on/off (Kill-Switch) or connected phone count changed.'
    },
    'stage:reveal': {
      payload: '{ appId: string }',
      doc: 'Presenter pressed the secret Reveal hotkey for the active app.'
    },
    'stage:wish': {
      payload: '{ id: string, userId: string, username: string, avatar: object, grade?: string, text: string, city: string, lat: number, lon: number, score: number, tier: "bronze"|"silver"|"gold", isEdit: boolean }',
      doc: 'AI-approved live audience wish (new or edited) for Wishlist Globe.'
    },
    'stage:telemetry-guess': {
      payload: '{ userId: string, username: string, avatar: object, grade?: string, guess: number }',
      doc: 'Live audience exact token-count guess for Workshop Telemetry Beat 1.'
    },
    'stage:telemetry-react': {
      payload: '{ side: "gem"|"slop", icon: string, userId: string }',
      doc: 'Live spammable custom-icon reaction for Workshop Telemetry Beat 2.'
    },
    'stage:shooting-star': {
      payload: '{ color: string, angle?: number, power?: number, userId: string }',
      doc: 'Live swipe-up shooting star launch for Polar Observatory.'
    },
    'stage:candy-user': {
      payload: '{ userId: string, username: string, avatar: object, grade?: string }',
      doc: 'Participant joined the Virtual Candy Grams constellation.'
    },
    'stage:candy-gram': {
      payload: '{ id: string, fromUserId: string|null, fromUsername: string|null, fromGrade?: string, toUserId: string, toUsername: string, toGrade?: string, anonymous: boolean }',
      doc: 'AI-approved Candy Gram arc (never includes private message text; anonymous routes from central Santa star).'
    },
    'stage:sled-action': {
      payload: '{ grade: "9"|"10"|"11"|"12", action: "boost"|"sabotage"|"shield", targetGrade?: "9"|"10"|"11"|"12", userId: string }',
      doc: 'A phone\'s vote for its grade\'s next move in Grade Sled Grand Prix (latest vote per person per 5-second window counts).'
    },
    'stage:sled-reins': {
      payload: '{ grade: "9"|"10"|"11"|"12", rhythm: number, userId: string }',
      doc: 'A phone\'s reins rhythm score (0-1) for its grade in Grade Sled Grand Prix, about once a second in the lobby and while racing.'
    },
    'stage:ornament-place': {
      payload: '{ shape: string, color: string, x: number, y: number, userId: string }',
      doc: 'Preset ornament placed on the 30-Second Giant Ornament Tree.'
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
