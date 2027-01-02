'use client';

import { createContext, useContext, useEffect, useId, useState } from 'react';
import { CalendarExport } from '@/components/CalendarExport';
import { ChevronIcon, ClockIcon, MoreIcon, PhoneIcon, PlusIcon } from '@/components/Icons';
import { PracticeAvatar } from '@/components/PracticeAvatar';
import { openCapture } from '@/lib/capture';
import { askConfirm } from '@/lib/confirm';
import { getDb } from '@/lib/data/db';
import { useAttempts, usePractices } from '@/lib/data/hooks';
import { requestPersistentStorageOnce } from '@/lib/data/persist';
import {
	createPractice,
	deleteAttempt,
	deletePractice,
	updateAttempt,
	updatePractice
} from '@/lib/data/repository';
import {
	CONTACT_CHANNELS,
	CONTACT_RESULTS,
	MAX_TEXT_LENGTH,
	MAX_WAIT_WEEKS,
	PRACTICE_KINDS,
	computeProgress,
	type ContactAttempt,
	type ContactChannel,
	type ContactResult,
	type Practice,
	type PracticeKind
} from '@/lib/domain';
import {
	formatDateTime,
	formatRelativeDateTime,
	formatWaitTime,
	fromDateTimeLocal,
	toDateTimeLocal
} from '@/lib/format';
import { t } from '@/lib/i18n';

/**
 * Tells the person when saving or deleting failed (full storage, private mode, blocked
 * database). Forms stay open then, so nothing typed gets lost.
 */
const ReportError = createContext<() => void>(() => undefined);

/** Practices with their contact attempts; practices with recent contact first. */
export function ContactsView() {
	const practices = usePractices();
	const attempts = useAttempts();
	const [error, setError] = useState('');

	useEffect(() => {
		if (!error) return;
		const timer = setTimeout(() => setError(''), 8000);
		return () => clearTimeout(timer);
	}, [error]);

	if (!practices || !attempts) return <p className="muted">{t('common.loading')}</p>;

	const latest = new Map<string, string>();
	for (const attempt of attempts) {
		if (!latest.has(attempt.practiceId)) latest.set(attempt.practiceId, attempt.at);
	}
	const sorted = [...practices].sort((a, b) =>
		(latest.get(b.id) ?? b.createdAt).localeCompare(latest.get(a.id) ?? a.createdAt)
	);

	const progress = computeProgress(practices, attempts);

	return (
		<ReportError.Provider value={() => setError(t('contacts.error'))}>
			<p className="toast toast-inline" role="status" aria-live="polite">
				{error}
			</p>
			{practices.length > 0 && (
				<dl className="stats">
					<div>
						<dt>{t('contacts.statPractices')}</dt>
						<dd>{practices.length}</dd>
					</div>
					<div>
						<dt>{t('contacts.statProof')}</dt>
						<dd>{progress.proofCount}</dd>
					</div>
					<div>
						<dt>
							{progress.byResult.appointment === 1
								? t('contacts.statAppointment')
								: t('contacts.statAppointments')}
						</dt>
						<dd>{progress.byResult.appointment}</dd>
					</div>
				</dl>
			)}

			{sorted.length === 0 ? (
				<p className="empty">{t('contacts.empty')}</p>
			) : (
				<ul className="practice-list">
					{sorted.map((practice) => (
						<li key={practice.id}>
							<PracticeCard
								practice={practice}
								attempts={attempts
									.filter((attempt) => attempt.practiceId === practice.id)
									.sort((a, b) => b.at.localeCompare(a.at))}
							/>
						</li>
					))}
				</ul>
			)}

			<details className="add-practice">
				<summary className="button">
					<PlusIcon />
					{t('contacts.add')}
				</summary>
				<PracticeForm
					onSave={async (values) => {
						await createPractice(getDb(), values);
						void requestPersistentStorageOnce();
					}}
				/>
			</details>

			<CalendarExport practices={practices} attempts={attempts} />
		</ReportError.Provider>
	);
}

type PracticeValues = Pick<
	Practice,
	'name' | 'kind' | 'phone' | 'phoneHours' | 'address' | 'notes'
>;

function PracticeForm({
	initial,
	onSave,
	onCancel
}: Readonly<{
	initial?: Practice;
	onSave: (values: PracticeValues) => Promise<void>;
	onCancel?: () => void;
}>) {
	const id = useId();
	const reportError = useContext(ReportError);
	const empty = { name: '', kind: 'kassenpraxis' as PracticeKind };
	const [values, setValues] = useState<PracticeValues>(initial ?? empty);
	const set = (field: keyof PracticeValues) => (event: { target: { value: string } }) =>
		setValues((current) => ({ ...current, [field]: event.target.value }));

	return (
		<form
			className="form"
			onSubmit={async (event) => {
				event.preventDefault();
				if (!values.name.trim()) return;
				try {
					await onSave({ ...values, name: values.name.trim() });
				} catch {
					reportError();
					return;
				}
				if (!initial) setValues(empty);
			}}
		>
			<label htmlFor={`${id}-name`}>{t('contacts.name')}</label>
			<input
				id={`${id}-name`}
				value={values.name}
				onChange={set('name')}
				autoComplete="off"
				maxLength={MAX_TEXT_LENGTH}
			/>

			<label htmlFor={`${id}-kind`}>{t('contacts.kind')}</label>
			<select id={`${id}-kind`} value={values.kind} onChange={set('kind')}>
				{PRACTICE_KINDS.map((kind) => (
					<option key={kind} value={kind}>
						{t(`kind.${kind}`)}
					</option>
				))}
			</select>

			<label htmlFor={`${id}-phone`}>{t('contacts.phone')}</label>
			<input
				id={`${id}-phone`}
				type="tel"
				value={values.phone ?? ''}
				onChange={set('phone')}
				autoComplete="off"
				maxLength={MAX_TEXT_LENGTH}
			/>

			<label htmlFor={`${id}-hours`}>{t('contacts.phoneHours')}</label>
			<input
				id={`${id}-hours`}
				value={values.phoneHours ?? ''}
				onChange={set('phoneHours')}
				placeholder={t('contacts.phoneHoursHint')}
				maxLength={MAX_TEXT_LENGTH}
			/>

			<label htmlFor={`${id}-address`}>{t('contacts.address')}</label>
			<input
				id={`${id}-address`}
				value={values.address ?? ''}
				onChange={set('address')}
				maxLength={MAX_TEXT_LENGTH}
			/>

			<label htmlFor={`${id}-notes`}>{t('contacts.notes')}</label>
			<textarea
				id={`${id}-notes`}
				value={values.notes ?? ''}
				onChange={set('notes')}
				rows={2}
				maxLength={MAX_TEXT_LENGTH}
			/>

			<div className="actions">
				<button type="submit" className="button button-primary">
					{t('common.save')}
				</button>
				{onCancel && (
					<button type="button" className="button" onClick={onCancel}>
						{t('common.cancel')}
					</button>
				)}
			</div>
		</form>
	);
}

function PracticeCard({
	practice,
	attempts
}: Readonly<{ practice: Practice; attempts: ContactAttempt[] }>) {
	const [editing, setEditing] = useState(false);
	const reportError = useContext(ReportError);
	const titleId = useId();
	const latest = attempts[0];
	const showKind = practice.kind !== 'kassenpraxis' && practice.kind !== 'tss';

	return (
		<article className="card practice" aria-labelledby={titleId}>
			<div className="practice-head">
				<PracticeAvatar practice={practice} />
				<div className="practice-title">
					<h2 id={titleId}>{practice.name}</h2>
					<p className="muted">
						{latest ? formatRelativeDateTime(latest.at) : t('contacts.noAttempts')}
						{attempts.length > 1 && ` · ${t('contacts.attemptCount', { count: attempts.length })}`}
					</p>
				</div>
				<PracticeMenu
					name={practice.name}
					onEdit={() => setEditing(true)}
					onDelete={async () => {
						if (await askConfirm(t('contacts.deletePracticeConfirm'), t('common.delete'))) {
							await deletePractice(getDb(), practice.id).catch(reportError);
						}
					}}
				/>
			</div>

			{editing ? (
				<PracticeForm
					initial={practice}
					onCancel={() => setEditing(false)}
					onSave={async (values) => {
						await updatePractice(getDb(), practice.id, values);
						setEditing(false);
					}}
				/>
			) : (
				<>
					{(latest || showKind || practice.phone || practice.phoneHours) && (
						<p className="tags">
							{latest && (
								<span className={`result-pill result-${latest.result}`}>
									{t(`result.${latest.result}`)}
									{latest.waitTimeWeeks ? ` · ${formatWaitTime(latest.waitTimeWeeks)}` : ''}
								</span>
							)}
							{showKind && <span className="tag">{t(`kind.${practice.kind}`)}</span>}
							{practice.phoneHours && (
								<span className="tag">
									<ClockIcon />
									<span className="visually-hidden">{t('contacts.phoneHours')}: </span>
									{practice.phoneHours}
								</span>
							)}
							{practice.phone && (
								<a className="tag" href={`tel:${practice.phone.replaceAll(/[^\d+]/g, '')}`}>
									<PhoneIcon />
									{practice.phone}
								</a>
							)}
						</p>
					)}
					{(practice.address || practice.notes) && (
						<p className="muted practice-notes">
							{[practice.address, practice.notes].filter(Boolean).join(' · ')}
						</p>
					)}
				</>
			)}

			{attempts.length > 0 && (
				<details className="history">
					<summary>
						{t('contacts.history', { count: attempts.length })}
						<ChevronIcon />
					</summary>
					<ol className="attempts">
						{attempts.map((attempt) => (
							<li key={attempt.id}>
								<AttemptRow attempt={attempt} />
							</li>
						))}
					</ol>
				</details>
			)}

			<button
				type="button"
				className="button button-small"
				onClick={() => openCapture({ text: `${practice.name}, ` })}
			>
				<PlusIcon />
				{t('contacts.again')}
				<span className="visually-hidden">: {practice.name}</span>
			</button>
		</article>
	);
}

/** Edit and delete live behind a small "…" button, out of the way. */
function PracticeMenu({
	name,
	onEdit,
	onDelete
}: Readonly<{ name: string; onEdit: () => void; onDelete: () => void }>) {
	const [open, setOpen] = useState(false);
	const id = useId();

	return (
		// The div only catches focusout/Escape bubbling up from the native buttons inside; it is not interactive itself.
		<div // NOSONAR(typescript:S6848) delegated handlers, see above
			className="menu"
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
			}}
			onKeyDown={(event) => {
				if (event.key === 'Escape') setOpen(false);
			}}
		>
			<button
				type="button"
				className="icon-button"
				aria-expanded={open}
				aria-controls={id}
				aria-label={t('contacts.actions', { name })}
				onClick={() => setOpen((value) => !value)}
			>
				<MoreIcon />
			</button>
			<div id={id} className="menu-items" hidden={!open}>
				<button
					type="button"
					onClick={() => {
						setOpen(false);
						onEdit();
					}}
				>
					{t('common.edit')}
				</button>
				<button
					type="button"
					onClick={() => {
						setOpen(false);
						onDelete();
					}}
				>
					{t('common.delete')}
				</button>
			</div>
		</div>
	);
}

function AttemptRow({ attempt }: Readonly<{ attempt: ContactAttempt }>) {
	const [editing, setEditing] = useState(false);

	// The form only exists while editing, so it starts from the saved attempt each time.
	if (editing) return <AttemptForm attempt={attempt} onDone={() => setEditing(false)} />;

	return (
		<div className="attempt">
			<p className="attempt-head">
				<strong>{t(`result.${attempt.result}`)}</strong>
				{' · '}
				<time dateTime={attempt.at}>{formatRelativeDateTime(attempt.at)}</time>
				{attempt.waitTimeWeeks ? ` · ${formatWaitTime(attempt.waitTimeWeeks)}` : ''}
			</p>
			{(attempt.notes || attempt.rawInput) && (
				<p className="muted">{attempt.notes || attempt.rawInput}</p>
			)}
			<button
				type="button"
				className="button button-quiet button-small"
				onClick={() => setEditing(true)}
				aria-label={`${t('contacts.editAttempt')}: ${formatDateTime(attempt.at)}`}
			>
				{t('common.edit')}
			</button>
		</div>
	);
}

function AttemptForm({
	attempt,
	onDone
}: Readonly<{ attempt: ContactAttempt; onDone: () => void }>) {
	const id = useId();
	const reportError = useContext(ReportError);
	const [at, setAt] = useState(toDateTimeLocal(attempt.at));
	const [result, setResult] = useState<ContactResult>(attempt.result);
	const [channel, setChannel] = useState<ContactChannel>(attempt.channel);
	const [weeks, setWeeks] = useState(attempt.waitTimeWeeks?.toString() ?? '');
	const [notes, setNotes] = useState(attempt.notes ?? '');

	return (
		<form
			className="form"
			aria-label={t('contacts.editAttempt')}
			onSubmit={async (event) => {
				event.preventDefault();
				try {
					await updateAttempt(getDb(), attempt.id, {
						at: fromDateTimeLocal(at) ?? attempt.at,
						result,
						channel,
						waitTimeWeeks:
							weeks === '' ? undefined : Math.min(Math.max(Number(weeks), 0), MAX_WAIT_WEEKS),
						notes: notes.trim() || undefined
					});
				} catch {
					reportError();
					return;
				}
				onDone();
			}}
		>
			<label htmlFor={`${id}-at`}>{t('capture.date')}</label>
			<input
				id={`${id}-at`}
				type="datetime-local"
				value={at}
				onChange={(event) => setAt(event.target.value)}
			/>
			<label htmlFor={`${id}-result`}>{t('capture.result')}</label>
			<select
				id={`${id}-result`}
				value={result}
				onChange={(event) => setResult(event.target.value as ContactResult)}
			>
				{CONTACT_RESULTS.map((option) => (
					<option key={option} value={option}>
						{t(`result.${option}`)}
					</option>
				))}
			</select>
			<label htmlFor={`${id}-channel`}>{t('contacts.channel')}</label>
			<select
				id={`${id}-channel`}
				value={channel}
				onChange={(event) => setChannel(event.target.value as ContactChannel)}
			>
				{CONTACT_CHANNELS.map((option) => (
					<option key={option} value={option}>
						{t(`channel.${option}`)}
					</option>
				))}
			</select>
			<label htmlFor={`${id}-weeks`}>{t('capture.weeksInput')}</label>
			<input
				id={`${id}-weeks`}
				type="number"
				inputMode="numeric"
				min={0}
				max={MAX_WAIT_WEEKS}
				value={weeks}
				onChange={(event) => setWeeks(event.target.value)}
			/>
			<label htmlFor={`${id}-notes`}>{t('contacts.notes')}</label>
			<textarea
				id={`${id}-notes`}
				value={notes}
				onChange={(event) => setNotes(event.target.value)}
				rows={2}
				maxLength={MAX_TEXT_LENGTH}
			/>
			<div className="actions">
				<button type="submit" className="button button-primary">
					{t('common.save')}
				</button>
				<button type="button" className="button" onClick={onDone}>
					{t('common.cancel')}
				</button>
				<button
					type="button"
					className="button button-quiet"
					onClick={async () => {
						if (await askConfirm(t('contacts.deleteAttemptConfirm'), t('common.delete'))) {
							await deleteAttempt(getDb(), attempt.id).catch(reportError);
						}
					}}
				>
					{t('common.delete')}
				</button>
			</div>
		</form>
	);
}
