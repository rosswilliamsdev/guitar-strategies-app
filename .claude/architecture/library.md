# Library

Teachers upload files and organize them in folders, nested as deeply as they like. Their current students see the same folders and can search and download, but not change anything.

## Data

- `LibraryFolder.parentId` and `LibraryItem.folderId` are null at the top level.
- `LibraryFolder.path` holds the names from the top level down, such as `/Songs/Blues`. It's unique per teacher, which also stops two folders in one place sharing a name. Names can't contain `/`.
- `sortOrder` isn't used yet. Folders sort by name.
- Files that existed before folders are at the top level. No data was migrated.

## Changing folders

Only change folders through `lib/library-folders.ts`:

- Renaming or moving a folder rewrites the path of every folder below it.
- A move is all or nothing. It's refused if a folder would go inside itself, or if a folder with that name is already there.
- Each change locks the teacher's profile row, so changes from two tabs run one after the other.
- Deleting a folder deletes the folders inside it. The files are kept, and the database moves them to the top level (`onDelete: SetNull`).
- If a folder is deleted while a file is uploading to it, the file is saved at the top level and the upload returns `folderDeleted: true`.

## API

Reading works for teachers and students (`libraryReaderRoute`). Changes are for teachers (`teacherRoute`). Responses are `{ success, data }` or `{ error }`, except for the older upload, delete, download and duplicate routes.

| Route | Purpose |
| --- | --- |
| `GET /api/library?folderId=` | Files in a folder. `root` is the top level. Leave it out for every file. |
| `POST /api/library/upload` | Upload a file (`FormData`), with an optional `folderId` |
| `GET /api/library/search?q=` | Search titles, descriptions and tags in every folder |
| `GET /api/library/folders?parentId=` | Folders in a folder. `root` is the top level. Leave it out for all of them. |
| `POST /api/library/folders` | Create: `{ name, parentId? }` |
| `POST /api/library/folders/ensure` | Find or create nested folders for a folder upload: `{ parentId?, paths }`, each path a list of names. Returns ids in the same order. |
| `DELETE /api/library/folders` | Delete several: `{ ids }` |
| `POST /api/library/move` | Move files and folders: `{ folderIds, fileIds, targetId }`. A null target is the top level. |
| `GET`, `PATCH`, `DELETE /api/library/folders/[id]` | Read, rename (`{ name }`) or delete one |

## Uploading a folder

The bulk upload page reads a folder in the browser, creates the folders with `folders/ensure`, then uploads the files one by one. The server accepts 20 uploads per 30 seconds and blocks for 15 minutes past 40, so `uploadWithinLimit` in `lib/library-upload.ts` waits when it's told to. Files from a folder count as duplicates only within the same library folder. Files chosen one by one are checked against the whole library.

## Pages

`/library?folder=<id>` shows a folder. If it no longer exists, the page goes to the closest folder above it that does.

Teachers move items by dragging them onto a folder or a breadcrumb, or with Move, which also works on touch screens and from the keyboard. Dragging a name or a selected row moves it. Dragging anywhere else in the list selects. Both go through `components/library/use-library-move.ts`.
