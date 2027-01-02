import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPLASH_SCREENS, splashImages } from './splash';

const images = splashImages({ light: '#ffffff', dark: '#000000' });

describe('splashImages', () => {
	it('has a light and a dark image for every screen', () => {
		expect(images).toHaveLength(SPLASH_SCREENS.length * 2);
		expect(new Set(images.map((image) => image.file)).size).toBe(images.length);
	});

	it('describes the screen in the media query', () => {
		const dark = images.find((image) => image.file === 'splash-1179x2556-dark.png');
		expect(dark?.background).toBe('#000000');
		expect(dark?.media).toBe(
			'(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)'
		);
	});

	it('has every image rendered in public/splash (node scripts/splash.mjs)', () => {
		for (const { file } of images) expect(existsSync(`public/splash/${file}`)).toBe(true);
	});
});
