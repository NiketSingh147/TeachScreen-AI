"use client";

import { useEffect, useRef, useCallback } from "react";

interface UseSilenceDetectionProps {
  audioStream: MediaStream | null;
  isRecording: boolean;
  silenceThreshold?: number;
  silenceDuration?: number;
  onSilenceDetected: () => void;
}

export function useSilenceDetection({
  audioStream,
  isRecording,
  silenceThreshold = 10,
  silenceDuration = 2500,
  onSilenceDetected,
}: UseSilenceDetectionProps) {
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number>();

  const checkSilence = useCallback(() => {
    if (!analyserRef.current || !isRecording) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);

    const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;

    if (average < silenceThreshold) {
      if (!silenceStartRef.current) {
        silenceStartRef.current = Date.now();
      } else if (Date.now() - silenceStartRef.current > silenceDuration) {
        onSilenceDetected();
        silenceStartRef.current = null;
        return;
      }
    } else {
      silenceStartRef.current = null;
    }

    animationFrameRef.current = requestAnimationFrame(checkSilence);
  }, [isRecording, silenceThreshold, silenceDuration, onSilenceDetected]);

  useEffect(() => {
    if (!audioStream || !isRecording) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      return;
    }

    audioContextRef.current = new AudioContext();
    analyserRef.current = audioContextRef.current.createAnalyser();
    const source = audioContextRef.current.createMediaStreamSource(audioStream);
    source.connect(analyserRef.current);
    analyserRef.current.fftSize = 256;

    silenceStartRef.current = null;
    checkSilence();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      audioContextRef.current?.close();
    };
  }, [audioStream, isRecording, checkSilence]);
}
