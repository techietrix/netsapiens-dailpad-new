import type { TranscriptionService } from '../../types/transcription';
import { DeepgramStrategy } from './DeepgramStrategy';
import { OpenAIRealtimeStrategy } from './OpenAIRealtimeStrategy';

export type TranscriptionProvider = 'deepgram' | 'openai';

export function createTranscriptionService(
  provider: TranscriptionProvider,
): TranscriptionService {
  switch (provider) {
    case 'deepgram': {
      const apiKey = process.env.DEEPGRAM_API_KEY;
      if (!apiKey) throw new Error('DEEPGRAM_API_KEY is required');
      return new DeepgramStrategy(apiKey);
    }
    case 'openai': {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) throw new Error('OPENAI_API_KEY is required');
      return new OpenAIRealtimeStrategy(apiKey);
    }
    default:
      throw new Error(`Unknown transcription provider: ${provider}`);
  }
}
