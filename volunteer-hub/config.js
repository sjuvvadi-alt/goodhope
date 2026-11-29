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

  // Shown at the start of onboarding and on the home page. Leave "" to hide.
  infoVideoUrl: "https://youtu.be/uFuB2ZKbmvY",

  // ---------- Home page ----------
  heroTitle: "Volunteer with Good Hope",
  heroText: "Every pantry day, volunteers help feed about 250 families on the North Shore. Come for one shift or make it part of your month.",
  heroImage: "assets/hero-volunteers.jpg",
  donateUrl: "https://goodhopeinc.org/donate/",

  // Story section on the home page (quote from the Good Hope pantry, as used on the Night of Hope page).
  story: {
    image: "assets/neighbors.jpg",
    quote: "It helps me feed my children. I'm a single mother. I have four children.",
    cite: "A neighbor at the Good Hope pantry, Lynnfield",
    text: "Behind every number is a neighbor. Volunteers unload deliveries, stock the shelves and hand out groceries, so families leave with food for the week.",
  },

  // Closing band at the bottom of the home page.
  ctaTitle: "Ready to lend a hand?",
  ctaText: "Pick a shift that fits your schedule. We'll show you everything you need on the day.",

  // Numbers from "Good Hope Monthly Impact" on goodhopeinc.org. Update them when the website does.
  impact: {
    source: "Good Hope monthly impact, from goodhopeinc.org",
    items: [
      ["1,667", "people fed by the pantry each month"],
      ["233", "families served each month"],
      ["35", "volunteers involved"],
      ["180", "volunteer hours given every week"],
    ],
  },

  // "Ways to help" cards. Keep each one short.
  roles: [
    { title: "Food pantry", text: "Unload deliveries, sort and stock food, and hand out groceries to families.", when: "Thursdays, 1st and 3rd week of the month", where: "Calvary Christian Church, 47 Grove St, Lynnfield" },
    { title: "Homeless outreach", text: "Cook a hot meal in the church kitchen, then serve it with blankets, clothing and hygiene kits.", when: "Saturdays; see the calendar for dates", where: "Lynnfield, then Lifebridge, 56 Margin St, Salem" },
    { title: "Deliveries", text: "Bring groceries to seniors and shelters who can't come to the pantry.", when: "Arranged with the coordinator", where: "North Shore" },
    { title: "Events", text: "Help at the Good Hope 5K for wells in Africa, the Night of Hope gala and food drives.", when: "A few times a year", where: "Varies" },
  ],

  // "Your first shift" tips. General guidance: adjust to how Good Hope runs things.
  firstShiftTips: [
    "Wear closed-toe shoes and clothes that can get a little dirty.",
    "Arrive about 10 minutes early and check in with the coordinator on duty.",
    "Bring a water bottle. Leave valuables at home or in your car.",
    "No experience needed. We'll show you what to do and you'll work alongside regular volunteers.",
    "Can't make it? Cancel in \"My shifts\" or call us, so someone else can take your spot.",
  ],

  // Frequently asked questions. Add Good Hope's age policy here when you have it, e.g.
  // ["Is there a minimum age?", "Volunteers must be 16 or older. Under 18 must come with an adult."],
  faq: [
    ["Do I need any experience?", "No. Coordinators explain each task when you arrive, and you'll work alongside experienced volunteers."],
    ["How long is a shift?", "Most shifts are 2 to 3 hours. You can sign up for one shift or come regularly; there's no minimum commitment."],
    ["Why is there a background check and interview?", "We serve families, children and seniors, so every volunteer completes a background check and a short interview with our volunteer coordinator. We'll guide you through both after you create your profile."],
    ["Can I sign up by phone instead?", "Yes. Call (781) 715-0203 and we'll add you to a shift."],
    ["How do I sign in? I don't have a password.", "There's no password to remember. Enter your email and we'll send you a link and a 6-digit code. Tap the link, or type the code on the sign-in page."],
    ["Can I come with my family, church or company?", "We'd love that. Email office@goodhopeinc.org with your group size and the dates you have in mind, and we'll find a good fit."],
    ["I need volunteer hours for school or community service.", "Your hours are recorded each time a coordinator checks you in. Open \"My shifts\" and choose \"Print my hours\" for a record, or ask us for a signed letter."],
  ],

  // Names for the two steps coordinators complete after a volunteer signs up.
  orientationLabel: "Interview",
  orientationTodo: "Our volunteer coordinator will contact you to set up a short interview. Please bring your driver's license.",
  backgroundCheckLabel: "Background check",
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
