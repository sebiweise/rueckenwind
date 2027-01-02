'use client';

import { PhoneIcon } from '@/components/Icons';
import { PracticeAvatar } from '@/components/PracticeAvatar';
import { useAttempts, usePractices } from '@/lib/data/hooks';
import { formatClock, todaysCalls } from '@/lib/domain';
import { t } from '@/lib/i18n';

/**
 * Practices that can be reached by phone today, read from their phone hours. Only an offer:
 * no counter, nothing to tick off. Hidden when nothing is open today.
 */
export function TodayCalls() {
	const practices = usePractices();
	const attempts = useAttempts();
	if (!practices || !attempts) return null;
	const calls = todaysCalls(practices, attempts);
	if (calls.length === 0) return null;

	return (
		<section className="card recent today-calls" aria-labelledby="today-calls-title">
			<div className="section-head">
				<h2 id="today-calls-title">{t('calls.title')}</h2>
			</div>
			<ul className="recent-list">
				{calls.map(({ practice, from, to, now }) => (
					<li key={`${practice.id}-${from}`}>
						<PracticeAvatar practice={practice} />
						<span className="recent-text">
							<span className="recent-name">{practice.name}</span>
							<span className="muted">
								{formatClock(from)}–{formatClock(to)}
								{now && ` · ${t('calls.now')}`}
							</span>
						</span>
						{practice.phone && (
							<a
								className="icon-button"
								href={`tel:${practice.phone.replaceAll(/[^\d+]/g, '')}`}
								aria-label={t('calls.call', { name: practice.name })}
							>
								<PhoneIcon />
							</a>
						)}
					</li>
				))}
			</ul>
		</section>
	);
}
