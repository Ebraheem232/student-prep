export type Level = "beginner" | "intermediate" | "advanced";

export interface LevelInfo {
  level: Level;
  /** Human explanation of the rule and what's needed for the next level. */
  next: string | null;
}

const INTERMEDIATE_HOURS = 6;
const INTERMEDIATE_AVG = 6;
const INTERMEDIATE_ATTEMPTS = 2;
const ADVANCED_HOURS = 15;
const ADVANCED_AVG = 8;
const ADVANCED_ATTEMPTS = 3;

/**
 * Career-readiness level, computed on read (never stored).
 * - beginner by default
 * - intermediate: >= 6 done hours AND coach average >= 6 over >= 2 attempts
 * - advanced: >= 15 done hours AND coach average >= 8 over >= 3 attempts
 */
export function computeLevel(
  doneHours: number,
  coachAvg: number,
  attempts: number,
): LevelInfo {
  if (
    doneHours >= ADVANCED_HOURS &&
    coachAvg >= ADVANCED_AVG &&
    attempts >= ADVANCED_ATTEMPTS
  ) {
    return { level: "advanced", next: null };
  }
  if (
    doneHours >= INTERMEDIATE_HOURS &&
    coachAvg >= INTERMEDIATE_AVG &&
    attempts >= INTERMEDIATE_ATTEMPTS
  ) {
    return {
      level: "intermediate",
      next: `Advanced needs ${ADVANCED_HOURS}h done (you: ${doneHours.toFixed(1)}h) and an average score of ${ADVANCED_AVG}+ over ${ADVANCED_ATTEMPTS}+ coach attempts.`,
    };
  }
  return {
    level: "beginner",
    next: `Intermediate needs ${INTERMEDIATE_HOURS}h done (you: ${doneHours.toFixed(1)}h) and an average score of ${INTERMEDIATE_AVG}+ over ${INTERMEDIATE_ATTEMPTS}+ coach attempts.`,
  };
}
