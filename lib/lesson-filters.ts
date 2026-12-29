import {
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";

export const DATE_FILTERS = {
  all: "All Time",
  thisWeek: "This Week",
  thisMonth: "This Month",
  lastMonth: "Last Month",
  last3Months: "Last 3 Months",
} as const;

export type DateFilter = keyof typeof DATE_FILTERS;

/** The first and last moment a filter covers. Weeks start on Sunday. */
export function getDateRange(
  filter: DateFilter,
  now: Date,
): { from?: Date; to?: Date } {
  switch (filter) {
    case "thisWeek":
      return { from: startOfWeek(now), to: endOfWeek(now) };
    case "thisMonth":
      return { from: startOfMonth(now), to: endOfMonth(now) };
    case "lastMonth": {
      const month = subMonths(now, 1);
      return { from: startOfMonth(month), to: endOfMonth(month) };
    }
    case "last3Months":
      return { from: startOfMonth(subMonths(now, 3)) };
    default:
      return {};
  }
}
