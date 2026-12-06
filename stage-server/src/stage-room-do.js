/**
 * Cloudflare Durable Object entrypoint for Stage Live (SQLite + WebSocket Hibernation).
 * Zero Node-only imports.
 */

import { DurableObject } from 'cloudflare:workers';
import { StageRoomController } from './stage-room-controller.js';

export class StageRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.controller = new StageRoomController(ctx, env);
  }

  fetch(request) {
    return this.controller.fetch(request);
  }

  webSocketMessage(ws, message) {
    return this.controller.webSocketMessage(ws, message);
  }

  webSocketClose(ws, code, reason, wasClean) {
    return this.controller.webSocketClose(ws, code, reason, wasClean);
  }

  webSocketError(ws, error) {
    return this.controller.webSocketError(ws, error);
  }

  alarm() {
    return this.controller.alarm();
  }
}
