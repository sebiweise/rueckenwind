import type { ContactAttempt, Practice } from './types';

/** Days after "Rückruf versprochen" without any newer contact before the app gently asks. */
export const CALLBACK_REMINDER_AFTER_DAYS = 3;

/** At most this many open callbacks are shown at once, oldest first. */
export const MAX_CALLBACK_REMINDERS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface OpenCallback {
	practice: Practice;
	/** The attempt with the promised callback. */
	attempt: ContactAttempt;
	/** When the reminder became due (ISO 8601). */
	dueAt: string;
}

/**
 * Practices whose latest contact is a promised callback that is a few days old. A newer
 * attempt of any kind (also "nicht erreicht") closes it. Once the reminders were put away
 * (`dismissedAt`), only callbacks that became due after that come back. No push, no counter.
 */
export function openCallbacks(
	practices: Practice[],
	attempts: ContactAttempt[],
	now: Date = new Date(),
	dismissedAt?: string
): OpenCallback[] {
	const latest = new Map<string, ContactAttempt>();
	for (const attempt of attempts) {
		const current = latest.get(attempt.practiceId);
		if (!current || attempt.at > current.at) latest.set(attempt.practiceId, attempt);
	}
	const dismissed = dismissedAt ? Date.parse(dismissedAt) : -Infinity;
	const result: OpenCallback[] = [];
	for (const practice of practices) {
		const attempt = latest.get(practice.id);
		if (attempt?.result !== 'callback_pending') continue;
		const due = Date.parse(attempt.at) + CALLBACK_REMINDER_AFTER_DAYS * DAY_MS;
		if (due > now.getTime() || due <= dismissed) continue;
		result.push({ practice, attempt, dueAt: new Date(due).toISOString() });
	}
	return result.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, MAX_CALLBACK_REMINDERS);
}
