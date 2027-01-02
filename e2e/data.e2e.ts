import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('export, delete all and import restore the same data', async ({ page }) => {
	await page.goto('app/');
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page
		.getByLabel('Was ist passiert? Eine Zeile reicht.')
		.fill('Praxis Weber, Warteliste 1 Jahr');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).not.toBeEmpty();

	await page.goto('daten/');
	const status = page.locator('.toast-inline');
	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Sicherung herunterladen' }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toMatch(/^rueckenwind-\d{4}-\d{2}-\d{2}\.json$/);
	const file = await download.path();
	const backup = JSON.parse(await readFile(file, 'utf8'));
	expect(backup.practices[0].name).toBe('Praxis Weber');

	await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
	await expect(status).toHaveText('Alle Daten wurden gelöscht.');
	await page.goto('kontakte/');
	await expect(page.getByText('Noch keine Kontakte.')).toBeVisible();

	await page.goto('daten/');
	await page.getByLabel('Sicherung einspielen').setInputFiles(file);
	await expect(status).toHaveText('Sicherung eingespielt.');
	await page.goto('kontakte/');
	await expect(page.getByRole('heading', { name: 'Praxis Weber' })).toBeVisible();
	await expect(page.locator('.attempt')).toContainText('ca. 12 Monate');
});

test('a foreign file is rejected without changes', async ({ page }) => {
	await page.goto('daten/');
	await page.getByLabel('Sicherung einspielen').setInputFiles({
		name: 'fremd.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{"app":"andere"}')
	});
	await expect(page.locator('.toast-inline')).toHaveText(
		'Diese Datei ist keine Sicherung aus dieser App.'
	);
});

test('a file far too big for a backup is refused before it is read', async ({ page }) => {
	await page.goto('daten/');
	await page.getByLabel('Sicherung einspielen').setInputFiles({
		name: 'video.json',
		mimeType: 'application/json',
		buffer: Buffer.alloc(21 * 1024 * 1024, 0x20)
	});
	await expect(page.locator('.toast-inline')).toHaveText(
		'Diese Datei ist zu groß für eine Sicherung. Es wurde nichts verändert.'
	);
});

test('the optional app lock hides the app until the PIN is entered', async ({ page }) => {
	await page.goto('app/');
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByLabel('Was ist passiert? Eine Zeile reicht.').fill('Praxis Weber, Absage');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();

	await page.goto('daten/');
	await expect(page.getByText('Das ist ein Sichtschutz.', { exact: false })).toBeVisible();
	await page.getByRole('button', { name: 'App-Sperre einrichten' }).click();
	await page.getByLabel('Neue PIN').fill('2468');
	await page.getByLabel('PIN wiederholen').fill('1357');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Die beiden PINs sind nicht gleich.')).toBeVisible();
	await page.getByLabel('PIN wiederholen').fill('2468');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Die App-Sperre ist an.')).toBeVisible();

	await page.goto('kontakte/');
	await expect(page.getByRole('heading', { name: 'Die App ist gesperrt' })).toBeVisible();
	await expect(page.getByText('Praxis Weber')).toBeHidden();
	// The crisis button stays reachable, and the crisis page stays open.
	await expect(page.locator('.crisis-button')).toBeVisible();
	expect(await new AxeBuilder({ page }).analyze()).toHaveProperty('violations', []);

	await page.getByLabel('PIN', { exact: true }).fill('1111');
	await page.getByRole('button', { name: 'Entsperren' }).click();
	await expect(page.getByText('Die PIN passt nicht.', { exact: false })).toBeVisible();
	await page.getByLabel('PIN', { exact: true }).fill('2468');
	await page.getByRole('button', { name: 'Entsperren' }).click();
	await expect(page.getByText('Praxis Weber').first()).toBeVisible();

	await page.goto('krise/');
	await expect(page.getByRole('heading', { name: 'Die App ist gesperrt' })).toBeHidden();

	await page.goto('daten/');
	await page.getByLabel('PIN', { exact: true }).fill('2468');
	await page.getByRole('button', { name: 'Entsperren' }).click();
	await page.getByRole('button', { name: 'App-Sperre ausschalten' }).click();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Die App ist gesperrt' })).toBeHidden();
});

test('a forgotten PIN can be reset by deleting all data', async ({ page }) => {
	await page.goto('daten/');
	await page.getByRole('button', { name: 'App-Sperre einrichten' }).click();
	await page.getByLabel('Neue PIN').fill('2468');
	await page.getByLabel('PIN wiederholen').fill('2468');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Die App-Sperre ist an.')).toBeVisible();
	await page.reload();
	await page.getByText('PIN vergessen?').click();
	await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
	await expect(page.getByRole('heading', { name: 'Die App ist gesperrt' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'App-Sperre einrichten' })).toBeVisible();
});
