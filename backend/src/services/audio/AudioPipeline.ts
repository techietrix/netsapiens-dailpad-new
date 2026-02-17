import type { TranscriptionService, TranscriptionResult } from '../../types/transcription';
import { Call } from '../../models/Call';

type TranscriptCallback = (result: TranscriptionResult) => void;

/**
 * AudioPipeline manages the media forking pipeline.
 * It receives raw PCM audio from both call legs and forwards it
 * to the configured TranscriptionService.
 */
export class AudioPipeline {
  private transcriptionService: TranscriptionService;
  private callListeners: Map<string, Set<TranscriptCallback>> = new Map();

  constructor(transcriptionService: TranscriptionService) {
    this.transcriptionService = transcriptionService;
  }

  async startPipeline(callId: string): Promise<void> {
    const onResult = (result: TranscriptionResult) => {
      this.handleTranscriptionResult(callId, result);
    };

    await Promise.all([
      this.transcriptionService.startSession(callId, 'caller', onResult),
      this.transcriptionService.startSession(callId, 'receiver', onResult),
    ]);
  }

  processAudio(callId: string, leg: 'caller' | 'receiver', audioChunk: Buffer): void {
    this.transcriptionService.sendAudio(callId, leg, audioChunk);
  }

  async stopPipeline(callId: string): Promise<void> {
    await this.transcriptionService.endAllSessions(callId);
    this.callListeners.delete(callId);
  }

  onTranscript(callId: string, callback: TranscriptCallback): void {
    if (!this.callListeners.has(callId)) {
      this.callListeners.set(callId, new Set());
    }
    this.callListeners.get(callId)!.add(callback);
  }

  removeTranscriptListener(callId: string, callback: TranscriptCallback): void {
    this.callListeners.get(callId)?.delete(callback);
  }

  private handleTranscriptionResult(callId: string, result: TranscriptionResult): void {
    // Notify all listeners for this call
    const listeners = this.callListeners.get(callId);
    if (listeners) {
      listeners.forEach((cb) => cb(result));
    }

    // Persist final transcripts to the database
    if (result.isFinal) {
      Call.findOneAndUpdate(
        { callId },
        {
          $push: {
            transcript: {
              speaker: result.speaker,
              text: result.text,
              timestamp: result.timestamp,
              isFinal: true,
              confidence: result.confidence,
            },
          },
        },
      ).catch((err) => {
        console.error(`[AudioPipeline] Failed to persist transcript for ${callId}:`, err);
      });
    }
  }
}
