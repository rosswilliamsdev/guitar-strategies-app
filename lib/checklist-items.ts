/**
 * @fileoverview Saving a checklist's items in one go. Shared by teacher
 * checklists (Curriculum) and students' own checklists (StudentChecklist).
 *
 * Items are updated in place, never recreated: students' progress and past
 * lessons refer to them by ID.
 */

interface SavedItem {
  id: string;
  title: string;
  sortOrder: number;
}

/**
 * Works out which rows to write so the items match the edited list. Items that
 * no longer exist are skipped, because they were deleted elsewhere while the
 * form was open.
 *
 * @param saved - The checklist's current items, without any being removed
 * @param edited - The list from the form. Items without an ID are new.
 */
export function planItemChanges(
  saved: SavedItem[],
  edited: { id?: string; title: string }[],
) {
  const savedById = new Map(saved.map((item) => [item.id, item]));
  const updates: SavedItem[] = [];
  const additions: Omit<SavedItem, "id">[] = [];
  let lastOrder = -1;

  for (const { id, title } of edited) {
    if (id === undefined) {
      additions.push({ title, sortOrder: ++lastOrder });
      continue;
    }
    const current = savedById.get(id);
    if (!current) continue;
    // Gaps are fine, so removing an item doesn't rewrite all those after it
    const sortOrder =
      current.sortOrder > lastOrder ? current.sortOrder : lastOrder + 1;
    lastOrder = sortOrder;
    if (title !== current.title || sortOrder !== current.sortOrder) {
      updates.push({ id, title, sortOrder });
    }
  }
  return { updates, additions };
}

/**
 * A curriculum with each student's totals counted from its current items. The
 * stored totals are only updated when a student ticks something, so they are
 * wrong as soon as the teacher adds or removes items.
 */
export function withCurrentProgress<
  Progress extends { itemProgress: { status: string }[] },
  Curriculum extends {
    sections: { items: unknown[] }[];
    studentProgress: Progress[];
  },
>(curriculum: Curriculum) {
  const totalItems = curriculum.sections.reduce(
    (sum, section) => sum + section.items.length,
    0,
  );
  return {
    ...curriculum,
    studentProgress: curriculum.studentProgress.map((progress) => {
      const completedItems = progress.itemProgress.filter(
        (item) => item.status === "COMPLETED",
      ).length;
      return {
        ...progress,
        totalItems,
        completedItems,
        progressPercent: totalItems > 0 ? (completedItems / totalItems) * 100 : 0,
      };
    }),
  };
}
