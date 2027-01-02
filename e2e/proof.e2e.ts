import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('the proof PDF is created in the browser, without requests to other origins', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	const foreign: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(request.url());
	});

	await page.goto('app/');
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByLabel('Was ist passiert? Eine Zeile reicht.').fill('Praxis Müller, Absage');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status').first()).not.toBeEmpty();

	await page.getByRole('link', { name: 'Nachweis ansehen' }).click();
	await page.getByLabel('Dein Name für das PDF (freiwillig)').fill('Jürgen Weiß');
	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'PDF erstellen' }).click();
	const download = await downloadPromise;

	expect(download.suggestedFilename()).toMatch(/^nachweis-psychotherapie-\d{4}-\d{2}-\d{2}\.pdf$/);
	const pdf = await readFile(await download.path());
	expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
	expect(pdf.length).toBeGreaterThan(10_000);
	await expect(page.getByText('Dein Nachweis-PDF ist fertig.')).toBeVisible();
	expect(foreign).toEqual([]);

	// The name is remembered for the next PDF, and only there.
	await page.reload();
	await expect(page.getByLabel('Dein Name für das PDF (freiwillig)')).toHaveValue('Jürgen Weiß');
});

test.describe('on iPhone', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
	});

	test('the PDF goes to the share menu, with one more tap when needed', async ({ page }) => {
		await page.addInitScript(() => {
			const shared: string[] = [];
			let calls = 0;
			Object.assign(globalThis, { sharedFiles: shared });
			Object.defineProperty(navigator, 'canShare', { value: () => true });
			Object.defineProperty(navigator, 'share', {
				value: async ({ files }: { files: File[] }) => {
					calls += 1;
					// The first call comes too late after the tap, like Safari after building the PDF.
					if (calls === 1) throw new DOMException('activation', 'NotAllowedError');
					shared.push(files[0].name);
				}
			});
		});
		await page.goto('daten/');
		const download = page.waitForEvent('download', { timeout: 2000 }).catch(() => null);
		await page.getByRole('button', { name: 'PDF erstellen' }).click();
		await page.getByRole('button', { name: 'Teilen oder sichern' }).click();
		await expect(page.getByRole('button', { name: 'Teilen oder sichern' })).toBeHidden();
		const shared = await page.evaluate(
			() => (globalThis as unknown as { sharedFiles: string[] }).sharedFiles
		);
		expect(shared).toHaveLength(1);
		expect(shared[0]).toMatch(/^nachweis-psychotherapie-.*\.pdf$/);
		expect(await download).toBeNull();
	});
});
