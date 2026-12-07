import { Room } from "colyseus";
import { Schema, MapSchema, defineTypes } from "@colyseus/schema";

class PlayerState extends Schema {
  constructor() {
    super();
    this.name = "Игрок";
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.facing = 0;
    this.outfit = 0;
    this.moving = false;
  }
}
defineTypes(PlayerState, {
  name: "string",
  x: "number",
  y: "number",
  z: "number",
  facing: "number",
  outfit: "number",
  moving: "boolean"
});

class HubState extends Schema {
  constructor() {
    super();
    this.players = new MapSchema();
  }
}
defineTypes(HubState, {
  players: { map: PlayerState }
});

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const finite = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;

export class HubRoom extends Room {
  onCreate() {
    this.setState(new HubState());
    this.maxClients = 30;
    this.patchRate = 50;
    this.autoDispose = true;
    this.lastMove = new Map();

    this.onMessage("move", (client, data = {}) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !data || typeof data !== "object") return;

      const now = Date.now();
      const last = this.lastMove.get(client.sessionId) || {
        x: player.x, y: player.y, z: player.z, at: now - 100
      };

      // Basic MVP validation: reject malformed/out-of-bounds positions and obvious teleports.
      const x = finite(data.x, NaN);
      const y = finite(data.y, NaN);
      const z = finite(data.z, NaN);
      const facing = finite(data.facing, player.facing);
      if (![x, y, z, facing].every(Number.isFinite)) return;
      if (Math.abs(x) > 250 || Math.abs(z) > 250 || y < -20 || y > 180) return;

      const elapsed = clamp((now - last.at) / 1000, 0.05, 1.0);
      const distance = Math.hypot(x - last.x, z - last.z, (y - last.y) * 0.65);
      // The cap allows the game's sprint/dash movement while rejecting huge teleports.
      if (distance > 32 * elapsed + 2.8) return;

      player.x = x;
      player.y = y;
      player.z = z;
      player.facing = facing;
      player.moving = !!data.moving;
      last.x = x; last.y = y; last.z = z; last.at = now;
      this.lastMove.set(client.sessionId, last);
    });
  }

  onJoin(client, options = {}) {
    const player = new PlayerState();
    const rawName = String(options.name || "Игрок").replace(/[<>]/g, "").trim();
    player.name = (rawName || "Игрок").slice(0, 20);
    player.x = clamp(finite(options.x), -250, 250);
    player.y = clamp(finite(options.y, 1), -20, 180);
    player.z = clamp(finite(options.z), -250, 250);
    player.facing = finite(options.facing);
    player.outfit = clamp(Math.round(finite(options.outfit)), 0, 6);
    player.moving = false;
    this.state.players.set(client.sessionId, player);
    this.lastMove.set(client.sessionId, {
      x: player.x, y: player.y, z: player.z, at: Date.now()
    });
    this.broadcast("presence", { count: this.state.players.size });
    console.log(`[hub] ${player.name} joined (${this.state.players.size}/${this.maxClients})`);
  }

  onLeave(client) {
    const player = this.state.players.get(client.sessionId);
    if (player) console.log(`[hub] ${player.name} left`);
    this.state.players.delete(client.sessionId);
    this.lastMove.delete(client.sessionId);
    this.broadcast("presence", { count: this.state.players.size });
  }

  onDispose() {
    this.lastMove.clear();
    console.log("[hub] room disposed");
  }
}
