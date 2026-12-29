# Did Ben Play?

A Next.js site that tracks whether Ben Brereton Díaz played in his latest match, and provides information about his upcoming fixtures.

## Data sources and stack

Football data comes from the **BSD football API** at `https://sports.bzzoiro.com/api/v2`.

The application uses:

- **BSD API** for player and team information, squad availability, fixtures, lineups, player statistics, match incidents and odds where available
- **Supabase / PostgreSQL** for the cached player-page snapshot, worker coordination and restricted Realtime lineup updates
- **Next.js** for the application and API routes
- **Vercel** for hosting
- **GitHub** for source control

Relevant BSD endpoints include:

| Data | Endpoint |
| --- | --- |
| Player search and profiles | `/players/` |
| Team search and details | `/teams/` |
| Team squad and availability | `/teams/{teamId}/squad/` |
| Team fixtures | `/events/` |
| Match lineups | `/events/{eventId}/lineups/` |
| Match player statistics | `/events/{eventId}/player-stats/` |
| Match incidents, including cards | `/events/{eventId}/incidents/` |

## Availability and suspension status

The upcoming-match availability assessment reads the tracked player's `availability` and `injury_type` fields from the relevant BSD team-squad response.

The current mapping is:

- `injured` or `suspended` → **Definitely out**
- `doubtful` → **Unlikely to play**
- Any other value, including a missing or unrecognised value → **Likely available**

The site relies on the availability information supplied by BSD. It does not independently calculate suspension length or infer a future ban from card thresholds. Match incidents are also retrieved and processed to describe the player's previous-match appearance, including recording a dismissal, but that incident data is not currently used as a separate next-match suspension calculation.

This means **Likely available** reflects the current provider-fed status value; it is not independent confirmation that the player is eligible or will be selected.

## Environment variables

Required in Vercel and in your local `.env.local`:

```env
BSD_API_KEY=
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=
PLAYER_NAME=Ben Brereton Díaz
PLAYER_ID=
PROPLINE_API_KEY=
```

- `BSD_API_KEY` authenticates requests to the BSD API.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` connect the server to Supabase. The service-role key is secret and must only be used server-side.
- `CRON_SECRET` protects the refresh and worker endpoints. The server also accepts `SUPABASE_CRON_SECRET` when configured.
- `PLAYER_NAME` identifies the tracked player. Set `PLAYER_ID` if name search is ambiguous.
- `PROPLINE_API_KEY` is optional. When set, the refresh worker stores aggregated PropLine player-prop odds for Ben in `player_page.player_status.player_odds`. Missing keys or empty PropLine markets leave any valid stored prices for the same fixture in place.

The browser-side lineup subscription also needs:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Never commit API keys, Supabase service-role keys or cron secrets.

## Local development

```bash
npm install
cp .env.example .env.local
```

Fill in the environment variables, then start the app:

```bash
npm run dev
```

Run the SQL schema and the applicable migrations in `supabase/` against your Supabase project.

## Triggering a refresh

The full player-page refresh endpoint is:

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" http://localhost:3000/api/refresh
```

The application also exposes protected worker endpoints:

- `/api/football-scheduler` for fixture discovery, live-match and post-match scheduling work
- `/api/lineup-worker` for checking the official team sheet during the lineup window

The configured scheduler should call the relevant worker endpoints with the required Bearer secret. The GitHub Actions workflow named `refresh.yml` checks that the matching production deployment is live; it is not the recurring football-data scheduler.

## API usage

BSD API requests are tracked by the application, and rate-limit protection is in place. Configure refresh scheduling with the limits of your BSD plan in mind.

## Automatic Facebook result posts

The site can publish a Facebook post when a newly completed match replaces the
previously stored latest result. It uses the same fixture lifecycle, 1X2
pre-match favourite wording, duplicate ledger, token-fingerprint retry rules,
and ambiguous-failure protection as Did Hamza Play.

Configure these optional production environment variables with credentials
for the **Did Ben Play?** Facebook Page (not the Hamza Page):

```env
FACEBOOK_PAGE_ID=
FACEBOOK_PAGE_ACCESS_TOKEN=
```

The first page population does not back-post an existing result. The publisher
uses the facebook_page_posts database ledger to avoid duplicate posts and
does not automatically retry an ambiguous Meta response.
