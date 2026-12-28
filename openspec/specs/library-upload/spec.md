# library-upload Specification

## Purpose
How uploaded files get into the right library folder.

## Requirements
### Requirement: Files are uploaded to a folder
The system SHALL let a teacher upload one or more files to any of their folders or to the top level. The upload form MUST start with the folder the teacher came from and show the destination's full path. All files in a bulk upload go to the same destination.

#### Scenario: Upload from inside a folder
- **WHEN** a teacher viewing `Songs / Blues` chooses to upload a file
- **THEN** the form shows "Uploading to: Library / Songs / Blues", and after the upload the teacher returns to that folder, which contains the file

#### Scenario: Different destination chosen
- **WHEN** a teacher picks another folder in the form
- **THEN** the files are uploaded to that folder

#### Scenario: Upload from the top level
- **WHEN** a teacher uploads a file from the top level without choosing a folder
- **THEN** the file is saved at the top level

### Requirement: Upload destinations are checked
The system MUST refuse an upload to a folder that doesn't exist or belongs to another teacher, before storing the file.

#### Scenario: Another teacher's folder
- **WHEN** a teacher uploads to a folder they don't own
- **THEN** the system responds with 403 and stores nothing

#### Scenario: Unknown folder
- **WHEN** a teacher uploads to a folder that doesn't exist
- **THEN** the system responds with 400 and stores nothing

### Requirement: Uploads survive a deleted folder
If the destination is deleted while a file is being uploaded, the system MUST save the file at the top level and tell the teacher.

#### Scenario: Folder deleted during an upload
- **WHEN** another tab deletes the destination while the file is being stored
- **THEN** the file is saved at the top level and a message says so

#### Scenario: Folder deleted partway through a bulk upload
- **WHEN** the destination is deleted after some files have finished
- **THEN** the teacher is told that the finished files are at the top level, and can choose another folder for the rest without uploading the finished ones again
