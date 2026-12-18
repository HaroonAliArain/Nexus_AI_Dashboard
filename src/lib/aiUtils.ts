import { toast } from 'sonner';
import { getGeminiApiKey } from './env';
import { isAbortError } from './abortUtils';

export function assertGeminiConfigured(): boolean {
  if (getGeminiApiKey()) return true;
  toast.error('Nexus AI is not configured', {
    description: 'Set GEMINI_API_KEY in .env, then restart npm run dev.',
    duration: 8000,
  });
  return false;
}

export function handleAIError(error: unknown) {
  if (isAbortError(error)) return;

  console.error('AI Error:', error);

  const errorMessage = error instanceof Error ? error.message : String(error);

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
    errorMessage.includes('401')
  ) {
    toast.error('Configuration Error', {
      description: 'GEMINI_API_KEY is missing or invalid. Check .env and restart the dev server.',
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
