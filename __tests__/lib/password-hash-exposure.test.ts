/**
 * @fileoverview Password hashes stay out of query results unless the code that
 * verifies a password asks for them.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';

const mocks = vi.hoisted(() => ({
  clientOptions: [] as Array<{ omit?: unknown }>,
  findUnique: vi.fn(),
  update: vi.fn(),
  compare: vi.fn(),
}));

vi.mock('@prisma/client', () => ({
  Prisma: {},
  PrismaClient: class {
    user = { findUnique: mocks.findUnique, update: mocks.update };
    constructor(options: { omit?: unknown }) {
      mocks.clientOptions.push(options);
    }
  },
}));
vi.mock('next-auth', () => ({ getServerSession: vi.fn() }));
vi.mock('bcrypt', () => ({
  default: { compare: mocks.compare, hash: vi.fn().mockResolvedValue('new-hash') },
}));
vi.mock('@/lib/logger', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
  return { log: logger, apiLog: logger, authLog: logger, dbLog: logger };
});

describe('password hash exposure', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.clientOptions.length = 0;
    // Both modules reuse this global client, so clear it to test each one
    delete (globalThis as { prisma?: unknown }).prisma;
  });

  // Whichever module loads first creates the client the whole app shares
  it.each([
    ['lib/db', () => import('@/lib/db')],
    ['lib/db-with-retry', () => import('@/lib/db-with-retry')],
  ])('%s omits the hash from every query by default', async (_name, load) => {
    await load();
    expect(mocks.clientOptions).toHaveLength(1);
    expect(mocks.clientOptions[0].omit).toMatchObject({ user: { password: true } });
  });

  it('login asks for the hash but does not return it', async () => {
    mocks.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'teacher@example.com',
      name: 'Teacher',
      role: 'TEACHER',
      password: 'stored-hash',
      teacherProfile: null,
      studentProfile: null,
    });
    mocks.compare.mockResolvedValue(true);

    const { authOptions } = await import('@/lib/auth');
    const { authorize } = (
      authOptions.providers[0] as unknown as {
        options: {
          authorize: (credentials: Record<string, string>) => Promise<unknown>;
        };
      }
    ).options;
    const user = await authorize({
      email: 'teacher@example.com',
      password: 'secret',
    });

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ omit: { password: false } }),
    );
    expect(mocks.compare).toHaveBeenCalledWith('secret', 'stored-hash');
    expect(user).toMatchObject({ id: 'user-1' });
    expect(user).not.toHaveProperty('password');
  });

  it('changing a password asks for the current hash', async () => {
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: 'user-1' } });
    mocks.findUnique.mockResolvedValue({ id: 'user-1', password: 'stored-hash' });
    mocks.compare.mockResolvedValue(true);

    const route = await import('@/app/api/settings/password/route');
    const response = await route.PUT(
      new NextRequest('http://localhost/api/settings/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: 'OldPassword1!',
          newPassword: 'NewPassword1!',
          confirmPassword: 'NewPassword1!',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ omit: { password: false } }),
    );
    expect(mocks.compare).toHaveBeenCalledWith('OldPassword1!', 'stored-hash');
  });
});
