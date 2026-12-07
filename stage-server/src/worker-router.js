/**
 * Cloudflare Worker HTTP/WebSocket router.
 * Zero Node-only imports so it runs identically in Cloudflare Workers and Node tests.
 */

import {
  assetResponse,
  authorizePresenter,
  jsonResponse,
  optionsResponse,
  resolveWsRole
} from './http-utils.js';
import { REMOTE_CSS, REMOTE_HELPERS_JS, REMOTE_HTML, REMOTE_JS } from './remote-assets.js';

function getStageRoomStub(env) {
  if (!env?.STAGE_ROOM || typeof env.STAGE_ROOM.idFromName !== 'function' || typeof env.STAGE_ROOM.get !== 'function') {
    return null;
  }
  const id = env.STAGE_ROOM.idFromName('main');
  return env.STAGE_ROOM.get(id);
}

/**
 * Handles all inbound Cloudflare Worker HTTP and WebSocket upgrade requests.
 */
export async function handleWorkerFetch(request, env = {}, _ctx = undefined) {
  if (request.method === 'OPTIONS') {
    return optionsResponse();
  }

  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === '/ws') {
    if (request.method !== 'GET') {
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
    }

    const roleCheck = resolveWsRole(url);
    if (!roleCheck.ok) {
      return jsonResponse({ ok: false, error: roleCheck.error }, 400);
    }

    if (roleCheck.role === 'presenter') {
      const auth = authorizePresenter(
        url,
        request.headers?.get?.('authorization') ?? '',
        env?.STAGE_ADMIN_TOKEN
      );
      if (!auth.ok) {
        return jsonResponse({ ok: false, error: auth.error }, auth.status);
      }
    }

    const upgrade = request.headers?.get?.('upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return jsonResponse({ ok: false, error: 'upgrade_required' }, 426);
    }

    const stub = getStageRoomStub(env);
    if (!stub) {
      return jsonResponse({ ok: false, error: 'missing_stage_room_binding' }, 500);
    }
    return stub.fetch(request);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  }

  if (pathname === '/api/wishes' || pathname === '/api/wishes.js' || pathname === '/api/health') {
    const stub = getStageRoomStub(env);
    if (!stub) {
      return jsonResponse({ ok: false, error: 'missing_stage_room_binding' }, 500);
    }
    return stub.fetch(request);
  }

  if (pathname === '/' || pathname === '/index.html') {
    return assetResponse(REMOTE_HTML, 'text/html; charset=utf-8');
  }

  if (pathname === '/shell.js') {
    return assetResponse(REMOTE_JS, 'application/javascript; charset=utf-8');
  }

  if (pathname === '/shell-helpers.js') {
    return assetResponse(REMOTE_HELPERS_JS, 'application/javascript; charset=utf-8');
  }

  if (pathname === '/shell.css') {
    return assetResponse(REMOTE_CSS, 'text/css; charset=utf-8');
  }

  return jsonResponse({ ok: false, error: 'not_found' }, 404);
}
