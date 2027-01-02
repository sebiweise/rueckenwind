import { describe, expect, it, vi } from 'vitest';
import { CONFIRM_EVENT, askConfirm, type ConfirmRequest } from './index';

describe('askConfirm', () => {
	it('hands the question to the dialog and resolves with its answer', async () => {
		const target = new EventTarget();
		target.addEventListener(CONFIRM_EVENT, (event) => {
			event.preventDefault();
			const { detail } = event as CustomEvent<ConfirmRequest>;
			expect(detail).toMatchObject({ message: 'Wirklich?', confirmLabel: 'Löschen' });
			detail.resolve(true);
		});
		const fallback = vi.fn(() => false);
		await expect(askConfirm('Wirklich?', 'Löschen', { target, fallback })).resolves.toBe(true);
		expect(fallback).not.toHaveBeenCalled();
	});

	it('falls back to the browser dialog when no dialog is on the page', async () => {
		const fallback = vi.fn(() => false);
		await expect(
			askConfirm('Wirklich?', 'Löschen', { target: new EventTarget(), fallback })
		).resolves.toBe(false);
		expect(fallback).toHaveBeenCalledWith('Wirklich?');
	});
});
