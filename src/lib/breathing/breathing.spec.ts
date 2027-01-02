import { describe, expect, it } from 'vitest';
import { BREATH_IN_MS, BREATH_OUT_MS, BREATH_ROUNDS, breathPhase } from '.';

const cycle = BREATH_IN_MS + BREATH_OUT_MS;

describe('breathPhase', () => {
	it('starts with breathing in', () => {
		expect(breathPhase(0)).toEqual({ phase: 'in', remainingMs: BREATH_IN_MS });
		expect(breathPhase(-5)).toEqual({ phase: 'in', remainingMs: BREATH_IN_MS });
	});

	it('switches to breathing out after the in phase', () => {
		expect(breathPhase(BREATH_IN_MS)).toEqual({ phase: 'out', remainingMs: BREATH_OUT_MS });
		expect(breathPhase(BREATH_IN_MS + 1000)).toEqual({
			phase: 'out',
			remainingMs: BREATH_OUT_MS - 1000
		});
	});

	it('repeats every cycle', () => {
		expect(breathPhase(cycle + 500)).toEqual({ phase: 'in', remainingMs: BREATH_IN_MS - 500 });
	});

	it('ends after the last round', () => {
		expect(breathPhase(cycle * BREATH_ROUNDS - 1).phase).toBe('out');
		expect(breathPhase(cycle * BREATH_ROUNDS)).toEqual({ phase: 'done', remainingMs: 0 });
	});
});
