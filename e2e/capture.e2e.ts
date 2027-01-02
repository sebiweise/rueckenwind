import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function capture(page: Page, text: string) {
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByLabel('Was ist passiert? Eine Zeile reicht.').fill(text);
}

test('a contact attempt is saved with one tap after typing', async ({ page }) => {
	await page.goto('app/');
	await capture(page, 'Praxis Weber, AB, Warteliste 8 Monate');

	const preview = page.locator('.preview');
	await expect(preview).toContainText('Praxis Weber');
	await expect(preview).toContainText('Warteliste');
	await expect(preview).toContainText('ca. 8 Monate');

	// Tap 1 after typing: save.
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).toHaveText(
		'Warteliste notiert. Das zählt für deinen Nachweis.'
	);
	await expect(page.locator('.progress')).toContainText('1 Nachweis gesammelt');

	await page
		.getByRole('navigation', { name: 'Hauptnavigation' })
		.getByRole('link', { name: 'Kontakte' })
		.click();
	await expect(page.getByRole('heading', { name: 'Praxis Weber' })).toBeVisible();
	await expect(page.locator('.attempt')).toContainText('Warteliste');
});

test('chips can be corrected with a tap', async ({ page }) => {
	await page.goto('app/');
	await capture(page, 'Dr. Koch blabla');
	const resultChip = page.locator('.chip', { hasText: 'Ergebnis' });
	await expect(resultChip).toContainText('Sonstiges');
	await expect(resultChip).toContainText('unsicher');

	// Tap 1: open the result, tap 2: pick "Absage", tap 3: save.
	await resultChip.click();
	await page.getByRole('radio', { name: 'Absage' }).click();
	await expect(resultChip).toContainText('Absage');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).toHaveText(
		'Absage notiert. Das zählt für deinen Nachweis.'
	);
});

test('quick buttons work without typing', async ({ page }) => {
	await page.goto('app/');
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	const save = page.getByRole('button', { name: 'Speichern' });
	await expect(save).toBeDisabled();
	await page.getByRole('button', { name: 'Nicht erreicht', exact: true }).click();
	await expect(page.locator('.preview')).toContainText('Praxis ohne Namen');
	await save.click();
	// Without a name the entry is kept, but it only counts once name and kind are added.
	await expect(page.getByRole('status')).toHaveText(
		'Nicht erreicht notiert. Trag unter Kontakte Name und Art der Praxis nach, dann kann es für deinen Nachweis zählen.'
	);
	await expect(page.locator('.progress')).toContainText('Noch keine Nachweise');

	// A second entry without a name gets its own practice instead of merging into the first.
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByRole('button', { name: 'Absage', exact: true }).click();
	await save.click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await page.goto('kontakte/');
	await expect(page.getByRole('heading', { name: 'Praxis ohne Namen' })).toHaveCount(2);
});

test('three rejections on one day bring a gentle pause hint', async ({ page }) => {
	await page.goto('app/');
	for (const name of ['Praxis A', 'Praxis B', 'Praxis C']) {
		await capture(page, `${name}, Absage`);
		await page.getByRole('button', { name: 'Speichern' }).click();
		await expect(page.getByRole('dialog')).toBeHidden();
	}
	const hint = page.locator('[data-hint="pause"]');
	await expect(hint).toBeVisible();
	// The mini pause runs offline and can be ended at any time.
	await page.clock.install();
	await hint.getByRole('button', { name: 'Kurz durchatmen' }).click();
	await expect(hint.locator('.breath-label')).toHaveText('Einatmen …');
	await page.clock.runFor(5000);
	await expect(hint.locator('.breath-label')).toHaveText('Ausatmen …');
	await page.clock.runFor(60_000);
	await expect(hint.locator('.breath-label')).toContainText('Fertig');
	await expect(hint.getByRole('button', { name: 'Noch einmal' })).toBeVisible();
	expect(await new AxeBuilder({ page }).include('[data-hint="pause"]').analyze()).toHaveProperty(
		'violations',
		[]
	);
	await hint.getByRole('button', { name: 'Beenden' }).click();
	await expect(hint.locator('.breathing')).toBeHidden();
	await hint.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(hint).toBeHidden();
	await expect(page.locator('.progress')).toContainText('3 Nachweise gesammelt');
	// Put away stays put away for the day, also after a reload.
	await page.reload();
	await expect(page.locator('.progress')).toContainText('3 Nachweise gesammelt');
	await expect(hint).toBeHidden();
});

test('the next task can be marked as done', async ({ page }) => {
	await page.goto('app/');
	const today = page.locator('.today');
	await expect(today).toContainText('Lies dir den Überblick in Ruhe durch.');
	await today.getByRole('button', { name: 'Erledigt' }).click();
	// Stage 1 is done: a small moment of success, moving on is the person's own step.
	await expect(today).toContainText('Etappe 1 geschafft');
	await expect(page.locator('[aria-current="step"]')).toContainText('Orientierung');
	await today.getByRole('button', { name: 'Weiter zu Sprechstunde' }).click();
	await expect(page.locator('[aria-current="step"]')).toContainText('Sprechstunde');
	await expect(today).toContainText('Vereinbare einen Termin');
	// Tasks about a contact offer to note it right away.
	await today.getByRole('button', { name: 'Anruf notieren' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
});

test('stages can be chosen freely', async ({ page }) => {
	await page.goto('etappe/4/');
	await page.getByRole('button', { name: 'Hier stehe ich gerade' }).click();
	await expect(page.getByText('Hier stehst du gerade.')).toBeVisible();
	await page.goto('app/');
	await expect(page.locator('[aria-current="step"]')).toContainText('Plan B');
});

test('practices can be added with phone hours, edited and deleted', async ({ page }) => {
	await page.goto('kontakte/');
	await page.getByText('Praxis anlegen').click();
	const form = page.locator('.add-practice');
	await form.getByLabel('Name').fill('Praxis Sonne');
	await form.getByLabel('Telefon', { exact: true }).fill('030 1234567');
	await form.getByLabel('Telefonzeiten').fill('Mo und Mi 8–9 Uhr');
	await form.getByRole('button', { name: 'Speichern' }).click();

	const card = page.locator('.practice', { hasText: 'Praxis Sonne' });
	await expect(card).toContainText('Mo und Mi 8–9 Uhr');
	await expect(card.getByRole('link', { name: '030 1234567' })).toHaveAttribute(
		'href',
		'tel:0301234567'
	);

	// The app asks in its own dialog; "Abbrechen" has the focus and Escape keeps everything.
	const confirm = page.getByRole('dialog', { name: /Diese Praxis und alle ihre Kontaktversuche/ });
	await card.getByRole('button', { name: 'Aktionen für Praxis Sonne' }).click();
	await card.getByRole('button', { name: 'Löschen' }).click();
	await expect(confirm).toBeVisible();
	await expect(confirm.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(confirm).toBeHidden();
	await expect(card).toBeVisible();

	await card.getByRole('button', { name: 'Aktionen für Praxis Sonne' }).click();
	await card.getByRole('button', { name: 'Löschen' }).click();
	await confirm.getByRole('button', { name: 'Löschen' }).click();
	await expect(card).toBeHidden();
});

test('a saved attempt can be edited later', async ({ page }) => {
	await page.goto('app/');
	await capture(page, 'Praxis Mond nicht erreicht');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).not.toBeEmpty();
	await page.goto('kontakte/');
	await page.getByText('Verlauf (1)').click();
	await page.getByRole('button', { name: /Kontaktversuch bearbeiten/ }).click();
	await page.getByLabel('Ergebnis').selectOption('rejected');
	await page.getByLabel('Datum').fill('2026-09-01T08:30');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('.attempt')).toContainText('01.09.2026, 08:30');
	await expect(page.locator('.attempt')).toContainText('Absage');
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`core pages have no accessibility violations (${colorScheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme });
		await page.goto('app/');
		await capture(page, 'Praxis Weber, Absage');
		await expect(page.locator('.preview')).toBeVisible();
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
		await page.getByRole('button', { name: 'Speichern' }).click();
		await expect(page.getByRole('status')).not.toBeEmpty();

		for (const path of ['app/', 'kontakte/', 'daten/', 'etappe/3/']) {
			await page.goto(path);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await page.waitForLoadState('networkidle');
			expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
		}
	});
}

test('a promised callback comes back gently after a few days', async ({ page }) => {
	await page.goto('app/');
	await capture(page, 'Praxis Sonnenschein, Rückruf versprochen');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	const hint = page.locator('[data-hint="callback"]');
	await expect(hint).toHaveCount(0);

	await page.clock.setFixedTime(new Date(Date.now() + 4 * 24 * 60 * 60 * 1000));
	await page.reload();
	await expect(hint).toContainText('Praxis Sonnenschein wollte sich bei dir melden.');
	await hint.getByRole('button', { name: /Neuer Versuch.*Praxis Sonnenschein/ }).click();
	await expect(page.getByLabel('Was ist passiert? Eine Zeile reicht.')).toHaveValue(
		'Praxis Sonnenschein, '
	);
	await page.getByRole('button', { name: 'Schließen' }).click();
	await hint.getByRole('button', { name: 'Ausblenden' }).click();
	await page.reload();
	await expect(page.locator('.progress')).toBeVisible();
	await expect(hint).toHaveCount(0);
});

test('the home page lists practices that can be reached by phone today', async ({ page }) => {
	// A Monday at 8:30 local time: the window "Mo und Mi 8–9 Uhr" is open.
	await page.clock.setFixedTime(new Date(2027, 0, 4, 8, 30));
	await page.goto('kontakte/');
	await page.getByText('Praxis anlegen').click();
	const form = page.locator('.add-practice');
	await form.getByLabel('Name').fill('Praxis Sonne');
	await form.getByLabel('Telefon', { exact: true }).fill('030 1234567');
	await form.getByLabel('Telefonzeiten').fill('Mo und Mi 8–9 Uhr');
	await form.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('.practice', { hasText: 'Praxis Sonne' })).toBeVisible();

	await page.goto('app/');
	const card = page.getByRole('region', { name: 'Heute telefonisch erreichbar' });
	await expect(card).toContainText('Praxis Sonne');
	await expect(card).toContainText('8:00–9:00 · jetzt');
	await expect(card.getByRole('link', { name: 'Praxis Sonne anrufen' })).toHaveAttribute(
		'href',
		'tel:0301234567'
	);
});

test('phone hours can be saved as a calendar file', async ({ page }) => {
	await page.goto('kontakte/');
	await expect(page.getByRole('button', { name: 'Telefonzeiten in den Kalender' })).toBeHidden();
	await page.getByText('Praxis anlegen').click();
	const form = page.locator('.add-practice');
	await form.getByLabel('Name').fill('Praxis Sonne');
	await form.getByLabel('Telefonzeiten').fill('Mo und Mi 8–9 Uhr');
	await form.getByRole('button', { name: 'Speichern' }).click();

	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Telefonzeiten in den Kalender' }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toMatch(/^telefonzeiten-\d{4}-\d{2}-\d{2}\.ics$/);
	const text = await readFile(await download.path(), 'utf8');
	expect(text).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE');
	expect(text).toContain('SUMMARY:Anrufen: Praxis Sonne');
	await expect(
		page.getByRole('status').filter({ hasText: 'Kalenderdatei ist fertig' })
	).toBeVisible();
});
