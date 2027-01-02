'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
	CalendarIcon,
	CheckCircleIcon,
	ClockIcon,
	CloseIcon,
	ListIcon,
	PhoneIcon
} from '@/components/Icons';
import { CAPTURE_EVENT, type CaptureRequest } from '@/lib/capture';
import { getDb } from '@/lib/data/db';
import { usePractices } from '@/lib/data/hooks';
import { requestPersistentStorageOnce } from '@/lib/data/persist';
import { listAttempts, recordContact } from '@/lib/data/repository';
import {
	CONTACT_RESULTS,
	COUNTED_RESULTS,
	MAX_TEXT_LENGTH,
	MAX_WAIT_WEEKS,
	computeProgress,
	parseContactInput,
	type ContactResult,
	type PracticeKind
} from '@/lib/domain';
import {
	formatRelativeDateTime,
	formatWaitTime,
	fromDateTimeLocal,
	toDateTimeLocal
} from '@/lib/format';
import { t } from '@/lib/i18n';

/** Results offered as one-tap buttons, as an alternative to typing. */
const QUICK_RESULTS: [ContactResult, React.ComponentType][] = [
	['not_reached', PhoneIcon],
	['rejected', CloseIcon],
	['waitlist', ListIcon],
	['callback_pending', ClockIcon],
	['appointment', CalendarIcon]
];

/** Below this confidence a chip is marked as unsure and invites a correction. */
const SURE = 0.7;

/**
 * Kind for an entry saved without a practice name. Each such entry gets its own
 * practice of this kind, so it does not count for the proof until the person adds
 * a name and the kind under "Kontakte". An insurer cannot check a nameless request.
 */
const UNNAMED_PRACTICE_KIND: PracticeKind = 'other';

type Editor = 'practice' | 'result' | 'wait' | 'date' | null;

interface Overrides {
	name?: string;
	result?: ContactResult;
	weeks?: number | null;
	at?: string;
}

/**
 * The "Kontakt notieren" sheet: one line of text, parsed locally into chips that can be
 * corrected with a tap, saved with one more. Opened through `openCapture()`.
 */
export function QuickCapture() {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const [text, setText] = useState('');
	const [overrides, setOverrides] = useState<Overrides>({});
	const [editor, setEditor] = useState<Editor>(null);
	const [message, setMessage] = useState('');
	// Relative dates ("gestern") and the default time refer to when the sheet was opened.
	const [openedAt, setOpenedAt] = useState<Date>();
	const practices = usePractices();
	const ids = useId();

	const parsed = useMemo(() => parseContactInput(text, openedAt), [text, openedAt]);
	const name = overrides.name ?? parsed.practiceName?.value ?? '';
	const result = overrides.result ?? parsed.result.value;
	const weeks = overrides.weeks === undefined ? parsed.waitTimeWeeks?.value : overrides.weeks;
	const at = overrides.at ?? parsed.at.value;
	const hasInput = text.trim() !== '' || overrides.result !== undefined;

	const unsure = {
		practice: overrides.name === undefined && (parsed.practiceName?.confidence ?? 0) < SURE,
		result: overrides.result === undefined && parsed.result.confidence < SURE
	};

	useEffect(() => {
		if (!message) return;
		const timer = setTimeout(() => setMessage(''), 8000);
		return () => clearTimeout(timer);
	}, [message]);

	function reset() {
		setText('');
		setOverrides({});
		setEditor(null);
	}

	useEffect(() => {
		function open(event: Event) {
			setOpenedAt(new Date());
			setOverrides({});
			setEditor(null);
			setText((event as CustomEvent<CaptureRequest>).detail?.text ?? '');
			dialogRef.current?.showModal();
		}
		globalThis.addEventListener(CAPTURE_EVENT, open);
		return () => globalThis.removeEventListener(CAPTURE_EVENT, open);
	}, []);

	function close() {
		dialogRef.current?.close();
	}

	async function save(event: React.SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!hasInput) return;
		try {
			const db = getDb();
			const unnamed = name.trim() === '';
			const parsedKind = parsed.practiceKind?.value;
			const { practice, attempt } = await recordContact(db, {
				practiceName: unnamed ? t('capture.unnamedPractice') : name.trim(),
				practiceKind:
					unnamed && (parsedKind === undefined || parsedKind === 'kassenpraxis')
						? UNNAMED_PRACTICE_KIND
						: parsedKind,
				separatePractice: unnamed,
				result,
				at,
				channel: parsed.channel.value,
				waitTimeWeeks: weeks ?? undefined,
				rawInput: text.trim() || undefined
			});
			// A practice counts once and not at all once it gave an appointment,
			// so only say "counts" when the proof count really went up.
			const attempts = await listAttempts(db, practice.id);
			const before = attempts.filter((other) => other.id !== attempt.id);
			const counted =
				computeProgress([practice], attempts).proofCount >
				computeProgress([practice], before).proofCount;
			let saved = t(`capture.saved.${result}`);
			if (counted) saved = t('capture.saved.counts', { result: t(`result.${result}`) });
			else if (unnamed && COUNTED_RESULTS.includes(result)) {
				saved = t('capture.saved.unnamed', { result: t(`result.${result}`) });
			}
			setMessage(saved);
			close();
			void requestPersistentStorageOnce();
		} catch {
			setMessage(t('capture.error'));
		}
	}

	const toggle = (which: Editor) => setEditor((current) => (current === which ? null : which));

	return (
		<>
			<p className="toast" role="status" aria-live="polite">
				{message && (
					<>
						<CheckCircleIcon />
						<span>{message}</span>
					</>
				)}
			</p>

			<dialog ref={dialogRef} className="capture" aria-labelledby={`${ids}-title`} onClose={reset}>
				<form onSubmit={save}>
					<div className="sheet-head">
						<h2 id={`${ids}-title`}>{t('capture.title')}</h2>
						<button
							type="button"
							className="icon-button"
							aria-label={t('common.close')}
							onClick={close}
						>
							<CloseIcon />
						</button>
					</div>

					<label htmlFor={`${ids}-text`}>{t('capture.inputLabel')}</label>
					<input
						id={`${ids}-text`}
						type="text"
						autoComplete="off"
						autoFocus
						enterKeyHint="done"
						maxLength={MAX_TEXT_LENGTH}
						placeholder={t('capture.placeholder')}
						value={text}
						onChange={(event) => setText(event.target.value)}
					/>

					{hasInput && (
						<section className="preview" aria-label={t('capture.preview')}>
							<p className="muted">{t('capture.preview')}</p>
							<ul className="chips">
								<li>
									<Chip
										label={t('capture.practice')}
										value={name || t('capture.unnamedPractice')}
										unsure={unsure.practice}
										expanded={editor === 'practice'}
										onClick={() => toggle('practice')}
									/>
								</li>
								<li>
									<Chip
										label={t('capture.result')}
										value={t(`result.${result}`)}
										unsure={unsure.result}
										expanded={editor === 'result'}
										onClick={() => toggle('result')}
									/>
								</li>
								<li>
									<Chip
										label={t('capture.waitTime')}
										value={weeks ? formatWaitTime(weeks) : t('capture.noWait')}
										expanded={editor === 'wait'}
										onClick={() => toggle('wait')}
									/>
								</li>
								<li>
									<Chip
										label={t('capture.date')}
										value={formatRelativeDateTime(at)}
										expanded={editor === 'date'}
										onClick={() => toggle('date')}
									/>
								</li>
							</ul>

							{editor === 'practice' && (
								<div className="editor">
									<label htmlFor={`${ids}-name`}>{t('capture.practice')}</label>
									<input
										id={`${ids}-name`}
										type="text"
										list={`${ids}-practices`}
										maxLength={MAX_TEXT_LENGTH}
										value={name}
										onChange={(event) =>
											setOverrides((current) => ({ ...current, name: event.target.value }))
										}
									/>
									<datalist id={`${ids}-practices`}>
										{practices?.map((practice) => (
											<option key={practice.id} value={practice.name} />
										))}
									</datalist>
								</div>
							)}

							{editor === 'result' && (
								<fieldset className="editor options">
									<legend>{t('capture.result')}</legend>
									{CONTACT_RESULTS.map((option) => (
										<label key={option} className="option">
											<input
												type="radio"
												name={`${ids}-result`}
												checked={result === option}
												onChange={() => {
													setOverrides((current) => ({ ...current, result: option }));
													setEditor(null);
												}}
											/>
											{t(`result.${option}`)}
										</label>
									))}
								</fieldset>
							)}

							{editor === 'wait' && (
								<div className="editor">
									<label htmlFor={`${ids}-weeks`}>{t('capture.weeksInput')}</label>
									<input
										id={`${ids}-weeks`}
										type="number"
										inputMode="numeric"
										min={0}
										max={MAX_WAIT_WEEKS}
										value={weeks ?? ''}
										onChange={(event) =>
											setOverrides((current) => ({
												...current,
												weeks:
													event.target.value === ''
														? null
														: Math.min(Math.max(Number(event.target.value), 0), MAX_WAIT_WEEKS)
											}))
										}
									/>
								</div>
							)}

							{editor === 'date' && (
								<div className="editor">
									<label htmlFor={`${ids}-date`}>{t('capture.date')}</label>
									<input
										id={`${ids}-date`}
										type="datetime-local"
										value={toDateTimeLocal(at)}
										onChange={(event) => {
											const value = fromDateTimeLocal(event.target.value);
											if (value) setOverrides((current) => ({ ...current, at: value }));
										}}
									/>
								</div>
							)}
						</section>
					)}

					<fieldset className="quick-buttons">
						<legend>{t('capture.quickLabel')}</legend>
						{QUICK_RESULTS.map(([quick, Icon]) => (
							<button
								key={quick}
								type="button"
								className="button choice"
								aria-pressed={overrides.result === quick}
								onClick={() =>
									setOverrides((current) => ({
										...current,
										result: current.result === quick ? undefined : quick
									}))
								}
							>
								<Icon />
								{t(`result.${quick}`)}
							</button>
						))}
					</fieldset>

					<div className="sheet-actions">
						<button type="submit" className="button button-primary" disabled={!hasInput}>
							{t('common.save')}
						</button>
					</div>
				</form>
			</dialog>
		</>
	);
}

interface ChipProps {
	label: string;
	value: string;
	unsure?: boolean;
	expanded: boolean;
	onClick: () => void;
}

function Chip({ label, value, unsure = false, expanded, onClick }: Readonly<ChipProps>) {
	return (
		<button
			type="button"
			className={unsure ? 'chip chip-unsure' : 'chip'}
			aria-expanded={expanded}
			onClick={onClick}
		>
			<span className="chip-label">{label}</span>
			<span className="chip-value">{value}</span>
			{unsure && <span className="chip-hint">{t('capture.unsure')}</span>}
		</button>
	);
}
