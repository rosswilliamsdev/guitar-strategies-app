# change-verification Specification

## Purpose
How every change is checked before it reaches `main`, and what a passing check proves.
## Requirements
### Requirement: Required checks run on every pull request to main
Every pull request to `main` SHALL run type checking, linting, unit tests, database tests, a production build and end-to-end tests. These checks MUST NOT depend on repository secrets.

#### Scenario: Pull request opened
- **WHEN** a pull request to `main` is opened or updated
- **THEN** the `quality`, `database` and `test` checks run and report a result

#### Scenario: Pull request from Dependabot
- **WHEN** Dependabot opens a pull request, so repository secrets are unavailable
- **THEN** the same checks run and can pass

### Requirement: Database tests run against a real database
The database tests SHALL run in CI against a temporary PostgreSQL database built from the committed migrations. The check MUST fail if any database test is skipped or none run.

#### Scenario: Access rule broken
- **WHEN** a change lets a store owner see a teacher's private students
- **THEN** the `database` check fails

#### Scenario: Migration does not apply
- **WHEN** a committed migration fails on an empty database
- **THEN** the `database` check fails before any tests run

#### Scenario: Tests skipped
- **WHEN** the database address is missing, or a database test is marked as skipped
- **THEN** the `database` check fails

### Requirement: Signing in is tested for students
The end-to-end check SHALL include a student signing in through the login form.

#### Scenario: Student sign-in broken
- **WHEN** a change stops students from signing in
- **THEN** the `test` check fails

### Requirement: Failing changes cannot reach main
GitHub SHALL block changes to `main` unless they arrive by pull request, are up to date with `main` and pass every required check. This MUST apply to administrators, and an approving review MUST NOT be required.

#### Scenario: Required check fails
- **WHEN** a required check fails or hasn't finished
- **THEN** the pull request can't be merged

#### Scenario: Direct push
- **WHEN** anyone, including the owner, pushes a commit directly to `main`
- **THEN** GitHub rejects it

#### Scenario: Owner merges their own work
- **WHEN** the owner's up-to-date pull request passes every required check
- **THEN** the owner can merge it without another person's approval

### Requirement: Vulnerability reports do not block unrelated work
Dependencies SHALL be audited for high and critical vulnerabilities every day and on pull requests that change them. The audit MUST NOT be a required check.

#### Scenario: New advisory published
- **WHEN** an advisory is published for a package already in use
- **THEN** the next daily audit fails and unrelated pull requests can still be merged

#### Scenario: Dependency changed
- **WHEN** a pull request changes `package.json` or `package-lock.json`
- **THEN** the audit runs and shows its result on the pull request

### Requirement: A failure on main means something is wrong
Workflows that run on `main` SHALL only include jobs the project uses, so that a failure always calls for action.

#### Scenario: Sound change merged
- **WHEN** a change that passed every required check is merged
- **THEN** no workflow on `main` fails because of unused infrastructure or expired credentials

### Requirement: Agent instructions match the project
Instructions given to coding agents SHALL agree with `.claude/CLAUDE.md` on permissions, roles, stores and services. OpenSpec's project context MUST refer to that file instead of repeating its facts.

#### Scenario: Proposal drafted
- **WHEN** an agent loads OpenSpec's instructions to write a proposal
- **THEN** they direct it to `.claude/CLAUDE.md` and don't say that teachers have admin access

