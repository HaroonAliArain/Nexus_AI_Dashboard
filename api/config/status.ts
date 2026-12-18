import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  return res.status(200).json({
    gemini: hasKey,
    speech: hasKey,
  });
}
