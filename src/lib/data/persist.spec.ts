import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from './persist';

function storage(persisted: boolean, grant: boolean) {
	return {
		persisted: vi.fn(async () => persisted),
		persist: vi.fn(async () => grant)
	};
}

describe('requestPersistentStorage', () => {
	it('asks the browser when the data is not yet persistent', async () => {
		const manager = storage(false, true);
		await expect(requestPersistentStorage(manager)).resolves.toBe(true);
		expect(manager.persist).toHaveBeenCalledOnce();
	});

	it('does not ask again when the data is already persistent', async () => {
		const manager = storage(true, true);
		await expect(requestPersistentStorage(manager)).resolves.toBe(true);
		expect(manager.persist).not.toHaveBeenCalled();
	});

	it('reports a refusal', async () => {
		await expect(requestPersistentStorage(storage(false, false))).resolves.toBe(false);
	});

	it('does nothing without the Storage API', async () => {
		await expect(requestPersistentStorage(undefined)).resolves.toBe(false);
		await expect(requestPersistentStorage({} as never)).resolves.toBe(false);
	});

	it('never throws, e.g. in private mode', async () => {
		const manager = {
			persisted: vi.fn(async () => false),
			persist: vi.fn(async () => {
				throw new DOMException('blocked', 'SecurityError');
			})
		};
		await expect(requestPersistentStorage(manager)).resolves.toBe(false);
	});
});
