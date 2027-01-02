'use client';

import { ShareIcon } from '@/components/Icons';
import { shareFile } from '@/lib/download';
import { t } from '@/lib/i18n';

/**
 * Shown on iPhone when the share menu could not open by itself, because building the file
 * took a moment and the tap "expired". One more tap opens it.
 */
export function ShareAgain({
	file,
	onDone
}: Readonly<{ file: File | null; onDone: (shared: boolean) => void }>) {
	if (!file) return null;
	return (
		<button
			type="button"
			className="button button-primary button-wide"
			onClick={async () => {
				const result = await shareFile(file);
				if (result !== 'needsTap') onDone(result === 'shared');
			}}
		>
			<ShareIcon />
			{t('share.again')}
		</button>
	);
}
