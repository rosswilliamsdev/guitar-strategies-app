/**
 * Stops a script unless the database is on this computer. Call it before
 * importing anything that uses Prisma.
 */
export function assertLocalDatabase(
  env: Record<string, string | undefined> = process.env,
): void {
  // lib/db.ts uses POSTGRES_PRISMA_URL instead of DATABASE_URL in production
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to run with NODE_ENV=production.");
  }
  // Prisma would read a missing DATABASE_URL from .env, which isn't local
  if (!env.DATABASE_URL) {
    throw new Error("Set DATABASE_URL in the shell to a local database.");
  }

  for (const name of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
    const value = env[name];
    if (!value) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`${name} isn't a valid database URL.`);
    }
    // Postgres lets a "host" parameter replace the host in the URL
    const hosts = [url.hostname, ...url.searchParams.getAll("host")];
    const remote = hosts.find(
      (host) => host !== "localhost" && host !== "127.0.0.1",
    );
    if (remote !== undefined) {
      throw new Error(
        `Refusing to run: ${name} points to "${remote}", not localhost or 127.0.0.1.`,
      );
    }
  }
}
