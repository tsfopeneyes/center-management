# SCI CENTER Work operations

Use this when a Work task says it cannot access Supabase or Firebase. A missing browser control is not evidence that the CLI or the production project is unavailable.

1. Start on the connected Windows PC in the existing SCI CENTER checkout. It may contain newer uncommitted work. Do not substitute a cloud checkout or reset to GitHub main.
2. Run the read-only check for the affected service from the repo:
   - Pongpong / Edge Functions: `node scripts/work-ops-preflight.mjs bot`
   - Production database: `node scripts/work-ops-preflight.mjs database`
   - Firebase Hosting: `node scripts/work-ops-preflight.mjs hosting`
3. Bot and DB checks use official Supabase CLI 3.4.0 with the explicit SCHOOLCHURCH project ref, not the first cached binary. Older CLIs can reject this config (e.g. `local_smtp` or `oauth_server`) without reaching Supabase. If Work's default command sandbox blocks the authorized request or cannot use valid local authentication, use the supported command approval on this same PC. Do not disable sandboxing or copy credentials to another environment.
4. A successful check means **no browser login is needed** for that service. Only ask for interactive authentication if the right checkout, target, CLI and authorized network path have been checked and the command still explicitly reports an auth failure. Tool absence, DNS/egress, a config parse error, and a genuine permission denial are different problems.
5. Operations remain separate: Slack bot model overrides are the Supabase Edge Function settings `OPENAI_MODEL` and `OPENAI_REASONING_EFFORT`; no Firebase deploy is needed. Existing local source currently consumes these two variables only in `slack-tsf`. For an authorized model change, confirm the rollback value, set only the necessary names, verify the new setting via the Supabase CLI, and distinguish that from an end-to-end Slack test. For an authorized Hosting deploy, verify the live site serves the new build. For DB changes, follow AGENTS.md; never infer a missing schema solely from migration-history gaps.

No credentials should be requested in chat, printed or stored in repo files. This procedure does not grant authorization, create credentials or change a vendor service.

### Guest attendance link release

- Scope: new on-site HAIFN rotating-QR guest check-ins, one matching confirmed guest application for a one-time program at the same center on the same KST day. No backfill, account merge, or additional personal data collection. The static QR route is not accepted as on-site proof for cross-profile links.
- Release dependencies, in order: review/apply only `20261127062000_guest_checkin_attendance_link.sql` and verify the service-only RPC permissions, deploy only the `kiosk-qr` Edge Function, then run the verified Hosting release when authorized. Tests: `node scripts/test-guest-checkin-attendance.mjs` and `node scripts/test-kiosk-guest-attendance-route.mjs`; both are in baseline. Check authenticated production operations only with test accounts/visits explicitly in scope. Never use existing guest records to test a production write.
- To stop new cross-profile links without rewriting valid attendance or visits, use the scoped suspension file `supabase/rollback/guest_checkin_attendance_link_suspend.sql`. It leaves the audit rows and existing same-account attendance intact.

## Verified Hosting release
Use `node scripts/work-hosting-release.mjs --deploy` only when the user explicitly authorized production Hosting deployment. Run on the connected Windows checkout using the approved network execution path if the standard sandbox cannot reach Firebase. This checks current credentials, runs repo and program-prompt tests, deploys only Hosting using the existing predeploy hooks, and compares the live custom domain's app entry, admin bundle and program modal against local compiled bytes. Use `node scripts/work-hosting-release.mjs --verify-only` for a read-only comparison after another process deployed. Do not mark work deployed from a successful local build alone. If Firebase succeeds but the subsequent comparison fails, distinguish release submission from live verification and check propagation before any redeploy. Supabase schema and function releases are separate.

### Work task checklist

- Use the exact checkout that contains the local changes, not a cloud clone or the GitHub branch. The entry point is `node scripts/work-hosting-release.mjs --deploy` after the user requests production deployment. It validates project and site, runs the account-auth health check before starting the build, then runs the DM, visit-prompt, and baseline tests, releases the whole Vite output to Firebase Hosting, then verifies the live entry and key student/admin/DM assets against local bytes. The supported read-only check is `node scripts/work-hosting-release.mjs --verify-only`. Asset verification does not prove an authenticated user flow.
- When the command is blocked by network or sandbox and looks recoverable, use the supported permission request for that exact command on the Windows device in the original Work task. Don't ask the user to start a second task. Nothing in this repo waives platform permissions. A verified auth failure on the authorized path is a separate reason to request login.
- The command emits the failed stage and whether Firebase reported success. On an interrupted deploy or a post-release verification error, run `--verify-only` before retrying; don't issue duplicate deployments merely because verification failed.
- Check Supabase separately where the release depends on it. Local SQL can be a manual proposal, an already-applied change, or a new change; do not send all SQL files or redeploy every function just because Git shows it modified. Check live behavior and apply only reviewed, missing release changes. The Hosting command neither modifies Supabase nor pushes GitHub. Back up released changes after production verification, not before.

### Firebase DNS and network approval
The Hosting check reads only the configured site, not the account's full projects list. If the configured site check fails with a DNS/network/timeout signal in Work but the same Windows checkout can reach Firebase under an allowed run, do not ask for a new Firebase token. Use the supported approval flow in the original Work task. If that path is denied, leave the deployment unstarted and report the exact failed stage. Changing repository files does not change Work network policy.

### Program feedback reminders

- Release order after approval: apply only migration 20261127135000_program_feedback_reminders.sql, deploy the send-push Edge Function, then release Hosting. A deployment never sends reminders; no scheduled job is added.
- Admin preview is read-only. The confirmation action checks the current applicants, submitted modern and legacy feedback, survey window, staff exclusions, and existing recipient inbox records on the server. The private-to-recipient inbox entry is created once per program, including for recipients without an active push device; only newly claimed recipients can proceed to the existing push transport. Existing recruitment dispatch settings are not changed.
- Validate with node scripts/test-program-feedback-reminders.mjs and baseline. Verify the real admin preview and signed-in student navigation on the deployed app without asking real participants to submit test feedback. Push provider acceptance is not proof a recipient saw the alert.
- Recipient panel: release the targeted 20261127143000_program_feedback_push_results.sql migration, then send-push, then Hosting. The service-only table keeps one result per account and program. Prior Worship Lounge entries are explicitly labelled timestamp matches, not direct provider attribution. This deploy does not send or resend a push. The suspension SQL leaves the table and all existing logs intact.

