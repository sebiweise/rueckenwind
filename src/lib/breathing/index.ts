/** A calm pace: breathe in for four seconds, out for six. */
export const BREATH_IN_MS = 4000;
export const BREATH_OUT_MS = 6000;
/** Six breaths, one minute. */
export const BREATH_ROUNDS = 6;

export type BreathPhase = 'in' | 'out' | 'done';

/** Which phase is running after `elapsedMs`, and how long it still lasts. */
export function breathPhase(elapsedMs: number): { phase: BreathPhase; remainingMs: number } {
	const cycle = BREATH_IN_MS + BREATH_OUT_MS;
	if (elapsedMs < 0) return { phase: 'in', remainingMs: BREATH_IN_MS };
	if (elapsedMs >= cycle * BREATH_ROUNDS) return { phase: 'done', remainingMs: 0 };
	const inCycle = elapsedMs % cycle;
	return inCycle < BREATH_IN_MS
		? { phase: 'in', remainingMs: BREATH_IN_MS - inCycle }
		: { phase: 'out', remainingMs: cycle - inCycle };
}
