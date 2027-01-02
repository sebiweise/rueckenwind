'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { LockIcon } from '@/components/Icons';
import { askConfirm } from '@/lib/confirm';
import { getDb } from '@/lib/data/db';
import { clearAll } from '@/lib/data/repository';
import { clearHintDismissals } from '@/lib/hints';
import { t } from '@/lib/i18n';
import {
	checkPin,
	isLocked,
	lockSession,
	notifyLockChange,
	readLock,
	removeLock,
	shouldRelock,
	subscribeLock,
	unlockSession
} from '@/lib/lock';
import { readStorage } from '@/lib/storage';

/**
 * Shows the PIN screen instead of the app while the optional lock is active: on start and
 * after a minute in the background. The crisis page always stays open.
 */
export function AppLock({ children }: Readonly<{ children: React.ReactNode }>) {
	const pathname = usePathname();
	const locked = useSyncExternalStore(
		subscribeLock,
		() => isLocked(readStorage()),
		() => false
	);

	useEffect(() => {
		let hiddenAt: number | null = null;
		function onVisibility() {
			if (document.hidden) {
				hiddenAt = Date.now();
				return;
			}
			if (readLock(readStorage()) && shouldRelock(hiddenAt, Date.now())) lockSession();
			hiddenAt = null;
		}
		document.addEventListener('visibilitychange', onVisibility);
		return () => document.removeEventListener('visibilitychange', onVisibility);
	}, []);

	if (locked && !pathname.startsWith('/krise')) {
		return (
			<main>
				<LockScreen />
			</main>
		);
	}
	return children;
}

function LockScreen() {
	const id = useId();
	const [pin, setPin] = useState('');
	const [wrong, setWrong] = useState(false);

	async function unlock(event: React.FormEvent) {
		event.preventDefault();
		if (await checkPin(pin, readStorage())) {
			unlockSession();
		} else {
			setWrong(true);
			setPin('');
		}
	}

	async function reset() {
		if (!(await askConfirm(t('lock.resetConfirm'), t('data.deleteConfirmButton')))) return;
		await clearAll(getDb());
		clearHintDismissals(readStorage());
		removeLock(readStorage());
		notifyLockChange();
	}

	return (
		<section className="app-lock" aria-labelledby={`${id}-title`}>
			<span className="app-lock-icon" aria-hidden="true">
				<LockIcon />
			</span>
			<h1 id={`${id}-title`}>{t('lock.title')}</h1>
			<form className="form" onSubmit={unlock}>
				<label htmlFor={`${id}-pin`}>{t('lock.pin')}</label>
				<input
					id={`${id}-pin`}
					type="password"
					inputMode="numeric"
					autoComplete="off"
					pattern="\d*"
					maxLength={8}
					value={pin}
					aria-describedby={wrong ? `${id}-wrong` : undefined}
					onChange={(event) => setPin(event.target.value)}
				/>
				<p id={`${id}-wrong`} className="muted" role="status" aria-live="polite">
					{wrong ? t('lock.wrong') : ''}
				</p>
				<button type="submit" className="button button-primary button-wide">
					{t('lock.unlock')}
				</button>
			</form>
			<details className="app-lock-forgot">
				<summary>{t('lock.forgot')}</summary>
				<p className="muted">{t('lock.forgotText')}</p>
				<button type="button" className="button" onClick={reset}>
					{t('data.delete')}
				</button>
			</details>
		</section>
	);
}
