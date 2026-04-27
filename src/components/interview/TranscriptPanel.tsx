"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { TranscriptEntry } from "@/lib/types";

interface TranscriptPanelProps {
  transcript: TranscriptEntry[];
}

export function TranscriptPanel({ transcript }: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript]);

  return (
    <div
      ref={scrollRef}
      className="h-48 overflow-y-auto bg-gray-50 rounded-lg p-4 space-y-3"
    >
      {transcript.length === 0 ? (
        <p className="text-gray-400 text-center text-sm">
          Conversation will appear here...
        </p>
      ) : (
        transcript.map((entry, i) => (
          <div
            key={i}
            className={cn(
              "flex",
              entry.role === "ai" ? "justify-start" : "justify-end"
            )}
          >
            <div
              className={cn(
                "max-w-[80%] rounded-lg px-4 py-2 text-sm",
                entry.role === "ai"
                  ? "bg-primary text-white"
                  : "bg-accent text-white"
              )}
            >
              <p className="text-xs opacity-70 mb-1">
                {entry.role === "ai" ? "Interviewer" : "You"}
              </p>
              {entry.content}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
