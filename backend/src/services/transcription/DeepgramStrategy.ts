import { createClient, LiveTranscriptionEvents, type ListenLiveClient } from '@deepgram/sdk';
import type { TranscriptionService, TranscriptionResult } from '../../types/transcription';

export class DeepgramStrategy implements TranscriptionService {
  readonly name = 'deepgram';
  private sessions: Map<string, LiveTranscriptionEvents | ListenLiveClient> = new Map();
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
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

    console.log(`[Deepgram] Starting session for ${key}, API key length: ${this.apiKey?.length}`);

    const deepgram = createClient(this.apiKey);
    const connection = deepgram.listen.live({
      model: 'nova-2',
      language: 'en-US',
      smart_format: true,
      encoding: 'linear16',
      sample_rate: 16000,
      channels: 1,
      interim_results: true,
      utterance_end_ms: 1000,
      vad_events: true,
    });

    // Set up event handlers — connection opens asynchronously, audio will buffer until ready
    connection.on(LiveTranscriptionEvents.Open, () => {
      console.log(`[Deepgram] Connection opened for ${key}`);
    });

    connection.on(LiveTranscriptionEvents.Transcript, (data: { is_final: boolean; channel: { alternatives: { transcript: string; confidence: number }[] } }) => {
      const transcript = data.channel?.alternatives?.[0]?.transcript;
      if (!transcript) return;

      onResult({
        text: transcript,
        isFinal: data.is_final,
        confidence: data.channel.alternatives[0].confidence,
        timestamp: Date.now(),
        speaker: leg,
      });
    });

    connection.on(LiveTranscriptionEvents.Error, (err: Error) => {
      console.error(`[Deepgram] Error for ${key}:`, err);
    });

    connection.on(LiveTranscriptionEvents.Close, () => {
      console.log(`[Deepgram] Connection closed for ${key}`);
      this.sessions.delete(key);
    });

    this.sessions.set(key, connection as unknown as LiveTranscriptionEvents);
  }

  sendAudio(callId: string, leg: 'caller' | 'receiver', audioChunk: Buffer): void {
    const key = this.sessionKey(callId, leg);
    const connection = this.sessions.get(key) as unknown as ListenLiveClient;
    if (connection) {
      connection.send(new Uint8Array(audioChunk).buffer as ArrayBuffer);
    }
  }

  async endSession(callId: string, leg: 'caller' | 'receiver'): Promise<void> {
    const key = this.sessionKey(callId, leg);
    const connection = this.sessions.get(key) as unknown as ListenLiveClient;
    if (connection) {
      connection.requestClose();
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
