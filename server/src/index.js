import http from "http";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { HubRoom } from "./rooms/HubRoom.js";

const port = Number(process.env.PORT || 2567);
const httpServer = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    res.end(JSON.stringify({ ok: true, game: "MAYBILAND", room: "hub" }));
    return;
  }
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" });
  res.end("MAYBILAND multiplayer server is running. Health: /health");
});

const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer })
});

gameServer.define("hub", HubRoom);

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`MAYBILAND multiplayer server listening on :${port}`);
  console.log(`Health check: http://localhost:${port}/health`);
});

process.on("SIGINT", async () => {
  await gameServer.gracefullyShutdown(false);
  process.exit(0);
});
