import { describe, expect, it } from 'vitest';
import { HINTS_STORAGE_KEY, clearHintDismissals, dismissHint, readHintDismissals } from './hints';

function memoryStorage(initial: Record<string, string> = {}): Storage {
	const data = new Map(Object.entries(initial));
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

const blocked = {
	getItem() {
		throw new DOMException('blocked', 'SecurityError');
	},
	setItem() {
		throw new DOMException('blocked', 'SecurityError');
	},
	removeItem() {
		throw new DOMException('blocked', 'SecurityError');
	}
} as unknown as Storage;

describe('hint dismissals', () => {
	it('remembers when a hint was put away', () => {
		const storage = memoryStorage();
		const now = new Date('2026-10-08T15:00:00.000Z');
		expect(dismissHint('pause', storage, now)).toEqual({ pause: now.toISOString() });
		dismissHint('export', storage, now);
		expect(readHintDismissals(storage)).toEqual({
			pause: now.toISOString(),
			export: now.toISOString()
		});
	});

	it('ignores broken or foreign values', () => {
		expect(readHintDismissals(memoryStorage({ [HINTS_STORAGE_KEY]: 'kaputt' }))).toEqual({});
		expect(readHintDismissals(memoryStorage({ [HINTS_STORAGE_KEY]: 'null' }))).toEqual({});
		expect(
			readHintDismissals(
				memoryStorage({ [HINTS_STORAGE_KEY]: '{"pause":"gestern","export":3,"other":"x"}' })
			)
		).toEqual({});
	});

	it('forgets everything on request', () => {
		const storage = memoryStorage();
		dismissHint('pause', storage);
		clearHintDismissals(storage);
		expect(readHintDismissals(storage)).toEqual({});
	});

	it('works without storage or with blocked storage', () => {
		expect(readHintDismissals()).toEqual({});
		expect(readHintDismissals(blocked)).toEqual({});
		expect(dismissHint('export', blocked, new Date(0))).toEqual({
			export: new Date(0).toISOString()
		});
		expect(() => clearHintDismissals(blocked)).not.toThrow();
	});
});
