## Context

See `proposal.md` for the motivation. The facts that shape the design, checked on 2026-12-28:

- `ci.yml` has three jobs: `security-audit`, `quality` and `docker`. `playwright.yml` has one, `test`, with its own Postgres service.
- The 67 tests in `__tests__/integration/` pass against a freshly migrated local database in about 6 seconds. The migrations match `prisma/schema.prisma`.
- `main` has no branch protection or rulesets. The repository is public.
- No workflow reads the `DATABASE_URL` or `NEXTAUTH_SECRET` repository secrets.
- Playwright fails on all seven open Dependabot PRs. The one log checked has expired, so the cause is unconfirmed. GitHub withholds repository secrets from Dependabot, which leaves `NEXTAUTH_SECRET` empty.

## Goals / Non-Goals

**Goals:**

- A failing required check always means something is wrong with the change.
- The rules are enforced by GitHub, not by people or agents remembering them.
- A Dependabot PR is checked the same way as any other PR.

**Non-Goals:**

- Agents that open, fix or merge PRs
- Faster CI, or new test coverage
- Upgrading Node, GitHub Actions or other major versions

## Decisions

### 1. Database tests get their own job in `ci.yml`

A `database` job starts Postgres 15, runs `prisma migrate deploy`, then runs `__tests__/integration/` with `TEST_DATABASE_URL` set. This also proves that the migrations apply to an empty database.

Alternative: add them to the Playwright job, which already has Postgres. Rejected because these tests delete the seeded users Playwright signs in with, and a separate job shows which kind of test failed.

The files run with `--no-file-parallelism`. Seven parallel runs passed locally, so this is a precaution: both files delete all users in a shared database, and running them in order was no slower.

### 2. Skipped database tests fail the job

The tests skip themselves when `TEST_DATABASE_URL` is missing, which is right for local use but looks like a pass in CI. The job writes Vitest's JSON report, then fails unless at least one test ran and none were skipped.

Alternative: check only that the variable is set. Rejected because it misses other causes, such as a stray `describe.skip`.

### 3. `npm audit` moves to a separate, non-blocking workflow

`audit.yml` runs daily, on demand, and on PRs that change `package.json` or `package-lock.json`. It must stay out of the required checks for two reasons: new advisories would block unrelated PRs, and a required check that is skipped by a path filter stays pending forever.

### 4. Playwright uses throwaway values instead of secrets

The workflow generates `NEXTAUTH_SECRET` on each run and uses a dummy `OPENAI_API_KEY`. No end-to-end test calls OpenAI. Dependabot PRs then get the same environment as any other PR, and no real key is exposed to code in a PR.

Alternative: copy the secrets into Dependabot's own secret store. Rejected because it keeps two copies of values that don't need to be secret.

### 5. Remove the Docker files along with the job

Without the CI job, nothing would notice when the `dockerfile` stops working. It stays in git history. Dependabot's `docker` entry goes too. Keep `output: "standalone"` in `next.config.js`, because `playwright.config.ci.ts` runs the standalone server.

### 6. Branch protection settings for `main`

| Setting | Value | Reason |
| --- | --- | --- |
| Required checks | `quality`, `database`, `test` | Each reflects only the change itself |
| Branch must be up to date | Yes | Two PRs can pass separately and fail together, and merging migrates production |
| Pull request required | Yes, with 0 approvals | Authors can't approve their own PRs |
| Applies to admins | Yes | Agents work with the owner's access |
| Force pushes and deletion | Blocked | |

In an emergency, the owner turns off "applies to admins", merges, then turns it back on. This is a deliberate step rather than a silent bypass.

These settings live in GitHub, not the repository, so `.claude/testing/test-organization.md` records them.

### 7. One source for project facts

The `context` in `openspec/config.yaml` becomes a short instruction to read `.claude/CLAUDE.md` and the docs it links to. The `implementation` rules are deleted: OpenSpec ignores them, they repeat `.claude/rules/coding-standards.md`, and they cite a file that doesn't exist. Copilot can't be assumed to follow a pointer, so `.github/copilot-instructions.md` is corrected in place.

### 8. The student login test waits for the page, not the API

The test waits for an `/api/auth/` response and then for network idle, which the testing guide advises against. It will wait for the dashboard URL and visible content. It returns to CI once it passes 20 times in a row in Chromium with retries off.

## Risks / Trade-offs

- **Dependabot PRs still fail after decision 4** → Rebase one and read its log before requiring the `test` check.
- **A flaky required check blocks everything** → Playwright keeps its two retries. A test that needs them repeatedly gets an issue, not an exclusion.
- **An advisory goes unnoticed because it doesn't block** → The audit runs daily, and GitHub notifies on failed scheduled runs.
- **A renamed job blocks every PR, because GitHub keeps waiting for the old name** → The testing doc lists the required names next to the settings.
- **`.claude/` is in `.gitignore`, so the pointer in decision 7 leads nowhere in a fresh clone, a new worktree or a cloud agent** → Unresolved. Either commit the shared docs, after checking them for anything that shouldn't be public, or accept that agents only work from the owner's main folder.
- **A deleted secret turns out to be needed** → GitHub never shows secret values again. The owner confirms `DATABASE_URL` and `NEXTAUTH_SECRET` are stored elsewhere first.

## Migration Plan

1. Merge the workflow, test and documentation changes as one PR from a new branch off `main`.
2. Confirm every workflow passes on `main`.
3. Rebase one Dependabot PR and confirm it passes.
4. Turn on branch protection, then confirm that a deliberately failing PR can't be merged.
5. Delete the unused secrets and clear the Dependabot backlog.

**Rollback**: turn off branch protection in GitHub settings and revert the PR. No application code or data is involved.
