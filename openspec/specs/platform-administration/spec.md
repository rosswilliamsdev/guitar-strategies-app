# platform-administration Specification

## Purpose
What the platform owner can do with stores: create them, choose their owners, and activate or deactivate them.

## Requirements
### Requirement: Platform owner creates stores
The system SHALL let only the platform owner create a store. Creating a store MUST assign one existing teacher account as its owner in the same transaction.

#### Scenario: Store created
- **WHEN** the platform owner submits a store name and the email of a teacher who isn't in a store
- **THEN** the store is created with that teacher as its owner

#### Scenario: Chosen owner already belongs to a store
- **WHEN** the chosen teacher already has a store membership
- **THEN** the system rejects the request and creates no store

#### Scenario: Someone else tries to create a store
- **WHEN** a store owner or teacher calls the store creation API
- **THEN** the system responds with 403

### Requirement: Store ownership does not grant platform admin
The system MUST NOT set `isAdmin` or change `User.role` when assigning a store owner.

#### Scenario: Store owner opens the platform admin area
- **WHEN** a store owner who isn't the platform owner opens any `/admin` page
- **THEN** the system redirects them to `/dashboard`

### Requirement: Platform owner changes a store's owner
The system SHALL let the platform owner make another active member the store's owner. The previous owner MUST become a regular member in the same transaction.

#### Scenario: Ownership changed
- **WHEN** the platform owner selects another active member as owner
- **THEN** that member can use `/store` on their next request and the previous owner can't

### Requirement: Platform owner deactivates and reactivates stores
The system SHALL let the platform owner deactivate and reactivate a store. Deactivation MUST NOT change its teachers' access to their own students, lessons or invoices.

#### Scenario: Store deactivated
- **WHEN** the platform owner deactivates a store
- **THEN** its owner loses access to `/store` on their next request, and its teachers continue working as before

