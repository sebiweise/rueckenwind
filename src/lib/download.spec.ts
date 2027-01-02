import { describe, expect, it, vi } from 'vitest';
import { prefersShare, saveFile, shareFile } from './download';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0';

function nav(userAgent: string, share: (data?: ShareData) => Promise<void>, canShare = true) {
	return { userAgent, maxTouchPoints: 5, share: vi.fn(share), canShare: vi.fn(() => canShare) };
}

const blob = new Blob(['%PDF'], { type: 'application/pdf' });

describe('saveFile', () => {
	it('opens the share menu on iPhone', async () => {
		const iphone = nav(IPHONE, async () => undefined);
		const download = vi.fn();
		const { result, file } = await saveFile(blob, 'nachweis.pdf', { nav: iphone, download });
		expect(result).toBe('shared');
		expect(file.name).toBe('nachweis.pdf');
		expect(iphone.share).toHaveBeenCalledWith({ files: [file] });
		expect(download).not.toHaveBeenCalled();
	});

	it('downloads elsewhere, even where sharing files works', async () => {
		const desktop = nav(WINDOWS, async () => undefined);
		const download = vi.fn();
		expect((await saveFile(blob, 'a.pdf', { nav: desktop, download })).result).toBe('downloaded');
		expect(download).toHaveBeenCalledWith(blob, 'a.pdf');
		expect(desktop.share).not.toHaveBeenCalled();
	});

	it('downloads on iPhone when files cannot be shared', async () => {
		const old = nav(IPHONE, async () => undefined, false);
		const download = vi.fn();
		expect((await saveFile(blob, 'a.pdf', { nav: old, download })).result).toBe('downloaded');
	});
});

describe('shareFile', () => {
	const file = new File([blob], 'a.pdf', { type: 'application/pdf' });

	it('asks for another tap when the user activation expired', async () => {
		const late = nav(IPHONE, async () => {
			throw new DOMException('activation', 'NotAllowedError');
		});
		await expect(shareFile(file, late)).resolves.toBe('needsTap');
	});

	it('treats a closed share menu as cancelled', async () => {
		const closed = nav(IPHONE, async () => {
			throw new DOMException('closed', 'AbortError');
		});
		await expect(shareFile(file, closed)).resolves.toBe('cancelled');
	});
});

describe('prefersShare', () => {
	const file = new File([blob], 'a.pdf');

	it('needs the Web Share API', () => {
		expect(prefersShare(undefined, file)).toBe(false);
		expect(prefersShare({ userAgent: IPHONE, maxTouchPoints: 5 }, file)).toBe(false);
	});

	it('survives a throwing canShare', () => {
		const broken = {
			...nav(IPHONE, async () => undefined),
			canShare: () => {
				throw new TypeError('no files');
			}
		};
		expect(prefersShare(broken, file)).toBe(false);
	});
});
