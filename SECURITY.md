# Sportlified — launch security review

## Fresh scanner result

The security scan run after the organisation and `app_config` policy changes returned **2 informational findings and 0 error/warning findings**.

The earlier organisation exposure was fixed by replacing public read access with owner, organisation-member and Super Admin access. Public `app_config` reads are now restricted to `cloudinary_cloud_name` and `cloudinary_upload_preset`; other configuration keys are not publicly readable.

Targeted anonymous, read-only API checks confirmed:

- `organizations`: HTTP 200 with **0 rows** returned.
- `app_config`: HTTP 200 with only the two allowlisted Cloudinary keys returned.
- Published tournaments: HTTP 200; the existing published tournament remained visible.
- Reactions for a published match: HTTP 200; public reaction reads still work.

No authenticated cross-organisation test was performed because no existing signed-in session was available and test users/data were explicitly excluded.

## Accepted informational storage findings

| Finding | Review | Accepted reason |
| --- | --- | --- |
| Public list/read access to `event-photos` | Bucket is public; its select rule is limited to this bucket | Required for public tournament galleries. Do not store private media here. |
| Public list/read access to `team-logos` | Bucket is public; its select rule is limited to this bucket | Required for public team branding. Do not store private media here. |

Targeted policy inspection found that insert, update and delete rules for both buckets require the platform admin role. Public read/list access does not grant public writes.

## Database linter function-execute warnings

The database linter separately reported **25 security warnings**: 12 anonymous-execute and 13 signed-in-execute warnings covering the 13 helper functions below. These are advisory warnings about callable `SECURITY DEFINER` functions, not reported data exposures. The functions are used by row-level security policies. Revoking the required execute grants previously broke public and signed-in reads, so the grants remain intentionally scoped.

Every listed function is a read-only SQL boolean check with `search_path = public`; none writes data. The table documents each function individually.

| Function | Why execution is needed | Data/mutation review |
| --- | --- | --- |
| `can_manage_event` | Event management policies | Returns whether the caller manages the event's organisation; no event details or mutation. |
| `can_manage_org` | Organisation/event management policies | Returns the caller's owner/manager/Super Admin status for the supplied organisation; no member list or mutation. |
| `can_predict` | Prediction cutoff and reveal policies | Returns whether a match is currently open for predictions; exposes match timing/status eligibility only. |
| `can_staff_event` | Scoped staff/referee/scorer policies | Returns whether the caller has an allowed event role; no staff identities or mutation. |
| `can_view_member_profile` | Signed-in organiser profile reads | Returns whether the caller may manage a member's organisation; no profile fields or mutation. Flagged for signed-in execution only. |
| `event_is_public` | Public event, media and reaction policies | Returns only published/non-archived status for an event. |
| `has_role` | Platform role policies | For anonymous/signed-in callers it answers only about their own user ID; arbitrary admin-status probing is blocked. |
| `is_org_member` | Membership-scoped policies | Returns whether the caller belongs to the supplied organisation; no other member is revealed. |
| `is_super_admin` | Super Admin policies | Delegates to `has_role`, so anonymous/signed-in callers can check only their own account. |
| `org_role_in` | Role-scoped organisation policies | Returns whether the caller has one of the supplied roles; no role assignments or mutation. |
| `owns_organization` | Owner-scoped policies | Returns whether the caller owns the supplied organisation; no owner identity or mutation. |
| `predictions_revealed` | Prediction-privacy policies | Returns whether prediction entry is closed; it does not return prediction rows or picks. |
| `profile_is_public` | Event-leaderboard username visibility | Returns whether the supplied user has participation in a published event; that participation is already represented on the public leaderboard. No private profile fields are returned. |

These warnings are accepted as non-critical after function-body and policy review. They should be reconsidered if any helper is changed to return rows, accept a different user context, or perform writes.

## Not verified in this pass

- Signed-in browser access for the intended Super Admin account
- Two-organisation isolation and organisation switching in a browser
- Authenticated organiser, staff and viewer write flows
- Live scoring, archive/restore/delete, prediction submission and points-award transactions

Existing automated tests and read-only policy inspection support those rules, but they are not substitutes for an authenticated end-to-end run.
