"use client";

import { cn } from "@/lib/utils";

interface AIWaveformProps {
  isSpeaking: boolean;
  containerClassName?: string;
  barClassName?: string;
}

export function AIWaveform({ isSpeaking, containerClassName, barClassName }: AIWaveformProps) {
  return (
    <div className={cn("flex items-center justify-center gap-1 h-32 w-32 bg-primary-50 rounded-full", containerClassName)}>
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className={cn(
            "w-2 bg-primary rounded-full transition-all",
            barClassName,
            isSpeaking ? "waveform-bar" : "h-4"
          )}
          style={{
            animationDelay: `${i * 0.1}s`,
            height: isSpeaking ? undefined : "16px",
          }}
        />
      ))}
    </div>
  );
}
