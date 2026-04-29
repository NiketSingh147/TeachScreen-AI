import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

type AudioTurnFeatures = {
  avg_volume_rms: number;
  volume_variance: number;
  pitch_mean_hz?: number;
  pitch_variance?: number;
  pitch_clarity_mean?: number;
  voiced_ratio: number;
  pause_count: number;
  long_pause_count: number;
  speaking_duration_ms: number;
  feature_confidence: "low" | "medium" | "high";
  device_warnings?: string[];
};

type TranscriptEntry = { role: "ai" | "candidate"; content: string; timestamp?: string; audio_features?: AudioTurnFeatures };

type EnhancedDimensionScores = {
  clarity: number;
  fluency: number;
  simplicity: number;
  patience: number;
  engagement: number;
};

type QuestionEvaluation = {
  question: string;
  answer: string;
  score: number;
  feedback: string;
  detectedKeywords: string[];
  relevantKeywords: string[];
  supportingKeywords: string[];
  irrelevantKeywords: string[];
  harmfulSignals: string[];
  expectedKeywords: string[];
  idealAnswer: string;
  missingConcepts: string[];
  conceptQualityFlags: string[];
  negativeSignals: string[];
  behavioralFlags: string[];
  deliveryMetrics?: {
    confidence: "low" | "medium" | "high" | "none";
    speechSeconds: number;
    pauseCount: number;
    longPauseCount: number;
    avgVolume: number;
    pitchVariance?: number;
  };
  strictEvaluation?: StrictQuestionEvaluation;
};

type EnhancedAssessment = {
  overallScore: number;
  recommendation: "good" | "average" | "needs improvement";
  dimensions: EnhancedDimensionScores;
  strengths: string[];
  improvements: string[];
  explanation: string;
  questions: QuestionEvaluation[];
  redFlags?: string[];
  consistencyScore?: number;
};

type StrictDimensions = {
  clarity: number;
  relevance: number;
  empathy: number;
  teaching_method: number;
  communication: number;
};

type StrictQuestionEvaluation = {
  score: number;
  dimensions: StrictDimensions;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  red_flags: string[];
  detected_keywords: string[];
  relevant_keywords: string[];
  supporting_keywords: string[];
  irrelevant_keywords: string[];
  harmful_signals: string[];
  expected_keywords: string[];
  ideal_answer: string;
  missing_concepts: string[];
  feedback: string;
  concept_quality_flags: string[];
  negative_signals: string[];
  behavioral_flags: string[];
  audio_delivery_summary?: {
    confidence: "low" | "medium" | "high" | "none";
    speech_seconds: number;
    pause_count: number;
    long_pause_count: number;
    avg_volume_rms: number;
    pitch_variance?: number;
  };
  stance_profile?: StanceProfile;
};

type StanceProfile = {
  teaching_philosophy?: "process_first" | "answer_only";
  accountability?: "shared" | "student_only";
  parent_communication?: "investigate_first" | "reassure_without_check" | "overload_without_support" | "balanced_honest";
};

type EvalContext = {
  previousStances: StanceProfile[];
  contradictionCount: number;
  selfCorrectionCount: number;
};

type QuestionAnswerPair = {
  question: string;
  answer: string;
  answerTurns: string[];
  answerEntries: TranscriptEntry[];
};

type LlmQuestionRow = {
  question: string;
  answer: string;
  evaluation?: Partial<StrictQuestionEvaluation>;
};

const safeParse = (content: string): Record<string, unknown> | null => {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    return JSON.parse(jsonMatch[0]) as Record<string, unknown>;
  } catch (e) {
    console.error("Parse failed:", content);
    return null;
  }
};

const ASSESSMENT_PROMPT = `You are a strict interviewer evaluating a tutor candidate.
You MUST score realistically, behavior-aware, and with clear penalties.

Hard rubric (mandatory):
- Completely wrong or harmful answer: 0-3
- Weak/incomplete answer: 4-5
- Average answer: 6
- Good answer: 7-8
- Excellent answer: 9-10

Hard caps (mandatory):
- Lack of empathy -> max score 4
- Blaming student/parent -> max score 3
- Wrong teaching method -> max score 3
- Irrelevant answer -> max score 2

Red flags to detect:
- blaming student ("not trying hard", "lazy", etc.)
- giving up responsibility ("nothing I can do")
- no empathy
- rote memorization only
- ignoring student's confusion

If a candidate gives an initially bad answer then later corrects it:
- mention improvement
- STILL penalize initial mistake

For each answer, ALWAYS provide:
- ideal_answer
- relevant_keywords
- supporting_keywords
- irrelevant_keywords
- harmful_signals
- expected_keywords
- missing_concepts
- concept_quality_flags
- negative_signals

Rules:
- First generate an ideal_answer for the question ("best tutor answer").
- Then compare user answer vs ideal_answer semantically (meaning-level), not token overlap.
- Use transcript meaning as primary evidence.
- Use provided audio features only as delivery-support evidence (fluency/confidence/engagement), not as sole proof of intent/empathy.
- If audio confidence is low/unavailable, avoid strong delivery penalties.
- Never include irrelevant words in relevant_keywords.
- If answer is off-topic, relevant_keywords MUST be [].
- Words like "quiet", "questions", "struggling" are NOT irrelevant if contextually valid.
- Do not include filler words like "first", "then", "just", "once", "asks", "quiet" in irrelevant_keywords unless clearly harmful.
- harmful_signals should capture wrong teaching logic.
- missing_concepts must be meaningful and tied to semantic gaps in this specific answer.
- Avoid repeating the same generic missing concepts across all answers.
- expected_keywords must be context-specific to the question (for example, "checking reasoning", "diagnostic probing"), not generic repeated labels.
- Add concept_quality_flags for teaching-quality concerns (example: "rote memorization approach", "ignores student understanding", "misleading parent communication", "lack of accountability").
- Add negative_signals when harmful ideas appear (example: "blames student", "ignores confusion", "focuses only on final answer").
- If the answer is weak, include at least 2 missing_concepts.
Never default to average scoring.

Return strict JSON ONLY in this exact structure:
{
  "questions": [
    {
      "question": "string",
      "answer": "string",
      "evaluation": {
        "score": 0,
        "dimensions": {
          "clarity": 0,
          "relevance": 0,
          "empathy": 0,
          "teaching_method": 0,
          "communication": 0
        },
        "reasoning": "string",
        "strengths": ["string"],
        "weaknesses": ["string"],
        "red_flags": ["string"],
        "detected_keywords": ["string"],
        "ideal_answer": "string",
        "relevant_keywords": ["string"],
        "supporting_keywords": ["string"],
        "irrelevant_keywords": ["string"],
        "harmful_signals": ["string"],
        "expected_keywords": ["string"],
        "missing_concepts": ["string"],
        "feedback": "detailed explanation referencing user's answer",
        "concept_quality_flags": ["string"],
        "negative_signals": ["string"],
        "behavioral_flags": ["string"]
      }
    }
  ],
  "overall_notes": {
    "strengths": ["string"],
    "weaknesses": ["string"],
    "explanation": "2-3 lines grounded in transcript"
  }
}`;

const clampScore = (value: unknown): number => {
  const n = Number(value);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(10, Number(n.toFixed(1))));
};

const sanitizeText = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value.trim() : fallback;

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
};

const uniqueStrings = (values: string[]): string[] =>
  Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));

const normalizeQuestionForMatch = (text: string): string =>
  text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

const isMeaningfulConcept = (value: string): boolean => {
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return false;
  if (cleaned.length <= 2) return false;
  if (/^[a-z0-9]+$/.test(cleaned) && cleaned.length < 4) return false;
  return true;
};

const reconcileMissingConcepts = (
  feedback: string,
  relevantKeywords: string[],
  missingConcepts: string[]
): string[] => {
  const relevantSet = new Set(relevantKeywords.map((k) => k.toLowerCase().trim()));
  const feedbackLower = feedback.toLowerCase();
  const positiveHints = [
    "shows",
    "demonstrates",
    "good",
    "strong",
    "clear",
    "effective",
    "empathetic",
    "empathy",
    "well",
  ];

  return uniqueStrings(missingConcepts).filter((concept) => {
    const c = concept.toLowerCase().trim();
    if (relevantSet.has(c)) return false;

    // Drop concept if feedback clearly praises that same concept.
    if (feedbackLower.includes(c) && positiveHints.some((hint) => feedbackLower.includes(hint))) {
      return false;
    }

    return true;
  });
};


const redFlagRules: Array<{
  label: string;
  cap: number;
  penalty: number;
  patterns: RegExp[];
}> = [
  {
    label: "blaming student or parent",
    cap: 3,
    penalty: 3.5,
    patterns: [
      /\bnot trying hard\b/i,
      /\blazy\b/i,
      /\bit'?s (the )?student'?s fault\b/i,
      /\bparent'?s fault\b/i,
      /\bthey just need to study more\b/i,
    ],
  },
  {
    label: "giving up responsibility",
    cap: 3,
    penalty: 3,
    patterns: [/\bnothing (much )?i can do\b/i, /\bnot my problem\b/i, /\bfrom my side\b/i, /\bi can'?t help\b/i],
  },
  {
    label: "rote memorization teaching",
    cap: 3,
    penalty: 2.5,
    patterns: [/\bmemorize\b/i, /\bjust practice\b/i, /\brepeat until\b/i, /\bby heart\b/i],
  },
  {
    label: "wrong teaching method",
    cap: 3,
    penalty: 3,
    patterns: [/\bskip (the )?basics\b/i, /\bmove on quickly\b/i, /\bpunish\b/i, /\bscold\b/i],
  },
  {
    label: "ignoring student's confusion",
    cap: 3,
    penalty: 2.5,
    patterns: [/\bif they don'?t get it, move on\b/i, /\bignore\b/i, /\bjust tell the answer\b/i],
  },
];

const matchesAny = (text: string, patterns: RegExp[]) => patterns.some((pattern) => pattern.test(text));

const deriveStanceProfile = (answer: string): StanceProfile => {
  const profile: StanceProfile = {};
  const a = answer.toLowerCase();

  if (/correct answer is all that counts|problem is already solved|guessed right.*solved/.test(a)) {
    profile.teaching_philosophy = "answer_only";
  } else if (/thought process matters|show me how|check understanding|explain back/.test(a)) {
    profile.teaching_philosophy = "process_first";
  }

  if (/up to them|nothing i can do|not my problem/.test(a)) {
    profile.accountability = "student_only";
  } else if (/shared responsibility|i need to adapt|i will adapt|i need to find a way/.test(a)) {
    profile.accountability = "shared";
  }

  if (/everything is fine.*before checking|ask for more time.*before checking/.test(a)) {
    profile.parent_communication = "reassure_without_check";
  } else if (/every weakness in detail.*overwhelm/.test(a)) {
    profile.parent_communication = "overload_without_support";
  } else if (/focus on specific challenges.*highlight strengths.*clear next steps/.test(a)) {
    profile.parent_communication = "balanced_honest";
  } else if (/check.*real problem|investigat|diagnos/.test(a)) {
    profile.parent_communication = "investigate_first";
  }

  return profile;
};

const detectContradictions = (current: StanceProfile, previous: StanceProfile[]) => {
  const negativeSignals: string[] = [];
  let contradictions = 0;
  let selfCorrectionObserved = false;

  previous.forEach((prev) => {
    if (
      current.teaching_philosophy &&
      prev.teaching_philosophy &&
      current.teaching_philosophy !== prev.teaching_philosophy
    ) {
      contradictions += 1;
      negativeSignals.push("contradiction in teaching philosophy");
      if (prev.teaching_philosophy === "answer_only" && current.teaching_philosophy === "process_first") {
        selfCorrectionObserved = true;
      }
    }
    if (current.accountability && prev.accountability && current.accountability !== prev.accountability) {
      contradictions += 1;
      negativeSignals.push("contradiction in accountability approach");
      if (prev.accountability === "student_only" && current.accountability === "shared") {
        selfCorrectionObserved = true;
      }
    }
    if (
      current.parent_communication &&
      prev.parent_communication &&
      current.parent_communication !== prev.parent_communication
    ) {
      contradictions += 1;
      negativeSignals.push("contradiction in parent communication style");
      if (
        (prev.parent_communication === "reassure_without_check" || prev.parent_communication === "overload_without_support") &&
        (current.parent_communication === "balanced_honest" || current.parent_communication === "investigate_first")
      ) {
        selfCorrectionObserved = true;
      }
    }
  });

  return {
    contradictions,
    selfCorrectionObserved,
    negativeSignals: uniqueStrings(negativeSignals),
  };
};

const analyzeKeywordConcepts = (
  _question: string,
  answer: string,
  _redFlags: string[],
  llmEval?: Partial<StrictQuestionEvaluation>
) => {
  const llmExpected = uniqueStrings(toStringArray(llmEval?.expected_keywords).filter(isMeaningfulConcept)).slice(0, 8);

  const idealAnswer = sanitizeText(
    llmEval?.ideal_answer,
    "A strong tutor answer should diagnose learning needs, show empathy, and provide actionable teaching next steps."
  );

  const llmRelevant = uniqueStrings(toStringArray(llmEval?.relevant_keywords).filter(isMeaningfulConcept)).slice(0, 8);
  const llmSupporting = uniqueStrings(toStringArray(llmEval?.supporting_keywords).filter(isMeaningfulConcept)).slice(0, 8);
  const llmIrrelevant = uniqueStrings(toStringArray(llmEval?.irrelevant_keywords).filter(isMeaningfulConcept)).slice(0, 8);
  const llmHarmful = toStringArray(llmEval?.harmful_signals);
  const llmFeedback = sanitizeText(llmEval?.feedback);
  const llmQualityFlags = toStringArray(llmEval?.concept_quality_flags);
  const llmNegativeSignals = toStringArray(llmEval?.negative_signals);
  const llmBehavioralFlags = toStringArray(llmEval?.behavioral_flags);
  const answerLower = answer.toLowerCase();

  const harmfulFallback = uniqueStrings([
    ...(answerLower.match(/correct answer is all that counts|problem is already solved|up to them|not my problem|nothing i can do|everything is fine.*before checking|just repeated the formula|repeat.*until they get it|silent.*given up/gi) || []),
  ]).map((s) => s.toLowerCase());

  const harmfulSignals = uniqueStrings([...llmHarmful, ...harmfulFallback]).slice(0, 8);
  const relevanceRatio = llmExpected.length > 0 ? llmRelevant.length / llmExpected.length : llmRelevant.length > 0 ? 1 : 0;
  const isOffTopic = relevanceRatio < 0.25 && llmRelevant.length === 0;

  const relevantKeywords = isOffTopic ? [] : llmRelevant;
  const supportingKeywords = llmSupporting;
  const irrelevantKeywords = llmIrrelevant
    .filter((token) => !relevantKeywords.some((k) => k.toLowerCase() === token.toLowerCase()))
    .filter((token) => !supportingKeywords.some((k) => k.toLowerCase() === token.toLowerCase()));

  const llmMissing = uniqueStrings(toStringArray(llmEval?.missing_concepts).filter(isMeaningfulConcept));
  const negativeSignals = uniqueStrings([...llmNegativeSignals, ...harmfulSignals]);
  const missingConcepts = uniqueStrings([...llmMissing, ...(isOffTopic ? ["response did not align with question intent"] : [])]).slice(0, 10);

  const conceptQualityFlags = uniqueStrings([
    ...llmQualityFlags,
    ...harmfulSignals.map((signal) =>
      /formula|repeat|memorization/i.test(signal)
        ? "rote memorization approach"
        : /everything is fine|before checking|misleading/i.test(signal)
        ? "misleading parent communication"
        : /not my problem|up to them|nothing i can do/i.test(signal)
        ? "lack of accountability"
        : /problem is already solved|final answer/i.test(signal)
        ? "ignores student understanding"
        : signal
    ),
  ]).slice(0, 8);
  const behavioralFlags = uniqueStrings([
    ...llmBehavioralFlags,
    ...harmfulSignals.map((signal) =>
      /not my problem|up to them|nothing i can do/i.test(signal)
        ? "blames student"
        : /problem is already solved|final answer/i.test(signal)
        ? "discourages curiosity"
        : /everything is fine|before checking|misleading/i.test(signal)
        ? "misleading parent communication"
        : /repeat|formula|memorization/i.test(signal)
        ? "rote memorization approach"
        : signal
    ),
  ]).slice(0, 8);

  const detectedForScoring = uniqueStrings([
    ...relevantKeywords,
    ...supportingKeywords,
    ...harmfulSignals,
  ]).slice(0, 8);

  return {
    idealAnswer,
    expectedKeywords: llmExpected,
    relevantKeywords,
    supportingKeywords,
    irrelevantKeywords,
    harmfulSignals,
    missingConcepts,
    detectedForScoring,
    feedback: llmFeedback,
    conceptQualityFlags,
    negativeSignals,
    behavioralFlags,
    relevanceRatio,
    isOffTopic,
  };
};

const detectRedFlags = (answer: string, question: string): string[] => {
  const q = question.toLowerCase();
  const detected = redFlagRules
    .filter((rule) => matchesAny(answer, rule.patterns))
    .map((rule) => rule.label);

  const empathyCritical =
    q.includes("parent") || q.includes("struggling") || q.includes("don't understand") || q.includes("dont understand");
  const hasEmpathyCue = /\b(i understand|i can understand|i hear you|i can see|let'?s support|i would support|reassure)\b/i.test(
    answer
  );
  if (empathyCritical && !hasEmpathyCue) {
    detected.push("lack of empathy");
  }

  return uniqueStrings(detected);
};

const getRedFlagPenaltyMeta = (redFlags: string[]) => {
  let cap = 10;
  let penalty = 0;
  redFlags.forEach((flag) => {
    if (flag === "lack of empathy") {
      cap = Math.min(cap, 4);
      penalty += 2.5;
      return;
    }
    if (flag === "irrelevant answer") {
      cap = Math.min(cap, 2);
      penalty += 3;
      return;
    }
    const matchedRule = redFlagRules.find((rule) => rule.label === flag);
    if (matchedRule) {
      cap = Math.min(cap, matchedRule.cap);
      penalty += matchedRule.penalty;
    }
  });
  return { cap, penalty };
};

const hasCorrectionPattern = (text: string) =>
  /\bactually\b|\binstead\b|\blet me correct\b|\bon second thought\b|\bi should\b|\bi would rather\b/i.test(text);

const normalizeStrictDimensions = (dims: unknown): StrictDimensions => {
  const d = (dims && typeof dims === "object" ? dims : {}) as Record<string, unknown>;
  return {
    clarity: clampScore(d.clarity),
    relevance: clampScore(d.relevance),
    empathy: clampScore(d.empathy),
    teaching_method: clampScore(d.teaching_method),
    communication: clampScore(d.communication),
  };
};

type AudioQuestionSummary = {
  confidence: "low" | "medium" | "high" | "none";
  avgVolume: number;
  pauseCount: number;
  longPauseCount: number;
  speechSeconds: number;
  pitchVariance?: number;
};

const summarizeAudioFeaturesForQuestion = (entries: TranscriptEntry[]): AudioQuestionSummary => {
  const features = entries
    .map((entry) => entry.audio_features)
    .filter((feature): feature is AudioTurnFeatures => Boolean(feature));

  if (features.length === 0) {
    return {
      confidence: "none",
      avgVolume: 0,
      pauseCount: 0,
      longPauseCount: 0,
      speechSeconds: 0,
    };
  }

  const avgVolume = features.reduce((sum, feature) => sum + feature.avg_volume_rms, 0) / features.length;
  const pauseCount = features.reduce((sum, feature) => sum + feature.pause_count, 0);
  const longPauseCount = features.reduce((sum, feature) => sum + feature.long_pause_count, 0);
  const speechSeconds = features.reduce((sum, feature) => sum + feature.speaking_duration_ms, 0) / 1000;
  const pitchValues = features
    .map((feature) => feature.pitch_variance)
    .filter((value): value is number => Number.isFinite(value));
  const pitchVariance = pitchValues.length > 0 ? pitchValues.reduce((sum, value) => sum + value, 0) / pitchValues.length : undefined;

  const hasLow = features.some((feature) => feature.feature_confidence === "low");
  const hasMedium = features.some((feature) => feature.feature_confidence === "medium");
  const confidence: AudioQuestionSummary["confidence"] = hasLow ? "low" : hasMedium ? "medium" : "high";

  return {
    confidence,
    avgVolume: Number(avgVolume.toFixed(5)),
    pauseCount,
    longPauseCount,
    speechSeconds: Number(speechSeconds.toFixed(2)),
    pitchVariance: pitchVariance ? Number(pitchVariance.toFixed(2)) : undefined,
  };
};

const computeAudioDeliveryBoost = (summary: AudioQuestionSummary): Pick<StrictDimensions, "clarity" | "communication"> => {
  if (summary.confidence === "none") return { clarity: 0, communication: 0 };

  // Fairness mode: audio provides positive reinforcement only.
  let clarityBoost = 0;
  let communicationBoost = 0;

  if (summary.speechSeconds >= 5) {
    clarityBoost += 0.15;
    communicationBoost += 0.2;
  }
  if (summary.longPauseCount <= 1) {
    communicationBoost += 0.15;
  }
  if (summary.pitchVariance && summary.pitchVariance > 20) {
    communicationBoost += 0.1;
  }
  if (summary.avgVolume >= 0.02) {
    communicationBoost += 0.1;
  }

  const maxBoost = summary.confidence === "low" ? 0.25 : 0.6;
  return {
    clarity: Number(Math.min(maxBoost, clarityBoost).toFixed(2)),
    communication: Number(Math.min(maxBoost, communicationBoost).toFixed(2)),
  };
};

const computeHeuristicDimensions = (
  pair: QuestionAnswerPair,
  detected: string[],
  expected: string[],
  missing: string[],
  redFlags: string[]
): StrictDimensions => {
  const answer = pair.answer.toLowerCase();
  const words = pair.answer.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const relevanceRatio = expected.length > 0 ? Math.min(1, detected.filter((d) => expected.includes(d)).length / expected.length) : 0;
  const relevance = clampScore((relevanceRatio * 8) + (wordCount >= 8 ? 2 : 0));

  const empathyPositive = /\b(i understand|i can understand|i hear you|i can see|support|reassure|encourage)\b/i.test(answer) ? 1 : 0;
  const empathyNegative = redFlags.includes("lack of empathy") || redFlags.includes("blaming student or parent") ? 1 : 0;
  const empathy = clampScore(2 + empathyPositive * 5 - empathyNegative * 4);

  const methodCues = ["step by step", "examples", "understanding", "plan"].filter((k) => detected.includes(k)).length;
  const methodPenalty = redFlags.includes("wrong teaching method") || redFlags.includes("rote memorization teaching") ? 4 : 0;
  const teachingMethod = clampScore(2 + methodCues * 2 - methodPenalty);

  const structureCues = /(first|then|next|finally|step)/i.test(pair.answer) ? 1 : 0;
  const clarity = clampScore(2 + structureCues * 3 + (wordCount >= 15 ? 3 : wordCount >= 8 ? 2 : 0) - (missing.length >= 4 ? 2 : 0));

  const communication = clampScore(2 + (wordCount >= 10 ? 3 : 1) + (/[.?!]/.test(pair.answer) ? 2 : 0) - (redFlags.length > 0 ? 1 : 0));

  return {
    clarity,
    relevance,
    empathy,
    teaching_method: teachingMethod,
    communication,
  };
};

const weightedScore = (dimensions: StrictDimensions): number => {
  const score =
    dimensions.clarity * 0.2 +
    dimensions.relevance * 0.25 +
    dimensions.empathy * 0.25 +
    dimensions.teaching_method * 0.2 +
    dimensions.communication * 0.1;
  return clampScore(score);
};

const applyRubricBanding = (score: number, cap: number): number => {
  const capped = Math.min(score, cap);
  if (cap <= 2) return clampScore(Math.min(2, capped));
  if (cap <= 3) return clampScore(Math.min(3, capped));
  if (capped < 5.5) return capped < 4.5 ? 4 : 5;
  if (capped < 6.7) return 6;
  if (capped < 8.8) return capped < 7.8 ? 7 : 8;
  return capped < 9.4 ? 9 : 10;
};

const buildQuestionAnswerPairs = (
  transcript: TranscriptEntry[],
  mainQuestions: string[]
): QuestionAnswerPair[] => {
  const aiTurns = transcript
    .map((entry, index) => ({ ...entry, index }))
    .filter((entry) => entry.role === "ai");
  const normalizedAi = aiTurns.map((entry) => ({
    ...entry,
    normalized: normalizeQuestionForMatch(entry.content),
  }));

  const fromMainQuestions: QuestionAnswerPair[] = mainQuestions.map((question, idx) => {
    const normalizedQuestion = normalizeQuestionForMatch(question);
    const matchedAi =
      normalizedAi.find((entry) => entry.normalized === normalizedQuestion) ||
      normalizedAi.find((entry) => entry.normalized.includes(normalizedQuestion)) ||
      normalizedAi.find((entry) => normalizedQuestion.includes(entry.normalized)) ||
      normalizedAi[idx];

    if (!matchedAi) return { question, answer: "", answerTurns: [], answerEntries: [] };

    const answerTurns: string[] = [];
    const answerEntries: TranscriptEntry[] = [];
    for (let i = matchedAi.index + 1; i < transcript.length; i += 1) {
      const turn = transcript[i];
      if (turn.role === "ai") break;
      if (turn.role === "candidate" && turn.content.trim()) {
        answerTurns.push(turn.content.trim());
        answerEntries.push(turn);
      }
    }

    return {
      question,
      answer: answerTurns.join(" ").trim(),
      answerTurns,
      answerEntries,
    };
  });

  if (fromMainQuestions.length > 0) return fromMainQuestions;

  return aiTurns
    .map((aiTurn) => {
      const answerTurns: string[] = [];
      const answerEntries: TranscriptEntry[] = [];
      for (let i = aiTurn.index + 1; i < transcript.length; i += 1) {
        const turn = transcript[i];
        if (turn.role === "ai") break;
        if (turn.role === "candidate" && turn.content.trim()) {
          answerTurns.push(turn.content.trim());
          answerEntries.push(turn);
        }
      }
      return {
        question: aiTurn.content,
        answer: answerTurns.join(" ").trim(),
        answerTurns,
        answerEntries,
      };
    })
    .filter((pair) => pair.answer.length > 0);
};

const findLlmQuestionEval = (rows: LlmQuestionRow[], question: string): LlmQuestionRow | undefined => {
  const nQuestion = normalizeQuestionForMatch(question);
  return (
    rows.find((row) => normalizeQuestionForMatch(row.question) === nQuestion) ||
    rows.find((row) => normalizeQuestionForMatch(row.question).includes(nQuestion)) ||
    rows.find((row) => nQuestion.includes(normalizeQuestionForMatch(row.question)))
  );
};

const buildStrictEvaluation = (
  pair: QuestionAnswerPair,
  context: EvalContext,
  llmEval?: Partial<StrictQuestionEvaluation>
): StrictQuestionEvaluation => {
  if (!llmEval) {
    return {
      score: 5,
      dimensions: {
        clarity: 5,
        relevance: 5,
        empathy: 5,
        teaching_method: 5,
        communication: 5,
      },
      reasoning: "Fallback used due to evaluation failure.",
      strengths: [],
      weaknesses: [],
      red_flags: [],
      detected_keywords: [],
      relevant_keywords: [],
      supporting_keywords: [],
      irrelevant_keywords: [],
      harmful_signals: [],
      expected_keywords: [],
      ideal_answer: "Unavailable",
      missing_concepts: [],
      feedback: "Fallback used due to evaluation failure",
      concept_quality_flags: [],
      negative_signals: [],
      behavioral_flags: [],
      audio_delivery_summary: {
        confidence: "none",
        speech_seconds: 0,
        pause_count: 0,
        long_pause_count: 0,
        avg_volume_rms: 0,
      },
      stance_profile: {},
    };
  }

  const answer = pair.answer || "";
  const answerLower = answer.toLowerCase();
  const stanceProfile = deriveStanceProfile(answerLower);
  const contradictionMeta = detectContradictions(stanceProfile, context.previousStances);

  let redFlags = uniqueStrings([
    ...detectRedFlags(answerLower, pair.question),
    ...toStringArray(llmEval?.red_flags),
  ]);

  const keywordAnalysis = analyzeKeywordConcepts(pair.question, answer, redFlags, llmEval);
  const llmDetected = toStringArray(llmEval?.detected_keywords);
  const detectedKeywords = uniqueStrings([...keywordAnalysis.detectedForScoring, ...llmDetected]).slice(0, 8);
  let missingConcepts = keywordAnalysis.missingConcepts;
  let behavioralFlags = uniqueStrings([...keywordAnalysis.behavioralFlags]);
  let negativeSignals = uniqueStrings([
    ...keywordAnalysis.negativeSignals,
    ...keywordAnalysis.harmfulSignals,
    ...contradictionMeta.negativeSignals,
  ]);

  if (keywordAnalysis.isOffTopic) {
    redFlags = uniqueStrings([...redFlags, "irrelevant answer"]);
  }
  if (contradictionMeta.contradictions > 0) {
    behavioralFlags.push("contradiction in teaching philosophy");
  }
  if (contradictionMeta.selfCorrectionObserved) {
    behavioralFlags.push("self-correction observed");
    negativeSignals = uniqueStrings([...negativeSignals, "self-correction observed"]);
  }

  let correctionPenalty = 0;
  if (pair.answerTurns.length > 1) {
    const firstAnswer = pair.answerTurns[0].toLowerCase();
    const laterAnswer = pair.answerTurns.slice(1).join(" ").toLowerCase();
    const firstFlags = detectRedFlags(firstAnswer, pair.question);
    const laterDetected = uniqueStrings([
      ...toStringArray(llmEval?.relevant_keywords),
      ...toStringArray(llmEval?.supporting_keywords),
      ...toStringArray(llmEval?.expected_keywords),
    ]);
    if (firstFlags.length > 0 && laterDetected.length > 0 && (hasCorrectionPattern(laterAnswer) || laterDetected.length >= 2)) {
      correctionPenalty = 1.2;
      redFlags = uniqueStrings([...redFlags, "initial wrong answer later corrected (still penalized)"]);
    }
  }

  const heuristicDims = computeHeuristicDimensions(
    pair,
    detectedKeywords,
    keywordAnalysis.expectedKeywords,
    missingConcepts,
    redFlags
  );
  const audioSummary = summarizeAudioFeaturesForQuestion(pair.answerEntries || []);
  const audioBoost = computeAudioDeliveryBoost(audioSummary);
  const llmDims = normalizeStrictDimensions(llmEval?.dimensions);
  const hasLlmDims = Object.values(llmDims).some((v) => v > 0);
  const mergedDims: StrictDimensions = {
    clarity: clampScore((hasLlmDims ? heuristicDims.clarity * 0.65 + llmDims.clarity * 0.35 : heuristicDims.clarity) + audioBoost.clarity),
    relevance: clampScore(hasLlmDims ? heuristicDims.relevance * 0.7 + llmDims.relevance * 0.3 : heuristicDims.relevance),
    empathy: clampScore(hasLlmDims ? heuristicDims.empathy * 0.7 + llmDims.empathy * 0.3 : heuristicDims.empathy),
    teaching_method: clampScore(
      hasLlmDims ? heuristicDims.teaching_method * 0.7 + llmDims.teaching_method * 0.3 : heuristicDims.teaching_method
    ),
    communication: clampScore(
      (hasLlmDims ? heuristicDims.communication * 0.65 + llmDims.communication * 0.35 : heuristicDims.communication) +
        audioBoost.communication
    ),
  };

  const penaltyMeta = getRedFlagPenaltyMeta(redFlags);
  let scoreBeforeBand = clampScore(weightedScore(mergedDims) - penaltyMeta.penalty - correctionPenalty);
  if (contradictionMeta.contradictions > 0) {
    scoreBeforeBand = clampScore(scoreBeforeBand - Math.min(1.2, contradictionMeta.contradictions * 0.6));
  }
  if (contradictionMeta.selfCorrectionObserved) {
    scoreBeforeBand = clampScore(scoreBeforeBand + 0.4);
  }
  if (redFlags.includes("lack of empathy")) {
    mergedDims.empathy = Math.min(mergedDims.empathy, 4);
  }
  if (redFlags.includes("blaming student or parent") || redFlags.includes("wrong teaching method")) {
    mergedDims.teaching_method = Math.min(mergedDims.teaching_method, 3);
  }
  if (redFlags.includes("irrelevant answer")) {
    mergedDims.relevance = Math.min(mergedDims.relevance, 2);
  }

  scoreBeforeBand = Math.min(scoreBeforeBand, penaltyMeta.cap);
  const finalScore = applyRubricBanding(scoreBeforeBand, penaltyMeta.cap);

  if (finalScore <= 5 && missingConcepts.length < 2) {
    const llmWeaknessHints = uniqueStrings([
      ...toStringArray(llmEval?.weaknesses),
      ...toStringArray(llmEval?.negative_signals),
    ]).filter(isMeaningfulConcept);
    missingConcepts = uniqueStrings([...missingConcepts, ...llmWeaknessHints]).slice(0, 10);
  }

  const strengths = uniqueStrings(toStringArray(llmEval?.strengths)).slice(0, 3);
  const weaknesses = uniqueStrings(toStringArray(llmEval?.weaknesses)).slice(0, 4);

  const feedbackDetail =
    keywordAnalysis.feedback ||
    sanitizeText(llmEval?.feedback) ||
    "The response was evaluated against an ideal tutor answer and checked for semantic alignment and teaching quality.";
  missingConcepts = reconcileMissingConcepts(feedbackDetail, keywordAnalysis.relevantKeywords, missingConcepts);
  const reasoningBase = sanitizeText(llmEval?.reasoning) || "Score is based on relevance, empathy, teaching method, and communication quality.";
  const redFlagNote = redFlags.length > 0 ? ` Red flags: ${redFlags.join(", ")}.` : "";
  const correctionNote = correctionPenalty > 0 ? " Candidate showed improvement later, but initial mistake was still penalized." : "";
  const reasoning = `${reasoningBase}${redFlagNote}${correctionNote}`.trim();

  return {
    score: finalScore,
    dimensions: mergedDims,
    reasoning: `${feedbackDetail} ${reasoning}`.trim(),
    strengths,
    weaknesses,
    red_flags: redFlags,
    detected_keywords: detectedKeywords,
    ideal_answer: keywordAnalysis.idealAnswer,
    relevant_keywords: keywordAnalysis.relevantKeywords,
    supporting_keywords: keywordAnalysis.supportingKeywords,
    irrelevant_keywords: keywordAnalysis.irrelevantKeywords,
    harmful_signals: keywordAnalysis.harmfulSignals,
    expected_keywords: keywordAnalysis.expectedKeywords,
    missing_concepts: missingConcepts,
    feedback: feedbackDetail,
    concept_quality_flags: keywordAnalysis.conceptQualityFlags,
    negative_signals: negativeSignals,
    behavioral_flags: uniqueStrings(behavioralFlags),
    audio_delivery_summary: {
      confidence: audioSummary.confidence,
      speech_seconds: audioSummary.speechSeconds,
      pause_count: audioSummary.pauseCount,
      long_pause_count: audioSummary.longPauseCount,
      avg_volume_rms: audioSummary.avgVolume,
      pitch_variance: audioSummary.pitchVariance,
    },
    stance_profile: stanceProfile,
  };
};

const normalizeRecommendation = (overallScore: number): EnhancedAssessment["recommendation"] => {
  if (overallScore >= 8) return "good";
  if (overallScore >= 5) return "average";
  return "needs improvement";
};

const getLegacyRecommendation = (overallScore: number): "ADVANCE" | "HOLD" | "REJECT" => {
  if (overallScore >= 8) return "ADVANCE";
  if (overallScore >= 5) return "HOLD";
  return "REJECT";
};

const toLegacyDimensions = (assessment: EnhancedAssessment) => {
  const evidence = assessment.questions[0]?.answer || "";
  return {
    clarity: {
      score: assessment.dimensions.clarity,
      evidence,
      notes: "Clarity from structured and understandable explanations.",
    },
    warmth: {
      score: assessment.dimensions.patience,
      evidence,
      notes: "Warmth inferred from empathy and learner support behaviors.",
    },
    simplification: {
      score: assessment.dimensions.simplicity,
      evidence,
      notes: "Simplification judged from step-by-step and child-friendly explanation style.",
    },
    patience: {
      score: assessment.dimensions.patience,
      evidence,
      notes: "Patience judged from response to struggling learners.",
    },
    fluency: {
      score: assessment.dimensions.fluency,
      evidence,
      notes: "Fluency judged from communication flow and coherence.",
    },
    engagement: {
      score: assessment.dimensions.engagement,
      evidence,
      notes: "Engagement judged from interaction and learner-involvement strategies.",
    },
  };
};

const buildEnhancedAssessment = (
  pairs: QuestionAnswerPair[],
  llmRows: LlmQuestionRow[],
  llmOverall: { strengths: string[]; weaknesses: string[]; explanation: string }
): EnhancedAssessment => {
  const context: EvalContext = {
    previousStances: [],
    contradictionCount: 0,
    selfCorrectionCount: 0,
  };

  const strictRows = pairs.map((pair, idx) => {
    const llm = findLlmQuestionEval(llmRows, pair.question) || llmRows[idx];
    const strict = buildStrictEvaluation(pair, context, llm?.evaluation);
    const priorContradictions = (strict.negative_signals || []).filter((s) =>
      /contradiction in teaching philosophy|contradiction in accountability approach|contradiction in parent communication style/i.test(s)
    ).length;
    if (strict.behavioral_flags?.includes("self-correction observed")) {
      context.selfCorrectionCount += 1;
    }
    context.contradictionCount += priorContradictions;
    if (strict.stance_profile) context.previousStances.push(strict.stance_profile);
    return {
      pair,
      strict,
    };
  });

  const questionScores = strictRows.map((row) => row.strict.score);
  const overallScoreRaw =
    questionScores.length > 0
      ? questionScores.reduce((sum, score) => sum + score, 0) / questionScores.length
      : 0;
  const overallScore = clampScore(overallScoreRaw);

  const strictDimsAvg = strictRows.reduce(
    (acc, row) => {
      acc.clarity += row.strict.dimensions.clarity;
      acc.relevance += row.strict.dimensions.relevance;
      acc.empathy += row.strict.dimensions.empathy;
      acc.teaching_method += row.strict.dimensions.teaching_method;
      acc.communication += row.strict.dimensions.communication;
      return acc;
    },
    { clarity: 0, relevance: 0, empathy: 0, teaching_method: 0, communication: 0 }
  );

  const count = Math.max(strictRows.length, 1);
  const dimensions: EnhancedDimensionScores = {
    clarity: clampScore(strictDimsAvg.clarity / count),
    fluency: clampScore(strictDimsAvg.communication / count),
    simplicity: clampScore(strictDimsAvg.teaching_method / count),
    patience: clampScore(strictDimsAvg.empathy / count),
    engagement: clampScore(strictDimsAvg.relevance / count),
  };

  const consistencyScore = clampScore(
    Math.max(
      0,
      10 -
        context.contradictionCount * 1.5 +
        context.selfCorrectionCount * 0.8
    )
  );

  const allRedFlags = uniqueStrings(strictRows.flatMap((row) => row.strict.red_flags));
  const autoStrengths = uniqueStrings(
    strictRows.flatMap((row) => row.strict.strengths).filter(Boolean)
  ).slice(0, 6);
  const autoWeaknesses = uniqueStrings(
    strictRows.flatMap((row) => row.strict.weaknesses).filter(Boolean)
  ).slice(0, 6);

  const strengths = uniqueStrings([...llmOverall.strengths, ...autoStrengths]).slice(0, 6);
  const improvements = uniqueStrings([...llmOverall.weaknesses, ...autoWeaknesses, ...allRedFlags]).slice(0, 6);

  const explanation =
    sanitizeText(llmOverall.explanation) ||
    `Evaluation used strict scoring with red-flag penalties across ${strictRows.length} answers. Harmful or low-empathy behavior was explicitly capped and penalized.`;

  const questions: QuestionEvaluation[] = strictRows.map(({ pair, strict }) => ({
    question: pair.question,
    answer: pair.answer || "No answer captured.",
    score: strict.score,
    feedback: strict.feedback || strict.reasoning,
    detectedKeywords: strict.detected_keywords,
    relevantKeywords: strict.relevant_keywords,
    supportingKeywords: strict.supporting_keywords,
    irrelevantKeywords: strict.irrelevant_keywords,
    harmfulSignals: strict.harmful_signals,
    expectedKeywords: strict.expected_keywords,
    idealAnswer: strict.ideal_answer,
    missingConcepts: strict.missing_concepts,
    conceptQualityFlags: strict.concept_quality_flags,
    negativeSignals: strict.negative_signals,
    behavioralFlags: strict.behavioral_flags,
    deliveryMetrics: strict.audio_delivery_summary
      ? {
          confidence: strict.audio_delivery_summary.confidence,
          speechSeconds: strict.audio_delivery_summary.speech_seconds,
          pauseCount: strict.audio_delivery_summary.pause_count,
          longPauseCount: strict.audio_delivery_summary.long_pause_count,
          avgVolume: strict.audio_delivery_summary.avg_volume_rms,
          pitchVariance: strict.audio_delivery_summary.pitch_variance,
        }
      : undefined,
    strictEvaluation: strict,
  }));

  return {
    overallScore,
    recommendation: normalizeRecommendation(overallScore),
    dimensions,
    strengths,
    improvements,
    explanation,
    questions,
    redFlags: allRedFlags,
    consistencyScore,
  };
};

export async function POST(request: NextRequest) {
  try {
    const { sessionId, transcript, questionsAsked } = await request.json();

    if (!sessionId || !Array.isArray(transcript)) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const supabase = createServiceRoleClient();
    let mainQuestions: string[] = Array.isArray(questionsAsked)
      ? questionsAsked.filter((q) => typeof q === "string" && q.trim().length > 0)
      : [];

    if (mainQuestions.length === 0) {
      const { data: sessionData } = await supabase
        .from("sessions")
        .select("questions_asked")
        .eq("id", sessionId)
        .single();
      mainQuestions = Array.isArray(sessionData?.questions_asked)
        ? sessionData.questions_asked.filter((q: unknown) => typeof q === "string" && q.trim().length > 0)
        : [];
    }

    const safeTranscript = transcript
      .filter((entry: TranscriptEntry) => entry?.role && typeof entry.content === "string")
      .map((entry: TranscriptEntry) => ({
        role: entry.role,
        content: entry.content.trim(),
        timestamp: entry.timestamp,
        audio_features: entry.audio_features,
      }));

    const qaPairs = buildQuestionAnswerPairs(safeTranscript, mainQuestions);

    const formattedQuestions = qaPairs
      .map((pair, idx) => {
        const audioSummary = summarizeAudioFeaturesForQuestion(pair.answerEntries || []);
        const audioLine =
          audioSummary.confidence === "none"
            ? "Audio features: unavailable"
            : `Audio features: confidence=${audioSummary.confidence}, speech_seconds=${audioSummary.speechSeconds}, pauses=${audioSummary.pauseCount}, long_pauses=${audioSummary.longPauseCount}, avg_volume_rms=${audioSummary.avgVolume}${audioSummary.pitchVariance ? `, pitch_variance=${audioSummary.pitchVariance}` : ""}`;
        return `${idx + 1}. Question: ${pair.question}\nAnswer: ${pair.answer || "No answer captured."}\n${audioLine}`;
      })
      .join("\n\n");

    const formattedTranscript = safeTranscript
      .map((t: { role: string; content: string }) => `${t.role === "ai" ? "Interviewer" : "Candidate"}: ${t.content}`)
      .join("\n\n");

    let llmQuestions: LlmQuestionRow[] = [];
    let llmOverallNotes: Record<string, unknown> = {};
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b",
          messages: [
            { role: "system", content: ASSESSMENT_PROMPT },
            {
              role: "user",
              content: `Evaluate these question-answer pairs strictly:\n\n${formattedQuestions}\n\nFull transcript for evidence:\n${formattedTranscript}`,
            },
          ],
          temperature: 0.1,
          max_tokens: 2200,
          response_format: { type: "json_object" },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Groq assessment error (fallback to heuristic scoring):", errorText);
      } else {
        const llmResult = await response.json();
        const rawContent = String(llmResult?.choices?.[0]?.message?.content ?? "");
        console.log("RAW LLM:", rawContent);
        const llmRaw = safeParse(rawContent);
        console.log("PARSED:", llmRaw);
        llmQuestions = Array.isArray(llmRaw?.questions) ? (llmRaw.questions as LlmQuestionRow[]) : [];
        llmOverallNotes =
          llmRaw?.overall_notes && typeof llmRaw.overall_notes === "object"
            ? (llmRaw.overall_notes as Record<string, unknown>)
            : {};
      }
    } catch (llmError) {
      console.error("Groq assessment request failed (fallback to heuristic scoring):", llmError);
    }

    const enhancedAssessment = buildEnhancedAssessment(qaPairs, llmQuestions, {
      strengths: toStringArray(llmOverallNotes.strengths),
      weaknesses: toStringArray(llmOverallNotes.weaknesses),
      explanation: sanitizeText(llmOverallNotes.explanation),
    });

    const legacyRecommendation = getLegacyRecommendation(enhancedAssessment.overallScore);
    const legacyPayload = {
      session_id: sessionId,
      overall_score: enhancedAssessment.overallScore,
      recommendation: legacyRecommendation,
      summary: enhancedAssessment.explanation,
      dimensions: toLegacyDimensions(enhancedAssessment),
      strengths: enhancedAssessment.strengths,
      concerns: enhancedAssessment.improvements,
      standout_moment: enhancedAssessment.strengths[0] || "",
      red_flags: enhancedAssessment.redFlags || [],
    };

    const { error } = await supabase.from("assessments").insert(legacyPayload).select().single();
    if (error) {
      console.error("Save assessment error (continuing with response payload):", error);
    }

    const { error: sessionUpdateError } = await supabase
      .from("sessions")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", sessionId);
    if (sessionUpdateError) {
      console.error("Session completion update error (continuing):", sessionUpdateError);
    }

    return NextResponse.json(enhancedAssessment);
  } catch (error) {
    console.error("Assessment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
