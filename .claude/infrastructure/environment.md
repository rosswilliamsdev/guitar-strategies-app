# Environment and Setup

## Variables

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | Required. PostgreSQL connection string |
| `NEXTAUTH_SECRET` | Required. At least 32 characters: `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Required in production. Defaults to `http://localhost:3000` |
| `RESEND_API_KEY` | Email |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME` | File uploads and downloads |
| `OPENAI_API_KEY` | Voice-to-notes |
| `REDIS_URL` | Optional. Shared cache and rate limiting in production |
| `CRON_SECRET` | Protects `/api/cron/*`. If it isn't set, those routes are open |

`lib/env-validation.ts` still checks `BLOB_READ_WRITE_TOKEN`, from before the move to S3, and doesn't check the AWS variables.

## Local development

Local PostgreSQL runs through Postgres.app. `npm run seed` creates these users and can be run repeatedly:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@guitarstrategies.com` | `Admin123!` |
| Teacher | `teacher@guitarstrategies.com` | `Admin123!` |
| Student | `student@guitarstrategies.com` | `Admin123!` |

These are for development only.

CI builds with a dummy `DATABASE_URL`, so nothing should query the database at build time.
