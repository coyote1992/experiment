// WebSocket /api/qwen — thin proxy to Qwen LiveTranslate (qwen3.8-livetranslate-flash-realtime).
// Browsers cannot set the Authorization header on a WebSocket, so this function opens the
// upstream connection with QWEN_API_KEY and pipes messages both ways, untouched.
// Runs on Vercel Functions with WebSocket support (Fluid compute). maxDuration: see vercel.json.

import http from 'node:http';
import { WebSocketServer, WebSocket, type RawData } from 'ws';

const DEFAULT_URL = 'wss://ap-southeast-1.maas.qwencloudapi.com/api-ws/v1/realtime';

function safeCloseCode(code: number | undefined): number {
  if (code === undefined) return 1011;
  if (code === 1000 || (code >= 1007 && code <= 1014) || (code >= 3000 && code <= 4999) || code === 1001 || code === 1002 || code === 1003) return code;
  return 1011;
}

function clip(reason: string): string {
  // Close reasons are limited to 123 bytes.
  let r = reason;
  while (Buffer.byteLength(r) > 120) r = r.slice(0, -1);
  return r;
}

const server = http.createServer((_req, res) => {
  res.writeHead(426, { 'content-type': 'text/plain' });
  res.end('This endpoint only accepts WebSocket connections.');
});

const wss = new WebSocketServer({ server, maxPayload: 8 * 1024 * 1024 });

wss.on('connection', (client: WebSocket, req: http.IncomingMessage) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const access = process.env.ACCESS_CODE;
  if (access && url.searchParams.get('code') !== access) {
    client.close(4401, 'Access code required');
    return;
  }
  const key = process.env.QWEN_API_KEY;
  if (!key) {
    client.close(4503, 'Qwen is not set up: QWEN_API_KEY is missing');
    return;
  }
  const model = process.env.QWEN_MODEL || 'qwen3.8-livetranslate-flash-realtime';
  const base = process.env.QWEN_REALTIME_URL || DEFAULT_URL;
  const upstreamUrl = `${base}${base.includes('?') ? '&' : '?'}model=${encodeURIComponent(model)}`;

  const upstream = new WebSocket(upstreamUrl, { headers: { Authorization: `Bearer ${key}` } });
  const pending: (string | Buffer)[] = [];
  let closed = false;

  const closeClient = (code: number, reason: string) => {
    if (closed) return;
    closed = true;
    try {
      client.close(safeCloseCode(code), clip(reason));
    } catch {
      client.terminate();
    }
  };

  client.on('message', (data: RawData, isBinary: boolean) => {
    const msg = isBinary ? (data as Buffer) : data.toString();
    if (upstream.readyState === WebSocket.OPEN) upstream.send(msg);
    else if (upstream.readyState === WebSocket.CONNECTING) pending.push(msg);
  });

  upstream.on('open', () => {
    for (const m of pending) upstream.send(m);
    pending.length = 0;
  });

  upstream.on('message', (data: RawData, isBinary: boolean) => {
    if (client.readyState === WebSocket.OPEN) client.send(isBinary ? (data as Buffer) : data.toString());
  });

  upstream.on('unexpected-response', (_r, res) => {
    let body = '';
    res.on('data', (c: Buffer) => (body += c.toString()));
    res.on('end', () => {
      let msg = body;
      try {
        msg = JSON.parse(body).message || body;
      } catch {
        /* keep raw */
      }
      closeClient(4502, `Qwen ${res.statusCode}: ${msg}`);
    });
  });

  upstream.on('close', (code: number, reason: Buffer) => closeClient(code, reason.toString() || 'Qwen closed the connection'));
  upstream.on('error', (err: Error) => closeClient(1011, `Qwen connection error: ${err.message}`));

  client.on('close', () => {
    closed = true;
    if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) upstream.terminate();
  });
  client.on('error', () => upstream.terminate());
});

export default server;
