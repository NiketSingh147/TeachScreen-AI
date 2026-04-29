"use client";

import { useState, useRef, useCallback } from "react";

interface UseAudioRecorderReturn {
  isRecording: boolean;
  audioStream: MediaStream | null;
  startRecording: () => Promise<boolean>;
  stopRecording: () => Promise<Blob | null>;
  error: string | null;
}

export function useAudioRecorder(): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const pickSupportedMimeType = () => {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
    ];
    return candidates.find((type) => MediaRecorder.isTypeSupported(type));
  };

  const startRecording = useCallback(async (): Promise<boolean> => {
    try {
      setError(null);
      chunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setAudioStream(stream);

      const mimeType = pickSupportedMimeType();
      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };
      mediaRecorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        setError("Microphone recording failed. Please retry.");
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(100);
      setIsRecording(true);
      return true;
    } catch (err) {
      setError("Microphone access denied. Please enable microphone permissions.");
      console.error("Recording error:", err);
      return false;
    }
  }, []);

  const stopRecording = useCallback(async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") {
        if (chunksRef.current.length > 0) {
          resolve(new Blob(chunksRef.current, { type: chunksRef.current[0].type || "audio/webm" }));
          return;
        }
        setError("No active recording found. Please speak again.");
        resolve(null);
        return;
      }

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mediaRecorderRef.current?.mimeType || "audio/webm",
        });
        const hasAudio = blob.size > 0;
        
        // Stop all tracks
        audioStream?.getTracks().forEach((track) => track.stop());
        setAudioStream(null);
        setIsRecording(false);

        if (!hasAudio) {
          setError("No audio captured. Please retry and speak a bit longer.");
          resolve(null);
          return;
        }

        resolve(blob);
      };

      mediaRecorderRef.current.requestData();
      mediaRecorderRef.current.stop();
    });
  }, [audioStream]);

  return {
    isRecording,
    audioStream,
    startRecording,
    stopRecording,
    error,
  };
}
