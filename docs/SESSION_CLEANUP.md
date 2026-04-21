# Session Management & Cron Jobs

This document describes the session management and automated cleanup functionality implemented in the BDI backend.

## Overview

The application includes automated session cleanup using cron jobs to maintain database performance and security by removing expired and invalid sessions.

## Session Repository

The `SessionRepository` provides methods to manage user sessions in the database:

### Key Methods

- `findByToken(token: string)` - Find a session by token
- `findByTokenWithUser(token: string)` - Find session with user data
- `invalidateSession(token: string)` - Mark a session as invalid
- `extendSession(token: string, extensionTimeMs?: number)` - Extend session expiry
- `cleanupExpiredSessions()` - Clean up expired sessions (used by cron jobs)

## Cron Service

The `CronService` handles automated tasks:

### Scheduled Tasks

1. **Daily Session Cleanup** (2:00 AM daily)
   - Marks expired sessions as invalid
   - Removes sessions that have been invalid for 30+ days

2. **Weekly Old Session Cleanup** (3:00 AM Sundays)
   - Additional cleanup for old invalid sessions

### Configuration

Cron jobs are automatically started in production environment only. In development, they remain disabled to avoid interference during testing.

## API Endpoints

### Admin Cron Management

Base URL: `/admin/cron/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/status` | Get status of all cron jobs |
| POST | `/cleanup-sessions` | Manually trigger session cleanup |
| POST | `/start-task` | Start a specific cron task |
| POST | `/stop-task` | Stop a specific cron task |
| POST | `/execute-task` | Execute a specific task immediately |

### Example Requests

#### Get Cron Status
```bash
curl -X GET http://localhost:3001/admin/cron/status
```

#### Manual Session Cleanup
```bash
curl -X POST http://localhost:3001/admin/cron/cleanup-sessions
```

#### Execute Specific Task
```bash
curl -X POST http://localhost:3001/admin/cron/execute-task \
  -H "Content-Type: application/json" \
  -d '{"taskName": "cleanup-expired-sessions"}'
```

## Manual Scripts

### Session Cleanup Script

Run manual session cleanup:

```bash
bun run cleanup-sessions
```

This script can be useful for:
- Testing cleanup functionality
- One-time manual cleanup
- Deployment scripts
- Debugging session issues

## Cron Schedule Format

The cron expressions used follow the standard format:

```
* * * * *
│ │ │ │ │
│ │ │ │ └── Day of Week (0-6, Sunday=0)
│ │ │ └──── Month (1-12)
│ │ └────── Day of Month (1-31)
│ └──────── Hour (0-23)
└────────── Minute (0-59)
```

### Current Schedules

- `0 2 * * *` - Daily at 2:00 AM (session cleanup)
- `0 3 * * 0` - Weekly on Sunday at 3:00 AM (old session cleanup)

## Environment Configuration

### Production
- All cron jobs are automatically started
- Logs are written at INFO level
- Cleanup runs automatically according to schedule

### Development
- Cron jobs are disabled by default
- Manual execution available via API endpoints
- Debug logging available

## Monitoring & Logging

All cron job activities are logged with the following information:
- Task name and description
- Execution start and completion times
- Number of sessions cleaned up
- Error details if failures occur

### Log Examples

```json
{
  "level": "info",
  "taskName": "cleanup-expired-sessions",
  "cleanedCount": 15,
  "message": "Expired sessions cleanup completed"
}
```

## Best Practices

1. **Production Deployment**
   - Ensure `NODE_ENV=production` is set
   - Monitor logs for cleanup activities
   - Set up alerts for cleanup failures

2. **Database Performance**
   - Regular cleanup prevents session table bloat
   - Indexes on `token`, `isValid`, and `expiresAt` columns
   - Consider partitioning for very large deployments

3. **Security**
   - Admin endpoints should be protected with authentication
   - Regular cleanup ensures expired sessions cannot be used
   - Monitor for unusual session patterns

## Troubleshooting

### Common Issues

1. **Cron jobs not starting**
   - Check `NODE_ENV` environment variable
   - Verify application startup logs
   - Ensure no database connection issues

2. **Cleanup not working**
   - Check database permissions
   - Verify session table structure
   - Review error logs for specific issues

3. **Performance impact**
   - Cleanup operations use transactions
   - Large cleanups may take time
   - Consider adjusting cleanup frequency for high-volume systems

### Debug Commands

```bash
# Check cron job status
curl http://localhost:3001/admin/cron/status

# Run manual cleanup
bun run cleanup-sessions

# Check application logs
tail -f logs/application.log
```

## Future Enhancements

Potential improvements to consider:

1. **Configurable Schedules**
   - Environment-based cron expressions
   - Dynamic schedule updates via API

2. **Advanced Monitoring**
   - Metrics for cleanup performance
   - Alerts for cleanup failures
   - Dashboard for session statistics

3. **Selective Cleanup**
   - User-specific session cleanup
   - Cleanup based on inactivity patterns
   - Configurable retention periods
