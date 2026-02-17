/**
 * Strategy Pattern Interface for Transcription Services.
 * All AI transcription providers must implement this interface.
 */
export interface TranscriptionResult {
  text: string;
  isFinal: boolean;
  confidence?: number;
  timestamp: number;
  speaker: 'caller' | 'receiver';
}

export interface TranscriptionService {
  /** Unique name of this provider */
  readonly name: string;

  /**
   * Start a real-time transcription session.
   * @param callId - Unique call identifier
   * @param leg - Which leg of the call ('caller' | 'receiver')
   * @param onResult - Callback invoked when transcription results arrive
   */
  startSession(
    callId: string,
    leg: 'caller' | 'receiver',
    onResult: (result: TranscriptionResult) => void,
  ): Promise<void>;

  /**
   * Send raw PCM audio data (16-bit, 16kHz, mono) to the transcription engine.
   * @param callId - Unique call identifier
   * @param leg - Which leg of the call
   * @param audioChunk - Raw PCM audio buffer
   */
  sendAudio(
    callId: string,
    leg: 'caller' | 'receiver',
    audioChunk: Buffer,
  ): void;

  /**
   * End a transcription session and clean up resources.
   * @param callId - Unique call identifier
   * @param leg - Which leg of the call
   */
  endSession(callId: string, leg: 'caller' | 'receiver'): Promise<void>;

  /**
   * End all sessions for a given call.
   */
  endAllSessions(callId: string): Promise<void>;
}
