'use client';

import { useId, useState } from 'react';
import { ShareAgain } from '@/components/ShareAgain';
import { ChevronRightIcon, DownloadIcon, TrashIcon, UploadIcon } from '@/components/Icons';
import { askConfirm } from '@/lib/confirm';
import { getDb } from '@/lib/data/db';
import { useJourney } from '@/lib/data/hooks';
import { requestPersistentStorageOnce } from '@/lib/data/persist';
import { clearAll, updateJourney } from '@/lib/data/repository';
import { saveFile } from '@/lib/download';
import { formatDate } from '@/lib/format';
import { clearHintDismissals } from '@/lib/hints';
import { t } from '@/lib/i18n';
import { notifyLockChange, removeLock } from '@/lib/lock';
import { readStorage } from '@/lib/storage';

// Export and import need zod; loading them on demand keeps it out of every page's first load.
const loadBackup = () => import('@/lib/data/backup');

/** Backup as a file, restore from a file, delete everything. Nothing leaves the device. */
export function DataSettings() {
	const [message, setMessage] = useState('');
	const [pending, setPending] = useState<File | null>(null);
	const journey = useJourney();
	const id = useId();

	async function exportFile() {
		try {
			const { createExport, exportFileName } = await loadBackup();
			const db = getDb();
			const now = new Date();
			const data = await createExport(db, now);
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
			const { result, file } = await saveFile(blob, exportFileName(now));
			setPending(result === 'needsTap' ? file : null);
			// A closed share menu saved nothing, so the backup reminder stays.
			if (result === 'cancelled' || result === 'needsTap') {
				setMessage(t(result === 'needsTap' ? 'share.ready' : 'data.exportCancelled'));
				return;
			}
			await updateJourney(db, { lastExportAt: now.toISOString() });
			setMessage(t('data.exported'));
		} catch {
			setMessage(t('data.exportFailed'));
		}
	}

	async function importFile(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = '';
		if (!file) return;
		try {
			const { hasData, importData, isTooLargeForImport, parseImport } = await loadBackup();
			if (isTooLargeForImport(file.size)) {
				setMessage(t('data.importError.too_large'));
				return;
			}
			const parsed = parseImport(await file.text());
			if (!parsed.ok) {
				setMessage(t(`data.importError.${parsed.error}`));
				return;
			}
			const db = getDb();
			if (
				(await hasData(db)) &&
				!(await askConfirm(t('data.importConfirm'), t('data.importConfirmButton')))
			) {
				setMessage(t('data.importCancelled'));
				return;
			}
			await importData(db, parsed.data);
			setMessage(t('data.imported'));
			void requestPersistentStorageOnce();
		} catch {
			// The import runs in one transaction, so a failure leaves the old data in place.
			setMessage(t('data.importFailed'));
		}
	}

	async function deleteAll() {
		if (!(await askConfirm(t('data.deleteConfirm'), t('data.deleteConfirmButton')))) return;
		try {
			await clearAll(getDb());
			clearHintDismissals(readStorage());
			removeLock(readStorage());
			notifyLockChange();
			setMessage(t('data.deleted'));
		} catch {
			setMessage(t('data.deleteFailed'));
		}
	}

	let lastExport = '';
	if (journey) {
		lastExport = journey.lastExportAt
			? t('data.lastExport', { date: formatDate(journey.lastExportAt) })
			: t('data.neverExported');
	}

	return (
		<section id="daten" aria-labelledby={`${id}-title`}>
			<h2 id={`${id}-title`} className="group-title">
				{t('data.groupTitle')}
			</h2>
			<p className="toast toast-inline" role="status" aria-live="polite">
				{message}
			</p>
			<ShareAgain
				file={pending}
				onDone={async (shared) => {
					setPending(null);
					if (!shared) {
						setMessage(t('data.exportCancelled'));
						return;
					}
					await updateJourney(getDb(), { lastExportAt: new Date().toISOString() });
					setMessage(t('data.exported'));
				}}
			/>
			<ul className="rows">
				<li>
					<button type="button" className="row" onClick={exportFile}>
						<span className="row-icon">
							<DownloadIcon />
						</span>
						<span className="row-text">
							{t('data.export')}
							<small>{lastExport || t('data.exportText')}</small>
						</span>
						<ChevronRightIcon className="icon row-chevron" />
					</button>
				</li>
				<li>
					<label className="row file-button">
						<span className="row-icon">
							<UploadIcon />
						</span>
						<span className="row-text">
							{t('data.import')}
							<small>{t('data.importText')}</small>
						</span>
						<ChevronRightIcon className="icon row-chevron" />
						<input
							type="file"
							accept="application/json,.json"
							className="visually-hidden"
							onChange={importFile}
						/>
					</label>
				</li>
				<li>
					<button type="button" className="row row-quiet" onClick={deleteAll}>
						<span className="row-icon">
							<TrashIcon />
						</span>
						<span className="row-text">
							{t('data.delete')}
							<small>{t('data.deleteText')}</small>
						</span>
						<ChevronRightIcon className="icon row-chevron" />
					</button>
				</li>
			</ul>
		</section>
	);
}
