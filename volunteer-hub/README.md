# Volunteer Hub

Good Hope Inc.'s volunteer website, where volunteers sign up, complete onboarding and claim event shifts.
Coordinators manage events, rosters, notices, email and volunteer records from the same site.

**What volunteers can do**
- Browse upcoming opportunities and a month-by-month calendar without an account
- Sign in with an emailed link (no passwords to forget)
- Complete a 4-step onboarding form: contact details, interests and availability, emergency
  contact, code of conduct and an e-signed waiver. It links to Good Hope's information video and
  shows what's left: the CORI background check and the interview with a coordinator
- Sign up for shifts, see open spots, cancel, add a shift to Google Calendar
- Get an email confirmation when they sign up and a reminder the day before each shift
- Read notices from coordinators, and choose whether to get announcement emails
- See their next shift on the home page, sign up again for the same roles in one tap, and print
  a record of their hours for school or community service

**What admins can do**
- Create, edit, duplicate (one week later) and unpublish events, each with several shifts and a spot limit
- See each event's roster with phone and emergency contacts, check people in, remove sign-ups
- See all volunteers, mark interviews and CORI background checks, set status, keep private notes
- Post notices, pin one to the top of the Opportunities page, and optionally email it out
- Email all volunteers, everyone signed up for an event, or one shift, and see what was sent
- Add people who sign up by phone or walk in, without them needing an account
- Copy email lists and download CSV files of rosters and volunteers

Data rules are enforced in the database, not just the page. Volunteers can only see and edit their
own record, can't make themselves admins, and can't overfill a shift.

---

## Setup (about 45 minutes, no coding)

You need three free accounts: **Supabase** (database and sign-in), **Netlify** (hosting) and
**Resend** (sending email).

### 1. Create the database
1. Go to <https://supabase.com>, sign up, and click **New project**. Pick a region near you and
   save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste the full contents of
   `supabase/schema.sql`, and click **Run**. You should see "Success".
3. Start another new query, paste `supabase/schema-2-notices-email.sql`, and click **Run**.

### 2. Connect the website to it
1. In Supabase open **Project Settings → API** (on newer projects, **API Keys**).
2. Copy the **Project URL** and the **anon public** key (or **publishable** key) into `config.js`
   (`supabaseUrl` and `supabaseAnonKey`). This key is safe to publish.
3. `config.js` is already filled in with Good Hope's name, address, phone, email, pantry hours,
   social links, information video, volunteer roles and code of conduct (taken from
   goodhopeinc.org). Check them, and replace the **waiver text**, which is placeholder wording:
   have someone qualified review it.

### 3. Put the site online
1. Go to <https://app.netlify.com/drop> and drag the whole `volunteer-hub` folder onto the page.
2. Netlify gives you an address like `https://cheerful-otter-123.netlify.app`. You can rename it,
   or connect your own domain such as `volunteer.yourorg.org`, under **Domain settings**.

### 4. Tell Supabase where the site lives
In Supabase open **Authentication → URL Configuration**:
- **Site URL:** your Netlify address
- **Redirect URLs:** add the same address

Without this, sign-in links will send people to the wrong place.

### 5. Set up Resend for email (important)
Supabase's built-in email is for testing only and sends just a few sign-in emails per hour.
1. Create a free account at <https://resend.com>. Under **Domains**, add your organization's
   domain and add the DNS records it shows (your web or IT person can help). Wait until it says
   **Verified**.
2. In Resend open **API Keys → Create API key**. Copy it somewhere safe; you'll use it twice.
3. Sign-in emails: in Supabase open **Authentication → Emails → SMTP Settings**, turn on custom
   SMTP and enter Host `smtp.resend.com`, Port `465`, Username `resend`, Password: your API key,
   and a sender address on your verified domain.
4. **Add the 6-digit code to the sign-in email.** This helps volunteers who read email on their
   phone but sign up on a computer. Open **Authentication → Emails → Templates → Magic Link** and
   replace the message with:
   ```html
   <h2>Sign in to Good Hope Volunteer Hub</h2>
   <p><a href="{{ .ConfirmationURL }}">Tap here to sign in</a></p>
   <p>Or type this code on the sign-in page: <strong>{{ .Token }}</strong></p>
   <p>If you didn't ask to sign in, you can ignore this email.</p>
   ```

Resend's free plan sends up to 100 emails a day and 3,000 a month. If you have more volunteers
than that, its paid plan starts at about $20/month.

### 6. Make yourself an admin
1. Open your site, click **Sign in / Join**, and sign in with your own email.
2. In Supabase **SQL Editor**, run (with your email):
   ```sql
   update public.profiles set is_admin = true where email = 'you@yourorg.org';
   ```
3. Reload the site. You'll now see **Manage events**, **Volunteers** and **Email**. From then on
   you can give other coordinators admin access from the Volunteers page (open a volunteer's row →
   **Admin access**).

### 7. Turn on emails from the app
This adds sign-up confirmations, shift reminders and the **Email** page.
1. In Supabase open **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly `volunteer-email`. Replace the sample code with the full contents of
   `supabase/functions/volunteer-email/index.ts`, and click **Deploy**.
3. Open the function's **Settings** (or **Details**) and turn **off** "Enforce JWT verification",
   then save. The function checks who is calling by itself; this setting would block the daily
   reminder job.
4. Open **Edge Functions → Secrets** and add:

   | Name | Value |
   |---|---|
   | `RESEND_API_KEY` | your Resend API key |
   | `EMAIL_FROM` | e.g. `Volunteer Team <volunteers@yourorg.org>` (must be on your verified domain) |
   | `EMAIL_REPLY_TO` | where replies should go, e.g. `office@yourorg.org` |
   | `SITE_URL` | your Volunteer Hub address |
   | `ORG_NAME` | your organization's name |
   | `TIMEZONE` | e.g. `America/New_York` |
   | `CRON_SECRET` | any long random string, e.g. from a password generator |

5. Test it: on the site, open **Email**. If it says "This will go to N people", it's working.
   Send yourself a test by signing up for a shift.

### 8. Schedule the daily reminders
1. Open `supabase/schema-3-reminder-schedule.sql` in a text editor. Replace
   `YOUR-PROJECT-REF` (the part before `.supabase.co` in your Project URL) and
   `YOUR-CRON-SECRET` (the same value as the secret above).
2. Paste it into **SQL Editor → New query** and click **Run**.

Every day at 9 AM Eastern (10 AM in summer), volunteers whose shift starts within the next 36
hours get a reminder. Each person gets one reminder per shift.

### 9. Share it
Post the link on your website, in newsletters and on flyers. A QR code pointing to it works well
at events.

---

## Using it day to day
- **Notices:** post schedule changes, closures and thank-yous. Pin the most important one so it
  shows at the top of the Opportunities page. Tick **Public** if visitors who aren't signed in
  should see it. Tick **Also email it** to send it to everyone who gets announcements.
- **Email:** pick who to send to (everyone, an event's volunteers, or one shift). The page shows
  how many people it will reach before you send. Each person gets their own copy starting
  "Hi [first name]". The **Sent emails** list shows everything that went out, including automatic
  confirmations and reminders.
- From an event's **Roster**, **Email these volunteers** opens the Email page with that event
  already chosen.
- Volunteers who turn off announcement emails in their profile still get confirmations, reminders
  and messages about events they signed up for.

## Editing the home page
Everything on the home page comes from `config.js`: the headline and photo (`heroTitle`,
`heroText`, `heroImage`), the impact numbers (`impact`), the "Ways to help" cards (`roles`), the
first-shift tips (`firstShiftTips`) and the questions (`faq`). Update the impact numbers when the
main website does, and add Good Hope's age policy to `faq` (there's an example in the file).

## Phone and walk-in sign-ups
On an event's **Roster**, open **Add someone who called or walked in** under any shift. Enter a
name (and a phone or email if you have them). They count toward the shift's spots, appear on the
roster, and get the reminder email if you entered an email address. They don't need an account.

## Updating the site
Edit the files and drag the folder onto Netlify again (**Deploys → drag and drop**). Volunteer
data lives in Supabase and isn't affected. If `index.ts` changes, paste the new version into the
function in Supabase and deploy again.

## Files
| File | What it is |
|---|---|
| `config.js` | Your settings: Supabase keys, org name, form choices, code of conduct, waiver |
| `index.html`, `styles.css`, `app.js` | The website |
| `supabase/schema.sql` | Database tables and security rules (step 1) |
| `supabase/schema-2-notices-email.sql` | Notices, email preferences and email history (step 1) |
| `supabase/functions/volunteer-email/index.ts` | Sends confirmations, reminders and messages (step 7) |
| `supabase/schema-3-reminder-schedule.sql` | Daily reminder schedule (step 8) |

## Privacy notes
- Volunteer records include phone numbers, emergency contacts and ages. Only give admin access to
  people who need it.
- Supabase's free tier pauses a project after a week with no activity. Visiting the site wakes
  it, or upgrade if that's a problem.
- Check your organization's policies on storing volunteer data and on minors. Volunteers under 18
  are flagged, and a parent or guardian is asked to sign the waiver.
