import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function getScoreBand(score: number): string {
  if (score >= 8) return "Excellent";
  if (score >= 6) return "Good";
  return "Needs Improvement";
}

export function getRecommendationColor(rec: string): string {
  switch (rec) {
    case "ADVANCE":
      return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
    case "HOLD":
      return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
    case "REJECT":
      return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
    default:
      return "bg-gray-100 text-gray-800";
  }
}
