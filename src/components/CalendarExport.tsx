'use client';

import { useState } from 'react';
import { ShareAgain } from '@/components/ShareAgain';
import { saveFile } from '@/lib/download';
import {
	buildPhoneHoursCalendar,
	calendarFileName,
	type ContactAttempt,
	type Practice
} from '@/lib/domain';
import { APP_NAME } from '@/lib/config';
import { t } from '@/lib/i18n';

/**
 * Phone hours as a calendar file (.ics) with weekly repeating events. Built on the device;
 * the file only leaves it when the person shares it. Hidden when no phone hours can be read.
 */
export function CalendarExport({
	practices,
	attempts
}: Readonly<{ practices: Practice[]; attempts: ContactAttempt[] }>) {
	const [status, setStatus] = useState('');
	const [pending, setPending] = useState<File | null>(null);
	const texts = { summary: t('calendar.summary'), product: APP_NAME };
	if (!buildPhoneHoursCalendar(practices, attempts, texts)) return null;

	async function save() {
		const now = new Date();
		const ics = buildPhoneHoursCalendar(practices, attempts, texts, now);
		if (!ics) return;
		const blob = new Blob([ics], { type: 'text/calendar' });
		const { result, file } = await saveFile(blob, calendarFileName(now));
		setPending(result === 'needsTap' ? file : null);
		setStatus(t(result === 'needsTap' ? 'share.ready' : 'calendar.saved'));
	}

	return (
		<div className="calendar-export">
			<button type="button" className="button" onClick={save}>
				{t('calendar.button')}
			</button>
			<p className="muted">{t('calendar.hint')}</p>
			<ShareAgain file={pending} onDone={() => setPending(null)} />
			<p role="status" aria-live="polite">
				{status}
			</p>
		</div>
	);
}
