import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, Server } from 'node:http';

// Local development: serve /api/* from the same files Vercel deploys as Functions.
function devApi(): Plugin {
  const readBody = (req: IncomingMessage) =>
    new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });

  return {
    name: 'tolmacs-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        const m = url.match(/^\/api\/([a-z0-9-]+)(?:\?.*)?$/);
        if (!m || m[1] === 'qwen') return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
          const handler = mod[req.method || 'GET'];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            return res.end('Method not allowed');
          }
          const body = await readBody(req);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://${req.headers.host}${url}`, {
            method: req.method,
            headers,
            body: body.length && req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined,
          });
          const response: Response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          next(err);
        }
      });
      server.httpServer?.on('upgrade', async (req, socket, head) => {
        if (!req.url?.startsWith('/api/qwen')) return;
        const mod = await server.ssrLoadModule('/api/qwen.ts');
        (mod.default as Server).emit('upgrade', req, socket, head);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make .env values visible to the dev API handlers (process.env), like on Vercel.
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;
  return {
    plugins: [react(), devApi()],
    server: { host: true, port: 5173 },
    build: { target: 'es2022', sourcemap: true },
  };
});
