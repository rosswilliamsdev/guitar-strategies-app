# work-intake Specification

## Purpose
How new work arrives: dependency updates from Dependabot and requests from the issue form.
## Requirements
### Requirement: Routine dependency updates arrive together
Dependabot SHALL group minor and patch npm updates into one pull request a month. Major updates MUST stay separate so each can be reviewed alone.

#### Scenario: Several small updates available
- **WHEN** Dependabot's monthly run finds minor or patch updates for several npm packages
- **THEN** it opens one pull request containing all of them

#### Scenario: Major update available
- **WHEN** a major update that isn't on the ignore list is available
- **THEN** it gets its own pull request

### Requirement: Requested work states how to verify it
The repository SHALL offer an issue form that requires the problem, the expected result and how to verify it. The form MUST warn that issues are public and must not include student or teacher details.

#### Scenario: Issue submitted without verification steps
- **WHEN** someone using the form leaves the verification field empty
- **THEN** GitHub doesn't accept the issue

#### Scenario: Issue touches a sensitive area
- **WHEN** someone fills in the form
- **THEN** they can mark that the work affects sign-in or permissions, the database schema, invoicing or student data

