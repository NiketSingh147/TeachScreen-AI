# Audio + Transcript Hybrid Evaluation Plan

Date: 2026-04-29
Status: Finalized for implementation

## Goal
Upgrade assessment to hybrid scoring:
- Transcript semantics (primary)
- Audio delivery signals (supporting)

Principle:
- Audio supports interpretation; it does not determine intent by itself.

## Final Decisions

1. Storage
- Keep summarized metadata in DB.
- Do not store raw signal/frame-level traces.
- Use turn-level summaries and derived session summary metadata.

2. Results UX
- Show delivery metrics in a friendly user-facing format.

3. Dependency
- Approved: `pitchy`.

4. Weighting
- Normal confidence: 75% text / 25% audio.

5. Low-confidence weighting
- 90% text / 10% audio.

6. Fairness mode
- Enabled: audio cannot independently reduce intent/empathy judgment.
- Audio can reinforce positive delivery signals.

7. Consent
- Update consent copy before rollout.

8. MVP scope
- Turn-level feature extraction first.

## MVP Architecture
1. Capture mic stream in browser.
2. Extract lightweight turn-level features:
- avg_volume_rms
- volume_variance
- pitch_mean_hz (if reliable)
- pitch_variance
- pitch_clarity_mean
- voiced_ratio
- pause_count
- long_pause_count
- speaking_duration_ms
- feature_confidence
3. Send audio for transcription as today.
4. Attach turn-level feature summary to candidate transcript turn metadata.
5. In `/api/assess`, evaluate using transcript + audio summaries.
6. Apply weighting + confidence gating + fairness guardrails.

## Edge-Case Rules
- Noisy/unclear audio => low confidence => 90/10 weighting.
- Missing audio features => text-only fallback.
- Fast quit/navigation => flush latest turn summary best-effort, never block navigation.
- Very short turns (<2s) => avoid hard fluency penalties.
- Echo/leakage detected => reduce/ignore pitch influence.
- Non-native accents/speaking style => avoid direct rate-only penalties.

## Scoring Guardrails
- Intent/empathy remains transcript-primary.
- Audio delivery informs fluency/confidence/engagement style.
- No strong negative claims from pitch/volume alone.

## Implementation Phases
Phase 1: Instrumentation
- Add `useAudioFeatures` hook.
- Add turn-level metadata to transcript entries.
- No scoring impact yet.

Phase 2: Assess integration
- Extend `/api/assess` prompt/input parser for audio summaries.
- Enable 75/25 + 90/10 fallback + fairness mode.

Phase 3: Results UX
- Add friendly delivery cards/chips on results page.

Phase 4: Consent update
- Add explicit disclosure for delivery-signal analysis.

## Acceptance Criteria
- If audio is unavailable/noisy, system still works with robust text-first assessment.
- Final score remains stable vs text-only baseline for low-confidence audio sessions.
- Results page shows clear, non-judgmental delivery insights.
- No raw signal storage in DB.
