"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { TranscriptEntry } from "@/lib/types";
import { Bot, User } from "lucide-react";

interface TranscriptPanelProps {
  transcript: TranscriptEntry[];
  className?: string;
}

export function TranscriptPanel({ transcript, className }: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript]);

  return (
    <div
      ref={scrollRef}
      className={cn(
        "h-72 overflow-y-auto rounded-2xl border border-border bg-card/90 p-4 shadow-sm space-y-4",
        className
      )}
    >
      {transcript.length === 0 ? (
        <p className="text-muted-foreground text-center text-sm">
          Conversation will appear here...
        </p>
      ) : (
        transcript.map((entry, i) => (
          <div
            key={i}
            className={cn(
              "flex items-end gap-3",
              entry.role === "ai" ? "justify-start" : "justify-end"
            )}
          >
            {entry.role === "ai" && (
              <div className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={cn(
                "max-w-[75%] rounded-2xl px-4 py-2 break-words overflow-hidden text-sm shadow-sm",
                entry.role === "ai"
                  ? "mr-auto bg-slate-800 text-white rounded-bl-md"
                  : "ml-auto bg-purple-600 text-white rounded-br-md [&_*]:text-white"
              )}
            >
              <p className={cn("mb-1 text-xs", entry.role === "ai" ? "text-white/70" : "text-white/70")}>
                {entry.role === "ai" ? "Interviewer" : "You"}
              </p>
              <p className={cn("leading-relaxed", entry.role === "ai" ? "text-white" : "text-white")}>{entry.content}</p>
            </div>
            {entry.role === "candidate" && (
              <div className="h-10 w-10 shrink-0 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
