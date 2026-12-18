import type { VercelRequest, VercelResponse } from '@vercel/node';
import { errorPayload, runStream, type GenerateBody } from '../../server/geminiProxy';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = (req.body || {}) as GenerateBody;
    if (!body.contents) {
      return res.status(400).json({ error: 'contents is required' });
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    for await (const text of runStream(body)) {
      res.write(`${JSON.stringify({ text })}\n`);
    }
    return res.end();
  } catch (error) {
    const { status, error: message } = errorPayload(error);
    if (!res.headersSent) {
      return res.status(status).json({ error: message });
    }
    res.write(`${JSON.stringify({ error: message })}\n`);
    return res.end();
  }
}
