# Volunteer Hub

A simple public website where volunteers sign up, complete onboarding and claim event shifts.
Coordinators manage events, rosters and volunteer records from the same site.

**What volunteers can do**
- Browse upcoming opportunities without an account
- Sign in with an emailed link (no passwords to forget)
- Complete a 4-step onboarding form: contact details, interests and availability, emergency
  contact, code of conduct and an e-signed waiver
- Sign up for shifts, see open spots, cancel, add a shift to Google Calendar
- See their upcoming and past shifts and total hours served

**What admins can do**
- Create, edit, duplicate (one week later) and unpublish events, each with several shifts and a spot limit
- See each event's roster with phone and emergency contacts, check people in, remove sign-ups
- See all volunteers, mark orientation and background checks, set status, keep private notes
- Copy email lists (for your email tool) and download CSV files of rosters and volunteers

Data rules are enforced in the database, not just the page. Volunteers can only see and edit their
own record, can't make themselves admins, and can't overfill a shift.

---

## Setup (about 30 minutes, no coding)

You need two free accounts: **Supabase** (database and sign-in) and **Netlify** (hosting).

### 1. Create the database
1. Go to <https://supabase.com>, sign up, and click **New project**. Pick a region near you and
   save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste the full contents of
   `supabase/schema.sql`, and click **Run**. You should see "Success".

### 2. Connect the website to it
1. In Supabase open **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key into `config.js`
   (`supabaseUrl` and `supabaseAnonKey`). The anon key is safe to publish.
3. While in `config.js`, set your `orgName`, `contactEmail`, interest list, code of conduct and
   **waiver text**. Have someone qualified review the waiver wording.

### 3. Put the site online
1. Go to <https://app.netlify.com/drop> and drag the whole `volunteer-hub` folder onto the page.
2. Netlify gives you an address like `https://cheerful-otter-123.netlify.app`. You can rename it,
   or connect your own domain such as `volunteer.yourorg.org`, under **Domain settings**.

### 4. Tell Supabase where the site lives
In Supabase open **Authentication → URL Configuration**:
- **Site URL:** your Netlify address
- **Redirect URLs:** add the same address

Without this, sign-in links will send people to the wrong place.

### 5. Set up email sending (important)
Supabase's built-in email is for testing only and sends just a few sign-in emails per hour.
Before you invite volunteers, connect a real email service:
1. Create a free account with an email provider such as **Resend**, **Brevo** or **Postmark**,
   and verify your organization's domain there.
2. In Supabase open **Authentication → Emails → SMTP Settings**, turn on custom SMTP, and enter
   the provider's details.
3. Optional: under **Authentication → Emails → Templates → Magic Link**, change the wording,
   e.g. "Sign in to volunteer with Our Organization".

### 6. Make yourself an admin
1. Open your site, click **Sign in / Join**, and sign in with your own email.
2. In Supabase **SQL Editor**, run (with your email):
   ```sql
   update public.profiles set is_admin = true where email = 'you@yourorg.org';
   ```
3. Reload the site. You'll now see **Manage events** and **Volunteers**. From then on you can
   give other coordinators admin access from the Volunteers page (open a volunteer's row →
   **Admin access**).

### 7. Share it
Post the link on your website, in newsletters and on flyers. A QR code pointing to it works well
at events.

---

## Updating the site
Edit the files and drag the folder onto Netlify again (**Deploys → drag and drop**). Volunteer
data lives in Supabase and isn't affected.

## Files
| File | What it is |
|---|---|
| `config.js` | Your settings: Supabase keys, org name, form choices, code of conduct, waiver |
| `index.html`, `styles.css`, `app.js` | The website |
| `supabase/schema.sql` | Database tables and security rules (run once) |

## Privacy notes
- Volunteer records include phone numbers, emergency contacts and ages. Only give admin access to
  people who need it.
- Supabase's free tier pauses a project after a week with no activity. Visiting the site wakes
  it, or upgrade if that's a problem.
- Check your organization's policies on storing volunteer data and on minors. Volunteers under 18
  are flagged, and a parent or guardian is asked to sign the waiver.

## Next features (planned)
- Calendar view of all events
- Announcements board for volunteers
- Emails from the app: confirmations and reminders before shifts, and messages to all volunteers
  or one event's roster
