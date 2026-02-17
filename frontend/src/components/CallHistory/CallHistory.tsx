import React from 'react';
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, Clock } from 'lucide-react';
import type { CallHistoryEntry } from '../../types/sip';
import './CallHistory.css';

interface CallHistoryProps {
  history: CallHistoryEntry[];
  loading: boolean;
}

const formatDuration = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const formatTime = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleString();
};

const DirectionIcon: React.FC<{ entry: CallHistoryEntry }> = ({ entry }) => {
  if (entry.status === 'missed') return <PhoneMissed size={16} className="icon-missed" />;
  if (entry.direction === 'inbound') return <PhoneIncoming size={16} className="icon-inbound" />;
  return <PhoneOutgoing size={16} className="icon-outbound" />;
};

export const CallHistory: React.FC<CallHistoryProps> = ({ history, loading }) => {
  if (loading) {
    return <div className="call-history-loading">Loading call history...</div>;
  }

  if (history.length === 0) {
    return <div className="call-history-empty">No call history yet</div>;
  }

  return (
    <div className="call-history">
      <h3 className="history-title">Call History</h3>
      <div className="history-list">
        {history.map((entry) => (
          <div key={entry._id} className={`history-item history-item--${entry.status}`}>
            <div className="history-icon">
              <DirectionIcon entry={entry} />
            </div>
            <div className="history-details">
              <span className="history-name">
                {entry.direction === 'inbound' ? entry.callerName || entry.callerNumber : entry.receiverNumber}
              </span>
              <span className="history-time">
                <Clock size={12} /> {formatTime(entry.startTime)}
              </span>
            </div>
            <div className="history-meta">
              <span className={`history-status history-status--${entry.status}`}>
                {entry.status}
              </span>
              {entry.duration > 0 && (
                <span className="history-duration">{formatDuration(entry.duration)}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
