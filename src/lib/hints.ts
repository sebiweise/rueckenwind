/*
 * Remembers on this device when a gentle hint was put away ("Ausblenden"), so it does
 * not come back on every visit. Only dates are stored, nothing about contacts.
 */

export const HINTS_STORAGE_KEY = 'rueckenwind-hints';

export type HintId = 'pause' | 'export' | 'callback';

/** When each hint was last put away, as ISO 8601. */
export type HintDismissals = Partial<Record<HintId, string>>;

const HINT_IDS: readonly HintId[] = ['pause', 'export', 'callback'];

/** Reads the stored dismissals. Blocked storage or a broken value count as none. */
export function readHintDismissals(storage?: Storage): HintDismissals {
	try {
		const raw: unknown = JSON.parse(storage?.getItem(HINTS_STORAGE_KEY) ?? '{}');
		if (typeof raw !== 'object' || raw === null) return {};
		const result: HintDismissals = {};
		for (const id of HINT_IDS) {
			const value = (raw as Record<string, unknown>)[id];
			if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) result[id] = value;
		}
		return result;
	} catch {
		return {};
	}
}

/** Notes that a hint was put away now and returns all dismissals. */
export function dismissHint(id: HintId, storage?: Storage, now = new Date()): HintDismissals {
	const next = { ...readHintDismissals(storage), [id]: now.toISOString() };
	try {
		storage?.setItem(HINTS_STORAGE_KEY, JSON.stringify(next));
	} catch {
		// Storage can be blocked (private mode); the hint then stays hidden for this page only.
	}
	return next;
}

/** Forgets every dismissal, e.g. when all data is deleted. */
export function clearHintDismissals(storage?: Storage): void {
	try {
		storage?.removeItem(HINTS_STORAGE_KEY);
	} catch {
		// Nothing to do when storage is blocked.
	}
}
