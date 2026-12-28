# library-search Specification

## Purpose
How teachers and students find files anywhere in the library.

## Requirements
### Requirement: Search covers the whole library
The system SHALL search the titles, descriptions and tags of every file in the library, whatever folder is open. Search MUST ignore case, match part of a word, need at least 2 characters, and treat special characters as plain text.

#### Scenario: Match in another folder
- **WHEN** a user viewing `Exercises` searches for "blues"
- **THEN** a matching file in `Songs` is listed

#### Scenario: Special characters
- **WHEN** a user searches for "100%"
- **THEN** only files containing "100%" are listed

#### Scenario: Results ordered by relevance
- **WHEN** a search matches several files
- **THEN** titles that start with the search come first, then other title matches, then description matches, then tag matches

### Requirement: Results show where files are
Each search result SHALL show the file's folder path and let the user preview the file, download it or go to its folder.

#### Scenario: Going to a file's folder
- **WHEN** a user clicks the path of a result
- **THEN** that folder opens and the search is cleared

#### Scenario: Nothing found
- **WHEN** no file matches
- **THEN** a message names the search and suggests different keywords or browsing folders

### Requirement: Clearing a search returns to the open folder
The system SHALL clear the search when the user presses Escape or the clear button, and show the folder that was open.

#### Scenario: Escape pressed
- **WHEN** a user who searched from `Songs` presses Escape in the search box
- **THEN** the contents of `Songs` are shown

### Requirement: Search is limited to the user's library
Search MUST only return files from the teacher's own library or, for a student, their current teacher's library.

#### Scenario: Another teacher has a matching file
- **WHEN** a student searches for a word that also appears in a file of a teacher who isn't theirs
- **THEN** that file isn't listed
