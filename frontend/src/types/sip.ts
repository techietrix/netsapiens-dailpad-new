export interface SipConfig {
  wssServer: string;
  domain: string;
  outboundProxy: string;
  username: string;
  password: string;
  displayName: string;
}

export type CallDirection = 'inbound' | 'outbound';

export type CallStatus =
  | 'ringing'
  | 'connecting'
  | 'active'
  | 'held'
  | 'ended'
  | 'failed'
  | 'queued';

export interface CallInfo {
  id: string;
  remoteNumber: string;
  remoteDisplayName: string;
  direction: CallDirection;
  status: CallStatus;
  startTime: number;
  answerTime?: number;
  endTime?: number;
  duration: number;
}

export interface CallHistoryEntry {
  _id: string;
  callId: string;
  callerNumber: string;
  callerName: string;
  receiverNumber: string;
  direction: CallDirection;
  status: 'answered' | 'missed' | 'rejected';
  startTime: string;
  endTime?: string;
  duration: number;
  transcript?: TranscriptEntry[];
}

export interface TranscriptEntry {
  speaker: 'caller' | 'receiver';
  text: string;
  timestamp: number;
  isFinal: boolean;
}

export type SipRegistrationState = 'unregistered' | 'registering' | 'registered' | 'failed';

export interface SipEventMap {
  registrationStateChanged: (state: SipRegistrationState) => void;
  incomingCall: (call: CallInfo) => void;
  callStateChanged: (call: CallInfo) => void;
  callEnded: (call: CallInfo) => void;
}
