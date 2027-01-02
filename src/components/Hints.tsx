'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Breathing } from '@/components/Breathing';
import { openCapture } from '@/lib/capture';
import { useAttempts, useJourney, usePractices } from '@/lib/data/hooks';
import { openCallbacks, shouldRemindExport, shouldSuggestPause } from '@/lib/domain';
import { dismissHint, readHintDismissals, type HintId } from '@/lib/hints';
import { t } from '@/lib/i18n';
import { readStorage } from '@/lib/storage';

/**
 * Gentle, dismissable hints: a pause after a hard day, a backup after many entries,
 * practices that promised to call back some days ago.
 * "Ausblenden" is remembered on this device: the pause until tomorrow, the backup
 * reminder until ten more entries.
 */
export function Hints() {
	const attempts = useAttempts();
	const journey = useJourney();
	const practices = usePractices();
	const [dismissed, setDismissed] = useState(() => readHintDismissals(readStorage()));
	const [breathing, setBreathing] = useState(false);
	if (!attempts || !journey || !practices) return null;

	const hints: {
		id: HintId;
		text: string;
		link?: { href: string; label: string };
		again?: string[];
		breath?: boolean;
	}[] = [];
	const callbacks = openCallbacks(practices, attempts, new Date(), dismissed.callback);
	if (callbacks.length > 0) {
		hints.push({
			id: 'callback',
			text:
				callbacks.length === 1
					? t('hint.callbackOne', { name: callbacks[0].practice.name })
					: t('hint.callbackMany'),
			again: callbacks.map((entry) => entry.practice.name)
		});
	}
	if (shouldSuggestPause(attempts, new Date(), dismissed.pause)) {
		hints.push({ id: 'pause', text: t('hint.pause'), breath: true });
	}
	if (shouldRemindExport(attempts, journey.lastExportAt, dismissed.export)) {
		hints.push({
			id: 'export',
			text: t('hint.export'),
			link: { href: '/daten/', label: t('hint.exportLink') }
		});
	}

	return hints.map((hint) => (
		<aside key={hint.id} className="notice hint" data-hint={hint.id}>
			<p>{hint.text}</p>
			{hint.again && (
				<ul className="hint-again">
					{hint.again.map((name) => (
						<li key={name}>
							<button
								type="button"
								className="button button-small"
								onClick={() => openCapture({ text: `${name}, ` })}
							>
								{t('contacts.again')}
								<span className={hint.again!.length === 1 ? 'visually-hidden' : undefined}>
									: {name}
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
			{hint.breath && breathing && <Breathing onClose={() => setBreathing(false)} />}
			<p className="hint-actions">
				{hint.breath && !breathing && (
					<button type="button" className="button button-small" onClick={() => setBreathing(true)}>
						{t('breath.start')}
					</button>
				)}
				{hint.link && <Link href={hint.link.href}>{hint.link.label}</Link>}
				<button
					type="button"
					className="button button-quiet"
					onClick={() => setDismissed(dismissHint(hint.id, readStorage()))}
				>
					{t('common.dismiss')}
				</button>
			</p>
		</aside>
	));
}
