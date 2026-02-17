import express from 'express';
import cors from 'cors';
import http from 'http';
import mongoose from 'mongoose';
import { config } from './config';
import callsRouter from './routes/calls';
import { createTranscriptionService } from './services/transcription/TranscriptionFactory';
import { AudioPipeline } from './services/audio/AudioPipeline';
import { WebSocketBridge } from './services/sip/WebSocketBridge';

async function main(): Promise<void> {
  // Connect to MongoDB
  console.log('[DB] Connecting to MongoDB...');
  await mongoose.connect(config.mongoUri);
  console.log('[DB] Connected to MongoDB');

  // Initialize Express
  const app = express();
  app.use(cors());
  app.use(express.json());

  // REST API routes
  app.use('/api/calls', callsRouter);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', provider: config.transcriptionProvider });
  });

  // Create HTTP server
  const server = http.createServer(app);

  // Initialize AI Transcription Service (Strategy Pattern)
  console.log(`[AI] Using transcription provider: ${config.transcriptionProvider}`);
  const transcriptionService = createTranscriptionService(config.transcriptionProvider);

  // Initialize Audio Pipeline
  const audioPipeline = new AudioPipeline(transcriptionService);

  // Initialize WebSocket Bridge (attaches to HTTP server)
  new WebSocketBridge(server, audioPipeline);

  // Start server
  server.listen(config.port, () => {
    console.log(`[Server] Running on port ${config.port}`);
    console.log(`[Server] REST API: http://localhost:${config.port}/api`);
    console.log(`[Server] Media WS: ws://localhost:${config.port}/ws/media`);
    console.log(`[Server] Transcription WS: ws://localhost:${config.port}/ws/transcription`);
  });
}

main().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
