import React, { useState } from 'react';
import { Phone, Delete } from 'lucide-react';
import './Dialpad.css';

interface DialpadProps {
  onCall: (number: string) => void;
  onDtmf?: (tone: string) => void;
  disabled?: boolean;
}

const KEYS: { label: string; sub: string }[] = [
  { label: '1', sub: '' },
  { label: '2', sub: 'ABC' },
  { label: '3', sub: 'DEF' },
  { label: '4', sub: 'GHI' },
  { label: '5', sub: 'JKL' },
  { label: '6', sub: 'MNO' },
  { label: '7', sub: 'PQRS' },
  { label: '8', sub: 'TUV' },
  { label: '9', sub: 'WXYZ' },
  { label: '*', sub: '' },
  { label: '0', sub: '+' },
  { label: '#', sub: '' },
];

export const Dialpad: React.FC<DialpadProps> = ({ onCall, onDtmf, disabled }) => {
  const [number, setNumber] = useState('');

  const handleKeyPress = (key: string) => {
    setNumber((prev) => prev + key);
    if (onDtmf) onDtmf(key);
  };

  const handleBackspace = () => {
    setNumber((prev) => prev.slice(0, -1));
  };

  const handleCall = () => {
    if (number.trim()) {
      onCall(number.trim());
    }
  };

  return (
    <div className="dialpad">
      <div className="dialpad-display">
        <input
          type="text"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="Enter number..."
          className="dialpad-input"
        />
        {number && (
          <button className="dialpad-backspace" onClick={handleBackspace}>
            <Delete size={20} />
          </button>
        )}
      </div>

      <div className="dialpad-keys">
        {KEYS.map(({ label, sub }) => (
          <button
            key={label}
            className="dialpad-key"
            onClick={() => handleKeyPress(label)}
          >
            <span className="key-label">{label}</span>
            {sub && <span className="key-sub">{sub}</span>}
          </button>
        ))}
      </div>

      <button
        className="dialpad-call-btn"
        onClick={handleCall}
        disabled={!number.trim() || disabled}
      >
        <Phone size={24} />
      </button>
    </div>
  );
};
