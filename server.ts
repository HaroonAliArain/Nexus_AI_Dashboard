import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { errorPayload, runGenerate, runStream, type GenerateBody } from './server/geminiProxy';

// Single env file — same pattern as a normal Node/Vite app.
dotenv.config({ path: '.env', quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const APP_URL = process.env.APP_URL || `http://localhost:${PORT}`;

  const app = express();
  const httpServer = http.createServer(app);

  // Vision uploads send base64 images — keep limit modest but usable.
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/config/status', (_req, res) => {
    const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
    res.json({
      gemini: hasKey,
      speech: hasKey,
      port: PORT,
      appUrl: APP_URL,
    });
  });

  app.post('/api/ai/generate', async (req, res) => {
    try {
      const body = (req.body || {}) as GenerateBody;
      if (!body.contents) {
        res.status(400).json({ error: 'contents is required' });
        return;
      }
      const result = await runGenerate(body);
      res.status(200).json(result);
    } catch (error) {
      const { status, error: message } = errorPayload(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/stream', async (req, res) => {
    try {
      const body = (req.body || {}) as GenerateBody;
      if (!body.contents) {
        res.status(400).json({ error: 'contents is required' });
        return;
      }

      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      for await (const text of runStream(body)) {
        if (req.aborted) break;
        res.write(`${JSON.stringify({ text })}\n`);
      }
      res.end();
    } catch (error) {
      const { status, error: message } = errorPayload(error);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
        return;
      }
      res.write(`${JSON.stringify({ error: message })}\n`);
      res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    // HMR shares this HTTP server — only one port (PORT).
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} is already in use.\n` +
          `Stop the other process (Task Manager → End node.exe), or change PORT in .env.`
      );
    } else {
      console.error(err);
    }
    process.exit(1);
  });

  // Bind localhost only — normal local-dev style (no HOST env needed).
  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`Server running at ${APP_URL}/`);
    console.log(`Status: http://localhost:${PORT}/api/config/status`);
  });
}

startServer();
