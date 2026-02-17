import OpenAI, { toFile } from 'openai';
import type { TranscriptionService, TranscriptionResult } from '../../types/transcription';

interface SessionState {
  buffer: Buffer[];
  flushInterval: NodeJS.Timeout;
  onResult: (result: TranscriptionResult) => void;
  leg: 'caller' | 'receiver';
}

export class OpenAIRealtimeStrategy implements TranscriptionService {
  readonly name = 'openai';
  private sessions: Map<string, SessionState> = new Map();
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  private sessionKey(callId: string, leg: 'caller' | 'receiver'): string {
    return `${callId}:${leg}`;
  }

  async startSession(
    callId: string,
    leg: 'caller' | 'receiver',
    onResult: (result: TranscriptionResult) => void,
  ): Promise<void> {
    const key = this.sessionKey(callId, leg);
    if (this.sessions.has(key)) return;

    const session: SessionState = {
      buffer: [],
      leg,
      onResult,
      flushInterval: setInterval(() => this.flushBuffer(key), 3000),
    };

    this.sessions.set(key, session);
  }

  sendAudio(callId: string, leg: 'caller' | 'receiver', audioChunk: Buffer): void {
    const key = this.sessionKey(callId, leg);
    const session = this.sessions.get(key);
    if (session) {
      session.buffer.push(audioChunk);
    }
  }

  private async flushBuffer(key: string): Promise<void> {
    const session = this.sessions.get(key);
    if (!session || session.buffer.length === 0) return;

    const combinedBuffer = Buffer.concat(session.buffer);
    session.buffer = [];

    // Skip if buffer is too small (likely silence)
    if (combinedBuffer.length < 3200) return;

    try {
      // Create a WAV header for the raw PCM data
      const wavBuffer = this.pcmToWav(combinedBuffer, 16000, 1, 16);

      // Use OpenAI Whisper API for transcription
      const file = await toFile(wavBuffer, 'audio.wav', { type: 'audio/wav' });

      const response = await this.client.audio.transcriptions.create({
        model: 'whisper-1',
        file,
        language: 'en',
        response_format: 'json',
      });

      if (response.text && response.text.trim()) {
        session.onResult({
          text: response.text.trim(),
          isFinal: true,
          timestamp: Date.now(),
          speaker: session.leg,
        });
      }
    } catch (err) {
      console.error(`[OpenAI] Transcription error for ${key}:`, err);
    }
  }

  private pcmToWav(
    pcmData: Buffer,
    sampleRate: number,
    numChannels: number,
    bitsPerSample: number,
  ): Buffer {
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = pcmData.length;
    const headerSize = 44;
    const totalSize = headerSize + dataSize;

    const buffer = Buffer.alloc(totalSize);

    // RIFF header
    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(totalSize - 8, 4);
    buffer.write('WAVE', 8);

    // fmt chunk
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16); // chunk size
    buffer.writeUInt16LE(1, 20); // PCM format
    buffer.writeUInt16LE(numChannels, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(byteRate, 28);
    buffer.writeUInt16LE(blockAlign, 32);
    buffer.writeUInt16LE(bitsPerSample, 34);

    // data chunk
    buffer.write('data', 36);
    buffer.writeUInt32LE(dataSize, 40);
    pcmData.copy(buffer, 44);

    return buffer;
  }

  async endSession(callId: string, leg: 'caller' | 'receiver'): Promise<void> {
    const key = this.sessionKey(callId, leg);
    const session = this.sessions.get(key);
    if (session) {
      clearInterval(session.flushInterval);
      await this.flushBuffer(key);
      this.sessions.delete(key);
    }
  }

  async endAllSessions(callId: string): Promise<void> {
    await Promise.all([
      this.endSession(callId, 'caller'),
      this.endSession(callId, 'receiver'),
    ]);
  }
}
