## Why

We want agents to take on more of the work, starting with dependency updates. That is only safe if a green check means the change is sound, and today it doesn't: CI on `main` fails for reasons unrelated to the code, failing PRs can still merge, and the store access and library folder rules aren't tested in CI. Merging to `main` also runs migrations against production, so a bad merge is costly.

## What Changes

**1. Correct the instructions agents read**
- `openspec/config.yaml` says all teachers have admin access, describes a solo-teacher model and names Vercel Blob for storage. Admin is owner-only, stores exist, and files are in S3.
- Replace its copied project facts with a pointer to `.claude/CLAUDE.md`, so they can't drift again. Move or remove its `implementation` rules, which OpenSpec rejects as an unknown artifact.
- Correct the same claims in `.github/copilot-instructions.md`.

**2. Make `main` green**
- Remove the `docker` job from `ci.yml`. It fails on invalid AWS credentials, the app deploys through Vercel, and nothing uses the ECR image. Remove the `dockerfile`, `.dockerignore` and GitHub secrets that only served it.
- Move `npm audit` to its own workflow, which runs daily and on PRs that change dependencies. It reports problems but doesn't block merges, because a newly published advisory can fail every PR at once.
- Remove the `npm-audit.json` upload, because nothing creates that file.
- Correct the README sections on EC2, ECR and Trivy.

**3. Test the riskiest rules**
- Run `__tests__/integration/` in CI against a temporary Postgres database. Run the files one at a time, because each deletes all users in the database they share.
- Fail the CI job if those tests are skipped, so a missing database can't look like a pass.
- Put the student login test back in CI. It was excluded for WebKit problems, but CI only runs Chromium. Fix the cause if it is still flaky.

**4. Enforce the checks**
- Protect `main`: changes arrive by PR, and type check, lint, unit, database, build and Playwright checks must pass. This applies to admins too.
- Don't require an approving review. GitHub doesn't let authors approve their own PRs, so a solo maintainer would be locked out.

**5. Give the pipeline a clean intake**
- Make Playwright CI work without repository secrets. GitHub withholds them from Dependabot PRs, which probably contributes to Playwright failing on all seven open ones.
- Group Dependabot's minor and patch updates into one PR, then merge or close the seven that are open.
- Add an issue template asking for the problem, the expected result and how to verify it.

## Capabilities

### New Capabilities

- `change-verification`: which checks run on a change, what they must cover, and what blocks a merge to `main`
- `work-intake`: how dependency updates and requested work enter the pipeline

### Modified Capabilities

None. App behavior doesn't change.

## Non-goals

- Agents that open, fix or merge PRs. That is the next change, and it depends on this one.
- Auto-merge of any kind
- New tests beyond those already written
- A staging environment, or a different migration process
- Changes to pages, APIs, permissions or the database schema

## Impact

- **CI**: `.github/workflows/ci.yml`, `.github/workflows/playwright.yml`, a new `.github/workflows/audit.yml`, `playwright.config.ci.ts`
- **Repository settings**: branch protection on `main`, applied by the owner after the new checks have passed there. Direct pushes to `main` stop working, including for hotfixes.
- **Removed**: `dockerfile`, `.dockerignore`, and repository secrets no workflow reads
- **Agent instructions and docs**: `openspec/config.yaml`, `.github/copilot-instructions.md`, `README.md`, `.claude/testing/test-organization.md`
- **Intake**: `.github/dependabot.yml`, a new `.github/ISSUE_TEMPLATE/`
- **Dependencies**: none added
- **Users**: no visible change, so there is no mobile or accessibility impact
