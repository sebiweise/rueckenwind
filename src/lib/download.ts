import { isIos } from '@/lib/install';

/** Saves a blob as a file through a temporary download link. Runs only in the browser. */
export function downloadBlob(blob: Blob, fileName: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * - `shared`: the share menu was used; `cancelled`: it was closed without choosing
 * - `downloaded`: saved through a download link
 * - `needsTap`: the share menu needs a fresh tap (the file took a moment to build);
 *   offer a button that calls `shareFile` again
 */
export type SaveResult = 'shared' | 'cancelled' | 'downloaded' | 'needsTap';

type ShareNavigator = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> &
	Partial<Pick<Navigator, 'share' | 'canShare'>>;

/**
 * On iPhone and iPad a download link opens a preview without a clear way back, above all in
 * the installed app. There the share menu is better: "In Dateien sichern", Mail, AirDrop.
 */
export function prefersShare(nav: ShareNavigator | undefined, file: File): boolean {
	if (!nav?.share || !nav.canShare) return false;
	if (!isIos(nav.userAgent, nav.maxTouchPoints)) return false;
	try {
		return nav.canShare({ files: [file] });
	} catch {
		return false;
	}
}

/** Opens the share menu with the file. Never throws. */
export async function shareFile(
	file: File,
	nav: ShareNavigator | undefined = globalThis.navigator
): Promise<Exclude<SaveResult, 'downloaded'>> {
	try {
		await nav!.share!({ files: [file] });
		return 'shared';
	} catch (error) {
		// No user activation left: building the file took too long.
		if (error instanceof DOMException && error.name === 'NotAllowedError') return 'needsTap';
		return 'cancelled';
	}
}

/** Shares the file where the share menu fits better (iOS), otherwise downloads it. */
export async function saveFile(
	blob: Blob,
	fileName: string,
	{
		nav = globalThis.navigator,
		download = downloadBlob
	}: { nav?: ShareNavigator; download?: typeof downloadBlob } = {}
): Promise<{ result: SaveResult; file: File }> {
	const file = new File([blob], fileName, { type: blob.type });
	if (prefersShare(nav, file)) return { result: await shareFile(file, nav), file };
	download(blob, fileName);
	return { result: 'downloaded', file };
}
