import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { AudioPipeline } from '../audio/AudioPipeline';
import type { MediaStreamMessage, TranscriptionSocketMessage } from '../../types';

/**
 * WebSocketBridge handles two WebSocket endpoints:
 *
 * 1. /ws/media - Receives raw PCM audio from the frontend's media forking.
 *    The frontend captures both caller and receiver audio legs and streams
 *    Int16 PCM (16kHz, mono) data to this endpoint.
 *
 * 2. /ws/transcription - Sends real-time transcription results back to
 *    the frontend for display.
 */
export class WebSocketBridge {
  private mediaWss: WebSocketServer;
  private transcriptionWss: WebSocketServer;
  private audioPipeline: AudioPipeline;

  constructor(server: Server, audioPipeline: AudioPipeline) {
    this.audioPipeline = audioPipeline;

    // Media ingestion endpoint
    this.mediaWss = new WebSocketServer({ noServer: true });
    // Transcription output endpoint
    this.transcriptionWss = new WebSocketServer({ noServer: true });

    // Handle HTTP upgrade requests to route to correct WSS
    server.on('upgrade', (request, socket, head) => {
      const url = request.url || '';

      if (url.startsWith('/ws/media')) {
        this.mediaWss.handleUpgrade(request, socket, head, (ws) => {
          this.mediaWss.emit('connection', ws, request);
        });
      } else if (url.startsWith('/ws/transcription')) {
        this.transcriptionWss.handleUpgrade(request, socket, head, (ws) => {
          this.transcriptionWss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    });

    this.setupMediaHandler();
    this.setupTranscriptionHandler();
  }

  private setupMediaHandler(): void {
    this.mediaWss.on('connection', (ws: WebSocket) => {
      let callId: string | null = null;
      let leg: 'caller' | 'receiver' | null = null;

      ws.on('message', async (data: Buffer | string) => {
        // First message is JSON control message
        if (typeof data === 'string' || (!callId && data instanceof Buffer)) {
          try {
            const str = typeof data === 'string' ? data : data.toString('utf-8');
            const msg: MediaStreamMessage = JSON.parse(str);

            if (msg.type === 'start') {
              callId = msg.callId;
              leg = msg.leg;
              console.log(`[MediaBridge] Started receiving ${leg} audio for call ${callId}`);

              // Start pipeline in background — do NOT await, as it blocks audio processing
              this.audioPipeline.startPipeline(callId).catch((err) => {
                console.error(`[MediaBridge] Pipeline start error for ${callId}:`, err);
              });
            } else if (msg.type === 'stop') {
              if (callId) {
                await this.audioPipeline.stopPipeline(callId);
                console.log(`[MediaBridge] Stopped pipeline for call ${callId}`);
              }
            }
          } catch {
            // Not JSON, treat as binary audio if we have session info
            if (callId && leg && data instanceof Buffer) {
              this.audioPipeline.processAudio(callId, leg, data);
            }
          }
          return;
        }

        // Binary audio data
        if (callId && leg && data instanceof Buffer) {
          this.audioPipeline.processAudio(callId, leg, data);
        }
      });

      ws.on('close', async () => {
        if (callId) {
          console.log(`[MediaBridge] Connection closed for call ${callId}, leg ${leg}`);
        }
      });
    });
  }

  private setupTranscriptionHandler(): void {
    this.transcriptionWss.on('connection', (ws: WebSocket) => {
      let callId: string | null = null;

      const transcriptCallback = (result: {
        speaker: string;
        text: string;
        timestamp: number;
        isFinal: boolean;
      }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'transcript',
            speaker: result.speaker,
            text: result.text,
            timestamp: result.timestamp,
            isFinal: result.isFinal,
          }));
        }
      };

      ws.on('message', (data: Buffer | string) => {
        try {
          const msg: TranscriptionSocketMessage = JSON.parse(
            typeof data === 'string' ? data : data.toString('utf-8'),
          );

          if (msg.type === 'start') {
            callId = msg.callId;
            this.audioPipeline.onTranscript(callId, transcriptCallback);
            console.log(`[TranscriptionBridge] Client subscribed to call ${callId}`);
          } else if (msg.type === 'stop' && callId) {
            this.audioPipeline.removeTranscriptListener(callId, transcriptCallback);
            console.log(`[TranscriptionBridge] Client unsubscribed from call ${callId}`);
          }
        } catch (err) {
          console.error('[TranscriptionBridge] Invalid message:', err);
        }
      });

      ws.on('close', () => {
        if (callId) {
          this.audioPipeline.removeTranscriptListener(callId, transcriptCallback);
        }
      });
    });
  }
}
