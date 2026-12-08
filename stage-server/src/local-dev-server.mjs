/**
 * Self-contained local Node HTTP + WebSocket dev & test server sharing RoomEngine.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

import { loadConfig } from './config.js';
import {
  authorizePresenter,
  CORS_HEADERS,
  resolveWsRole,
  serializeWishesScript
} from './http-utils.js';
import { REMOTE_CSS, REMOTE_HELPERS_JS, REMOTE_HTML, REMOTE_JS } from './remote-assets.js';
import { RoomEngine } from './room-engine.js';
import { InMemoryStorage } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');
const DEFAULT_APPS_DIR = path.resolve(__dirname, '../../apps');
const APP_ID_RE = /^[a-z][a-z0-9-]*$/;
const APPS_REMOTE_PATH_RE = /^\/apps\/([^/]+)\/(remote\.(js|css))$/;
const TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)|%2e%2e|%2f|%5c|\\/i;

function sendHttp(res, status, contentType, body, extraHeaders = {}) {
  if (res.writableEnded) return;
  res.writeHead(status, {
    ...CORS_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  if (res.req?.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(res, status, data) {
  sendHttp(res, status, 'application/json; charset=utf-8', JSON.stringify(data));
}

function writeUpgradeError(socket, status, statusText, payload) {
  try {
    const body = JSON.stringify(payload);
    socket.write(
      `HTTP/1.1 ${status} ${statusText}\r\n` +
        'Content-Type: application/json; charset=utf-8\r\n' +
        `Content-Length: ${Buffer.byteLength(body)}\r\n` +
        'Connection: close\r\n\r\n' +
        body
    );
  } catch {
    // Ignore socket write errors on teardown
  }
  try {
    socket.destroy();
  } catch {
    // Ignore
  }
}

async function readRegularFile(filePath) {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return null;
    return await fs.promises.readFile(filePath);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) return null;
    throw err;
  }
}

async function resolveSafeAppRemote(appsDir, appId, filename) {
  if (!APP_ID_RE.test(appId)) {
    return { status: 400, error: 'invalid_app_id' };
  }

  let appsRootReal;
  try {
    appsRootReal = await fs.promises.realpath(appsDir);
  } catch {
    return { status: 404, error: 'not_found' };
  }

  const candidate = path.resolve(appsRootReal, appId, filename);
  if (!candidate.startsWith(appsRootReal + path.sep)) {
    return { status: 400, error: 'invalid_path' };
  }

  let targetReal;
  try {
    targetReal = await fs.promises.realpath(candidate);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      return { status: 404, error: 'not_found' };
    }
    throw err;
  }

  if (!targetReal.startsWith(appsRootReal + path.sep)) {
    return { status: 400, error: 'invalid_path' };
  }

  const body = await readRegularFile(targetReal);
  if (body === null) {
    return { status: 404, error: 'not_found' };
  }

  return {
    status: 200,
    contentType:
      filename === 'remote.js'
        ? 'application/javascript; charset=utf-8'
        : 'text/css; charset=utf-8',
    body
  };
}

function createDataFilePersistence(dataFilePath) {
  if (!dataFilePath) {
    return {
      load: () => {},
      scheduleSave: () => {},
      flushAndClose: async () => {}
    };
  }

  const resolvedFile = path.resolve(dataFilePath);
  const tmpFile = `${resolvedFile}.tmp`;
  let debounceTimer = null;
  let writeChain = Promise.resolve();
  let storageRef = null;
  let closed = false;

  const performWrite = () => {
    if (!storageRef) return Promise.resolve();
    const snapshot = JSON.stringify(storageRef.exportSnapshot(), null, 2);
    writeChain = writeChain
      .then(async () => {
        await fs.promises.mkdir(path.dirname(resolvedFile), { recursive: true });
        await fs.promises.writeFile(tmpFile, snapshot, 'utf8');
        await fs.promises.rename(tmpFile, resolvedFile);
      })
      .catch(() => {});
    return writeChain;
  };

  return {
    load(storage) {
      storageRef = storage;
      if (!fs.existsSync(resolvedFile)) return;
      const raw = fs.readFileSync(resolvedFile, 'utf8').trim();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        storage.importSnapshot(parsed);
      } catch (err) {
        console.warn(`[stage-dev] Failed to parse dataFile "${resolvedFile}": ${err.message}`);
      }
    },
    scheduleSave() {
      if (closed || debounceTimer !== null) return;
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void performWrite();
      }, 40);
    },
    async flushAndClose() {
      closed = true;
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      await performWrite();
    }
  };
}

/**
 * Starts the local Node HTTP + WebSocket Stage Live server sharing `RoomEngine`.
 */
export async function startLocalServer(opts = {}) {
  const src = opts && typeof opts === 'object' ? opts : {};
  const host = typeof src.host === 'string' && src.host.trim() ? src.host.trim() : '127.0.0.1';
  const requestedPort =
    src.port !== undefined
      ? Number(src.port)
      : Number(process.env.PORT || 8787);
  const portOption = Number.isFinite(requestedPort) && requestedPort >= 0 ? Math.trunc(requestedPort) : 8787;

  const adminToken =
    src.adminToken !== undefined
      ? String(src.adminToken).trim()
      : process.env.STAGE_ADMIN_TOKEN !== undefined
        ? String(process.env.STAGE_ADMIN_TOKEN).trim()
        : 'dev-stage-token';

  const resolvedAiProvider =
    src.aiProvider ??
    process.env.AI_PROVIDER ??
    (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'mock');

  const envInput = {
    ...process.env,
    ...(src.env && typeof src.env === 'object' ? src.env : {}),
    AI_PROVIDER: resolvedAiProvider,
    STAGE_ADMIN_TOKEN: adminToken,
    ...(src.mockLatencyMs !== undefined ? { MOCK_LATENCY_MS: String(src.mockLatencyMs) } : {})
  };

  const config = loadConfig(envInput);
  const publicDir = src.publicDir ? path.resolve(src.publicDir) : DEFAULT_PUBLIC_DIR;
  const appsDir = src.appsDir ? path.resolve(src.appsDir) : DEFAULT_APPS_DIR;

  const dataFilePath = src.dataFile ?? process.env.STAGE_DATA_FILE ?? '';
  const persistence = createDataFilePersistence(dataFilePath);

  const storage = new InMemoryStorage({
    onChange: () => persistence.scheduleSave()
  });
  persistence.load(storage);

  const activeTimers = new Set();
  const scheduleTimer = (ms, fn) => {
    const delay = Number.isFinite(ms) && ms > 0 ? Math.trunc(ms) : 0;
    const handle = setTimeout(() => {
      activeTimers.delete(handle);
      fn();
    }, delay);
    activeTimers.add(handle);
    return handle;
  };
  const clearTimer = (handle) => {
    if (handle !== null && handle !== undefined) {
      activeTimers.delete(handle);
      clearTimeout(handle);
    }
  };

  const room = new RoomEngine({
    config,
    storage,
    moderator: src.moderator,
    scheduleTimer,
    clearTimer
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024
  });

  let nextSocketSeq = 0;
  const activeSockets = new Set();

  wss.on('connection', (ws, _req, meta) => {
    const socketId = `ws_${++nextSocketSeq}`;
    activeSockets.add(ws);

    const wrapper = {
      id: socketId,
      role: meta.role,
      deviceId: null,
      send(raw) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(raw);
        }
      },
      close(code, reason) {
        try {
          ws.close(code, reason);
        } catch {
          try {
            ws.terminate();
          } catch {
            // Ignore
          }
        }
      }
    };

    ws.on('message', (data, isBinary) => {
      const payload = isBinary
        ? Array.isArray(data)
          ? Buffer.concat(data)
          : data
        : data.toString('utf8');
      void room.handleMessage(wrapper, payload).catch(() => {});
    });

    ws.on('close', () => {
      activeSockets.delete(ws);
      room.removeSocket(wrapper);
    });

    ws.on('error', () => {
      activeSockets.delete(ws);
      room.removeSocket(wrapper);
      try {
        ws.terminate();
      } catch {
        // Ignore
      }
    });

    if (meta.role === 'presenter') {
      room.addPresenter(wrapper);
    } else if (meta.role === 'foyer') {
      room.addFoyer(wrapper, meta.url.searchParams.get('deviceId') || '');
    } else {
      const rawDeviceId = meta.url.searchParams.get('deviceId') || '';
      room.addPhone(wrapper, rawDeviceId);
    }
  });

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...CORS_HEADERS });
        res.end();
        return;
      }

      const rawTarget = String(req.url || '/');
      const rawPathOnly = rawTarget.split('?')[0];
      if (rawPathOnly.startsWith('//') || TRAVERSAL_RE.test(rawPathOnly)) {
        sendJson(res, 400, { ok: false, error: 'invalid_path' });
        return;
      }

      let url;
      try {
        url = new URL(rawTarget, `http://${host}`);
      } catch {
        sendJson(res, 400, { ok: false, error: 'invalid_url' });
        return;
      }

      const { pathname } = url;

      if (pathname === '/ws') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
          return;
        }
        const roleCheck = resolveWsRole(url);
        if (!roleCheck.ok) {
          sendJson(res, 400, { ok: false, error: roleCheck.error });
          return;
        }
        if (roleCheck.role === 'presenter') {
          const auth = authorizePresenter(url, req.headers.authorization || '', adminToken);
          if (!auth.ok) {
            sendJson(res, auth.status, { ok: false, error: auth.error });
            return;
          }
        }
        sendJson(res, 426, { ok: false, error: 'upgrade_required' });
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
        return;
      }

      if (pathname === '/api/health') {
        sendJson(res, 200, room.getHealth());
        return;
      }

      if (pathname === '/api/wishes') {
        sendJson(res, 200, room.getWishesSnapshot());
        return;
      }

      if (pathname === '/api/wishes.js') {
        sendHttp(
          res,
          200,
          'application/javascript; charset=utf-8',
          serializeWishesScript(room.getWishesSnapshot())
        );
        return;
      }

      if (pathname === '/' || pathname === '/index.html') {
        const diskBody = await readRegularFile(path.join(publicDir, 'index.html'));
        sendHttp(res, 200, 'text/html; charset=utf-8', diskBody ?? REMOTE_HTML);
        return;
      }

      if (pathname === '/shell.js') {
        const diskBody = await readRegularFile(path.join(publicDir, 'shell.js'));
        sendHttp(res, 200, 'application/javascript; charset=utf-8', diskBody ?? REMOTE_JS);
        return;
      }

      if (pathname === '/shell.css') {
        const diskBody = await readRegularFile(path.join(publicDir, 'shell.css'));
        sendHttp(res, 200, 'text/css; charset=utf-8', diskBody ?? REMOTE_CSS);
        return;
      }

      if (pathname === '/shell-helpers.js') {
        const diskBody = await readRegularFile(path.join(publicDir, 'shell-helpers.js'));
        sendHttp(res, 200, 'application/javascript; charset=utf-8', diskBody ?? REMOTE_HELPERS_JS);
        return;
      }

      const appMatch = APPS_REMOTE_PATH_RE.exec(pathname);
      if (appMatch) {
        const result = await resolveSafeAppRemote(appsDir, appMatch[1], appMatch[2]);
        if (result.status !== 200) {
          sendJson(res, result.status, { ok: false, error: result.error });
          return;
        }
        sendHttp(res, 200, result.contentType, result.body);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'not_found' });
    } catch {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: 'internal_error' });
      } else {
        res.end();
      }
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const rawTarget = String(req.url || '/');
    let url;
    try {
      url = new URL(rawTarget, `http://${host}`);
    } catch {
      writeUpgradeError(socket, 400, 'Bad Request', { ok: false, error: 'invalid_url' });
      return;
    }

    if (url.pathname !== '/ws') {
      writeUpgradeError(socket, 404, 'Not Found', { ok: false, error: 'not_found' });
      return;
    }

    const roleCheck = resolveWsRole(url);
    if (!roleCheck.ok) {
      writeUpgradeError(socket, 400, 'Bad Request', { ok: false, error: roleCheck.error });
      return;
    }

    if (roleCheck.role === 'presenter') {
      const auth = authorizePresenter(url, req.headers.authorization || '', adminToken);
      if (!auth.ok) {
        writeUpgradeError(socket, 401, 'Unauthorized', { ok: false, error: auth.error });
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, { url, role: roleCheck.role });
    });
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(portOption, host);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : portOption;
  const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const url = `http://${displayHost}:${actualPort}`;
  const wsUrl = `ws://${displayHost}:${actualPort}/ws`;

  let closePromise = null;
  const close = () => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      room.dispose();
      for (const handle of activeTimers) {
        clearTimeout(handle);
      }
      activeTimers.clear();

      for (const ws of [...activeSockets, ...wss.clients]) {
        try {
          ws.terminate();
        } catch {
          // Ignore
        }
      }
      activeSockets.clear();

      await new Promise((resolve) => {
        wss.close(() => resolve());
      });

      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }

      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      await persistence.flushAndClose();
    })();
    return closePromise;
  };

  return {
    server,
    port: actualPort,
    url,
    wsUrl,
    room,
    close
  };
}

function isMainModule() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) {
    return false;
  }
  try {
    const entryReal = fs.realpathSync(process.argv[1]);
    const selfReal = fs.realpathSync(fileURLToPath(import.meta.url));
    return pathToFileURL(entryReal).href === pathToFileURL(selfReal).href;
  } catch {
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  }
}

if (isMainModule()) {
  const token =
    process.env.STAGE_ADMIN_TOKEN !== undefined
      ? String(process.env.STAGE_ADMIN_TOKEN).trim()
      : 'dev-stage-token';

  const instance = await startLocalServer({ adminToken: token });
  console.log(`[stage-dev] Santa's Workplace Stage Live running`);
  console.log(`[stage-dev] Phone Join URL: ${instance.url}/`);
  console.log(`[stage-dev] Presenter WS URL: ${instance.wsUrl}?role=presenter&token=${token}`);
  console.log(`[stage-dev] Health Check URL: ${instance.url}/api/health`);

  const shutdown = async () => {
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}
