# library-folders Specification

## Purpose
How teachers organize their library in folders, and what their students can see.

## Requirements
### Requirement: Teachers organize their library in folders
The system SHALL let a teacher create folders at the top level of their library or inside another of their folders, with no fixed limit on levels. A name MUST have 1 to 100 characters, MUST NOT contain `/`, and MUST be unique among the folders in the same place.

#### Scenario: Folder created in the current location
- **WHEN** a teacher viewing `Songs` creates a folder named `Blues`
- **THEN** `Blues` appears inside `Songs`

#### Scenario: Name already taken
- **WHEN** a teacher creates `Songs` where a folder named `Songs` already exists, including at the top level
- **THEN** no folder is created and the message says that a folder with that name already exists there

#### Scenario: Path too long to store
- **WHEN** a new folder's full path would exceed 2,000 bytes
- **THEN** no folder is created and the message suggests shorter names or fewer levels

### Requirement: Folders can be browsed
The system SHALL show the folders and files in the current location, folders first, with a breadcrumb for each level above it. Each folder MUST have its own address, so that links and the browser's back button work.

#### Scenario: Folder opened
- **WHEN** a user double-clicks a folder, taps it on a touch screen, or presses Enter on it
- **THEN** its contents are shown, and the address and breadcrumb show the folder

#### Scenario: Breadcrumb used
- **WHEN** a user in `Library / Songs / Blues` clicks `Songs`
- **THEN** the contents of `Songs` are shown

#### Scenario: Folder no longer exists
- **WHEN** a user opens the address of a folder that was deleted or never existed
- **THEN** a message says it wasn't found, and the closest known folder above it that still exists is shown, or otherwise the top level

### Requirement: Teachers rename folders
The system SHALL let a teacher rename a folder under the same rules as creating one. The paths of the folders inside it MUST be updated, and no other folder's path may change.

#### Scenario: Folder with contents renamed
- **WHEN** a teacher renames `Songs` to `Tunes`
- **THEN** the path of `Songs / Blues` becomes `Tunes / Blues`, and its files stay in it

#### Scenario: Folder added during a rename
- **WHEN** a folder is created inside `Songs` in one tab while `Songs` is renamed in another
- **THEN** the new folder's path uses the new name

### Requirement: Deleting folders keeps their files
The system SHALL let a teacher delete one or more folders together with the folders inside them. The files in them MUST NOT be deleted and MUST move to the top level. Before deleting, the system MUST show how many subfolders will be deleted and how many files will move.

#### Scenario: Folder with contents deleted
- **WHEN** a teacher confirms deleting a folder that holds 3 subfolders and 20 files
- **THEN** all 4 folders are deleted and the 20 files appear at the top level

#### Scenario: Files selected along with folders
- **WHEN** a teacher selects a folder and a file and confirms deleting them
- **THEN** the selected file is permanently deleted, and the files inside the folder move to the top level

### Requirement: Folder access follows the teacher
Only the teacher who owns a folder SHALL be able to change it. Students MUST see all of their current teacher's folders, read-only.

#### Scenario: Student browses
- **WHEN** a student opens the library
- **THEN** they see their teacher's folders, without options to create, rename or delete

#### Scenario: Student or another teacher tries a change
- **WHEN** a student tries to change a folder, or a teacher tries to change another teacher's folder
- **THEN** the request is refused and nothing changes

#### Scenario: Student changes teacher
- **WHEN** a student moves to another teacher
- **THEN** they see the new teacher's library and no longer see the previous teacher's
