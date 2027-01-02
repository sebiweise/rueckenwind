'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CONFIRM_EVENT, type ConfirmRequest } from '@/lib/confirm';
import { t } from '@/lib/i18n';

/**
 * The app's own "Bist du sicher?" dialog, opened through `askConfirm()`. "Abbrechen" comes
 * first and gets the focus, so a quick Enter never deletes anything. Escape cancels.
 */
export function ConfirmDialog() {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const pending = useRef<ConfirmRequest | null>(null);
	const [request, setRequest] = useState<ConfirmRequest | null>(null);
	const id = useId();

	useEffect(() => {
		function ask(event: Event) {
			event.preventDefault();
			// A new question replaces an open one; the open one counts as cancelled.
			pending.current?.resolve(false);
			pending.current = (event as CustomEvent<ConfirmRequest>).detail;
			setRequest(pending.current);
			if (!dialogRef.current?.open) dialogRef.current?.showModal();
		}
		globalThis.addEventListener(CONFIRM_EVENT, ask);
		return () => globalThis.removeEventListener(CONFIRM_EVENT, ask);
	}, []);

	function finish(confirmed: boolean) {
		const current = pending.current;
		pending.current = null;
		current?.resolve(confirmed);
		if (dialogRef.current?.open) dialogRef.current.close();
	}

	return (
		<dialog
			ref={dialogRef}
			className="capture confirm"
			aria-labelledby={`${id}-message`}
			onClose={() => finish(false)}
		>
			<p id={`${id}-message`} className="confirm-message">
				{request?.message}
			</p>
			<div className="confirm-actions">
				<button type="button" className="button" onClick={() => finish(false)}>
					{t('common.cancel')}
				</button>
				<button type="button" className="button button-primary" onClick={() => finish(true)}>
					{request?.confirmLabel}
				</button>
			</div>
		</dialog>
	);
}
