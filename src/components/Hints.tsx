'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAttempts, useJourney } from '@/lib/data/hooks';
import { shouldRemindExport, shouldSuggestPause } from '@/lib/domain';
import { dismissHint, readHintDismissals, type HintId } from '@/lib/hints';
import { t } from '@/lib/i18n';
import { readStorage } from '@/lib/storage';

/**
 * Gentle, dismissable hints: a pause after a hard day, a backup after many entries.
 * "Ausblenden" is remembered on this device: the pause until tomorrow, the backup
 * reminder until ten more entries.
 */
export function Hints() {
	const attempts = useAttempts();
	const journey = useJourney();
	const [dismissed, setDismissed] = useState(() => readHintDismissals(readStorage()));
	if (!attempts || !journey) return null;

	const hints: { id: HintId; text: string; link?: { href: string; label: string } }[] = [];
	if (shouldSuggestPause(attempts, new Date(), dismissed.pause)) {
		hints.push({ id: 'pause', text: t('hint.pause') });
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
			<p className="hint-actions">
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
