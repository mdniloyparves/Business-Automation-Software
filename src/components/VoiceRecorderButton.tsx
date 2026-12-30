import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square, X } from 'lucide-react';

interface VoiceRecorderButtonProps {
  onTranscript: (text: string) => void;
  onError?: (message: string | null) => void;
  contextHint?: string;
  disabled?: boolean;
  maxDurationSec?: number;
  variant?: 'compact' | 'inline';
  label?: string;
  title?: string;
}

type RecorderState = 'idle' | 'recording' | 'transcribing';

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

export const VoiceRecorderButton: React.FC<VoiceRecorderButtonProps> = ({
  onTranscript,
  onError,
  contextHint,
  disabled = false,
  maxDurationSec = 180,
  variant = 'inline',
  label = 'Voice Note',
  title = 'Record voice and transcribe with Gemini AI',
}) => {
  const [state, setState] = useState<RecorderState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRequestedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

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
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown errors
        }
      }
      cleanup();
    };
  }, [cleanup]);

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      // Visual meter is optional; keep recording functional if Web Audio fails.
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
        onErrorRef.current?.('No speech was detected in that recording. Please speak clearly and try again.');
        return;
      }

      if (isMountedRef.current) {
        onTranscriptRef.current(transcript);
      }
    } catch (err) {
      if (isMountedRef.current) {
        onErrorRef.current?.(err instanceof Error ? err.message : 'Unable to transcribe audio with Gemini AI.');
      }
    } finally {
      if (isMountedRef.current) {
        setState('idle');
        setElapsedSec(0);
      }
    }
  };

  const startRecording = async () => {
    if (disabled || state !== 'idle') return;
    onError?.(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      onError?.('Audio recording is not supported in this browser. Please use a modern version of Chrome, Edge, Firefox, or Safari.');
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
          onErrorRef.current?.('Recording was too short. Please speak for at least one second and try again.');
          setState('idle');
          setElapsedSec(0);
          return;
        }

        void transcribeBlob(blob, mimeType);
      };

      recorder.onerror = () => {
        cleanup();
        if (isMountedRef.current) {
          onErrorRef.current?.('A recording error occurred. Please check your microphone and try again.');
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
      onError?.(getFriendlyMicError(err));
      if (isMountedRef.current) {
        setState('idle');
        setElapsedSec(0);
      }
    }
  };

  const stopAndTranscribe = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      cancelRequestedRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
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
            const pct = Math.max(25, Math.min(100, Math.round((0.28 + audioLevel * mult * 0.95) * 100)));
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
          onClick={stopAndTranscribe}
          title="Stop recording and transcribe with Gemini AI"
          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <Square className="h-2.5 w-2.5 fill-current" />
          Stop
        </button>
        <button
          type="button"
          onClick={cancelRecording}
          title="Cancel recording"
          aria-label="Cancel recording"
          className="rounded p-0.5 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-900"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => void startRecording()}
        title={title}
        aria-label={title}
        className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
      >
        <Mic className="h-4 w-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => void startRecording()}
      title={title}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 whitespace-nowrap"
    >
      <Mic className="h-3 w-3 text-rose-500" />
      {label}
    </button>
  );
};
