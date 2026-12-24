import type { IncomingMessage, ServerResponse } from "node:http";
import { openBackend } from "../src/bootstrap.js";

let cached: ReturnType<typeof openBackend> | undefined;

function getApp() {
  return (cached ??= openBackend()
    .catch((error) => {
      cached = undefined;
      throw error;
    }));
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    if (req.url?.split("?")[0] === "/api/_health") req.url = "/health";
    const { app } = await getApp();
    app(req, res);
  } catch {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end('{"error":"Service unavailable"}');
  }
}
