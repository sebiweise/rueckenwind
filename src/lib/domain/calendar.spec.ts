import { describe, expect, it } from 'vitest';
import { buildPhoneHoursCalendar, calendarFileName, escapeIcsText, foldIcsLine } from './calendar';
import type { ContactAttempt, Practice } from './types';

const texts = { summary: 'Anrufen: {name}', product: 'Rückenwind' };
// Wednesday, 6 January 2027, 10:00 local time
const now = new Date(2027, 0, 6, 10, 0);

function practice(over: Partial<Practice> = {}): Practice {
	return {
		id: 'p1',
		name: 'Praxis Sonne',
		kind: 'kassenpraxis',
		createdAt: '2027-01-01T00:00:00.000Z',
		...over
	};
}

function attempt(result: ContactAttempt['result']): ContactAttempt {
	return { id: 'a1', practiceId: 'p1', at: '2027-01-05T08:00:00.000Z', channel: 'phone', result };
}

describe('escapeIcsText', () => {
	it('escapes backslash, semicolon, comma and line breaks', () => {
		expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
	});
});

describe('foldIcsLine', () => {
	it('keeps short lines', () => {
		expect(foldIcsLine('SUMMARY:kurz')).toBe('SUMMARY:kurz');
	});

	it('folds at 75 octets without splitting characters', () => {
		const line = `SUMMARY:${'ä'.repeat(60)}`;
		const folded = foldIcsLine(line);
		const encoder = new TextEncoder();
		for (const part of folded.split('\r\n')) {
			expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
		}
		expect(
			folded
				.split('\r\n')
				.map((part, i) => (i ? part.slice(1) : part))
				.join('')
		).toBe(line);
	});
});

describe('buildPhoneHoursCalendar', () => {
	it('returns null without readable phone hours', () => {
		expect(buildPhoneHoursCalendar([practice()], [], texts, now)).toBeNull();
		expect(
			buildPhoneHoursCalendar([practice({ phoneHours: 'nach Absprache' })], [], texts, now)
		).toBeNull();
	});

	it('writes one weekly event per window, starting on the next matching day', () => {
		const ics = buildPhoneHoursCalendar(
			[
				practice({
					phoneHours: 'Mo und Mi 8–9 Uhr, Fr 12:30-13',
					phone: '030 1234567',
					address: 'Hauptstr. 1, Berlin'
				})
			],
			[],
			texts,
			now
		)!;
		expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
		expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
		// Wednesday is today, so the first window starts today.
		expect(ics).toContain('DTSTART:20270106T080000');
		expect(ics).toContain('DTEND:20270106T090000');
		expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE');
		expect(ics).toContain('DTSTART:20270108T123000');
		expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=FR');
		expect(ics).toContain('SUMMARY:Anrufen: Praxis Sonne');
		expect(ics).toContain('DESCRIPTION:030 1234567');
		expect(ics).toContain('LOCATION:Hauptstr. 1\\, Berlin');
		expect(ics).toContain('UID:p1-0@rueckenwind');
		expect(ics).toContain('DTSTAMP:20270106T');
		expect(ics).not.toMatch(/[^\r]\n/);
	});

	it('leaves out practices that said no or gave an appointment', () => {
		const p = [practice({ phoneHours: 'Mo 8-9' })];
		expect(buildPhoneHoursCalendar(p, [attempt('rejected')], texts, now)).toBeNull();
		expect(buildPhoneHoursCalendar(p, [attempt('appointment')], texts, now)).toBeNull();
		expect(buildPhoneHoursCalendar(p, [attempt('not_reached')], texts, now)).not.toBeNull();
	});
});

describe('calendarFileName', () => {
	it('names the file by date', () => {
		expect(calendarFileName(now)).toBe('telefonzeiten-2027-01-06.ics');
	});
});
