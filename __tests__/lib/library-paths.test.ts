import { describe, expect, it } from 'vitest';
import {
  canMoveTo,
  displayPath,
  folderDepth,
  folderTrail,
  inTreeOrder,
  isWithin,
  joinPath,
} from '@/lib/library-paths';
import { createFolderSchema, librarySearchSchema } from '@/lib/validations';

const folders = [
  { id: 'warm', name: 'Warm-ups', parentId: 'ex' },
  { id: 'songs', name: 'songs', parentId: null },
  { id: 'jazz', name: 'Jazz', parentId: 'songs' },
  { id: 'ex', name: 'Exercises', parentId: null },
  { id: 'blues', name: 'Blues', parentId: 'songs' },
];

describe('library paths', () => {
  it('builds and describes nested paths', () => {
    const path = joinPath(joinPath('', 'Songs'), 'Blues');
    expect(path).toBe('/Songs/Blues');
    expect(folderDepth(path)).toBe(2);
    expect(displayPath(path)).toBe('Library / Songs / Blues');
    expect(displayPath(null)).toBe('Library');
  });

  it('only counts whole folder names as being inside a folder', () => {
    expect(isWithin('/Songs/Blues', '/Songs')).toBe(true);
    expect(isWithin('/Songs', '/Songs')).toBe(true);
    expect(isWithin('/Songs 2', '/Songs')).toBe(false);
  });

  it('lists the folders above a folder', () => {
    expect(folderTrail(folders, 'blues').map((f) => f.id)).toEqual(['songs', 'blues']);
    expect(folderTrail(folders, null)).toEqual([]);
    expect(folderTrail(folders, 'missing')).toEqual([]);
  });

  it('lists each folder before the ones inside it, ignoring case', () => {
    expect(inTreeOrder(folders).map((f) => f.id)).toEqual([
      'ex', 'warm', 'songs', 'blues', 'jazz',
    ]);
  });
});

describe('folder validation', () => {
  const parse = (name: string) => createFolderSchema.safeParse({ name });

  it.each(['Blues', 'C# major', "Teacher's 50% off_set", '日本語 🎸', 'a'.repeat(100)])(
    'accepts %s',
    (name) => expect(parse(name).success).toBe(true),
  );

  it.each(['', '   ', 'blues/jazz', 'a\nb', 'a\0b', 'a'.repeat(101)])(
    'rejects %j',
    (name) => expect(parse(name).success).toBe(false),
  );

  it('trims names', () => {
    expect(parse('  Blues ').data?.name).toBe('Blues');
  });

  it('needs at least 2 characters to search', () => {
    expect(librarySearchSchema.safeParse(' a ').success).toBe(false);
    expect(librarySearchSchema.safeParse('C#').success).toBe(true);
  });
});

describe('canMoveTo', () => {
  const songs = { id: 'songs', path: '/Songs', parentId: null };
  const blues = { id: 'blues', path: '/Songs/Blues', parentId: 'songs' };
  const similar = { id: 'songs2', path: '/Songs 2', parentId: null };

  it('refuses a folder itself and the folders inside it', () => {
    const items = { folders: [songs], files: [{ folderId: null }] };
    expect(canMoveTo(songs, items)).toBe(false);
    expect(canMoveTo(blues, items)).toBe(false);
    expect(canMoveTo(similar, items)).toBe(true);
  });

  it('refuses the folder that everything is already in', () => {
    const items = { folders: [blues], files: [{ folderId: 'songs' }] };
    expect(canMoveTo(songs, items)).toBe(false);
    expect(canMoveTo(null, items)).toBe(true);
    expect(canMoveTo(null, { folders: [songs], files: [{ folderId: null }] })).toBe(false);
  });
});
