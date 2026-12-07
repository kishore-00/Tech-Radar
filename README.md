# TechRadar

A self-hostable India-focused tech opportunity board. The Node.js server serves the portal, manages accounts, and updates a SQLite database from employer boards, Devpost, and Tamil Nadu district administrations. No API keys or npm packages are required.

## Run locally

Install Node.js 24.6 or newer and extract the ZIP. On Windows, double-click **Start TechRadar.cmd**. On macOS, double-click **Start TechRadar.command**. On Linux, run `sh "./Start TechRadar.command"` in the extracted directory. Each launcher binds to the local computer and prints the portal address.

You can also start the app from a terminal in the techradar directory:

```sh
npm start
```

Open http://localhost:3000. Keep the server running while using the app or collecting updates. First launch creates the database and starts the initial feed check. Select Sample feed for an offline tour. Press Ctrl+C to stop. Restart with the same data directory to resume.

## Browse and track

- Remote jobs are employer listings identified as remote and eligible for India. Internships use the provider’s employment type or title. Local jobs accept an Indian city or city alias such as Bangalore. Local matching uses reported locations, with no GPS or distance estimate. Listings can appear in more than one relevant view.
- Hackathons include open online events and identified Indian venues from Devpost. Check individual eligibility and submission dates on the event page. A publication date filter excludes events whose source omits that date.
- Search by role, employer or skill, combine filters, sort results, and save jobs or searches. The job dialog opens the official application or event page. The tracker supports stages and private notes. My skills extracts recognized skills locally from a list or pasted résumé.
- Browse as a guest, or create a username and password in My skills. Sign in to the same running instance from another device to access your data. Import browser data merges this origin’s guest records into your account. Duplicate job and tracker IDs keep the account copy. A conflicting edit from another device displays a save error. Copy unsynced notes before reloading.
- To transfer data from the original Sites version, open its browser developer tools, select Application/Storage → Local Storage for that site's origin, and copy the value of `techradar-job-finder-v1` into a plain-text JSON file. On the local app, sign in, then use My skills → Import backup. The file can contain private tracker notes.

## Tamil Nadu district jobs

Select **Tamil Nadu districts** under Browse, or open **/#tamil-nadu**. The district selector lists all 38 districts and the number of matching listings in the selected feed. Choose a district to see its employer openings and public recruitment notices. Use **Download live district listings (CSV)** to export the complete live district list, including source links.

District names follow the National Informatics Centre directory at https://tndistricts.nic.in/. Jobs are assigned from reported work locations, including common city aliases. Nationwide remote jobs, hackathons, and listings giving only the state are excluded from district counts. A multi-location job appears under each matching district. A government notice may advertise several posts. The app checks published application dates in Indian Standard Time and shows the original notice so applicants can confirm eligibility and the exact closing time. A delayed source keeps its last successful data, subject to notice expiry.

## Government openings and job notifications

Open **Government openings** in Browse or visit **/#government**. The live feed includes recruitment notices from Tamil Nadu district administrations, the Tamil Nadu Public Service Commission, the Teachers Recruitment Board and UPSC. State registration windows use the published dates in IST. UPSC advertisements appear while listed on its active advertisements page. Open the official notice for its individual posts, eligibility and closing time.

Visit **Notifications** or **/#notifications** for active job listings first detected by your server in the past seven days. Entries are ordered by first detection. Filter to government jobs or unread items. Opening an entry marks it read. The bulk action marks matching entries across pages. Guests keep read status in this browser, and signed-in users sync it to their account. Notifications appear inside the portal on its existing feed-refresh cycle.

## Feed operation

The server checks immediately at startup and at every :00 and :30 while running, even with every tab closed. The next startup checks again after downtime. Open tabs check for changes every 30 seconds and on return to the tab. The refresh control reads the server’s latest result. Source coverage shows counts, timestamps and delays. A failed source retains its last successful snapshot. A complete successful response closes missing listings and preserves saved/tracked history. The sample dataset is explicitly labeled. The portal’s external job-platform links are shortcuts.

## Host later

Run one always-on Node process with a durable writable directory. Set HOST=0.0.0.0, the platform’s PORT, DATA_DIR to the mounted directory, and SECURE_COOKIES=1 behind an HTTPS reverse proxy. Forward the original Host header. Use a process supervisor or a container restart policy. Sleeping or ephemeral instances interrupt scheduled checks. Horizontal multi-instance scheduling is outside this single-server design.

### Deploy the frontend to Vercel

The Vercel project uses `public/` as its output directory. `vercel.json` proxies `/api/*` requests to the Render service, so the browser continues using same-origin API paths and session cookies. After the first Vercel deployment, set these Render environment variables and redeploy:

- `HOST=0.0.0.0`
- `FRONTEND_ORIGIN=https://your-project.vercel.app` (the exact Vercel origin, without a path)
- `SECURE_COOKIES=1`
- `DATA_DIR` set to the Render persistent disk mount path

If you use a custom Vercel domain, set `FRONTEND_ORIGIN` to that exact origin instead.

For a local Docker run:

```sh
docker build -t techradar .
docker run -d --name techradar --restart unless-stopped -p 127.0.0.1:3000:3000 -v techradar-data:/app/var techradar
```

A local Node run defaults to 127.0.0.1, port 3000, and var/ next to server.js. Set HTTPS_PROXY and NO_PROXY if your network requires them. Back up the complete data directory with the process stopped. It contains account records, password hashes, sessions, and personal data. Exclude it from source archives.

## Verification

Run `npm test` for scheduling, overlap protection, atomic feed replacement, and opportunity filters. Open `/api/feed` for the current run, per-source coverage and next scheduled time. The console reports how many sources succeeded.

## Student tools

Open **Student tools** in the portal. Browse supports graduation-year, degree, branch, experience and current-student filters derived from available source text. Exact statement excerpts appear in job details. Unspecified means the connected feed did not supply a recognizable statement. Check the official listing before applying.

- Follow a live role from its details or follow a district or exam keyword from Student tools. Notifications includes new matches, upcoming known deadlines, and observed notice changes since following. The server retains ninety days of change records starting with this version. Changes inside a PDF at an unchanged URL require checking the original document.
- Compare internships from their detail dialogs. The hiring calendar shows recognized drive and apprenticeship listings with published dates, deadlines separately labeled, and an undated section when timing is unavailable. Add campus circulars using the organizer’s registration URL. Calendar exports include an optional one-day reminder handled by your calendar app.
- Build per-post checklists for saved jobs, add requirements from available notice text, and link projects to skills. Open a matching role to see the evidence. Schedule interviews, assessments and follow-ups against tracked roles. On Browse, **Due this week** includes overdue tasks and the next seven days.
- Enable Tamil field summaries or low-data mode under Browse preferences. Compact mode loads a smaller listing feed and retrieves full descriptions when needed. Download the saved-deadline snapshot for offline reading. It contains personal checklist dates and reflects the moment it was downloaded.

## Feed operations

Open **More platforms and source coverage → View ingestion and link health** or visit `/monitor.html`. This public, read-only view shows recent runs, failed sources, retries, listing counts and the last successful sync per source. Sources refresh at startup and every 30 minutes while the server is running. A failed read retries once and preserves the previous successful snapshot. Freshershunt uses its published RSS headlines and excerpts. Its listing button opens the attributed article.

Each refresh checks up to 60 HTTPS listing URLs on supported source domains, starting with unchecked or least recently checked URLs. A 404 or 410 removes the listing from browse results. Redirects, blocked checks and unavailable hosts have distinct statuses. A healthy link confirms reachability only. Fee, domain and placement-guarantee warnings flag wording for the applicant to review. Duplicate application URLs are grouped after stripping tracking parameters. Notices sharing a document are distinguished by title and reference.

### Connect an authorized JSON feed

Set `AUTHORIZED_FEEDS_FILE` to a local JSON file and restart the server. Add only feeds you have permission to ingest. For example, replace the example names and domains below with the publisher's actual values.

```json
[{"name":"Example company careers","slug":"example-company","url":"https://careers.example.org/jobs.json","hosts":["careers.example.org"]}]
```

The endpoint should return a complete snapshot in this format. Use a stable ID per role. Supply an ISO timestamp with an explicit timezone for the closing instant. The portal accepts HTTPS application URLs on the configured hosts. An empty jobs array closes the feed's previous listings.

```json
{"jobs":[{"id":"req-251","company":"Example company","title":"Graduate trainee","location":"Vellore, Tamil Nadu, India","url":"https://careers.example.org/jobs/251","description":"Minimum CGPA 7.0. No active backlogs.","published":"2026-12-01T09:00:00+05:30","expires":"2026-12-31T23:59:00+05:30","type":"Full-time","level":"Entry-level"}]}
```

In Browse choose **South India first** for regional ranking or use **Region** as a strict filter. Student filters use published eligibility wording. In Notifications choose **Saved-search matches** for new listings discovered after saving a live search, or **My skill matches** for roles sharing a profile skill. Deadline reminders remain available in the student workspace and through calendar export.
