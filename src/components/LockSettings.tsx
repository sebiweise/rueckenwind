'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { LockIcon } from '@/components/Icons';
import { t } from '@/lib/i18n';
import {
	isValidPin,
	notifyLockChange,
	readLock,
	removeLock,
	setPin,
	subscribeLock,
	unlockSession
} from '@/lib/lock';
import { readStorage } from '@/lib/storage';

/** Turn the optional app lock (a privacy screen, no encryption) on or off. */
export function LockSettings() {
	const id = useId();
	const active = useSyncExternalStore(
		subscribeLock,
		() => readLock(readStorage()) !== null,
		() => null
	);
	const [open, setOpen] = useState(false);
	const [pin, setPinValue] = useState('');
	const [repeat, setRepeat] = useState('');
	const [message, setMessage] = useState('');

	async function save(event: React.FormEvent) {
		event.preventDefault();
		if (!isValidPin(pin)) return setMessage(t('lock.invalid'));
		if (pin !== repeat) return setMessage(t('lock.mismatch'));
		if (!(await setPin(pin, readStorage()))) return setMessage(t('lock.failed'));
		// Whoever sets the PIN is already in: no lock screen right away.
		unlockSession();
		setOpen(false);
		setPinValue('');
		setRepeat('');
		setMessage(t('lock.on'));
	}

	function turnOff() {
		removeLock(readStorage());
		notifyLockChange();
		setMessage(t('lock.off'));
	}

	if (active === null) return null;

	return (
		<section className="lock-settings" aria-labelledby={`${id}-title`}>
			<h2 id={`${id}-title`} className="group-title">
				{t('lock.settingsTitle')}
			</h2>
			<p className="muted">{t('lock.honest')}</p>
			{active && (
				<button type="button" className="button" onClick={turnOff}>
					<LockIcon />
					{t('lock.turnOff')}
				</button>
			)}
			{!active && !open && (
				<button type="button" className="button" onClick={() => setOpen(true)}>
					<LockIcon />
					{t('lock.turnOn')}
				</button>
			)}
			{!active && open && (
				<form className="form" onSubmit={save}>
					<label htmlFor={`${id}-pin`}>{t('lock.newPin')}</label>
					<input
						id={`${id}-pin`}
						type="password"
						inputMode="numeric"
						autoComplete="new-password"
						pattern="\d*"
						maxLength={8}
						aria-describedby={`${id}-pin-hint`}
						value={pin}
						onChange={(event) => setPinValue(event.target.value)}
					/>
					<p id={`${id}-pin-hint`} className="muted">
						{t('lock.pinHint')}
					</p>
					<label htmlFor={`${id}-repeat`}>{t('lock.repeatPin')}</label>
					<input
						id={`${id}-repeat`}
						type="password"
						inputMode="numeric"
						autoComplete="new-password"
						pattern="\d*"
						maxLength={8}
						value={repeat}
						onChange={(event) => setRepeat(event.target.value)}
					/>
					<div className="confirm-actions">
						<button type="button" className="button" onClick={() => setOpen(false)}>
							{t('common.cancel')}
						</button>
						<button type="submit" className="button button-primary">
							{t('common.save')}
						</button>
					</div>
				</form>
			)}
			<p role="status" aria-live="polite">
				{message}
			</p>
		</section>
	);
}
