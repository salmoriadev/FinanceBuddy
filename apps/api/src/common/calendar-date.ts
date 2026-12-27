/**
 * Reads the calendar day written in an ISO 8601 value as the midnight UTC that
 * Prisma stores in a PostgreSQL DATE column. A time or offset is ignored, so the
 * day the client sent never moves to a neighbouring one.
 */
export const parseCalendarDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
