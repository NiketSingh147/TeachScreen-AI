export const CORE_QUESTIONS = [
  "Explain fractions to a 9-year-old who's confused.",
  "A student has been staring at a problem for 5 minutes and says they don't understand. Walk me through exactly what you'd do.",
  "How do you keep a distracted 8-year-old engaged during an online session?",
  "Tell me about a time you had to simplify a complex idea for someone. What was the idea and how did you break it down?",
  "A parent messages you saying their child isn't improving. How do you respond?",
  "What's the difference between a student who's struggling and a student who's given up? How do you handle each?",
  "If a student answers a question correctly but you can tell they just guessed, what do you do?",
];

export const ICEBREAKER = "Tell me a little about yourself and why you're interested in tutoring.";

export const WRAPUP_QUESTION = "Last question — what do you think makes a great math tutor for young kids?";

export function getRandomQuestions(count: number = 4): string[] {
  const safeCount = Math.max(1, Math.min(count, CORE_QUESTIONS.length));
  const shuffled = [...CORE_QUESTIONS];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, safeCount);
}
