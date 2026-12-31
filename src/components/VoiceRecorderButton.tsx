import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Square, X } from 'lucide-react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface VoiceRecorderButtonProps {
  onTranscript: (text: string) => void;
  onInterimTranscript?: (text: string) => void;
  onError?: (message: string | null) => void;
  contextHint?: string;
  disabled?: boolean;
  maxDurationSec?: number;
  variant?: 'compact' | 'inline';
  mode?: 'auto' | 'speech' | 'gemini';
  lang?: string;
  label?: string;
  title?: string;
}

type RecorderState = 'idle' | 'listening' | 'recording' | 'transcribing';

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function selectSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  return PREFERRED_MIME_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode recorded audio.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Unable to read recorded audio data.'));
    reader.readAsDataURL(blob);
  });
}

function getFriendlyMicError(error: unknown): string {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: string }).name)
      : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone access was denied. Please allow microphone permissions in your browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device. Please connect a microphone and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is currently in use by another app or tab. Close it and try again.';
  }
  return error instanceof Error ? error.message : 'Unable to start audio recording.';
}

function getFriendlySpeechError(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'no-speech':
      return 'No speech detected. Speak clearly closer to your microphone and try again.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied for live voice dictation. Allow microphone access in your browser settings and try again.';
    case 'audio-capture':
      return 'No working microphone was found on this device.';
    case 'network':
      return 'Browser speech service is unavailable right now. Try switching to AI audio recording.';
    default:
      return `Voice dictation stopped unexpectedly (${code}). Please try again.`;
  }
}

export const VoiceRecorderButton: React.FC<VoiceRecorderButtonProps> = ({
  onTranscript,
  onInterimTranscript,
  onError,
  contextHint,
  disabled = false,
  maxDurationSec = 180,
  variant = 'inline',
  mode = 'auto',
  lang = 'en-US',
  label = 'Dictate',
  title = 'Start hands-free voice dictation',
}) => {
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const activeEngine: 'speech' | 'gemini' =
    mode === 'gemini' ? 'gemini' : mode === 'speech' ? 'speech' : speechSupported ? 'speech' : 'gemini';

  const [state, setState] = useState<RecorderState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const speechCancelRef = useRef(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRequestedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const onTranscriptRef = useRef(onTranscript);
  const onInterimRef = useRef(onInterimTranscript);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onInterimRef.current = onInterimTranscript;
  }, [onInterimTranscript]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    stopTimer();
    stopMeter();
    releaseStream();
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }, [stopTimer, stopMeter, releaseStream]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelRequestedRef.current = true;
      speechCancelRef.current = true;
      if (speechRef.current) {
        try {
          speechRef.current.abort();
        } catch {
          // Ignore teardown errors
        }
        speechRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown errors
        }
      }
      onInterimRef.current?.('');
      cleanup();
    };
  }, [cleanup]);

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!isMountedRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setAudioLevel(Math.min(1, avg / 90));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Visual meter is optional
    }
  };

  const startSpeechDictation = () => {
    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      // Automatic fallback to Gemini AI audio recording when SpeechRecognition isn't available.
      void startGeminiRecording();
      return;
    }

    onErrorRef.current?.(null);
    onInterimRef.current?.('');
    speechCancelRef.current = false;

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;
      recognition.maxAlternatives = 1;
      speechRef.current = recognition;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (speechCancelRef.current || !isMountedRef.current) return;
        let finalText = '';
        let interimText = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (result?.isFinal) {
            finalText += text;
          } else {
            interimText += text;
          }
        }

        const cleanFinal = finalText.trim();
        if (cleanFinal) {
          onTranscriptRef.current(cleanFinal);
        }
        onInterimRef.current?.(interimText.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (speechCancelRef.current || !isMountedRef.current) return;
        const msg = getFriendlySpeechError(event.error);
        if (msg) {
          onErrorRef.current?.(msg);
        }
      };

      recognition.onend = () => {
        stopTimer();
        speechRef.current = null;
        onInterimRef.current?.('');
        if (isMountedRef.current) {
          setState('idle');
          setElapsedSec(0);
        }
      };

      recognition.start();
      setState('listening');
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= maxDurationSec && speechRef.current) {
            try {
              speechRef.current.stop();
            } catch {
              // Ignore stop errors
            }
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopTimer();
      speechRef.current = null;
      onInterimRef.current?.('');
      onErrorRef.current?.(getFriendlyMicError(err));
      if (isMountedRef.current) {
        setState('idle');
        setElapsedSec(0);
      }
    }
  };

  const transcribeBlob = async (blob: Blob, mimeType: string) => {
    if (isMountedRef.current) {
      setState('transcribing');
    }
    onErrorRef.current?.(null);

    try {
      const audioBase64 = await blobToBase64(blob);
      const response = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          contextHint,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Transcription failed (${response.status}).`);
      }

      const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
      if (!transcript) {
        onErrorRef.current?.(
          'No speech was detected in that recording. Please speak clearly and try again.'
        );
        return;
      }

      if (isMountedRef.current) {
        onTranscriptRef.current(transcript);
      }
    } catch (err) {
      if (isMountedRef.current) {
        onErrorRef.current?.(
          err instanceof Error ? err.message : 'Unable to transcribe audio with Gemini AI.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setState('idle');
        setElapsedSec(0);
      }
    }
  };

  const startGeminiRecording = async () => {
    if (disabled || state !== 'idle') return;
    onErrorRef.current?.(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      onErrorRef.current?.(
        'Audio recording is not supported in this browser. Please use a modern version of Chrome, Edge, Firefox, or Safari.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      cancelRequestedRef.current = false;

      const selectedMime = selectSupportedMimeType();
      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const shouldCancel = cancelRequestedRef.current;
        const mimeType = recorder.mimeType || selectedMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        cleanup();

        if (shouldCancel || !isMountedRef.current) {
          if (isMountedRef.current) {
            setState('idle');
            setElapsedSec(0);
          }
          return;
        }

        if (blob.size < 256) {
          onErrorRef.current?.(
            'Recording was too short. Please speak for at least one second and try again.'
          );
          setState('idle');
          setElapsedSec(0);
          return;
        }

        void transcribeBlob(blob, mimeType);
      };

      recorder.onerror = () => {
        cleanup();
        if (isMountedRef.current) {
          onErrorRef.current?.(
            'A recording error occurred. Please check your microphone and try again.'
          );
          setState('idle');
          setElapsedSec(0);
        }
      };

      recorder.start(250);
      setState('recording');
      setElapsedSec(0);
      startLevelMeter(stream);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= maxDurationSec && mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanup();
      onErrorRef.current?.(getFriendlyMicError(err));
      if (isMountedRef.current) {
        setState('idle');
        setElapsedSec(0);
      }
    }
  };

  const handleStart = () => {
    if (disabled || state !== 'idle') return;
    if (activeEngine === 'speech') {
      startSpeechDictation();
    } else {
      void startGeminiRecording();
    }
  };

  const handleStop = () => {
    if (state === 'listening' && speechRef.current) {
      speechCancelRef.current = false;
      try {
        speechRef.current.stop();
      } catch {
        stopTimer();
        speechRef.current = null;
        onInterimRef.current?.('');
        setState('idle');
        setElapsedSec(0);
      }
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      cancelRequestedRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancel = () => {
    if (state === 'listening' && speechRef.current) {
      speechCancelRef.current = true;
      onInterimRef.current?.('');
      try {
        speechRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      speechRef.current = null;
      stopTimer();
      setState('idle');
      setElapsedSec(0);
      return;
    }

    cancelRequestedRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      cleanup();
      setState('idle');
      setElapsedSec(0);
    }
  };

  if (state === 'transcribing') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 whitespace-nowrap"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span>Transcribing...</span>
      </div>
    );
  }

  if (state === 'listening') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 whitespace-nowrap"
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-600" aria-hidden="true" />
        <span>Live</span>
        <span className="font-mono tabular-nums text-emerald-700">{formatDuration(elapsedSec)}</span>
        <button
          type="button"
          onClick={handleStop}
          title="Stop voice dictation"
          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <MicOff className="h-2.5 w-2.5" />
          Done
        </button>
        <button
          type="button"
          onClick={handleCancel}
          title="Cancel dictation"
          aria-label="Cancel dictation"
          className="rounded p-0.5 text-emerald-700 transition-colors hover:bg-emerald-100 hover:text-emerald-950"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (state === 'recording') {
    const barMultipliers = [0.45, 0.9, 1, 0.7, 0.5];
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 whitespace-nowrap"
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
        <span className="flex h-3.5 items-center gap-0.5" aria-hidden="true">
          {barMultipliers.map((mult, idx) => {
            const pct = Math.max(
              25,
              Math.min(100, Math.round((0.28 + audioLevel * mult * 0.95) * 100))
            );
            return (
              <span
                key={idx}
                className="w-0.5 rounded-full bg-rose-500 transition-[height] duration-75"
                style={{ height: `${pct}%` }}
              />
            );
          })}
        </span>
        <span className="font-mono tabular-nums text-rose-700">{formatDuration(elapsedSec)}</span>
        <button
          type="button"
          onClick={handleStop}
          title="Stop recording and transcribe with Gemini AI"
          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <Square className="h-2.5 w-2.5 fill-current" />
          Stop
        </button>
        <button
          type="button"
          onClick={handleCancel}
          title="Cancel recording"
          aria-label="Cancel recording"
          className="rounded p-0.5 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-900"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const effectiveTitle =
    activeEngine === 'speech'
      ? `${title} (Live Web Speech API dictation)`
      : `${title} (Gemini AI voice transcription)`;

  if (variant === 'compact') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={handleStart}
        title={effectiveTitle}
        aria-label={effectiveTitle}
        className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
      >
        <Mic className="h-4 w-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleStart}
      title={effectiveTitle}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 whitespace-nowrap"
    >
      <Mic className={`h-3 w-3 ${activeEngine === 'speech' ? 'text-emerald-600' : 'text-rose-500'}`} />
      {label}
    </button>
  );
};
