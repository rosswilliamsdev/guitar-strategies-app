/** From prisma/seed.ts and prisma/seed-demo.ts, which use the same password */
export const PASSWORD = "Admin123!";

export const ACCOUNTS = {
  teacher: "teacher@guitarstrategies.com",
  student: "student@guitarstrategies.com",
  admin: "admin@guitarstrategies.com",
  "new-teacher": "demo.new.teacher@example.com",
  "new-student": "demo.new.student@example.com",
};

export type Account = keyof typeof ACCOUNTS;

export const sessionFile = (account: Account) =>
  `playwright/.auth/screenshots-${account}.json`;
