# library-upload Specification

## Purpose
How uploaded files get into the right library folder.

## Requirements
### Requirement: Files are uploaded to a folder
The system SHALL let a teacher upload one or more files to any of their folders or to the top level. The upload form MUST start with the folder the teacher came from and show the destination's full path. Files chosen one by one for a bulk upload all go to the same destination.

#### Scenario: Upload from inside a folder
- **WHEN** a teacher viewing `Songs / Blues` chooses to upload a file
- **THEN** the form shows "Uploading to: Library / Songs / Blues", and after the upload the teacher returns to that folder, which contains the file

#### Scenario: Different destination chosen
- **WHEN** a teacher picks another folder in the form
- **THEN** the files are uploaded to that folder

#### Scenario: Upload from the top level
- **WHEN** a teacher uploads a file from the top level without choosing a folder
- **THEN** the file is saved at the top level

### Requirement: Whole folders can be uploaded
The system SHALL let a teacher upload a folder of up to 500 files from their computer. It MUST recreate the folder and the subfolders that hold files inside the chosen destination, and reuse library folders that already exist there with the same names. Hidden files MUST be ignored, and unsupported or oversized files MUST be skipped and counted.

#### Scenario: Folder with subfolders
- **WHEN** a teacher uploads a folder `Songs` that contains `Blues/12-bar.pdf`
- **THEN** the file is in `Songs / Blues` inside the destination

#### Scenario: Same file name in two subfolders
- **WHEN** two subfolders each contain `notes.pdf`
- **THEN** both files are uploaded, each to its own folder

#### Scenario: Folder uploaded again
- **WHEN** a teacher uploads a folder again after adding a file to it
- **THEN** only the new file is uploaded and no folder is duplicated

#### Scenario: More files than the upload limit allows
- **WHEN** a folder holds more files than the server accepts at once
- **THEN** the upload pauses and continues without the teacher doing anything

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
