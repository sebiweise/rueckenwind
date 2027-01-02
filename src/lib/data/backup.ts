import { z } from 'zod';
import {
	CONTACT_CHANNELS,
	CONTACT_RESULTS,
	PRACTICE_KINDS,
	STAGES,
	type ContactAttempt,
	type JourneyState,
	type Practice
} from '@/lib/domain';
import { localDateStamp } from '@/lib/format';
import { SCHEMA_VERSION, type RueckenwindDb } from './db';
import { clearAll, getJourney } from './repository';

// The CSP forbids eval; without this, zod probes `new Function` and causes a CSP violation report.
z.config({ jitless: true });

export const EXPORT_APP_ID = 'rueckenwind';

const ISO_DATE =
	/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):(\d{2})))?$/;

/**
 * True for an ISO 8601 date (optionally with time and offset) that names a real
 * moment. `Date.parse` would roll e.g. 30 February over to 2 March.
 */
export function isStrictIsoDate(value: string): boolean {
	const match = ISO_DATE.exec(value);
	if (!match) return false;
	const [year, month, day, hour, minute, second, , offsetHour, offsetMinute] = match
		.slice(1)
		.map((part) => Number(part ?? 0));
	const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
	return (
		month >= 1 &&
		month <= 12 &&
		day >= 1 &&
		day <= daysInMonth &&
		hour <= 23 &&
		minute <= 59 &&
		second <= 59 &&
		offsetHour <= 23 &&
		offsetMinute <= 59
	);
}

// Lists and the database index compare dates as strings, so every date is stored as UTC ISO 8601.
// Converting a valid date to UTC keeps the same moment; impossible dates are rejected, not rolled over.
const isoDate = z
	.string()
	.refine(isStrictIsoDate, 'invalid date')
	.transform((value) => new Date(value).toISOString());
// Backups restore stored texts unchanged, even beyond MAX_TEXT_LENGTH: an import never loses data.
const text = z.string();

const practiceSchema = z.object({
	id: z.string().min(1),
	name: text,
	phone: text.optional(),
	phoneHours: text.optional(),
	address: text.optional(),
	kind: z.enum(PRACTICE_KINDS),
	notes: text.optional(),
	createdAt: isoDate
}) satisfies z.ZodType<Practice>;

const attemptSchema = z.object({
	id: z.string().min(1),
	practiceId: z.string().min(1),
	at: isoDate,
	// Optional: backups from older versions do not have it.
	createdAt: isoDate.optional(),
	channel: z.enum(CONTACT_CHANNELS),
	result: z.enum(CONTACT_RESULTS),
	// Kept as stored: older versions allowed more than MAX_WAIT_WEEKS.
	waitTimeWeeks: z.number().nonnegative().finite().optional(),
	rawInput: text.optional(),
	notes: text.optional()
}) satisfies z.ZodType<ContactAttempt>;

const journeySchema = z.object({
	id: z.literal('singleton'),
	currentStage: z.union(STAGES.map((stage) => z.literal(stage))),
	completedSteps: z.array(z.string()),
	displayName: text.optional(),
	schemaVersion: z.number().int(),
	lastExportAt: isoDate.optional()
}) satisfies z.ZodType<JourneyState>;

export const exportSchema = z
	.object({
		app: z.literal(EXPORT_APP_ID),
		schemaVersion: z.number().int().min(1).max(SCHEMA_VERSION),
		exportedAt: isoDate,
		practices: z.array(practiceSchema),
		attempts: z.array(attemptSchema),
		journey: journeySchema
	})
	.refine(
		(data) => {
			const ids = new Set(data.practices.map((practice) => practice.id));
			return data.attempts.every((attempt) => ids.has(attempt.practiceId));
		},
		{ message: 'attempt without practice', path: ['attempts'] }
	)
	.refine(
		(data) =>
			new Set(data.practices.map((practice) => practice.id)).size === data.practices.length &&
			new Set(data.attempts.map((attempt) => attempt.id)).size === data.attempts.length,
		{ message: 'duplicate id' }
	);

export type ExportFile = z.infer<typeof exportSchema>;

export type ImportError = 'too_large' | 'not_json' | 'wrong_app' | 'newer_version' | 'invalid';

/**
 * Largest backup file that is read at all. A real backup with thousands of entries stays far
 * below; a video or archive picked by mistake is refused before it is loaded into memory.
 */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

/** True when a file is too big to be a backup; checked before its text is read. */
export function isTooLargeForImport(size: number): boolean {
	return size > MAX_IMPORT_BYTES;
}

export type ImportResult = { ok: true; data: ExportFile } | { ok: false; error: ImportError };

/** Reads everything from the database into the export format. */
export async function createExport(db: RueckenwindDb, now = new Date()): Promise<ExportFile> {
	const [practices, attempts, journey] = await Promise.all([
		db.practices.orderBy('createdAt').toArray(),
		db.attempts.orderBy('at').toArray(),
		getJourney(db)
	]);
	return {
		app: EXPORT_APP_ID,
		schemaVersion: SCHEMA_VERSION,
		exportedAt: now.toISOString(),
		practices,
		attempts,
		journey
	};
}

/** File name for a backup, e.g. "rueckenwind-2026-10-08.json". */
export function exportFileName(now = new Date()): string {
	return `${EXPORT_APP_ID}-${localDateStamp(now)}.json`;
}

/** Checks a backup file's text. Never throws; tells why a file cannot be used. */
export function parseImport(json: string): ImportResult {
	let raw: unknown;
	try {
		raw = JSON.parse(json);
	} catch {
		return { ok: false, error: 'not_json' };
	}
	if (typeof raw !== 'object' || raw === null || (raw as { app?: unknown }).app !== EXPORT_APP_ID) {
		return { ok: false, error: 'wrong_app' };
	}
	const version = (raw as { schemaVersion?: unknown }).schemaVersion;
	if (typeof version === 'number' && version > SCHEMA_VERSION) {
		return { ok: false, error: 'newer_version' };
	}
	const parsed = exportSchema.safeParse(raw);
	return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'invalid' };
}

/** True when the database already holds data that an import would replace, journey included. */
export async function hasData(db: RueckenwindDb): Promise<boolean> {
	const [practices, attempts, journey] = await Promise.all([
		db.practices.count(),
		db.attempts.count(),
		getJourney(db)
	]);
	return (
		practices + attempts > 0 ||
		journey.completedSteps.length > 0 ||
		journey.currentStage !== 1 ||
		!!journey.displayName
	);
}

/** Replaces all local data with the backup, in one transaction. */
export async function importData(db: RueckenwindDb, data: ExportFile): Promise<void> {
	await db.transaction('rw', db.practices, db.attempts, db.journey, async () => {
		await clearAll(db);
		await db.practices.bulkAdd(data.practices);
		await db.attempts.bulkAdd(data.attempts);
		await db.journey.put({ ...data.journey, schemaVersion: SCHEMA_VERSION });
	});
}
