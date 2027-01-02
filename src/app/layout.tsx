import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { ServiceWorker } from '@/components/ServiceWorker';
import { ThemeColor } from '@/components/ThemeColor';
import { APP_NAME, APP_TITLE, FEEDBACK_ENDPOINT, withBasePath } from '@/lib/config';
import { contentSecurityPolicy } from '@/lib/csp';
import { t } from '@/lib/i18n';
import { splashImages } from '@/lib/splash';
import { DEFAULT_THEME_COLORS, paletteScript } from '@/lib/theme';
// Self-hosted rounded font for the Himmel theme; browsers only load it when it is used.
import '@fontsource-variable/nunito/wght.css';
import './globals.css';

export const metadata: Metadata = {
	title: APP_TITLE,
	description: t('meta.description'),
	// Static hosts like GitHub Pages cannot send a Referrer-Policy header, the <meta> tag can.
	referrer: 'no-referrer',
	applicationName: APP_NAME,
	appleWebApp: {
		capable: true,
		title: APP_NAME,
		statusBarStyle: 'default',
		// Launch images instead of a white screen while the installed app starts (scripts/splash.mjs).
		startupImage: splashImages(DEFAULT_THEME_COLORS).map(({ file, media }) => ({
			url: withBasePath(`/splash/${file}`),
			media
		}))
	},
	icons: {
		icon: [{ url: withBasePath('/icons/icon.svg'), type: 'image/svg+xml' }],
		apple: withBasePath('/icons/apple-touch-icon.png')
	}
};

export const viewport: Viewport = {
	width: 'device-width',
	initialScale: 1,
	// Lets the page reach under the iPhone's home indicator and notch, so the
	// safe-area insets in globals.css (bottom bar, sheet, notices) take effect.
	viewportFit: 'cover',
	colorScheme: 'light dark'
	// theme-color is rendered in <head> below: Next.js would reset the tags on every
	// navigation, and ThemeColor sets them to the chosen palette.
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		// The palette script may set data-palette before React hydrates.
		<html lang="de" suppressHydrationWarning>
			<head>
				{/* Production builds get this tag with script hashes from scripts/postbuild.mjs. */}
				{process.env.NODE_ENV === 'development' && (
					<meta
						httpEquiv="Content-Security-Policy"
						content={contentSecurityPolicy(true, undefined, FEEDBACK_ENDPOINT?.origin)}
					/>
				)}
				<meta
					name="theme-color"
					media="(prefers-color-scheme: light)"
					content={DEFAULT_THEME_COLORS.light}
				/>
				<meta
					name="theme-color"
					media="(prefers-color-scheme: dark)"
					content={DEFAULT_THEME_COLORS.dark}
				/>
				{/* Applies the stored colour theme before the first paint. */}
				<script dangerouslySetInnerHTML={{ __html: paletteScript }} />
			</head>
			<body>
				<div className="shell">
					{/* Header and main come from the start page or the app layout in (app)/. */}
					{children}
					<footer className="site-footer">
						<p>{t('footer.privacy')}</p>
						<p className="site-footer-links">
							<Link href="/hinweis/">{t('footer.disclaimer')}</Link>
							<Link href="/ueber/">{t('nav.about')}</Link>
							{FEEDBACK_ENDPOINT && <Link href="/feedback/">{t('nav.feedback')}</Link>}
						</p>
					</footer>
					<ServiceWorker />
					<ThemeColor />
				</div>
			</body>
		</html>
	);
}
