import { describe, expect, it } from 'vitest';
import { MAX_CALLBACK_REMINDERS, openCallbacks } from './callbacks';
import type { ContactAttempt, ContactResult, Practice } from './types';

const practice = (id: string): Practice => ({
	id,
	name: `Praxis ${id}`,
	kind: 'kassenpraxis',
	createdAt: '2026-10-01T08:00:00.000Z'
});

let counter = 0;
const attempt = (practiceId: string, result: ContactResult, at: string): ContactAttempt => ({
	id: `a${(counter += 1)}`,
	practiceId,
	at,
	channel: 'phone',
	result
});

const now = new Date('2026-10-10T12:00:00.000Z');

describe('openCallbacks', () => {
	it('reminds of a promised callback after three days without news', () => {
		const open = openCallbacks(
			[practice('a')],
			[attempt('a', 'callback_pending', '2026-10-06T09:00:00.000Z')],
			now
		);
		expect(open).toHaveLength(1);
		expect(open[0].practice.name).toBe('Praxis a');
		expect(open[0].dueAt).toBe('2026-10-09T09:00:00.000Z');
	});

	it('waits while the promise is fresh', () => {
		const fresh = [attempt('a', 'callback_pending', '2026-10-08T09:00:00.000Z')];
		expect(openCallbacks([practice('a')], fresh, now)).toEqual([]);
	});

	it('closes with any newer contact', () => {
		const attempts = [
			attempt('a', 'callback_pending', '2026-10-01T09:00:00.000Z'),
			attempt('a', 'not_reached', '2026-10-05T09:00:00.000Z')
		];
		expect(openCallbacks([practice('a')], attempts, now)).toEqual([]);
	});

	it('uses the latest contact even when attempts come unsorted', () => {
		const attempts = [
			attempt('a', 'callback_pending', '2026-10-05T09:00:00.000Z'),
			attempt('a', 'rejected', '2026-10-01T09:00:00.000Z')
		];
		expect(openCallbacks([practice('a')], attempts, now)).toHaveLength(1);
	});

	it('stays away once put away, until another callback becomes due', () => {
		const practices = [practice('a'), practice('b')];
		const attempts = [
			attempt('a', 'callback_pending', '2026-10-01T09:00:00.000Z'),
			attempt('b', 'callback_pending', '2026-10-06T09:00:00.000Z')
		];
		const open = openCallbacks(practices, attempts, now, '2026-10-05T00:00:00.000Z');
		expect(open.map((entry) => entry.practice.id)).toEqual(['b']);
		expect(openCallbacks(practices, attempts, now, '2026-10-10T00:00:00.000Z')).toEqual([]);
	});

	it('shows the oldest few only', () => {
		const ids = ['a', 'b', 'c', 'd', 'e'];
		const attempts = ids.map((id, index) =>
			attempt(id, 'callback_pending', `2026-10-0${5 - index}T09:00:00.000Z`)
		);
		const open = openCallbacks(ids.map(practice), attempts, now);
		expect(open).toHaveLength(MAX_CALLBACK_REMINDERS);
		expect(open[0].practice.id).toBe('e');
	});

	it('defaults to the current time', () => {
		const old = [attempt('a', 'callback_pending', '2020-01-01T09:00:00.000Z')];
		expect(openCallbacks([practice('a')], old)).toHaveLength(1);
	});
});
