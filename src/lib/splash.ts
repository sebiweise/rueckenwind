/*
 * Launch images for the installed app on iPhone and iPad. iOS ignores the manifest's
 * splash screen and otherwise shows a white screen while the app starts (a bright flash in
 * dark mode). Each image is the background of the default palette with the app icon in the
 * middle; scripts/splash.mjs renders them into public/splash/. No imports, so the script can
 * load this file with Node's type stripping.
 */

/** Portrait screens in CSS pixels with their pixel ratio. */
export const SPLASH_SCREENS = [
	{ width: 440, height: 956, ratio: 3 }, // iPhone 16 Pro Max
	{ width: 402, height: 874, ratio: 3 }, // iPhone 16 Pro
	{ width: 430, height: 932, ratio: 3 }, // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
	{ width: 393, height: 852, ratio: 3 }, // iPhone 14 Pro, 15, 15 Pro, 16
	{ width: 428, height: 926, ratio: 3 }, // iPhone 12 Pro Max, 13 Pro Max, 14 Plus
	{ width: 390, height: 844, ratio: 3 }, // iPhone 12, 13, 14
	{ width: 375, height: 812, ratio: 3 }, // iPhone X, XS, 11 Pro, 12 mini, 13 mini
	{ width: 414, height: 896, ratio: 3 }, // iPhone XS Max, 11 Pro Max
	{ width: 414, height: 896, ratio: 2 }, // iPhone XR, 11
	{ width: 375, height: 667, ratio: 2 }, // iPhone SE (2nd, 3rd gen), 8
	{ width: 1024, height: 1366, ratio: 2 }, // iPad Pro 12.9"
	{ width: 834, height: 1194, ratio: 2 }, // iPad Pro 11"
	{ width: 820, height: 1180, ratio: 2 }, // iPad Air, iPad 10th gen
	{ width: 768, height: 1024, ratio: 2 } // older iPads, iPad mini
] as const;

export const SPLASH_SCHEMES = ['light', 'dark'] as const;
export type SplashScheme = (typeof SPLASH_SCHEMES)[number];

export interface SplashImage {
	file: string;
	pixelWidth: number;
	pixelHeight: number;
	background: string;
	media: string;
}

/** Backgrounds per scheme; the layout and the render script pass the default palette. */
export function splashImages(backgrounds: Readonly<Record<SplashScheme, string>>): SplashImage[] {
	return SPLASH_SCREENS.flatMap(({ width, height, ratio }) =>
		SPLASH_SCHEMES.map((scheme) => {
			const pixelWidth = width * ratio;
			const pixelHeight = height * ratio;
			return {
				file: `splash-${pixelWidth}x${pixelHeight}-${scheme}.png`,
				pixelWidth,
				pixelHeight,
				background: backgrounds[scheme],
				media:
					`(device-width: ${width}px) and (device-height: ${height}px) and ` +
					`(-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and ` +
					`(prefers-color-scheme: ${scheme})`
			};
		})
	);
}
