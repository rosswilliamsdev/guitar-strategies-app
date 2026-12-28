/**
 * @fileoverview NextAuth.js configuration for Guitar Strategies application.
 * Handles authentication with credentials provider and Prisma adapter.
 */

import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { prisma } from "./db";
import { authLog } from "@/lib/logger";

// Log warning if running in production mode with HTTP (relaxed security for testing/IP-based deployments)
if (process.env.NODE_ENV === 'production' && process.env.NEXTAUTH_URL && !process.env.NEXTAUTH_URL.startsWith('https://')) {
  authLog.warn('Running in production mode with HTTP URL - secure cookies disabled for non-HTTPS deployment', {
    nextauthUrl: process.env.NEXTAUTH_URL,
    environment: process.env.NODE_ENV,
    recommendation: 'Use HTTPS with SSL/TLS for production deployments'
  });
}

/**
 * NextAuth.js configuration options.
 *
 * Configures authentication with:
 * - JWT strategy for session handling
 * - Credentials provider for email/password authentication
 * - Custom callbacks for role-based access and profile data
 *
 * @see https://next-auth.js.org/configuration/options
 */
export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
    updateAge: 24 * 60 * 60, // Update session every 24 hours
  },
  jwt: {
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
  },
  cookies: {
    sessionToken: {
      name: `${process.env.NODE_ENV === 'production' && process.env.NEXTAUTH_URL?.startsWith('https://') ? '__Secure-' : ''}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        // Only use secure cookies when NEXTAUTH_URL uses HTTPS
        secure: process.env.NODE_ENV === 'production' && process.env.NEXTAUTH_URL?.startsWith('https://'),
      },
    },
  },
  // Only use secure cookies for HTTPS deployments (allows HTTP for localhost/IP-based testing)
  useSecureCookies: process.env.NODE_ENV === 'production' && process.env.NEXTAUTH_URL?.startsWith('https://'),
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      /**
       * Authorize user credentials against the database.
       *
       * @param credentials - User credentials from login form
       * @returns User object if authentication successful, null otherwise
       */
      async authorize(credentials) {
        authLog.info("Authorization attempt", {
          email: credentials?.email,
          hasPassword: !!credentials?.password,
        });

        if (!credentials?.email || !credentials?.password) {
          authLog.warn("Missing credentials for login attempt");
          return null;
        }

        try {
          // Find user with associated profiles
          const user = await prisma.user.findUnique({
            where: {
              email: credentials.email,
            },
            omit: { password: false }, // needed to verify the login
            include: {
              teacherProfile: true,
              studentProfile: true,
            },
          });

          authLog.info("User lookup completed", {
            found: !!user,
            email: user?.email,
            role: user?.role,
            hasPassword: !!user?.password,
          });

          if (!user || !user.password) {
            authLog.warn("User not found or no password", {
              email: credentials.email,
            });
            return null;
          }

          // Verify password using bcrypt
          const isPasswordValid = await bcrypt.compare(
            credentials.password,
            user.password
          );

          authLog.info("Password validation completed", {
            isValid: isPasswordValid,
            email: credentials.email,
          });

          if (!isPasswordValid) {
            authLog.warn("Invalid password provided", {
              email: credentials.email,
            });
            return null;
          }

          const authResult = {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            teacherProfile: user.teacherProfile,
            studentProfile: user.studentProfile,
            isAdmin:
              user.role === "ADMIN" || user.teacherProfile?.isAdmin || false,
          };

          authLog.info("Authorization successful", {
            id: authResult.id,
            email: authResult.email,
            role: authResult.role,
            isAdmin: authResult.isAdmin,
          });

          return authResult;
        } catch (error) {
          authLog.error("Authorization error", {
            error: error instanceof Error ? error.message : String(error),
            email: credentials.email,
          });
          return null;
        }
      },
    }),
  ],
  callbacks: {
    /**
     * JWT callback - runs whenever a JWT is created, updated, or accessed.
     * Adds user role and profile data to the token for session use.
     */
    async jwt({ token, user, trigger }) {
      authLog.info("JWT callback triggered", {
        trigger,
        hasUser: !!user,
        tokenSub: token.sub,
        tokenRole: token.role,
      });

      if (user) {
        authLog.info("Adding user data to JWT token", {
          id: user.id,
          role: user.role,
          hasTeacherProfile: !!user.teacherProfile,
          hasStudentProfile: !!user.studentProfile,
          isAdmin: user.isAdmin,
        });
        token.role = user.role;
        token.teacherProfile = user.teacherProfile;
        token.studentProfile = user.studentProfile;
        token.isAdmin = user.isAdmin;
      } else if (
        token.isAdmin ||
        token.teacherProfile?.isAdmin ||
        token.role === "ADMIN"
      ) {
        // Tokens live for days, so re-check admin claims against the database.
        // Otherwise revoking admin access wouldn't apply until the next login.
        const current = token.sub
          ? await prisma.user.findUnique({
              where: { id: token.sub },
              select: {
                role: true,
                teacherProfile: { select: { isAdmin: true } },
              },
            })
          : null;
        const teacherIsAdmin = current?.teacherProfile?.isAdmin ?? false;

        if (current) token.role = current.role;
        token.isAdmin = current?.role === "ADMIN" || teacherIsAdmin;
        if (token.teacherProfile) {
          token.teacherProfile = {
            ...token.teacherProfile,
            isAdmin: teacherIsAdmin,
          };
        }
      }

      authLog.info("JWT token prepared", {
        sub: token.sub,
        role: token.role,
        email: token.email || undefined,
      });

      return token;
    },

    /**
     * Session callback - runs whenever a session is accessed with JWT strategy.
     * Enriches session with user role and profile information from token.
     */
    async session({ session, token }) {
      authLog.info("Session callback triggered", {
        hasToken: !!token,
        tokenSub: token.sub,
        tokenRole: token.role,
        sessionUserEmail: session.user?.email,
      });

      if (token && session.user) {
        session.user.id = token.sub!;
        session.user.role = token.role;
        session.user.teacherProfile = token.teacherProfile;
        session.user.studentProfile = token.studentProfile;
        session.user.isAdmin = token.isAdmin;

        authLog.info("Session enriched with user data", {
          id: session.user.id,
          role: session.user.role,
          email: session.user.email,
          isAdmin: session.user.isAdmin,
        });
      }

      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/error",
  },
};
