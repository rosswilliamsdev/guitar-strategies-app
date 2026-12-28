import { describe, expect, it, vi } from 'vitest';
import {
  isHiddenFile,
  placeKey,
  relativeFolder,
  uploadWithinLimit,
} from '@/lib/library-upload';
import { generateUniqueFileName } from '@/lib/blob-storage';

const at = (webkitRelativePath: string) => ({ webkitRelativePath });

describe('folder uploads', () => {
  it('finds the folder a file was in', () => {
    expect(relativeFolder(at('Songs/Blues/a.pdf'))).toBe('Songs/Blues');
  });

  it('ignores hidden files and folders', () => {
    expect(isHiddenFile(at('Songs/.DS_Store'))).toBe(true);
    expect(isHiddenFile(at('Songs/.git/a.pdf'))).toBe(true);
    expect(isHiddenFile(at('Songs/Thumbs.db'))).toBe(true);
    expect(isHiddenFile(at('Songs/a.b.pdf'))).toBe(false);
  });

  it('matches names with differently encoded accents', () => {
    expect(placeKey('id', 'Caf\u00e9.pdf')).toBe(placeKey('id', 'Cafe\u0301.pdf'));
  });

  it('stores files with the same name separately', () => {
    const names = Array.from({ length: 50 }, () => generateUniqueFileName('notes.pdf'));
    expect(new Set(names).size).toBe(50);
  });
});

describe('uploadWithinLimit', () => {
  const limited = (seconds: number) =>
    new Response(null, { status: 429, headers: { 'Retry-After': String(seconds) } });

  it('waits as long as the server asks, then tries again', async () => {
    const send = vi.fn().mockResolvedValueOnce(limited(12)).mockResolvedValue(new Response());
    const sleep = vi.fn().mockResolvedValue(undefined);
    const onWait = vi.fn();
    expect((await uploadWithinLimit(send, onWait, sleep)).status).toBe(200);
    expect(sleep).toHaveBeenCalledWith(13000);
    expect(onWait).toHaveBeenCalledOnce();
  });

  it('gives up when blocked for longer or limited every time', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    expect((await uploadWithinLimit(async () => limited(900), vi.fn(), sleep)).status).toBe(429);
    expect(sleep).not.toHaveBeenCalled();
    const send = vi.fn().mockImplementation(async () => limited(1));
    expect((await uploadWithinLimit(send, vi.fn(), sleep)).status).toBe(429);
    expect(send).toHaveBeenCalledTimes(5);
  });
});
