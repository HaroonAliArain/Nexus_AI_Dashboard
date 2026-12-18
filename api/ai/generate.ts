import type { VercelRequest, VercelResponse } from '@vercel/node';
import { errorPayload, runGenerate, type GenerateBody } from '../../server/geminiProxy';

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
    const result = await runGenerate(body);
    return res.status(200).json(result);
  } catch (error) {
    const { status, error: message } = errorPayload(error);
    return res.status(status).json({ error: message });
  }
}
