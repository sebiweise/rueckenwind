'use client';

import { useEffect, useState } from 'react';
import { breathPhase, type BreathPhase } from '@/lib/breathing';
import { t } from '@/lib/i18n';

/**
 * A one-minute breathing pause, fully offline. A circle grows and shrinks with the breath;
 * with reduced motion it is hidden and only the words change.
 */
export function Breathing({ onClose }: Readonly<{ onClose: () => void }>) {
	const [start, setStart] = useState(() => Date.now());
	// 'ready' draws the small circle first, so the first breath in is animated too.
	const [phase, setPhase] = useState<BreathPhase | 'ready'>('ready');

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout>;
		const tick = () => {
			const next = breathPhase(Date.now() - start);
			setPhase(next.phase);
			if (next.phase !== 'done') timer = setTimeout(tick, next.remainingMs);
		};
		timer = setTimeout(tick, 50);
		return () => clearTimeout(timer);
	}, [start]);

	const label =
		phase === 'in' || phase === 'ready'
			? t('breath.in')
			: phase === 'out'
				? t('breath.out')
				: t('breath.done');

	return (
		<div className="breathing">
			<p className="muted">{t('breath.intro')}</p>
			<div className="breath-stage" aria-hidden="true">
				<span className="breath-circle" data-phase={phase} />
			</div>
			<p className="breath-label">{label}</p>
			<p className="hint-actions">
				{phase === 'done' && (
					<button
						type="button"
						className="button button-small"
						onClick={() => setStart(Date.now())}
					>
						{t('breath.again')}
					</button>
				)}
				<button type="button" className="button button-quiet" onClick={onClose}>
					{t('breath.stop')}
				</button>
			</p>
		</div>
	);
}
