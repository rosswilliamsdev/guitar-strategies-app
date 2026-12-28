#!/usr/bin/env tsx

/**
 * Make one teacher account the only teacher with platform admin access.
 *
 * Preview: npx tsx scripts/set-platform-owner.ts owner@example.com
 * Apply:   npx tsx scripts/set-platform-owner.ts owner@example.com --apply
 *
 * The new owner must sign out and back in; revoked access ends immediately.
 */

import { prisma } from "../lib/db";
import { log } from "../lib/logger";

async function setPlatformOwner() {
  const [email, flag] = process.argv.slice(2);
  if (!email || (flag && flag !== "--apply")) {
    throw new Error("Usage: set-platform-owner.ts <email> [--apply]");
  }

  const owner = await prisma.teacherProfile.findFirst({
    where: { user: { email, role: "TEACHER" } },
    select: { id: true },
  });
  if (!owner) {
    throw new Error("No teacher account found with that email");
  }

  const toRevoke = await prisma.teacherProfile.findMany({
    where: { isAdmin: true, id: { not: owner.id } },
    select: { user: { select: { email: true } } },
  });
  log.info("Platform owner change", {
    owner: email,
    revoking: toRevoke.map((teacher) => teacher.user.email),
  });

  if (flag !== "--apply") {
    log.info("Preview only. Re-run with --apply to save these changes.");
    return;
  }

  await prisma.$transaction([
    prisma.teacherProfile.updateMany({
      where: { isAdmin: true, id: { not: owner.id } },
      data: { isAdmin: false },
    }),
    prisma.teacherProfile.update({
      where: { id: owner.id },
      data: { isAdmin: true },
    }),
  ]);
  log.info("Platform owner updated", { revokedCount: toRevoke.length });
}

setPlatformOwner()
  .catch((error) => {
    log.error("Failed to set platform owner", {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
