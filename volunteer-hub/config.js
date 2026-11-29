// =====================================================================
// Volunteer Hub settings — edit this file, nothing else is required.
// =====================================================================
window.VOLUNTEER_HUB_CONFIG = {
  // From Supabase → Project Settings → API. The "anon public" key is meant
  // to be public; your data is protected by the rules in supabase/schema.sql.
  supabaseUrl: "",       // e.g. "https://abcdefghijklm.supabase.co"
  supabaseAnonKey: "",   // e.g. "eyJhbGciOi..."

  orgName: "Our Organization",
  tagline: "Give a few hours. Make a real difference.",
  contactEmail: "",      // shown to volunteers for questions, e.g. "volunteer@yourorg.org"

  // Choices shown on the onboarding form. Edit freely.
  interests: [
    "Food pantry",
    "Youth tutoring & mentoring",
    "Event setup & cleanup",
    "Fundraising events",
    "Office & admin help",
    "Driving & deliveries",
    "Outreach & community events",
    "Translation & interpretation",
  ],
  availability: [
    "Weekday mornings",
    "Weekday afternoons",
    "Weekday evenings",
    "Saturdays",
    "Sundays",
    "Occasional / one-time events",
  ],
  howHeard: ["Friend or family", "Social media", "Our website", "Church / faith community", "School or employer", "Community event", "Other"],

  // Shown on the "Agreements" step of onboarding.
  codeOfConduct: [
    "Treat everyone we serve, staff and fellow volunteers with dignity and respect.",
    "Keep the personal information of the people we serve confidential.",
    "Arrive on time for shifts, or cancel in the app at least 24 hours ahead when you can.",
    "Follow staff instructions and safety guidelines on site.",
    "No alcohol, drugs, weapons, or harassment of any kind.",
    "Report any safety concern or incident to a staff member right away.",
  ],
  waiverText:
    "I am volunteering of my own free will and understand that volunteer activities may involve " +
    "physical work and some risk of injury. I release the organization, its staff and volunteers " +
    "from liability for injury or loss arising from my participation, except where caused by gross " +
    "negligence. I confirm the information I provided is accurate. (Replace this text with your " +
    "organization's own waiver, reviewed by your legal adviser.)",
};
