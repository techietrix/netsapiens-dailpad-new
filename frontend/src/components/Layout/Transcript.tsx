import React, { useEffect, useRef } from 'react';
import type { TranscriptEntry } from '../../types/sip';
import './Transcript.css';

interface TranscriptProps {
  entries: TranscriptEntry[];
}

export const Transcript: React.FC<TranscriptProps> = ({ entries }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div className="transcript-empty">
        Live transcription will appear here during a call...
      </div>
    );
  }

  return (
    <div className="transcript">
      <h4 className="transcript-title">Live Transcript</h4>
      <div className="transcript-entries">
        {entries.map((entry, i) => (
          <div
            key={i}
            className={`transcript-entry transcript-entry--${entry.speaker} ${!entry.isFinal ? 'transcript-entry--interim' : ''}`}
          >
            <span className="transcript-speaker">
              {entry.speaker === 'caller' ? 'You' : 'Remote'}
            </span>
            <span className="transcript-text">{entry.text}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
