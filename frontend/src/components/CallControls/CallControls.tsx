import React, { useState } from 'react';
import { PhoneOff, Pause, Play, MicOff, Mic } from 'lucide-react';
import type { CallInfo } from '../../types/sip';
import './CallControls.css';

interface CallControlsProps {
  call: CallInfo;
  onHangup: (callId: string) => void;
  onHold: (callId: string) => void;
  onUnhold: (callId: string) => void;
  onMute: (callId: string) => void;
  onUnmute: (callId: string) => void;
}

export const CallControls: React.FC<CallControlsProps> = ({
  call,
  onHangup,
  onHold,
  onUnhold,
  onMute,
  onUnmute,
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const isHeld = call.status === 'held';

  const handleMuteToggle = () => {
    if (isMuted) {
      onUnmute(call.id);
    } else {
      onMute(call.id);
    }
    setIsMuted(!isMuted);
  };

  const handleHoldToggle = () => {
    if (isHeld) {
      onUnhold(call.id);
    } else {
      onHold(call.id);
    }
  };

  return (
    <div className="call-controls">
      <div className="call-info-bar">
        <div className="call-remote">
          <span className="call-name">{call.remoteDisplayName}</span>
          <span className="call-number">{call.remoteNumber}</span>
        </div>
        <span className={`call-status call-status--${call.status}`}>
          {call.status}
        </span>
      </div>

      <div className="call-actions">
        <button
          className={`control-btn ${isMuted ? 'control-btn--active' : ''}`}
          onClick={handleMuteToggle}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>

        <button
          className={`control-btn ${isHeld ? 'control-btn--active' : ''}`}
          onClick={handleHoldToggle}
          title={isHeld ? 'Resume' : 'Hold'}
        >
          {isHeld ? <Play size={20} /> : <Pause size={20} />}
        </button>

        <button
          className="control-btn control-btn--hangup"
          onClick={() => onHangup(call.id)}
          title="Hang up"
        >
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
};
