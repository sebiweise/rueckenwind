import type { ContactAttempt, ContactResult, Practice } from './types';

/** Weekday as in ISO 8601: 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** One phone window, times as minutes after midnight. */
export interface PhoneSlot {
	days: Weekday[];
	from: number;
	to: number;
}

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

const DAY_PREFIXES: [string, Weekday][] = [
	['mo', 1],
	['di', 2],
	['mi', 3],
	['do', 4],
	['fr', 5],
	['sa', 6],
	['so', 7]
];

const TOKEN =
	/(\d{1,2})(?:[:.](\d{2}))?\s*-\s*(\d{1,2})(?:[:.](\d{2}))?|(montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonntags?|mo|di|mi|do|fr|sa|so)(?![a-zäöüß])|(täglich|werktags|werktäglich)|(-)/g;

function dayOf(word: string): Weekday {
	return DAY_PREFIXES.find(([prefix]) => word.startsWith(prefix))![1];
}

function minutes(hours: string, mins: string | undefined): number | null {
	const h = Number(hours);
	const m = Number(mins ?? 0);
	if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
	return h * 60 + m;
}

/**
 * Reads phone hours as people write them in the practice form, e.g. "Mo und Mi 8–9 Uhr",
 * "Mo-Fr 8:30-9:30, Do 17-18", "täglich 12 bis 13". Days before a time apply to it; a time
 * without days counts for Monday to Friday. Anything it cannot read is left out, so the free
 * text always stays as the person wrote it.
 */
export function parsePhoneHours(text: string | undefined): PhoneSlot[] {
	if (!text) return [];
	const normalized = text
		.toLowerCase()
		.replaceAll(/[–—‒−]/g, '-')
		.replaceAll(/\bbis\b/g, '-');
	const slots: PhoneSlot[] = [];
	let days = new Set<Weekday>();
	let lastDay: Weekday | null = null;
	let dash = false;
	let afterTime = false;

	for (const match of normalized.matchAll(TOKEN)) {
		const [, fromH, fromM, toH, toM, dayWord, groupWord, dashToken] = match;
		if (dashToken) {
			dash = lastDay !== null && !afterTime;
			continue;
		}
		if (dayWord || groupWord) {
			if (afterTime) {
				days = new Set();
				afterTime = false;
			}
			if (groupWord) {
				for (const day of groupWord === 'täglich' ? ALL_DAYS : WEEKDAYS) days.add(day);
				lastDay = null;
			} else {
				const day = dayOf(dayWord);
				if (dash && lastDay !== null) {
					for (let d = lastDay; d <= day; d++) days.add(d as Weekday);
				}
				days.add(day);
				lastDay = day;
			}
			dash = false;
			continue;
		}
		dash = false;
		const from = minutes(fromH, fromM);
		const to = minutes(toH, toM);
		if (from === null || to === null || from >= to) continue;
		slots.push({ days: days.size > 0 ? [...days].sort((a, b) => a - b) : [...WEEKDAYS], from, to });
		afterTime = true;
	}
	return slots;
}

/** Latest results after which a practice is not suggested for a call. */
const NO_CALL_AFTER: readonly ContactResult[] = ['rejected', 'appointment'];

export interface PlannedCall {
	practice: Practice;
	from: number;
	to: number;
	/** The window is open right now. */
	now: boolean;
}

function weekdayOf(date: Date): Weekday {
	return (((date.getDay() + 6) % 7) + 1) as Weekday;
}

/** Practices still worth a call: their latest result is neither a no nor an appointment. */
export function callablePractices(practices: Practice[], attempts: ContactAttempt[]): Practice[] {
	const latest = new Map<string, ContactAttempt>();
	for (const attempt of attempts) {
		const current = latest.get(attempt.practiceId);
		if (!current || attempt.at > current.at) latest.set(attempt.practiceId, attempt);
	}
	return practices.filter((practice) => {
		const result = latest.get(practice.id)?.result;
		return !result || !NO_CALL_AFTER.includes(result);
	});
}

/**
 * Today's phone windows that are still ahead or open, earliest first. Leaves out practices
 * that already said no or gave an appointment.
 */
export function todaysCalls(
	practices: Practice[],
	attempts: ContactAttempt[],
	now: Date = new Date()
): PlannedCall[] {
	const today = weekdayOf(now);
	const minute = now.getHours() * 60 + now.getMinutes();
	const calls: PlannedCall[] = [];
	for (const practice of callablePractices(practices, attempts)) {
		for (const slot of parsePhoneHours(practice.phoneHours)) {
			if (!slot.days.includes(today) || slot.to <= minute) continue;
			calls.push({ practice, from: slot.from, to: slot.to, now: slot.from <= minute });
		}
	}
	return calls.sort((a, b) => a.from - b.from || a.practice.name.localeCompare(b.practice.name));
}

/** "8:00", "13:30": minutes after midnight as a clock time. */
export function formatClock(minutesAfterMidnight: number): string {
	const h = Math.floor(minutesAfterMidnight / 60);
	const m = minutesAfterMidnight % 60;
	return `${h}:${String(m).padStart(2, '0')}`;
}
