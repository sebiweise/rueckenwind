import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('the app works offline after the first visit', async ({ page, context }) => {
	await page.goto('app/');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	// Wait until the service worker controls the page and has precached everything.
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

	await context.setOffline(true);
	for (const [path, heading] of [
		['etappe/3/', 'Platzsuche'],
		['kontakte/', 'Kontakte'],
		['krise/', 'Hilfe in der Krise'],
		['./', 'Rückenwind'],
		['app/', 'Dein Weg']
	]) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
	}

	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByLabel('Was ist passiert? Eine Zeile reicht.').fill('Praxis Offline, Absage');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('.progress')).toContainText('1 Nachweis gesammelt');

	await page.getByRole('link', { name: 'Nachweis ansehen' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'PDF erstellen' }).click();
	expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
	await context.setOffline(false);
});

test('a new version waits and is loaded after asking', async ({ page }) => {
	await page.goto('app/');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	const notice = page.getByRole('complementary').filter({ hasText: 'Eine neue Version ist da.' });
	await expect(notice).toBeHidden();

	// Pretend a deploy happened: a changed script URL makes the browser install a new worker.
	// Relative to the page: the app may live under a base path like /rueckenwind.
	await page.evaluate(async () => {
		const registration = await navigator.serviceWorker.getRegistration();
		const scope = registration!.scope;
		await navigator.serviceWorker.register(`${scope}sw.js?version=2`, { scope });
	});
	await expect(notice).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	// The old version still controls the page until the person decides.
	expect(
		await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
	).toBe(true);

	await notice.getByRole('button', { name: 'Neu laden' }).click();
	await expect(notice).toBeHidden();
	await expect
		.poll(() =>
			page.evaluate(async () => !(await navigator.serviceWorker.getRegistration())?.waiting)
		)
		.toBe(true);
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Dein Weg');
});

test('the web app manifest is valid and installable', async ({ page, request }) => {
	await page.goto('./');
	const href = await page.locator('link[rel="manifest"]').getAttribute('href');
	expect(href).toBeTruthy();
	const manifest = await (await request.get(new URL(href!, page.url()).href)).json();
	expect(manifest).toMatchObject({ short_name: 'Rückenwind', display: 'standalone', lang: 'de' });
	// The installed app opens the app, not the start page.
	expect(new URL(manifest.start_url, page.url()).pathname).toMatch(/\/app\/$/);
	for (const icon of manifest.icons) {
		const response = await request.get(new URL(icon.src, page.url()).href);
		expect(response.ok()).toBe(true);
	}
});

test('inline scripts need a hash: the CSP has no unsafe-inline for scripts', async ({ page }) => {
	await page.goto('./');
	await page.waitForLoadState('networkidle');
	const policies = await page
		.locator('meta[http-equiv="Content-Security-Policy"]')
		.evaluateAll((metas) => metas.map((meta) => meta.getAttribute('content')!));
	expect(policies).toHaveLength(1);
	const scriptSrc = policies[0].split(';').find((d) => d.trim().startsWith('script-src'))!;
	expect(scriptSrc).not.toContain("'unsafe-inline'");
	expect(scriptSrc).toContain("'sha256-");

	const blocked = await page.evaluate(
		() =>
			new Promise<string>((resolve) => {
				document.addEventListener('securitypolicyviolation', (event) =>
					resolve(event.effectiveDirective)
				);
				const script = document.createElement('script');
				script.textContent = 'window.injected = true';
				document.body.append(script);
			})
	);
	expect(blocked).toBe('script-src-elem');
	expect(
		await page.evaluate(() => (globalThis as { injected?: boolean }).injected)
	).toBeUndefined();
});

test('dark mode has no accessibility violations on every page', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	for (const path of [
		'./',
		'app/',
		'kontakte/',
		'daten/',
		'etappe/5/',
		'krise/',
		'ueber/',
		'installieren/'
	]) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	}
});

test('iPhones get the safe-area insets and saving asks to keep the data', async ({ page }) => {
	await page.goto('app/');
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
		'content',
		/viewport-fit=cover/
	);

	await page.evaluate(() => {
		const calls: string[] = [];
		(globalThis as unknown as { persistCalls: string[] }).persistCalls = calls;
		Object.defineProperty(navigator, 'storage', {
			configurable: true,
			value: {
				persisted: async () => false,
				persist: async () => {
					calls.push('persist');
					return true;
				}
			}
		});
	});
	await page.getByRole('button', { name: 'Kontakt notieren' }).click();
	await page.getByLabel('Was ist passiert? Eine Zeile reicht.').fill('Praxis Speicher, Absage');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect
		.poll(() =>
			page.evaluate(() => (globalThis as unknown as { persistCalls: string[] }).persistCalls)
		)
		.toEqual(['persist']);
});

test('the installed app on iOS gets launch images, outside the offline cache', async ({
	page,
	request
}) => {
	await page.goto('app/');
	const links = page.locator('link[rel="apple-touch-startup-image"]');
	await expect(links).toHaveCount(28);
	const href = await links.first().getAttribute('href');
	expect((await request.get(href!)).ok()).toBe(true);
	const sw = await (await request.get('sw.js')).text();
	expect(sw).not.toContain('/splash/');
});
