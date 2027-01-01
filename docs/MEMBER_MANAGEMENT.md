# Adding scorers, referees and other members

## Correction to an earlier statement
I previously said there was no way to add members except SQL. That was incomplete. A **platform Super Admin** can already add *existing registered users* to an organisation from the app. Organisation owners cannot. Details below.

## Current ways to add a member (today)

The person must first have **signed up** (and confirmed their email) on Sportlified. Then:

### 1. In the app (Super Admin only)
Super Admin → **Users** → find the person → *Assign to organisation* → choose the organisation and a **Membership role** → Assign.
- Offered roles: Organizer, Staff, **Scorer** (added in this release), Referee, Media, Volunteer, Viewer. 
- Not offered in the dialog: Manager, Admin. Use SQL for those.
- Done through the `admin-users` edge function (service role, server side) and written to the audit log.
- Limitation: org owners cannot do this themselves; every addition goes through a Super Admin.

### 2. SQL (Super Admin with backend access; alternative / for Manager and Admin)
```sql
insert into public.organization_members (organization_id, user_id, role)
select o.id, u.id, 'scorer'            -- scorer | referee | staff | manager | organizer | media | volunteer | viewer
from public.organizations o, auth.users u
where o.slug = '<organisation-slug>' and lower(u.email) = lower('<person@example.com>')
on conflict (organization_id, user_id) do update set role = excluded.role;
```
Check: `select u.email, m.role from organization_members m join auth.users u on u.id=m.user_id where m.organization_id=(select id from organizations where slug='<slug>');`
Remove: `delete from organization_members where organization_id=… and user_id=…;`

### What each role can do (enforced by the database)
| Role | Sign-in lands on | Can | Cannot |
|---|---|---|---|
| owner / admin / manager / organizer | `/organizer` | everything in their organisation | other organisations |
| staff / scorer / referee | `/organizer/live` | score matches, advance winners of the match they score | change teams, rounds, brackets, locks |
| media / volunteer / viewer | `/` | see what the org marks visible to staff | score or edit |

## Proposal: a "Members" page for organisation owners

**Principle:** smallest change that removes the Super Admin bottleneck, without weakening permissions and without exposing the service-role key to the browser.

**Where:** a new tab in the existing Organisation settings (`/organizer/settings`, which already lists members and changes/removes roles).

**UI (one screen):**
1. Table of members: name/email, role, added on, *Change role*, *Remove* (already exist).
2. **"Add member"** button → dialog: *email* + *role* (Scorer, Referee, Staff, Manager; Admin/Owner reserved to owners) → Add.
3. If the email has no account yet: show "No account with that email. Ask them to sign up at sportlified, then add them." (No email is sent in v1.)
4. Guardrails: cannot remove or demote the last owner; cannot grant a role higher than your own; confirmation on remove.

**Back end:** one `SECURITY DEFINER` function `add_org_member_by_email(_org uuid, _email text, _role org_role)`:
- caller must satisfy `can_manage_org(_org)`; owners/admins only for manager/admin roles;
- looks up `auth.users` by email, **returns the same generic result whether or not the account exists** (prevents email enumeration: say "Added" or "Ask them to sign up first" only to authorised managers of that org);
- upserts into `organization_members`; writes an audit row; `REVOKE` from `anon`.
Pair with a matching `remove`/`change role` check that the last owner is preserved.

**Tests to ship with it:** DB tests (owner A can add; manager A can add scorer but not admin; scorer/media/other-org owner cannot; unknown email path; last-owner protection) and a UI test for the dialog.

**Later (not v1):** email invitations with a token link, so people without accounts can be invited. Estimated: v1 ≈ 1 migration + 1 dialog + tests.

**Why not just add "Scorer" to the existing Users page only?** That is done (small, safe), but it keeps Super Admin as a bottleneck; each pilot school would need platform involvement.

Status: documented; proposal **awaiting your approval**. Not implemented.
