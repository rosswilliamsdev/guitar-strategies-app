import NextAuth from "next-auth";
import { Role, StudentProfile } from "@prisma/client";
import type { SafeTeacherProfile } from "@/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      teacherProfile?: SafeTeacherProfile | null;
      studentProfile?: StudentProfile | null;
      isAdmin?: boolean;
    };
  }

  interface User {
    role: Role;
    teacherProfile?: SafeTeacherProfile | null;
    studentProfile?: StudentProfile | null;
    isAdmin?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: Role;
    teacherProfile?: SafeTeacherProfile | null;
    studentProfile?: StudentProfile | null;
    isAdmin?: boolean;
  }
}