# Kolkata Bus Tracker · Phase 1

## Account setup

1. Sign in at [GitHub](https://github.com/new). Make an empty private repository called `kolkata-bus-phase1` under your own free account. Leave README, licence and .gitignore unchecked. Connect GitHub to this chat for that repository only.
2. Sign in at [Supabase](https://supabase.com/dashboard). Create a separate Free organization or select your existing Free organization. Create `kolkata-bus-phase1` in an available nearby region. Generate and privately save the database password. Connect Supabase to this chat for this test project. If asked to pay or upgrade, pause.
3. In [Render](https://dashboard.render.com), verify My Workspace is on Hobby with no payment method and available bandwidth and build quota. Do not remove any existing card. If a card is attached, pause. Authorize the Render GitHub connection only for this repository if prompted.
4. Share the repository URL, Supabase project name and confirmation of free billing status with the coding agent. Keep passwords, invitation codes and API keys private.

## Deployment checklist for the coding agent

- Publish only this directory as repository root. Exclude .env files, generated files, test records and credentials. Use Render static hosting with automatic deployment and previews off. Build with npm ci && npm run build and publish dist. Set VITE_TRACKER_URL to the public HTTPS Supabase function endpoint ending /functions/v1/tracker before building. No frontend keys required.
- Apply supabase/migrations/202612260001_test.sql once to the isolated project. Check pg_cron scheduling and job permissions. Deploy tracker with the included configuration. JWT verification is disabled only for this endpoint. It checks the test invitation on admission and uses a random per-run capability for subsequent calls. No direct client table access.
- Set TEST_ORIGIN to the exact HTTPS Render origin without a trailing slash. The project owner sets TEST_INVITE in Supabase Edge Function Secrets using a password manager to generate at least 32 random characters. Never use a real account password. The invitation is entered in the test form and held in memory. The static sign-in screen is public. Run data and collection require authorization.
- Check hosted access, expiry, CORS, permission denial, stop, retention job and logging before sharing the URL. Confirm provider retention and inactivity behaviour. Supabase Free may pause inactive databases. Verify cleanup before a pause and after waking. Do not enable request-body logging, analytics or external backups. Never send actual coordinates.
- Local verification uses npm ci, npm run build, npm test and npm run phone. Browser tests require Chrome and Playwright WebKit. They use fake readings and a fake endpoint. Database tests use PGlite without the cron extension and exercise the cleanup SQL separately.

## Phone instructions after HTTPS verification

Test as a passenger. Use automatic date and time. Record phone model, OS, browser version, battery saver setting and start battery level. Avoid names, addresses, precise locations and personal screenshots. Keep the same phone settings across comparable runs.

1. Open the private link directly in Android Chrome or iPhone Safari. Enter the invitation. Choose the correct device and condition. Read the consent notice.
2. First check denial. Tap Start sharing and decline location permission. Confirm no run starts. Reset the site's location permission in browser site settings before continuing.
3. For a short Manual stop check, start again, allow precise location while using the browser, wait for a confirmed receipt and tap Stop sharing. Check for a stopped server session. If offline, check again online after 90 seconds.
4. For each timed run, set a separate 15-minute timer from session start. Apply the condition as soon as possible after the first confirmed update. Record the delay. Do not restart during a gap. If the phone suspends or the session expires, finish the observation window anyway. An expired session requires a new explicit start.
5. At 15 minutes return to the tab. Stop sharing if still active. Use Check last run if needed. A closed tab may lose the run key. The private server report still includes that run. Record start time with time zone, condition, battery change, any mobile data estimate available from the phone, observed interruptions and recovery time. Never share the invitation in results.

| Condition | What to do |
|---|---|
| Foreground | Keep the screen on and page visible. |
| Locked | Lock the screen and leave it locked until the timer ends. |
| Background | Switch to another app and keep the display awake. |
| Weak signal | Keep the page visible on naturally weak mobile data. Record signal changes. Airplane mode is a separate test. |
| Offline recovery | After a receipt, disable all network access for 30 seconds, restore it and note seconds until a fresh receipt. Repeat separately for over 90 seconds to verify expiry. |
| Locked in transit | Lock the phone while riding as a passenger. |
| Browser closed | Close the tab after a receipt and verify server expiry separately. |

Repeat ongoing conditions three times on each platform. Run Android first. A stationary GPS watch can also produce few callbacks. Compare moving runs under similar conditions and record whether the phone was moving. Hidden-page state alone cannot identify a locked screen.

## Scoring

Use supabase/results.sql privately after each full window. Match by time, device and scenario. Exclude manual stops and incomplete runs from timed comparisons and document exclusions. A fresh interval starts at server receipt and ends 60 seconds after the GPS timestamp. Overlap counts once. The denominator is the full 900 seconds, including initial and final silence. A run that never received a fix scores zero. Permission failures and failed starts are recorded separately by the tester.

Report all repeats separately by platform. Targets are 95% foreground freshness and 90% locked and background freshness. Measure recovery within 60 seconds of reconnection for still-valid sessions. Expiry and privacy checks must pass independently. A 20-second target is a minimum send spacing when usable readings exist. Only acknowledged events reach server reports. Callback intervals are capped at 40 per batch. An interruption alone cannot prove whether GPS, browser suspension or network failure caused it.

No web viability decision until results are reviewed with the owner.
