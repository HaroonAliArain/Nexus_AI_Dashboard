import { toast } from 'sonner';
import { isAbortError } from './abortUtils';
import { checkAiConfigured } from './aiClient';

export async function assertGeminiConfigured(): Promise<boolean> {
  const ready = await checkAiConfigured();
  if (ready) return true;
  toast.error('Nexus AI is not configured', {
    description: 'Set GEMINI_API_KEY on the server (.env or Vercel env), then restart / redeploy.',
    duration: 8000,
  });
  return false;
}

export function handleAIError(error: unknown) {
  if (isAbortError(error)) return;

  console.error('AI Error:', error);

  const errorMessage = error instanceof Error ? error.message : String(error);

  if (errorMessage.includes('leaked') || errorMessage.includes('PERMISSION_DENIED')) {
    toast.error('AI key blocked', {
      description:
        'Create a new GEMINI_API_KEY in Google AI Studio, add it only to server/Vercel env (not the browser), then redeploy.',
      duration: 10000,
    });
    return;
  }

  if (errorMessage.includes('quota') || errorMessage.includes('429')) {
    toast.error('AI Quota Exhausted', {
      description: 'Nexus AI rate limit reached. Try again in a few minutes.',
      duration: 6000,
    });
    return;
  }

  if (
    errorMessage.includes('api key') ||
    errorMessage.includes('API_KEY') ||
    errorMessage.includes('API key not valid') ||
    errorMessage.includes('401') ||
    errorMessage.includes('403') ||
    errorMessage.includes('missing on server')
  ) {
    toast.error('Configuration Error', {
      description: 'GEMINI_API_KEY is missing or invalid on the server. Check .env / Vercel env and redeploy.',
      duration: 8000,
    });
    return;
  }

  if (errorMessage.includes('safety') || errorMessage.includes('finishReason: SAFETY')) {
    toast.warning('Safety Intervention', {
      description: 'The model declined this request. Rephrase and try again.',
    });
    return;
  }

  if (errorMessage.includes('Failed to fetch') || errorMessage.includes('network')) {
    toast.error('Network error', {
      description: 'Could not reach Nexus AI. Check your internet connection.',
    });
    return;
  }

  toast.error('Nexus AI error', {
    description: 'Unexpected error. See the browser console for details.',
  });
}
