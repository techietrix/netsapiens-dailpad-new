import React, { useState } from 'react';
import { Dialpad } from './components/Dialpad/Dialpad';
import { CallControls } from './components/CallControls/CallControls';
import { CallQueue } from './components/CallQueue/CallQueue';
import { CallHistory } from './components/CallHistory/CallHistory';
import { Transcript } from './components/Layout/Transcript';
import { useSip } from './hooks/useSip';
import { useCallHistory } from './hooks/useCallHistory';
import './styles/global.css';

type Tab = 'dialpad' | 'history';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dialpad');
  const phone = useSip();
  const { history, loading, refetch } = useCallHistory();

  const activeTranscript = phone.activeCall
    ? phone.transcripts.get(phone.activeCall.id) || []
    : [];

  const handleCall = (number: string) => {
    phone.makeCall(number);
  };

  const handleDtmf = (tone: string) => {
    if (phone.activeCall) phone.sendDtmf(tone);
  };

  return (
    <div className="app">
      {/* Hidden audio element for remote audio playback */}
      <audio id="remoteAudio" autoPlay />

      <header className="app-header">
        <h1 className="app-title">NetSapiens Dialpad</h1>
        <div className={`reg-status reg-status--${phone.registrationState}`}>
          {phone.registrationState}
        </div>
      </header>

      {/* Incoming call queue */}
      {phone.queuedCalls.length > 0 && (
        <div className="call-queue">
          <h3 className="queue-title">
            Incoming Calls ({phone.queuedCalls.length})
          </h3>
          <div className="queue-list">
            {phone.queuedCalls.map((qc) => (
              <div key={qc.id} className="queue-item">
                <div className="queue-caller">
                  <span className="queue-caller-name">{qc.caller}</span>
                  <span className="queue-caller-number">{qc.callerNumber}</span>
                </div>
                <div className="queue-actions">
                  <button
                    className="queue-btn queue-btn--answer"
                    onClick={() => phone.answerCall(qc.id)}
                  >
                    Answer
                  </button>
                  <button
                    className="queue-btn queue-btn--reject"
                    onClick={() => phone.rejectCall(qc.id)}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active call controls */}
      {(phone.callState === 'connected' || phone.callState === 'on-hold') && phone.activeCall && (
        <div className="call-controls">
          <div className="call-info-bar">
            <div className="call-remote">
              <span className="call-name">{phone.activeCall.caller}</span>
              <span className="call-number">{phone.activeCall.callerNumber}</span>
            </div>
            <span className={`call-status ${phone.callState === 'on-hold' ? 'call-status--connecting' : 'call-status--active'}`}>
              {phone.callState === 'on-hold' ? 'on hold' : phone.callState}
            </span>
          </div>
          <div className="call-actions">
            <button
              className={`control-btn ${phone.isMuted ? 'control-btn--active' : ''}`}
              onClick={phone.toggleMute}
            >
              {phone.isMuted ? 'Unmute' : 'Mute'}
            </button>
            <button
              className={`control-btn ${phone.isHeld ? 'control-btn--active' : ''}`}
              onClick={phone.toggleHold}
            >
              {phone.isHeld ? 'Resume' : 'Hold'}
            </button>
            <button
              className="control-btn control-btn--hangup"
              onClick={phone.hangupCall}
            >
              Hang Up
            </button>
          </div>
        </div>
      )}

      {phone.callState === 'calling' && (
        <div className="call-controls">
          <div className="call-info-bar">
            <span className="call-name">Calling {phone.activeCall?.caller}...</span>
            <span className="call-status call-status--connecting">ringing</span>
          </div>
          <div className="call-actions">
            <button className="control-btn control-btn--hangup" onClick={phone.hangupCall}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {phone.errorMessage && (
        <div className="error-bar">{phone.errorMessage}</div>
      )}

      <nav className="app-tabs">
        <button
          className={`tab ${activeTab === 'dialpad' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('dialpad')}
        >
          Dialpad
        </button>
        <button
          className={`tab ${activeTab === 'history' ? 'tab--active' : ''}`}
          onClick={() => {
            setActiveTab('history');
            refetch();
          }}
        >
          History
        </button>
      </nav>

      <main className="app-main">
        {activeTab === 'dialpad' && (
          <>
            <Dialpad
              onCall={handleCall}
              onDtmf={phone.activeCall ? handleDtmf : undefined}
              disabled={phone.registrationState !== 'registered'}
            />
            <Transcript entries={activeTranscript} />
          </>
        )}
        {activeTab === 'history' && (
          <CallHistory history={history} loading={loading} />
        )}
      </main>
    </div>
  );
};

export default App;
