import { describe, expect, it } from 'vitest';
import { formatClock, parsePhoneHours, todaysCalls } from './phone-hours';
import type { ContactAttempt, ContactResult, Practice } from './types';

const h = (hours: number, mins = 0) => hours * 60 + mins;

describe('parsePhoneHours', () => {
	it.each([
		['Mo und Mi 8–9 Uhr', [{ days: [1, 3], from: h(8), to: h(9) }]],
		['Mo/Mi 8-9', [{ days: [1, 3], from: h(8), to: h(9) }]],
		['Di 10:00-11:30', [{ days: [2], from: h(10), to: h(11, 30) }]],
		['Mo-Fr 8.30 - 9.30 Uhr', [{ days: [1, 2, 3, 4, 5], from: h(8, 30), to: h(9, 30) }]],
		['montags 12 bis 13 Uhr', [{ days: [1], from: h(12), to: h(13) }]],
		['täglich 8–9', [{ days: [1, 2, 3, 4, 5, 6, 7], from: h(8), to: h(9) }]],
		['werktags 7:45–8:15', [{ days: [1, 2, 3, 4, 5], from: h(7, 45), to: h(8, 15) }]],
		['8–9 Uhr', [{ days: [1, 2, 3, 4, 5], from: h(8), to: h(9) }]],
		[
			'Mo 8-9, Mi 12-13',
			[
				{ days: [1], from: h(8), to: h(9) },
				{ days: [3], from: h(12), to: h(13) }
			]
		],
		[
			'Mo-Fr 8-9 und Do 17-18',
			[
				{ days: [1, 2, 3, 4, 5], from: h(8), to: h(9) },
				{ days: [4], from: h(17), to: h(18) }
			]
		],
		[
			'Di 8-9 und 12-13',
			[
				{ days: [2], from: h(8), to: h(9) },
				{ days: [2], from: h(12), to: h(13) }
			]
		],
		['Do, Fr: 14:00 – 15:00', [{ days: [4, 5], from: h(14), to: h(15) }]]
	])('%s', (text, expected) => {
		expect(parsePhoneHours(text)).toEqual(expected);
	});

	it('leaves out what it cannot read', () => {
		expect(parsePhoneHours(undefined)).toEqual([]);
		expect(parsePhoneHours('nur per Mail')).toEqual([]);
		expect(parsePhoneHours('Sonst AB, Rückruf dort')).toEqual([]);
		expect(parsePhoneHours('Mo 9-8')).toEqual([]);
		expect(parsePhoneHours('Mo 25-26')).toEqual([]);
	});
});

const practice = (id: string, phoneHours?: string): Practice => ({
	id,
	name: `Praxis ${id}`,
	kind: 'kassenpraxis',
	createdAt: '2026-10-01T08:00:00.000Z',
	...(phoneHours && { phoneHours })
});

const attempt = (practiceId: string, result: ContactResult): ContactAttempt => ({
	id: `${practiceId}-${result}`,
	practiceId,
	at: '2026-10-01T08:00:00.000Z',
	channel: 'phone',
	result
});

describe('todaysCalls', () => {
	// A Wednesday, 8:30 local time.
	const now = new Date(2026, 9, 7, 8, 30);

	it('lists today’s open and coming windows, earliest first', () => {
		const calls = todaysCalls(
			[practice('b', 'Mi 12-13'), practice('a', 'Mo/Mi 8-9'), practice('c', 'Di 8-9')],
			[],
			now
		);
		expect(calls.map((call) => [call.practice.id, call.now])).toEqual([
			['a', true],
			['b', false]
		]);
	});

	it('leaves out windows that are over and practices without phone hours', () => {
		expect(todaysCalls([practice('a', 'Mi 7-8'), practice('b')], [], now)).toEqual([]);
	});

	it('leaves out practices that said no or gave an appointment', () => {
		const practices = [practice('a', 'Mi 8-9'), practice('b', 'Mi 8-9'), practice('c', 'Mi 8-9')];
		const attempts = [
			attempt('a', 'rejected'),
			attempt('b', 'appointment'),
			attempt('c', 'waitlist')
		];
		expect(todaysCalls(practices, attempts, now).map((call) => call.practice.id)).toEqual(['c']);
	});

	it('defaults to the current time', () => {
		expect(todaysCalls([practice('a', 'täglich 0-24')], [])).toHaveLength(1);
	});
});

describe('formatClock', () => {
	it('writes minutes as a clock time', () => {
		expect(formatClock(h(8))).toBe('8:00');
		expect(formatClock(h(13, 5))).toBe('13:05');
	});
});
