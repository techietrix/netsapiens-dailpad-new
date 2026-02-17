export * from './transcription';

export interface MediaStreamMessage {
  type: 'start' | 'stop';
  callId: string;
  leg: 'caller' | 'receiver';
}

export interface TranscriptionSocketMessage {
  type: 'start' | 'stop';
  callId: string;
}
