# Kumon Cloud ↔ PC Excel Two-Way Sync

## Non-negotiable data rule
The four local workbooks in `E:\\Daily  Tracker` remain the authoritative master files on the office PC. The cloud must never silently replace them. All cloud-originated edits are queued as approved change requests and are applied by the PC consumer only after checking the workbook fingerprint, target sheet/cell, expected old value, lock state, and operation allowlist.

## Existing state inspected on 2026-12-21
- Cloudflare Worker source: `src/index.js`; it currently exposes authenticated `GET /api/dashboard` only.
- Worker reads four workbook mirrors from Dropbox folder `/Daily Tracker/` (the dashboard currently parses only fee and finance data).
- `public/index.html` is a read-only dashboard and stores a dashboard password in sessionStorage.
- Supabase project `brac-kumon-kallyanpur` is on the Free organization but was paused/inactive when inspected. Restore was requested; it had not yet reached `ACTIVE_HEALTHY` at the time of inspection.
- Existing branch `readonly-dashboard-v2` is the base. Work is isolated on `cloud-two-way-sync`; production has not been changed.

## Target architecture
1. **Mobile PWA** sends an authenticated, typed change request to the Cloudflare Worker.
2. **Cloud queue** stores requests with unique request IDs, status, approval receipt, created time, workbook/sheet/record identity, expected old value, and an idempotency key.
3. **PC Sync Agent** starts automatically with Windows, checks that the master folder and Dropbox mirror are available, then polls for approved jobs.
4. Before applying a job, the agent:
   - verifies the request signature/authentication and allowed operation type;
   - checks the target workbook hash/version and expected old value;
   - waits if Excel is open or a workbook lock/temp file is present;
   - creates a timestamped backup;
   - applies only the approved cell patch using the existing XML-preserving patcher;
   - reopens/verifies the workbook and edited values;
   - records a durable local activity log and acknowledges the job.
5. The agent mirrors the updated master workbook to Dropbox. The existing Cloudflare Worker then reads the Dropbox mirror for dashboard refresh.
6. For PC-originated edits, the agent detects stable local workbook changes, verifies no cloud job is currently applying to that workbook, and uploads/copies the new version to the Dropbox mirror. The cloud dashboard then reflects the PC edit.
7. Conflicts are never auto-overwritten. A conflict is held for review and surfaced in the dashboard.

## Offline behavior
- If the PC is off, approved cloud requests remain queued and visible as **Pending PC Sync**. They are not falsely marked as applied to Excel.
- The dashboard must clearly show the last successful PC sync time and pending/conflict counts.
- Once the PC starts, the agent drains the queue in order and reports per-request results.
- The PWA may display pending changes as pending overlays, but must not present them as committed Excel data until the PC acknowledges successful application.

## Safety and reliability requirements
- No browser code receives Dropbox refresh tokens, Supabase service-role keys, or other secrets.
- All exposed database tables use RLS; privileged operations run only in a server-side worker with a secret stored in its environment.
- Idempotent processing: repeated polling or retries cannot apply the same request twice.
- Compare-and-swap: the old value and workbook version must match before patching.
- Backups are created before every write; no destructive bulk workbook rewrite.
- Use atomic temp-file replacement after verification; never patch a workbook while Excel has it locked.
- Store per-request audit records: who requested, who approved, what changed, before/after values, workbook, sheet, cell/record, timestamps, backup path, and final status.
- Preserve the existing read-only dashboard and production deployment until preview tests pass.

## Implementation phases
1. Restore/inspect the existing Supabase project and verify its current schema and security posture.
2. Add a minimal private queue/audit schema with RLS and server-only access.
3. Add authenticated Cloudflare Worker endpoints for request creation, approval, PC polling, acknowledgement, and sync heartbeat.
4. Add the Windows background agent and Task Scheduler installer, with a dry-run mode and explicit one-time local setup.
5. Add mobile PWA forms and preview/approval screens for supported operations, starting with the safest validated operations.
6. Run offline/unit tests and test against copies of the four workbooks; verify backup restore, formula/style preservation, duplicate delivery, PC-offline queueing, PC-originated upload, and conflict handling.
7. Only after all acceptance checks pass, deploy the reviewed Worker and PWA.

## Acceptance criteria
- PC-offline approved request remains pending and does not claim the local Excel has changed.
- PC startup automatically applies eligible requests without manual commands.
- A PC-side saved workbook edit appears in the cloud dashboard after sync.
- A mobile-side approved change appears in the PC master workbook after the next startup/online sync.
- No duplicate application after retries/restarts.
- Conflicts never overwrite either version automatically.
- All four master workbooks remain at their original PC paths and are backed up before writes.
