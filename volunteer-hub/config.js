// =====================================================================
// Volunteer Hub settings — edit this file, nothing else is required.
// =====================================================================
window.VOLUNTEER_HUB_CONFIG = {
  // From Supabase → Project Settings → API. The "anon public" (or "publishable") key is meant
  // to be public; your data is protected by the rules in supabase/schema.sql.
  supabaseUrl: "",       // e.g. "https://abcdefghijklm.supabase.co"
  supabaseAnonKey: "",   // e.g. "eyJhbGciOi..."

  orgName: "Good Hope Inc.",
  tagline: "Feeding the hungry in the North Shore of Boston",
  contactEmail: "office@goodhopeinc.org",
  phone: "(781) 715-0203",
  address: "47 Grove St, Lynnfield, MA 01940",
  pantryHours: "Food pantry: Thursdays 10 AM–12 PM, 1st and 3rd week of the month",
  website: "https://goodhopeinc.org",
  social: {
    Facebook: "https://www.facebook.com/goodhopeincorp/",
    Instagram: "https://www.instagram.com/goodhopeincorp/",
    YouTube: "https://www.youtube.com/channel/UC1ANOk2Hs2DFMjPumANyQjQ",
    X: "https://twitter.com/goodhopeincorp",
  },

  // Shown at the start of onboarding. Leave "" to hide.
  infoVideoUrl: "https://youtu.be/uFuB2ZKbmvY",

  // Names for the two steps coordinators complete after a volunteer signs up.
  orientationLabel: "Interview",
  orientationTodo: "Our volunteer coordinator will contact you to set up a short interview. Please bring your driver's license.",
  backgroundCheckLabel: "Background check (CORI)",
  backgroundCheckTodo: "Print the background check form from goodhopeinc.org/volunteer, fill it in, and bring it to your interview.",

  // Choices shown on the onboarding form. Edit freely.
  interests: [
    "Food pantry distribution (Thursdays)",
    "Sorting & stocking food",
    "Deliveries to seniors & shelters",
    "Homeless outreach: food prep & cooking",
    "Homeless outreach: serving meals",
    "5K race for Good Hope Wells",
    "Gala & fundraising events",
    "Office & admin help",
    "Translation & interpretation",
  ],
  availability: [
    "1st & 3rd Thursday mornings (pantry days)",
    "Other weekday mornings",
    "Weekday afternoons",
    "Weekday evenings",
    "Saturdays (homeless outreach)",
    "Sundays",
    "Special events only",
  ],
  howHeard: ["Friend or family", "Calvary Christian Church", "Other church / faith community", "Social media", "goodhopeinc.org", "School or employer", "Community event", "Other"],

  // Shown on the "Agreements" step of onboarding.
  codeOfConduct: [
    "Treat every neighbor we serve, staff member and fellow volunteer with dignity and respect.",
    "Keep the names and personal information of the people we serve confidential.",
    "Arrive on time for shifts, or cancel in the Volunteer Hub at least 24 hours ahead when you can.",
    "Follow coordinator instructions and food safety guidelines on site.",
    "No alcohol, drugs, weapons, or harassment of any kind.",
    "Report any safety concern or incident to a coordinator right away.",
    "Follow the Good Hope, Inc. volunteer policies you'll review at your interview.",
  ],
  waiverText:
    "I am volunteering with Good Hope, Inc. of my own free will and understand that volunteer " +
    "activities may involve lifting, food handling, driving and other physical work, with some risk " +
    "of injury. I release Good Hope, Inc., its staff, volunteers and partner sites from liability for " +
    "injury or loss arising from my participation, except where caused by gross negligence. I confirm " +
    "the information I provided is accurate. (Placeholder wording: replace it with Good Hope's own " +
    "waiver, reviewed by a legal adviser.)",
};
