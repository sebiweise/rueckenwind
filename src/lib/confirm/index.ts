/**
 * Asks before something cannot be undone, in the app's own dialog (ConfirmDialog) instead
 * of the browser's `confirm()`, whose box shows the web address and ignores the colours.
 */
export const CONFIRM_EVENT = 'rueckenwind:confirm';

export interface ConfirmRequest {
	message: string;
	/** Label of the button that goes ahead, e.g. "Löschen". */
	confirmLabel: string;
	resolve: (confirmed: boolean) => void;
}

/**
 * Resolves with true when the person goes ahead. Where no ConfirmDialog is on the page,
 * the browser's own dialog asks instead, so the question is never skipped.
 */
export function askConfirm(
	message: string,
	confirmLabel: string,
	{
		target = globalThis as unknown as EventTarget,
		fallback = (text: string) => globalThis.confirm(text)
	}: { target?: EventTarget; fallback?: (text: string) => boolean } = {}
): Promise<boolean> {
	return new Promise((resolve) => {
		const event = new CustomEvent<ConfirmRequest>(CONFIRM_EVENT, {
			detail: { message, confirmLabel, resolve },
			cancelable: true
		});
		// The dialog calls preventDefault() when it takes the question.
		if (target.dispatchEvent(event)) resolve(fallback(message));
	});
}
