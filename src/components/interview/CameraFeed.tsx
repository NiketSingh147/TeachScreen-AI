"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CameraFeedProps {
  isActive: boolean;
  onStreamReady?: (stream: MediaStream) => void;
}

export function CameraFeed({ isActive, onStreamReady }: CameraFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (isActive) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => stopCamera();
  }, [isActive]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });
      streamRef.current = mediaStream;
      setStream(mediaStream);
      setHasPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      onStreamReady?.(mediaStream);
    } catch (err) {
      setHasPermission(false);
      console.error("Camera error:", err);
    }
  };

  const stopCamera = () => {
    const activeStream = streamRef.current || stream;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
    }
    streamRef.current = null;
    setStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  if (!isActive) return null;

  if (hasPermission === false) {
    return (
      <div className="relative w-full aspect-video bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl flex items-center justify-center">
        <div className="text-center text-white">
          <CameraOff className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p className="text-sm opacity-70">Camera access denied</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={startCamera}
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover mirror"
      />
      {/* Overlay gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
      {/* Recording indicator */}
      <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/50 px-3 py-1.5 rounded-full">
        <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
        <span className="text-white text-xs font-medium">LIVE</span>
      </div>
      {/* Camera icon */}
      <div className="absolute bottom-4 right-4">
        <Camera className="h-5 w-5 text-white/70" />
      </div>
    </div>
  );
}
