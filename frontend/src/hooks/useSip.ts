import { useRef, useState, useCallback, useEffect } from 'react';
import { UserAgent, Registerer, RegistererState, Inviter, SessionState } from 'sip.js/lib/api/index.js';
import { Transport } from 'sip.js/lib/platform/web/transport/transport.js';
import type { Session } from 'sip.js/lib/api/session.js';
import type { Invitation } from 'sip.js/lib/api/invitation.js';
import type { CallDirection, TranscriptEntry } from '../types/sip';

export type CallStateType = 'idle' | 'registering' | 'registered' | 'calling' | 'connected' | 'on-hold' | 'error';

interface QueuedCall {
  id: string;
  session: Invitation;
  caller: string;
  callerNumber: string;
  startedAt: string;
}

interface ActiveCall {
  id: string;
  session: Session;
  caller: string;
  callerNumber: string;
  direction: CallDirection;
}

let callIdCounter = 0;
function nextCallId(): string {
  return `call-${++callIdCounter}-${Date.now()}`;
}

function setupRemoteMedia(session: Session): void {
  const remoteAudio = document.getElementById('remoteAudio') as HTMLAudioElement | null;
  const sdh = session.sessionDescriptionHandler as { peerConnection?: RTCPeerConnection } | undefined;
  if (!sdh?.peerConnection) {
    console.warn('[SIP] No peerConnection available');
    return;
  }
  const pc = sdh.peerConnection;

  const remote = new MediaStream();
  pc.getReceivers().forEach((receiver) => {
    if (receiver.track) {
      remote.addTrack(receiver.track);
    }
  });
  if (remoteAudio) {
    remoteAudio.srcObject = remote;
    remoteAudio.play().catch(() => {});
  }
}

const sdhOptions = {
  constraints: { audio: true, video: false },
  peerConnectionConfiguration: {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  },
};

const BACKEND_WS = `ws://${window.location.hostname}:3001`;

// --- Media Forking: streams PCM audio from PeerConnection to backend ---

interface MediaForkHandle {
  stop: () => void;
}

function startMediaForking(session: Session, callId: string): MediaForkHandle {
  const sdh = session.sessionDescriptionHandler as { peerConnection?: RTCPeerConnection } | undefined;
  const pc = sdh?.peerConnection;
  if (!pc) {
    console.warn('[Transcription] No peerConnection for media forking');
    return { stop: () => {} };
  }

  const cleanups: (() => void)[] = [];

  // Fork each leg (caller = local/sender, receiver = remote/receiver)
  const forkLeg = (track: MediaStreamTrack, leg: 'caller' | 'receiver') => {
    const stream = new MediaStream([track]);
    const audioContext = new AudioContext({ sampleRate: 16000 });
    const source = audioContext.createMediaStreamSource(stream);
    const processor = audioContext.createScriptProcessor(2048, 1, 1);

    const ws = new WebSocket(`${BACKEND_WS}/ws/media`);

    ws.onopen = () => {
      console.log(`[Transcription] Media WS open for ${leg}, call ${callId}`);
      ws.send(JSON.stringify({ type: 'start', callId, leg }));
    };

    processor.onaudioprocess = (e: AudioProcessingEvent) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const float32 = e.inputBuffer.getChannelData(0);
      const int16 = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      ws.send(int16.buffer);
    };

    source.connect(processor);
    // Connect to a silent destination — DO NOT connect to audioContext.destination
    // as that routes captured audio back through speakers causing echo and latency
    const silentGain = audioContext.createGain();
    silentGain.gain.value = 0;
    processor.connect(silentGain);
    silentGain.connect(audioContext.destination);

    cleanups.push(() => {
      processor.disconnect();
      source.disconnect();
      audioContext.close();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'stop' }));
      }
      ws.close();
    });
  };

  // Local audio (what we send — our mic)
  const senderTrack = pc.getSenders().find((s) => s.track?.kind === 'audio')?.track;
  if (senderTrack) {
    forkLeg(senderTrack, 'caller');
  } else {
    console.warn('[Transcription] No local audio track found');
  }

  // Remote audio (what we receive)
  const receiverTrack = pc.getReceivers().find((r) => r.track?.kind === 'audio')?.track;
  if (receiverTrack) {
    forkLeg(receiverTrack, 'receiver');
  } else {
    console.warn('[Transcription] No remote audio track found');
  }

  return {
    stop: () => {
      cleanups.forEach((fn) => fn());
      console.log(`[Transcription] Media forking stopped for call ${callId}`);
    },
  };
}

// --- Transcription listener: receives results from backend ---

interface TranscriptionHandle {
  stop: () => void;
}

function startTranscriptionListener(
  callId: string,
  onTranscript: (entry: TranscriptEntry) => void,
): TranscriptionHandle {
  const ws = new WebSocket(`${BACKEND_WS}/ws/transcription`);

  ws.onopen = () => {
    console.log(`[Transcription] Subscribed to call ${callId}`);
    ws.send(JSON.stringify({ type: 'start', callId }));
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'transcript') {
        onTranscript({
          speaker: data.speaker,
          text: data.text,
          timestamp: data.timestamp,
          isFinal: data.isFinal,
        });
      }
    } catch {
      // ignore malformed messages
    }
  };

  ws.onerror = (err) => {
    console.error('[Transcription] WebSocket error:', err);
  };

  return {
    stop: () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'stop' }));
      }
      ws.close();
      console.log(`[Transcription] Listener stopped for call ${callId}`);
    },
  };
}

export function useSip() {
  const uaRef = useRef<UserAgent | null>(null);
  const registererRef = useRef<Registerer | null>(null);

  const [registrationState, setRegistrationState] = useState<'unregistered' | 'registered' | 'failed'>('unregistered');
  const [callState, setCallState] = useState<CallStateType>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [queuedCalls, setQueuedCalls] = useState<QueuedCall[]>([]);
  const [transcripts, setTranscripts] = useState<Map<string, TranscriptEntry[]>>(new Map());

  // Track session lifecycle — exactly as in working project
  const mediaForkRef = useRef<MediaForkHandle | null>(null);
  const transcriptionRef = useRef<TranscriptionHandle | null>(null);

  const trackSession = useCallback((session: Session, callId: string, direction: CallDirection, caller: string, callerNumber: string) => {
    session.stateChange.addListener((state: SessionState) => {
      console.log(`[SIP] Session ${callId} state:`, state);

      if (state === SessionState.Established) {
        setupRemoteMedia(session);
        setQueuedCalls((prev) => prev.filter((c) => c.id !== callId));
        setActiveCall({ id: callId, session, caller, callerNumber, direction });
        setCallState('connected');
        setIsMuted(false);
        setIsHeld(false);

        // Persist call start to backend (fire-and-forget)
        persistCallStart(callId, callerNumber, caller, direction);

        // Start media forking + transcription in background after a short delay
        // to ensure audio tracks are fully ready
        setTimeout(() => {
          mediaForkRef.current = startMediaForking(session, callId);
          transcriptionRef.current = startTranscriptionListener(callId, (entry) => {
            setTranscripts((prev) => {
              const next = new Map(prev);
              const existing = next.get(callId) || [];
              if (entry.isFinal) {
                next.set(callId, [...existing, entry]);
              } else {
                const finals = existing.filter((e) => e.isFinal);
                next.set(callId, [...finals, entry]);
              }
              return next;
            });
          });
        }, 500);
      }

      if (state === SessionState.Terminated) {
        // Stop transcription pipeline
        mediaForkRef.current?.stop();
        mediaForkRef.current = null;
        transcriptionRef.current?.stop();
        transcriptionRef.current = null;

        setQueuedCalls((prev) => prev.filter((c) => c.id !== callId));
        setActiveCall((prev) => {
          if (prev && prev.id === callId) {
            setCallState('registered');
            setIsMuted(false);
            setIsHeld(false);
            persistCallEnd(callId, 'answered');
            return null;
          }
          return prev;
        });
      }
    });
  }, []);

  // Register with NetSapiens — matching working project exactly
  const register = useCallback(async () => {
    try {
      const config = {
        server: import.meta.env.VITE_SIP_WSS_SERVER,
        domain: import.meta.env.VITE_SIP_DOMAIN,
        outboundProxy: import.meta.env.VITE_SIP_OUTBOUND_PROXY,
        username: import.meta.env.VITE_SIP_USERNAME,
        password: import.meta.env.VITE_SIP_PASSWORD,
        displayName: import.meta.env.VITE_SIP_DISPLAY_NAME || 'Web Phone',
      };

      setCallState('registering');
      setErrorMessage(null);

      const uri = UserAgent.makeURI(`sip:${config.username}@${config.domain}`);
      if (!uri) throw new Error('Invalid SIP URI');

      console.log('[SIP] Creating UserAgent for', uri.toString());

      const ua = new UserAgent({
        uri,
        transportConstructor: Transport,
        transportOptions: { server: config.server },
        authorizationPassword: config.password,
        authorizationUsername: config.username,
        displayName: config.displayName,
        contactParams: { transport: 'wss' },
        logLevel: 'warn',
        preloadedRouteSet: config.outboundProxy
          ? [`sip:${config.outboundProxy};transport=wss;lr`]
          : undefined,
        sessionDescriptionHandlerFactoryOptions: sdhOptions,
        delegate: {
          onInvite: (invitation: Invitation) => {
            const caller =
              invitation.remoteIdentity?.displayName ||
              invitation.remoteIdentity?.uri?.toString() ||
              'Unknown';
            const callerNumber = invitation.remoteIdentity?.uri?.user || 'Unknown';
            const callId = nextCallId();
            console.log('[SIP] Incoming call from', caller, 'id:', callId);

            trackSession(invitation, callId, 'inbound', caller, callerNumber);
            invitation.progress().catch(() => {});

            setQueuedCalls((prev) => [
              ...prev,
              { id: callId, session: invitation, caller, callerNumber, startedAt: new Date().toISOString() },
            ]);
          },
        },
      });

      uaRef.current = ua;
      await ua.start();
      console.log('[SIP] UserAgent started');

      const registerer = new Registerer(ua, { expires: 600 });
      registererRef.current = registerer;

      registerer.stateChange.addListener((state: RegistererState) => {
        console.log('[SIP] Registerer state:', state);
        if (state === RegistererState.Registered) {
          setRegistrationState('registered');
          setCallState('registered');
        } else if (state === RegistererState.Unregistered) {
          setRegistrationState('unregistered');
        }
      });

      await registerer.register();
      console.log('[SIP] REGISTER sent');
    } catch (err) {
      setCallState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed');
      console.error('[SIP] Registration failed:', err);
    }
  }, [trackSession]);

  // Make outbound call
  const makeCall = useCallback(async (destination: string) => {
    if (!uaRef.current) return;
    try {
      const domain = import.meta.env.VITE_SIP_DOMAIN;
      const targetUri = UserAgent.makeURI(
        destination.includes('@') ? destination : `sip:${destination}@${domain}`,
      );
      if (!targetUri) throw new Error('Invalid target URI');

      const callId = nextCallId();
      const inviter = new Inviter(uaRef.current, targetUri, {
        sessionDescriptionHandlerOptions: sdhOptions,
      });

      console.log('[SIP] Calling', targetUri.toString(), 'id:', callId);
      trackSession(inviter, callId, 'outbound', destination, destination);

      setCallState('calling');
      setActiveCall({ id: callId, session: inviter, caller: destination, callerNumber: destination, direction: 'outbound' });

      await inviter.invite();
    } catch (err) {
      setCallState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Call failed');
    }
  }, [trackSession]);

  // Use refs to avoid stale closures in answerCall
  const queuedCallsRef = useRef<QueuedCall[]>([]);
  queuedCallsRef.current = queuedCalls;
  const activeCallRef = useRef<ActiveCall | null>(null);
  activeCallRef.current = activeCall;

  // Answer a queued call — uses refs to always have latest state
  const answerCall = useCallback(async (callId: string) => {
    const queued = queuedCallsRef.current.find((c) => c.id === callId);
    if (!queued) {
      console.warn('[SIP] answerCall: no queued call found for', callId);
      return;
    }

    try {
      // Hold active call if there is one
      const current = activeCallRef.current;
      if (current?.session) {
        const sdh = current.session.sessionDescriptionHandler as { peerConnection?: RTCPeerConnection } | undefined;
        const pc = sdh?.peerConnection;
        if (pc) {
          pc.getSenders().forEach((s) => {
            if (s.track) s.track.enabled = false;
          });
        }
      }

      console.log('[SIP] Answering queued call', callId);
      await queued.session.accept({
        sessionDescriptionHandlerOptions: sdhOptions,
      });
    } catch (err) {
      console.error('[SIP] Error answering call:', err);
      setErrorMessage(err instanceof Error ? err.message : 'Answer failed');
    }
  }, []);

  // Reject a queued call
  const rejectCall = useCallback(async (callId: string) => {
    const queued = queuedCalls.find((c) => c.id === callId);
    if (!queued) return;
    try {
      console.log('[SIP] Rejecting call', callId);
      await queued.session.reject();
      setQueuedCalls((prev) => prev.filter((c) => c.id !== callId));
      persistCallEnd(callId, 'rejected');
    } catch (err) {
      console.error('[SIP] Error rejecting call:', err);
    }
  }, [queuedCalls]);

  // Hangup active call
  const hangupCall = useCallback(async () => {
    if (!activeCall) return;
    try {
      const session = activeCall.session;
      if (session.state === SessionState.Initial || session.state === SessionState.Establishing) {
        if (session instanceof Inviter) {
          await session.cancel();
        } else {
          await (session as unknown as Invitation).reject();
        }
      } else if (session.state === SessionState.Established) {
        await session.bye();
      }
    } catch (err) {
      console.error('[SIP] Hangup error:', err);
    }
    const callId = activeCall.id;
    setActiveCall(null);
    setCallState('registered');
    setIsMuted(false);
    setIsHeld(false);
    persistCallEnd(callId, 'answered');
  }, [activeCall]);

  // Toggle Mute
  const toggleMute = useCallback(() => {
    if (!activeCall?.session?.sessionDescriptionHandler) return;
    const sdh = activeCall.session.sessionDescriptionHandler as { peerConnection?: RTCPeerConnection };
    const pc = sdh.peerConnection;
    if (!pc) return;
    const newMuted = !isMuted;
    pc.getSenders().forEach((s) => {
      if (s.track?.kind === 'audio') s.track.enabled = !newMuted;
    });
    setIsMuted(newMuted);
  }, [activeCall, isMuted]);

  // Toggle Hold
  const toggleHold = useCallback(() => {
    if (!activeCall?.session) return;
    const sdh = activeCall.session.sessionDescriptionHandler as { peerConnection?: RTCPeerConnection } | undefined;
    const pc = sdh?.peerConnection;
    if (!pc) return;
    const newHeld = !isHeld;
    pc.getSenders().forEach((s) => {
      if (s.track?.kind === 'audio') s.track.enabled = !newHeld;
    });
    setIsHeld(newHeld);
    setCallState(newHeld ? 'on-hold' : 'connected');
  }, [activeCall, isHeld]);

  // Send DTMF
  const sendDtmf = useCallback((tone: string) => {
    if (!activeCall?.session) return;
    activeCall.session.info({
      requestOptions: {
        body: {
          contentDisposition: 'render',
          contentType: 'application/dtmf-relay',
          content: `Signal=${tone}\r\nDuration=100`,
        },
      },
    }).catch((err: unknown) => console.error('[SIP] DTMF error:', err));
  }, [activeCall]);

  // Auto-register on mount.
  // Do NOT tear down UA on cleanup — StrictMode's double-mount would
  // kill the WebSocket mid-handshake. The UA is cleaned up on page unload.
  const registeredRef = useRef(false);
  useEffect(() => {
    if (!registeredRef.current) {
      registeredRef.current = true;
      register();
    }
  }, [register]);

  return {
    registrationState,
    callState,
    errorMessage,
    isMuted,
    isHeld,
    activeCall,
    queuedCalls,
    transcripts,
    register,
    makeCall,
    answerCall,
    rejectCall,
    hangupCall,
    toggleMute,
    toggleHold,
    sendDtmf,
  };
}

// --- Call history persistence ---

function persistCallStart(
  callId: string,
  callerNumber: string,
  callerName: string,
  direction: CallDirection,
): void {
  fetch('/api/calls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      callId,
      callerNumber,
      callerName,
      receiverNumber: direction === 'outbound' ? callerNumber : import.meta.env.VITE_SIP_USERNAME,
      direction,
    }),
  }).catch((err) => console.error('[SIP] Failed to persist call start:', err));
}

function persistCallEnd(callId: string, status: 'answered' | 'missed' | 'rejected'): void {
  fetch(`/api/calls/${callId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status,
      endTime: new Date().toISOString(),
    }),
  }).catch((err) => console.error('[SIP] Failed to persist call end:', err));
}
