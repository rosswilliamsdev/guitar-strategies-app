Each task is meant to take 1–2 hours at most. "Done when" is the acceptance check. Tasks marked **[owner]** change GitHub or AWS settings, so the owner does them or approves each one.

Tasks 4.1 and 4.2 are written. They stay open until the PR is merged, because GitHub only reads those files from `main`.

## 1. Agent instructions

- [x] 1.1 [P0][docs] Replace the project facts in `openspec/config.yaml` with a pointer to `.claude/CLAUDE.md`, and delete the `implementation` rules. Done when `openspec instructions proposal --change trustworthy-checks` shows the pointer and no unknown-artifact warning.
- [x] 1.2 [P0][docs] Correct roles, permissions, stores, scheduling and file storage in `.github/copilot-instructions.md`. Done when nothing in it contradicts `.claude/CLAUDE.md`, including who can cancel lessons.

## 2. CI workflows

- [x] 2.1 [P0][ci] Remove the `docker` job from `.github/workflows/ci.yml`, and delete `dockerfile` and `.dockerignore`. Keep `output: "standalone"`. Done when `git grep -i ecr -- .github` finds nothing.
- [x] 2.2 [P0][ci] Move the audit into `.github/workflows/audit.yml`, run daily, on demand and on PRs that change `package.json` or `package-lock.json`. Drop the `npm-audit.json` upload. Done when `ci.yml` has no audit job and the new workflow passes on this PR or an on-demand run.
- [x] 2.3 [P0][ci] Add the `database` job to `ci.yml`, following design decision 1. Done when all the tests in `__tests__/integration/` pass in CI.
- [x] 2.4 [P0][ci] Fail the `database` job when tests are skipped or none run. Needs 2.3. Done when a temporary commit that unsets `TEST_DATABASE_URL` fails the job, and that commit is then removed.
- [x] 2.5 [P0][ci] Replace the secrets in `.github/workflows/playwright.yml` with a generated `NEXTAUTH_SECRET` and a dummy `OPENAI_API_KEY`. Done when the workflow contains no `secrets.` reference and passes.

## 3. Student login test

- [x] 3.1 [P0][test] Make `tests/auth-student-login.spec.ts` wait for the dashboard URL and visible content. Done when it passes 20 times in a row in Chromium against a production build, using `--repeat-each=20 --retries=0`.
- [x] 3.2 [P0][test] Remove its exclusion, and the comment explaining it, from `playwright.config.ci.ts`. Needs 3.1. Done when the CI log shows the test running.

## 4. Intake

- [x] 4.1 [P1][ci] In `.github/dependabot.yml`, group minor and patch npm updates and remove the `docker` entry. Done when GitHub's Dependabot page shows no configuration error after merging.
- [ ] 4.2 [P1][docs] Add an issue form in `.github/ISSUE_TEMPLATE/` that meets the `work-intake` spec. Done when GitHub shows the form after merging and refuses an issue without verification steps. **Not checked:** the form is on `main`, but nobody has confirmed on GitHub that it refuses an incomplete issue.

## 5. Documentation

- [x] 5.1 [P1][docs] Update the README sections on hosting, security scanning, CI and deployment to match the project. Done when EC2, ECR, Trivy and automated rollback are no longer described as current, and the "100% API route coverage" claim is removed or backed by a measurement.
- [x] 5.2 [P1][docs] Update `.claude/testing/test-organization.md` with the database job, the required check names, the protection settings and the emergency steps. Update the line in `.claude/CLAUDE.md` that says database tests are skipped in CI. Needs 2.3. Done when both match the workflows.

## 6. Rollout

- [x] 6.1 [P0][ci] After the PR is merged, confirm that every workflow passes on `main`. Needs groups 1–5. Done when the latest `main` commit has no failed checks.
- [x] 6.2 [P0][ci] **[owner]** Rebase one open npm Dependabot PR. Needs 6.1. Done when `quality`, `database` and `test` pass on it, or any failure is traced to the update itself.
- [x] 6.3 [P0][ci] **[owner]** Turn on branch protection for `main` with the settings in design decision 6. Needs 6.2. Done when a throwaway PR with a failing test can't be merged. Close it afterwards.
- [ ] 6.4 [P1][security] **[owner]** Delete the repository secrets no workflow reads: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ECR_REPO`, `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_SECRET_TEST` and `OPENAI_API_KEY`. Needs 6.1. Done when they are gone, after confirming that any values still in use are stored elsewhere. **Moved to #86.**
- [ ] 6.5 [P1][security] **[owner]** Deactivate the old ECR access key in AWS if it still exists. First confirm that it isn't the key Vercel uses for S3. Done when the key is inactive and file uploads still work. **Moved to #86.**
- [x] 6.6 [P1][ci] **[owner]** Clear the seven open Dependabot PRs: replace #56–#60 with the grouped update, review #61 (`actions/checkout` 4 to 7) alone, and close #62 (Docker). Needs 6.3. Done when none of the seven is open.
