// Renders the iOS launch images (public/splash/) from public/icons/icon.svg with Playwright's
// Chromium. Run after changing the icon or the default palette: `node scripts/splash.mjs`
// (optionally with PLAYWRIGHT_CHROMIUM_PATH). Sizes and colours: src/lib/splash.ts.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { splashImages } from '../src/lib/splash.ts';
import { DEFAULT_PALETTE, PALETTE_THEME_COLORS } from '../src/lib/theme/index.ts';

mkdirSync('public/splash', { recursive: true });
const icon = readFileSync('public/icons/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
const page = await browser.newPage();
const images = splashImages(PALETTE_THEME_COLORS[DEFAULT_PALETTE]);
for (const { file, pixelWidth, pixelHeight, background } of images) {
	await page.setViewportSize({ width: pixelWidth, height: pixelHeight });
	// The icon takes a quarter of the shorter side, like the app icon on the home screen, a bit larger.
	const size = Math.round(Math.min(pixelWidth, pixelHeight) / 4);
	await page.setContent(
		`<style>html,body{margin:0;height:100%;background:${background};display:grid;place-items:center}` +
			`svg{display:block;width:${size}px;height:${size}px}</style>${icon}`
	);
	await page.screenshot({ path: `public/splash/${file}` });
}
await browser.close();
console.log(`Launch images: ${images.length} in public/splash/`);
