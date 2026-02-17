import mongoose, { Schema, Document } from 'mongoose';

export interface ITranscriptEntry {
  speaker: 'caller' | 'receiver';
  text: string;
  timestamp: number;
  isFinal: boolean;
  confidence?: number;
}

export interface ICall extends Document {
  callId: string;
  callerNumber: string;
  callerName: string;
  receiverNumber: string;
  direction: 'inbound' | 'outbound';
  status: 'answered' | 'missed' | 'rejected' | 'in-progress';
  startTime: Date;
  answerTime?: Date;
  endTime?: Date;
  duration: number;
  transcript: ITranscriptEntry[];
}

const TranscriptEntrySchema = new Schema<ITranscriptEntry>(
  {
    speaker: { type: String, enum: ['caller', 'receiver'], required: true },
    text: { type: String, required: true },
    timestamp: { type: Number, required: true },
    isFinal: { type: Boolean, default: false },
    confidence: { type: Number },
  },
  { _id: false },
);

const CallSchema = new Schema<ICall>(
  {
    callId: { type: String, required: true, unique: true, index: true },
    callerNumber: { type: String, required: true },
    callerName: { type: String, default: '' },
    receiverNumber: { type: String, required: true },
    direction: { type: String, enum: ['inbound', 'outbound'], required: true },
    status: {
      type: String,
      enum: ['answered', 'missed', 'rejected', 'in-progress'],
      default: 'in-progress',
    },
    startTime: { type: Date, required: true },
    answerTime: { type: Date },
    endTime: { type: Date },
    duration: { type: Number, default: 0 },
    transcript: { type: [TranscriptEntrySchema], default: [] },
  },
  { timestamps: true },
);

export const Call = mongoose.model<ICall>('Call', CallSchema);
