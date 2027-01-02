/**
 * Asks the browser to keep this site's data (IndexedDB) instead of clearing it
 * when storage runs low or the site was not opened for a while. Safari, for
 * example, may clear site data after some days without a visit; an installed
 * app and a granted request are exempt. Nothing is sent anywhere.
 *
 * Firefox may show a permission prompt, so this runs only after the person
 * saved something, and at most once per page load.
 */

type StorageManagerLike = Pick<StorageManager, 'persist' | 'persisted'>;

let requested: Promise<boolean> | null = null;

export async function requestPersistentStorage(
	storage: StorageManagerLike | undefined = globalThis.navigator?.storage
): Promise<boolean> {
	if (!storage?.persist || !storage.persisted) return false;
	try {
		if (await storage.persisted()) return true;
		return await storage.persist();
	} catch {
		// Some browsers reject in private mode; the data simply stays as before.
		return false;
	}
}

/** Same as `requestPersistentStorage`, but asks only once per page load. */
export function requestPersistentStorageOnce(): Promise<boolean> {
	requested ??= requestPersistentStorage();
	return requested;
}
