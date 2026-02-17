import React from 'react';
import { PhoneIncoming, PhoneOff } from 'lucide-react';
import type { CallInfo } from '../../types/sip';
import './CallQueue.css';

interface CallQueueProps {
  calls: CallInfo[];
  activeCallId: string | null;
  onAnswer: (callId: string) => void;
  onReject: (callId: string) => void;
}

export const CallQueue: React.FC<CallQueueProps> = ({
  calls,
  activeCallId,
  onAnswer,
  onReject,
}) => {
  const queuedCalls = calls.filter(
    (c) => c.id !== activeCallId && (c.status === 'ringing' || c.status === 'queued'),
  );

  if (queuedCalls.length === 0) return null;

  return (
    <div className="call-queue">
      <h3 className="queue-title">
        Incoming Calls ({queuedCalls.length})
      </h3>
      <div className="queue-list">
        {queuedCalls.map((call) => (
          <div key={call.id} className="queue-item">
            <div className="queue-caller">
              <span className="queue-caller-name">{call.remoteDisplayName}</span>
              <span className="queue-caller-number">{call.remoteNumber}</span>
            </div>
            <div className="queue-actions">
              <button
                className="queue-btn queue-btn--answer"
                onClick={() => onAnswer(call.id)}
              >
                <PhoneIncoming size={16} />
              </button>
              <button
                className="queue-btn queue-btn--reject"
                onClick={() => onReject(call.id)}
              >
                <PhoneOff size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
