/*
 * App-Sperre als Sichtschutz für geteilte Geräte. Die PIN wird nur als PBKDF2-Hash in
 * localStorage abgelegt. Die Daten in IndexedDB bleiben unverschlüsselt: Wer technisch
 * versiert ist und das Gerät entsperrt in der Hand hat, kommt trotzdem an sie heran.
 * Deshalb heißt es in der App ehrlich „Sichtschutz“.
 */

export const LOCK_STORAGE_KEY = 'rueckenwind-lock';

/** After this long in the background the app asks for the PIN again. */
export const RELOCK_AFTER_MS = 60_000;

const ITERATIONS = 100_000;

export interface StoredLock {
	salt: string;
	hash: string;
}

/** Four to eight digits. */
export function isValidPin(pin: string): boolean {
	return /^\d{4,8}$/.test(pin);
}

function toBase64(bytes: Uint8Array): string {
	return btoa(String.fromCodePoint(...bytes));
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.from(atob(text), (char) => char.codePointAt(0)!);
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, subtle: SubtleCrypto) {
	const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
		'deriveBits'
	]);
	const bits = await subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
		key,
		256
	);
	return toBase64(new Uint8Array(bits));
}

/** The stored lock, or null when none is set, storage is blocked or the value is broken. */
export function readLock(storage?: Storage): StoredLock | null {
	try {
		const raw: unknown = JSON.parse(storage?.getItem(LOCK_STORAGE_KEY) ?? 'null');
		if (typeof raw !== 'object' || raw === null) return null;
		const { salt, hash } = raw as Record<string, unknown>;
		return typeof salt === 'string' && typeof hash === 'string' ? { salt, hash } : null;
	} catch {
		return null;
	}
}

/** Sets a new PIN. Returns false when the PIN is invalid or storage is blocked. */
export async function setPin(
	pin: string,
	storage?: Storage,
	crypto: Crypto = globalThis.crypto
): Promise<boolean> {
	if (!isValidPin(pin) || !storage) return false;
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const lock: StoredLock = { salt: toBase64(salt), hash: await derive(pin, salt, crypto.subtle) };
	try {
		storage.setItem(LOCK_STORAGE_KEY, JSON.stringify(lock));
		return true;
	} catch {
		return false;
	}
}

/** Whether the PIN matches the stored one. Without a lock every PIN fails. */
export async function checkPin(
	pin: string,
	storage?: Storage,
	subtle: SubtleCrypto = globalThis.crypto.subtle
): Promise<boolean> {
	const lock = readLock(storage);
	if (!lock || !isValidPin(pin)) return false;
	return (await derive(pin, fromBase64(lock.salt), subtle)) === lock.hash;
}

/** Turns the lock off. */
export function removeLock(storage?: Storage): void {
	try {
		storage?.removeItem(LOCK_STORAGE_KEY);
	} catch {
		// Blocked storage holds no lock either.
	}
}

/** Whether the app was in the background long enough to ask for the PIN again. */
export function shouldRelock(hiddenAt: number | null, now: number): boolean {
	return hiddenAt !== null && now - hiddenAt >= RELOCK_AFTER_MS;
}

/*
 * Lock state for the open page, as a small external store for useSyncExternalStore.
 * "Unlocked" lives only in memory: every fresh start asks for the PIN again.
 */
const LOCK_EVENT = 'rueckenwind-lock-change';
let unlocked = false;

function notify(): void {
	globalThis.dispatchEvent?.(new Event(LOCK_EVENT));
}

/** Subscribes to lock changes in this tab and in other tabs. */
export function subscribeLock(callback: () => void): () => void {
	globalThis.addEventListener?.(LOCK_EVENT, callback);
	globalThis.addEventListener?.('storage', callback);
	return () => {
		globalThis.removeEventListener?.(LOCK_EVENT, callback);
		globalThis.removeEventListener?.('storage', callback);
	};
}

/** Whether a lock is set and the PIN has not been entered since the last start or relock. */
export function isLocked(storage?: Storage): boolean {
	return !unlocked && readLock(storage) !== null;
}

/** Marks the page as unlocked, after the right PIN or after setting a new one. */
export function unlockSession(): void {
	unlocked = true;
	notify();
}

/** Asks for the PIN again, e.g. after a minute in the background. */
export function lockSession(): void {
	unlocked = false;
	notify();
}

/** Tells subscribers that the stored lock changed. */
export function notifyLockChange(): void {
	notify();
}
