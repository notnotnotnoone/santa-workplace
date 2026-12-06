/**
 * Cloudflare Worker entrypoint exporting `{ default: { fetch }, StageRoomDO }`.
 * Zero Node-only imports.
 */

import { StageRoomDO } from './stage-room-do.js';
import { handleWorkerFetch } from './worker-router.js';

export { StageRoomDO };

export default {
  fetch(request, env, ctx) {
    return handleWorkerFetch(request, env, ctx);
  }
};
