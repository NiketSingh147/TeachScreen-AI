"use client";

import { useCallback, useEffect, useRef } from "react";
import { PitchDetector } from "pitchy";
import type { AudioTurnFeatures } from "@/lib/types";

type UseAudioFeaturesReturn = {
  resetTurn: () => void;
  finalizeTurn: () => AudioTurnFeatures;
};

const DEFAULT_FEATURES: AudioTurnFeatures = {
  avg_volume_rms: 0,
  volume_variance: 0,
  voiced_ratio: 0,
  pause_count: 0,
  long_pause_count: 0,
  speaking_duration_ms: 0,
  feature_confidence: "low",
  device_warnings: [],
};

const mean = (values: number[]): number => {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const variance = (values: number[]): number => {
  if (values.length < 2) return 0;
  const m = mean(values);
  return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / values.length;
};

const deriveConfidence = (params: {
  voicedRatio: number;
  clarityMean: number;
  frameCount: number;
  warnings: string[];
}): AudioTurnFeatures["feature_confidence"] => {
  const { voicedRatio, clarityMean, frameCount, warnings } = params;
  if (warnings.length > 0) return "low";
  if (frameCount < 20) return "low";
  if (voicedRatio >= 0.35 && clarityMean >= 0.72) return "high";
  if (voicedRatio >= 0.18 && clarityMean >= 0.58) return "medium";
  return "low";
};

export function useAudioFeatures(audioStream: MediaStream | null, isRecording: boolean): UseAudioFeaturesReturn {
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const rmsValuesRef = useRef<number[]>([]);
  const pitchValuesRef = useRef<number[]>([]);
  const clarityValuesRef = useRef<number[]>([]);
  const voicedFramesRef = useRef(0);
  const totalFramesRef = useRef(0);
  const pauseCountRef = useRef(0);
  const longPauseCountRef = useRef(0);
  const speakingDurationRef = useRef(0);
  const isInPauseRef = useRef(false);
  const pauseStartRef = useRef<number | null>(null);
  const lastPauseEndRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const warningsRef = useRef<string[]>([]);

  const resetTurn = useCallback(() => {
    rmsValuesRef.current = [];
    pitchValuesRef.current = [];
    clarityValuesRef.current = [];
    voicedFramesRef.current = 0;
    totalFramesRef.current = 0;
    pauseCountRef.current = 0;
    longPauseCountRef.current = 0;
    speakingDurationRef.current = 0;
    isInPauseRef.current = false;
    pauseStartRef.current = null;
    lastPauseEndRef.current = null;
    lastFrameTimeRef.current = null;
    warningsRef.current = [];
  }, []);

  const cleanupNodes = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    if (analyserRef.current) {
      analyserRef.current.disconnect();
      analyserRef.current = null;
    }

    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!audioStream || !isRecording) {
      cleanupNodes();
      return;
    }

    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;

    const source = audioContext.createMediaStreamSource(audioStream);
    source.connect(analyser);

    audioContextRef.current = audioContext;
    analyserRef.current = analyser;
    sourceRef.current = source;

    const floatBuffer = new Float32Array(analyser.fftSize);
    const detector = PitchDetector.forFloat32Array(analyser.fftSize);

    const loop = () => {
      const currentAnalyser = analyserRef.current;
      const currentContext = audioContextRef.current;
      if (!currentAnalyser || !currentContext || !isRecording) return;

      currentAnalyser.getFloatTimeDomainData(floatBuffer);

      const now = performance.now();
      if (lastFrameTimeRef.current !== null) {
        speakingDurationRef.current += Math.max(0, now - lastFrameTimeRef.current);
      }
      lastFrameTimeRef.current = now;

      let sumSq = 0;
      for (let i = 0; i < floatBuffer.length; i += 1) {
        sumSq += floatBuffer[i] * floatBuffer[i];
      }
      const rms = Math.sqrt(sumSq / floatBuffer.length);
      rmsValuesRef.current.push(rms);
      totalFramesRef.current += 1;

      const silenceThreshold = 0.015;
      if (rms < silenceThreshold) {
        if (!isInPauseRef.current) {
          const minGapMs = 500;
          if (!lastPauseEndRef.current || now - lastPauseEndRef.current >= minGapMs) {
            isInPauseRef.current = true;
            pauseStartRef.current = now;
          }
        }
      } else if (isInPauseRef.current) {
        const pauseDuration = pauseStartRef.current ? now - pauseStartRef.current : 0;
        if (pauseDuration > 300) {
          pauseCountRef.current += 1;
          if (pauseDuration > 1500) {
            longPauseCountRef.current += 1;
          }
        }
        isInPauseRef.current = false;
        pauseStartRef.current = null;
        lastPauseEndRef.current = now;
      }

      try {
        const [pitch, clarity] = detector.findPitch(floatBuffer, currentContext.sampleRate);
        if (Number.isFinite(clarity) && clarity > 0) {
          clarityValuesRef.current.push(clarity);
        }
        if (Number.isFinite(pitch) && pitch > 60 && pitch < 450 && clarity >= 0.6) {
          pitchValuesRef.current.push(pitch);
          voicedFramesRef.current += 1;
        }
      } catch {
        if (!warningsRef.current.includes("pitch_detection_unavailable")) {
          warningsRef.current.push("pitch_detection_unavailable");
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cleanupNodes();
    };
  }, [audioStream, cleanupNodes, isRecording]);

  const finalizeTurn = useCallback((): AudioTurnFeatures => {
    const frameCount = totalFramesRef.current;
    if (frameCount === 0) {
      return { ...DEFAULT_FEATURES };
    }

    const avgVolume = mean(rmsValuesRef.current);
    const volumeVariance = variance(rmsValuesRef.current);
    const pitchMean = pitchValuesRef.current.length > 0 ? mean(pitchValuesRef.current) : undefined;
    const pitchVariance = pitchValuesRef.current.length > 1 ? variance(pitchValuesRef.current) : undefined;
    const pitchClarityMean = clarityValuesRef.current.length > 0 ? mean(clarityValuesRef.current) : undefined;
    const voicedRatio = voicedFramesRef.current / frameCount;

    const confidence = deriveConfidence({
      voicedRatio,
      clarityMean: pitchClarityMean ?? 0,
      frameCount,
      warnings: warningsRef.current,
    });
    const maxPauses = Math.max(0, Math.floor(speakingDurationRef.current / 500));
    const clampedPauseCount = Math.min(pauseCountRef.current, maxPauses);
    const clampedLongPauseCount = Math.min(longPauseCountRef.current, clampedPauseCount);

    return {
      avg_volume_rms: Number(avgVolume.toFixed(5)),
      volume_variance: Number(volumeVariance.toFixed(5)),
      pitch_mean_hz: pitchMean ? Number(pitchMean.toFixed(2)) : undefined,
      pitch_variance: pitchVariance ? Number(pitchVariance.toFixed(2)) : undefined,
      pitch_clarity_mean: pitchClarityMean ? Number(pitchClarityMean.toFixed(3)) : undefined,
      voiced_ratio: Number(voicedRatio.toFixed(3)),
      pause_count: clampedPauseCount,
      long_pause_count: clampedLongPauseCount,
      speaking_duration_ms: Math.round(speakingDurationRef.current),
      feature_confidence: confidence,
      device_warnings: warningsRef.current.length > 0 ? Array.from(new Set(warningsRef.current)) : undefined,
    };
  }, []);

  return {
    resetTurn,
    finalizeTurn,
  };
}
