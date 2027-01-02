import { callablePractices, parsePhoneHours, type Weekday } from './phone-hours';
import type { ContactAttempt, Practice } from './types';

const BYDAY: Record<Weekday, string> = {
	1: 'MO',
	2: 'TU',
	3: 'WE',
	4: 'TH',
	5: 'FR',
	6: 'SA',
	7: 'SU'
};

export interface CalendarTexts {
	/** Event title; `{name}` is replaced by the practice name. */
	summary: string;
	/** Product name for PRODID. */
	product: string;
}

/** Escapes a text value for iCalendar (RFC 5545, 3.3.11). */
export function escapeIcsText(value: string): string {
	return value
		.replaceAll('\\', '\\\\')
		.replaceAll(';', '\\;')
		.replaceAll(',', '\\,')
		.replaceAll(/\r?\n/g, '\\n');
}

/** Folds a content line at 75 octets, continuation lines start with a space (RFC 5545, 3.1). */
export function foldIcsLine(line: string): string {
	const encoder = new TextEncoder();
	const parts: string[] = [];
	let current = '';
	let size = 0;
	for (const char of line) {
		const bytes = encoder.encode(char).length;
		const limit = parts.length === 0 ? 75 : 74;
		if (size + bytes > limit) {
			parts.push(current);
			current = '';
			size = 0;
		}
		current += char;
		size += bytes;
	}
	parts.push(current);
	return parts.join('\r\n ');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local "floating" date-time: the event keeps its clock time wherever the device is. */
function localDateTime(date: Date, minutes: number): string {
	return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(Math.floor(minutes / 60))}${pad(minutes % 60)}00`;
}

function utcStamp(date: Date): string {
	return date
		.toISOString()
		.replaceAll(/[-:]/g, '')
		.replace(/\.\d{3}/, '');
}

/** The first day from `today` on (inclusive) that falls on one of the weekdays. */
function firstDay(today: Date, days: Weekday[]): Date {
	for (let offset = 0; offset < 7; offset++) {
		const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
		const weekday = (((date.getDay() + 6) % 7) + 1) as Weekday;
		if (days.includes(weekday)) return date;
	}
	return today;
}

/**
 * Phone hours as weekly repeating events, one per window and practice. Built on the device
 * only. Practices that already said no or gave an appointment are left out.
 * Returns null when no phone hours could be read.
 */
export function buildPhoneHoursCalendar(
	practices: Practice[],
	attempts: ContactAttempt[],
	texts: CalendarTexts,
	now: Date = new Date()
): string | null {
	const events: string[][] = [];
	for (const practice of callablePractices(practices, attempts)) {
		parsePhoneHours(practice.phoneHours).forEach((slot, index) => {
			const start = firstDay(now, slot.days);
			const event = [
				'BEGIN:VEVENT',
				`UID:${practice.id}-${index}@rueckenwind`,
				`DTSTAMP:${utcStamp(now)}`,
				`DTSTART:${localDateTime(start, slot.from)}`,
				`DTEND:${localDateTime(start, slot.to)}`,
				`RRULE:FREQ=WEEKLY;BYDAY=${slot.days.map((day) => BYDAY[day]).join(',')}`,
				`SUMMARY:${escapeIcsText(texts.summary.replace('{name}', practice.name))}`
			];
			if (practice.phone) event.push(`DESCRIPTION:${escapeIcsText(practice.phone)}`);
			if (practice.address) event.push(`LOCATION:${escapeIcsText(practice.address)}`);
			event.push('END:VEVENT');
			events.push(event);
		});
	}
	if (events.length === 0) return null;
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		`PRODID:-//${escapeIcsText(texts.product)}//DE`,
		'CALSCALE:GREGORIAN',
		...events.flat(),
		'END:VCALENDAR'
	];
	return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

/** "telefonzeiten-2027-01-04.ics" */
export function calendarFileName(now: Date = new Date()): string {
	return `telefonzeiten-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.ics`;
}
