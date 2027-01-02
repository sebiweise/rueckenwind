import { describe, expect, it } from 'vitest';
import {
	LOCK_STORAGE_KEY,
	RELOCK_AFTER_MS,
	checkPin,
	isValidPin,
	readLock,
	removeLock,
	setPin,
	shouldRelock,
	isLocked,
	lockSession,
	unlockSession,
	notifyLockChange,
	subscribeLock
} from '.';

function memoryStorage(): Storage {
	const data = new Map<string, string>();
	return {
		get length() {
			return data.size;
		},
		clear: () => data.clear(),
		getItem: (key) => data.get(key) ?? null,
		key: (index) => [...data.keys()][index] ?? null,
		removeItem: (key) => void data.delete(key),
		setItem: (key, value) => void data.set(key, value)
	};
}

describe('isValidPin', () => {
	it.each([
		['1234', true],
		['12345678', true],
		['123', false],
		['123456789', false],
		['12a4', false],
		['', false]
	])('%s → %s', (pin, valid) => {
		expect(isValidPin(pin)).toBe(valid);
	});
});

describe('setPin and checkPin', () => {
	it('stores only a salted hash and accepts the right PIN', async () => {
		const storage = memoryStorage();
		expect(await setPin('2468', storage)).toBe(true);
		const stored = storage.getItem(LOCK_STORAGE_KEY)!;
		expect(stored).not.toContain('2468');
		expect(readLock(storage)).toEqual({ salt: expect.any(String), hash: expect.any(String) });
		expect(await checkPin('2468', storage)).toBe(true);
		expect(await checkPin('1357', storage)).toBe(false);
		expect(await checkPin('24', storage)).toBe(false);
	});

	it('uses a new salt for each PIN', async () => {
		const a = memoryStorage();
		const b = memoryStorage();
		await setPin('2468', a);
		await setPin('2468', b);
		expect(readLock(a)!.hash).not.toBe(readLock(b)!.hash);
	});

	it('refuses invalid PINs and missing storage', async () => {
		const storage = memoryStorage();
		expect(await setPin('12', storage)).toBe(false);
		expect(await setPin('1234', undefined)).toBe(false);
		expect(readLock(storage)).toBeNull();
	});

	it('reports failure when storage throws', async () => {
		const storage = memoryStorage();
		storage.setItem = () => {
			throw new Error('blocked');
		};
		expect(await setPin('1234', storage)).toBe(false);
	});

	it('fails without a lock', async () => {
		expect(await checkPin('1234', memoryStorage())).toBe(false);
	});
});

describe('readLock and removeLock', () => {
	it('ignores broken values', () => {
		const storage = memoryStorage();
		storage.setItem(LOCK_STORAGE_KEY, '{broken');
		expect(readLock(storage)).toBeNull();
		storage.setItem(LOCK_STORAGE_KEY, '{"salt":1}');
		expect(readLock(storage)).toBeNull();
		storage.setItem(LOCK_STORAGE_KEY, '"text"');
		expect(readLock(storage)).toBeNull();
		expect(readLock(undefined)).toBeNull();
	});

	it('turns the lock off', async () => {
		const storage = memoryStorage();
		await setPin('1234', storage);
		removeLock(storage);
		expect(readLock(storage)).toBeNull();
		expect(() => removeLock(undefined)).not.toThrow();
		storage.removeItem = () => {
			throw new Error('blocked');
		};
		expect(() => removeLock(storage)).not.toThrow();
	});
});

describe('shouldRelock', () => {
	it('asks again only after a minute in the background', () => {
		expect(shouldRelock(null, 10_000_000)).toBe(false);
		expect(shouldRelock(0, RELOCK_AFTER_MS - 1)).toBe(false);
		expect(shouldRelock(0, RELOCK_AFTER_MS)).toBe(true);
	});
});

describe('session lock state', () => {
	it('is locked while a lock is set and the PIN was not entered', async () => {
		const storage = memoryStorage();
		expect(isLocked(storage)).toBe(false);
		await setPin('1234', storage);
		lockSession();
		expect(isLocked(storage)).toBe(true);
		unlockSession();
		expect(isLocked(storage)).toBe(false);
		lockSession();
		expect(isLocked(storage)).toBe(true);
		notifyLockChange();
		const unsubscribe = subscribeLock(() => {});
		unsubscribe();
	});
});
