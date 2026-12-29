# Logging

Use the loggers from `lib/logger.ts` instead of `console`:

`log` (general) · `apiLog` · `dbLog` · `emailLog` · `schedulerLog` · `invoiceLog` · `authLog`

Pass details as an object, not inside the message:

```typescript
apiLog.error("Failed to create lesson", {
  teacherId,
  error: error instanceof Error ? error.message : String(error),
});
```

- Log IDs rather than names, and never passwords or tokens.
- Logs go to the console only: readable text in development, JSON in production, where Vercel captures them. File logging is off because Vercel is serverless.
- The level is `debug` in development and `info` in production.
- In the browser, the same loggers fall back to `console`. In middleware, use `console` directly.
