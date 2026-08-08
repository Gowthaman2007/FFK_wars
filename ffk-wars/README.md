# FFK WARS — Live Tournament & Points Table

A real-time, cloud-based tournament platform for FFK WARS (weekly Free Fire tournament).
Admin panel for tournaments/teams/matches/scoring, public read-only live points table,
OBS overlay — all backed by Supabase Postgres + Realtime, so every viewer worldwide
sees score changes instantly with no page refresh.

No player management exists anywhere in this codebase — teams are the only entity.

## Stack
- Next.js 14 (App Router) + TypeScript + Tailwind CSS + Framer Motion
- Supabase: Postgres, Auth, Realtime, Storage (team logos)
- Deploy: Vercel (frontend) + Supabase (backend), both have free tiers

## 1. Create the Supabase project
1. Go to https://supabase.com → New project. Note your project URL, anon key, and
   service role key (Project Settings → API).
2. Open the SQL Editor → paste the entire contents of `supabase/schema.sql` → Run.
   This creates all tables, RLS policies, the auto point-calculation trigger,
   realtime publication, and the `team-logos` storage bucket.

## 2. Create your admin login
Password `ffk123` is never stored in code — it's set directly in Supabase Auth:

1. Supabase Dashboard → Authentication → Users → Add user.
   - Email: your admin email (e.g. `admin@ffkwars.com`)
   - Password: `ffk123` (change this after your first login)
   - Auto Confirm User: ON
2. Copy the new user's UUID.
3. SQL Editor → run:
   ```sql
   insert into admins (auth_id, email, role)
   values ('PASTE-THE-USER-UUID-HERE', 'admin@ffkwars.com', 'admin');
   ```
   (This one manual insert is required because the `admins` table's own RLS
   policy requires you to already be an admin — this bootstraps the first one.
   Every admin you add afterward can be inserted the same way, or you can do
   it from the SQL editor any time.)

To change the password later: Authentication → Users → select the user → Reset password.

## 3. Configure environment variables
Copy `.env.local.example` to `.env.local` and fill in your project's values:
```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```
The anon key is meant to be public (it's the same key that ships in every Supabase
web app) — real protection comes from the Row Level Security policies in
`schema.sql`, which restrict all writes to rows in the `admins` table. The
service role key is not currently used by any route but is reserved for future
server-only jobs — never import it into client-side code.

## 4. Run locally
```
npm install
npm run dev
```
Visit http://localhost:3000. Admin panel: http://localhost:3000/admin/login

## 5. Deploy (global, live everywhere)
1. Push this project to a GitHub repo.
2. Go to https://vercel.com → New Project → import the repo.
3. Add the three environment variables from step 3 in Vercel's project settings.
4. Deploy. Vercel's edge network serves the site globally; Supabase Realtime
   pushes score changes to every connected browser (public viewers, the OBS
   overlay, and the admin console) over a websocket — so a score entered by
   the admin in one country appears instantly for viewers anywhere else.

## How the live update flow works
1. Admin enters Placement + Kills on `/admin/live` and clicks **SAVE ALL RESULTS**.
2. Rows are upserted into `match_results`.
3. A Postgres trigger (`calculate_match_result_points`) recalculates
   `placement_points`, `kill_points`, and `total_points` from that tournament's
   `scoring_rules` and `tournament_settings` — the frontend never computes the
   authoritative score, only a live preview of it.
4. Supabase Realtime broadcasts the row change to every subscribed client.
5. `/live`, `/teams`, `/matches`, `/overlay/:id`, and the admin dashboard all
   use the same `useLiveTournament` hook, so they all re-fetch and re-render
   automatically — no refresh button anywhere.
6. The connection badge shows 🟢 LIVE / 🟠 RECONNECTING based on the actual
   websocket subscription status, never a hard-coded "live" label.

## Project structure
```
app/                   Public pages: /, /live, /teams, /matches, /history, /overlay/[id]
app/admin/             Admin pages: login, dashboard, tournaments, teams, matches, points, live
app/api/admin/         Login/logout route handlers (Supabase Auth, server-side only)
components/            Shared UI: NavBar, AdminNav, LiveBadge, LeaderboardTable
lib/supabase/          Browser + server Supabase clients
lib/hooks/             useLiveTournament (realtime data), useCurrentTournamentId
lib/leaderboard.ts     Ranking/sort logic (total pts → kill pts → kills → placement pts)
lib/audit.ts           Writes to audit_logs on score saves
supabase/schema.sql    Full DB schema, RLS policies, trigger, realtime, storage bucket
middleware.ts          Blocks /admin/* for anyone without a row in `admins`
```

## Notes / things to customize before your first tournament
- Update the OBS overlay URL per tournament: `/overlay/<tournament-id>` (grab
  the ID from the tournaments admin page or the URL after selecting a
  tournament).
- `/history` only lists tournaments with status `completed` — end a tournament
  from `/admin/tournaments` to move it there.
- Team logos are stored in the public `team-logos` Supabase Storage bucket;
  teams without a logo automatically fall back to a text avatar from their
  team code.
