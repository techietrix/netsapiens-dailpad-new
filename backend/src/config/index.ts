import dotenv from 'dotenv';
import type { TranscriptionProvider } from '../services/transcription/TranscriptionFactory';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  mongoUri: process.env.MONGODB_URI || '',
  transcriptionProvider: (process.env.TRANSCRIPTION_PROVIDER || 'openai') as TranscriptionProvider,
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',
};
