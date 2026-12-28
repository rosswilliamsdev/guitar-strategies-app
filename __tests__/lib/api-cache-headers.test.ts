/**
 * @fileoverview Signed-in API responses must never enter a shared cache. The
 * CDN caches by URL, so one user would receive another user's data.
 */

import { existsSync, readdirSync } from 'fs';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';

vi.mock('@/lib/logger', () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import nextConfig from '@/next.config.js';
import { createCachedResponse, createNotModifiedResponse } from '@/lib/cache';

const PUBLIC_ROUTES = ['/api/teachers'];

/** The URL of every API route in the app, with sample values for [params]. */
function apiPaths(dir = path.resolve('app/api'), url = '/api'): string[] {
  const nested = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      apiPaths(
        path.join(dir, entry.name),
        `${url}/${entry.name.replace(/^\[.*\]$/, 'sample')}`,
      ),
    );
  return existsSync(path.join(dir, 'route.ts')) ? [url, ...nested] : nested;
}

async function configuredHeaders(url: string) {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://example.com${url}`,
    nextConfig,
  });
  return response.headers;
}

describe('default API cache headers', () => {
  const privatePaths = apiPaths().filter((url) => !PUBLIC_ROUTES.includes(url));

  it('finds the API routes', () => {
    expect(privatePaths).toContain('/api/invoices');
    expect(privatePaths).toContain('/api/lessons');
  });

  it.each(privatePaths)('%s is not stored by shared caches', async (url) => {
    const headers = await configuredHeaders(url);
    expect(headers.get('Cache-Control')).toBe('private, no-store');
    expect(headers.get('CDN-Cache-Control')).toBeNull();
  });

  it('still caches the public teacher list', async () => {
    const headers = await configuredHeaders('/api/teachers');
    expect(headers.get('Cache-Control')).toContain('s-maxage=300');
  });
});

describe('cached response helpers', () => {
  it.each(['LESSONS', 'USER_DATA', 'DASHBOARD_STATS'] as const)(
    '%s responses are private',
    (type) => {
      const { headers } = createCachedResponse({ data: [] }, type);
      expect(headers.get('Cache-Control')).toBe('private, no-store');
      expect(headers.get('CDN-Cache-Control')).toBeNull();
    },
  );

  it('304 responses are private', () => {
    expect(createNotModifiedResponse().headers.get('Cache-Control')).toBe(
      'private, no-store',
    );
  });
});
