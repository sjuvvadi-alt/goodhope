/* Volunteer Hub — plain JavaScript, no build step.
 * Talks to Supabase for sign-in (emailed link), data and access rules. */
(() => {
  "use strict";

  const cfg = window.VOLUNTEER_HUB_CONFIG || {};
  const $app = document.getElementById("app");
  const $nav = document.getElementById("nav");
  const $toast = document.getElementById("toast");

  // ---------- small helpers ----------
  const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ORIENT = cfg.orientationLabel || "Orientation";
  const BGCHECK = cfg.backgroundCheckLabel || "Background check";
  const svg = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    pin: svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    play: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>'),
  };
  const fmtDate = (iso, o) => new Date(iso).toLocaleDateString(undefined, o || { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const fmtRange = (a, b) => {
    const sameDay = new Date(a).toDateString() === new Date(b).toDateString();
    return sameDay ? `${fmtDate(a)} · ${fmtTime(a)}–${fmtTime(b)}` : `${fmtDate(a)} ${fmtTime(a)} – ${fmtDate(b)} ${fmtTime(b)}`;
  };
  const toLocalInput = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
  const hours = (a, b) => Math.max(0, (new Date(b) - new Date(a)) / 36e5);
  let toastTimer;
  function toast(msg, isError) {
    $toast.textContent = msg;
    $toast.className = "toast" + (isError ? " error" : "");
    $toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($toast.hidden = true), isError ? 6000 : 3500);
  }
  const errMsg = (e) => (e && (e.message || e.error_description)) || "Something went wrong. Please try again.";
  function downloadCsv(filename, rows) {
    const csv = rows.map((r) => r.map((c) => {
      const s = Array.isArray(c) ? c.join("; ") : String(c ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast("Copied to clipboard"); }
    catch { window.prompt("Copy these addresses:", text); }
  }
  function gcalLink(title, startIso, endIso, location, details) {
    const f = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${f(startIso)}/${f(endIso)}`, location: location || "", details: details || "" });
    return "https://calendar.google.com/calendar/render?" + p.toString();
  }

  // ---------- setup check ----------
  document.getElementById("org-name").textContent = cfg.orgName || "Volunteer Hub";
  document.title = `Volunteer Hub · ${cfg.orgName || ""}`.replace(/ · $/, "");
  const safeUrl = (u) => (/^https:\/\//.test(u || "") ? u : "");
  document.getElementById("footer").innerHTML = `
    <div><strong>${h(cfg.orgName || "")}</strong>${cfg.address ? `<div>${h(cfg.address)}</div>` : ""}${cfg.pantryHours ? `<div>${h(cfg.pantryHours)}</div>` : ""}</div>
    <div><strong>Questions?</strong>${cfg.contactEmail ? `<div><a href="mailto:${h(cfg.contactEmail)}">${h(cfg.contactEmail)}</a></div>` : ""}${cfg.phone ? `<div>${h(cfg.phone)}</div>` : ""}${safeUrl(cfg.website) ? `<div><a href="${h(cfg.website)}" target="_blank" rel="noopener">${h(cfg.website.replace(/^https:\/\//, ""))}</a></div>` : ""}</div>
    ${cfg.social && Object.keys(cfg.social).length ? `<div><strong>Follow us</strong><div class="social">${Object.entries(cfg.social).filter(([, u]) => safeUrl(u)).map(([n, u]) => `<a href="${h(u)}" target="_blank" rel="noopener">${h(n)}</a>`).join("")}</div></div>` : ""}
    <p class="fine">${h(cfg.orgName || "")} is a 501(c)(3) nonprofit organization.</p>`;

  const util = document.getElementById("utility");
  if (util) util.innerHTML = `
    <div class="util-contact">${cfg.phone ? `<a href="tel:${h(cfg.phone.replace(/[^\d+]/g, ""))}">${ICON.phone}<span class="num">${h(cfg.phone)}</span></a>` : ""}${cfg.contactEmail ? `<a href="mailto:${h(cfg.contactEmail)}">${h(cfg.contactEmail)}</a>` : ""}</div>
    <div class="util-links">${safeUrl(cfg.website) ? `<a href="${h(cfg.website)}" target="_blank" rel="noopener">${h(cfg.website.replace(/^https:\/\/(www\.)?/, ""))}</a>` : ""}${safeUrl(cfg.donateUrl) ? `<a class="util-donate" href="${h(cfg.donateUrl)}" target="_blank" rel="noopener">Donate</a>` : ""}</div>`;

  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
    $app.innerHTML = `<div class="card stack" style="max-width:640px">
      <span class="eyebrow">Setup needed</span>
      <h1>Almost there</h1>
      <p>Open <code>config.js</code> and paste your Supabase project URL and anon key, then reload this page.
      The <code>README.md</code> file walks through every step.</p></div>`;
    return;
  }

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { flowType: "implicit", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });

  // ---------- state ----------
  const S = {
    session: null,
    profile: null,
    view: "events",
    step: 0,
    pendingShift: null,
    events: [], shifts: [], fill: {}, mine: new Set(),
    category: "",
    adminEvents: [], adminShowPast: false,
    editing: null,       // event being edited (object) or {} for new
    rosterEvent: null,   // event id
    volunteers: [], volSearch: "", volOpen: null,
    calYear: null, calMonth: null, calSelected: null,
    editingNotice: null, emailPreset: null,
  };
  const isAdmin = () => !!S.profile?.is_admin;
  const onboarded = () => !!S.profile?.onboarding_completed_at;

  // ---------- navigation ----------
  function renderNav() {
    const item = (view, label) => `<button type="button" data-action="go" data-view="${view}" ${S.view === view || (view === "admin-events" && ["admin-edit", "admin-roster"].includes(S.view)) ? 'aria-current="page"' : ""}>${label}</button>`;
    let html = item("home", "Home") + item("events", "Find a shift") + item("calendar", "Calendar") + item("notices", "News");
    if (S.session) {
      html += item("my", "My shifts") + item("profile", onboarded() ? "My profile" : "Finish signing up");
      if (isAdmin()) html += `<span class="sep" aria-hidden="true"></span>` + item("admin-events", "Manage events") + item("admin-volunteers", "Volunteers") + item("admin-email", "Email");
      html += `<button type="button" data-action="signout" title="${h(S.session.user.email)}">Sign out</button>`;
    } else {
      html += `<button type="button" class="btn sm" data-action="go" data-view="signin">Sign in / Join</button>`;
    }
    $nav.innerHTML = html;
  }

  async function go(view, opts = {}) {
    const needsAuth = ["my", "profile"].includes(view);
    const needsAdmin = view.startsWith("admin");
    if (needsAuth && !S.session) view = "signin";
    if (needsAdmin && !isAdmin()) view = "home";
    if (!VIEWS[view]) view = "home";
    S.view = view;
    $app.classList.toggle("is-home", view === "home");
    try { sessionStorage.setItem("vh:view", view); } catch {}
    renderNav();
    $app.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      await VIEWS[view](opts);
    } catch (e) {
      console.error(e);
      $app.innerHTML = `<div class="card stack"><h2>We couldn't load this page</h2><p class="muted">${h(errMsg(e))}</p>
        <div><button class="btn" data-action="go" data-view="${h(view)}">Try again</button></div></div>`;
    }
    if (!opts.keepScroll) window.scrollTo(0, 0);
  }

  // ---------- data ----------
  async function loadProfile() {
    if (!S.session) { S.profile = null; return; }
    const { data, error } = await sb.from("profiles").select("*").eq("id", S.session.user.id).maybeSingle();
    if (error) throw error;
    S.profile = data;
  }

  async function loadOpportunities() {
    const nowIso = new Date().toISOString();
    const { data: events, error } = await sb.from("events").select("*").eq("is_published", true).gte("ends_at", nowIso).order("starts_at");
    if (error) throw error;
    S.events = events;
    await loadShiftData(events);
  }

  async function loadShiftData(events) {
    const ids = events.map((e) => e.id);
    let shifts = [];
    if (ids.length) {
      const r = await sb.from("shifts").select("*").in("event_id", ids).order("starts_at");
      if (r.error) throw r.error;
      shifts = r.data;
    }
    const f = await sb.rpc("shift_fill");
    if (f.error) throw f.error;
    S.fill = Object.fromEntries(f.data.map((r) => [r.shift_id, r.filled]));
    S.mine = new Set();
    if (S.session) {
      const m = await sb.from("signups").select("shift_id").eq("volunteer_id", S.session.user.id);
      if (m.error) throw m.error;
      m.data.forEach((r) => S.mine.add(r.shift_id));
    }
    S.shifts = shifts;
  }

  // Calls the volunteer-email function and turns its errors into readable messages.
  async function callEmail(body) {
    const { data, error } = await sb.functions.invoke("volunteer-email", { body });
    if (error) {
      let msg = error.message || "";
      let status = error.context?.status;
      try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch {}
      if (status === 404 || /Failed to send a request/i.test(msg)) msg = "Email isn't set up yet. See step 7 in the setup guide (README).";
      throw new Error(msg);
    }
    return data;
  }

  // ---------- views ----------
  const VIEWS = {};

  // ----- home -----
  VIEWS.home = async () => {
    await loadOpportunities();
    const pin = await sb.from("announcements").select("*").eq("pinned", true).order("created_at", { ascending: false }).limit(1);
    const pinned = pin.data?.[0];
    let next = null, hasAny = false;
    if (S.session) {
      const r = await sb.from("signups").select("id, shift:shifts(id, role, starts_at, ends_at, event:events(title, location))").eq("volunteer_id", S.session.user.id);
      const rows = (r.data || []).filter((x) => x.shift && x.shift.event);
      hasAny = rows.length > 0;
      next = rows.filter((x) => new Date(x.shift.ends_at) >= new Date()).sort((a, b) => new Date(a.shift.starts_at) - new Date(b.shift.starts_at))[0] || null;
    }
    const p = S.profile || {};
    const cleared = p.orientation_completed && (p.background_check === "cleared" || p.background_check === "not required");
    const steps = [
      { title: "Watch the information session", text: "Learn how Good Hope works and what volunteers do.", done: false,
        action: cfg.infoVideoUrl ? `<a class="btn quiet" href="${h(safeUrl(cfg.infoVideoUrl))}" target="_blank" rel="noopener">${ICON.play}Watch the video</a>` : "" },
      { title: "Create your account and profile", text: "About 5 minutes: your contact details, interests, an emergency contact and our volunteer agreement.", done: onboarded(),
        action: onboarded() ? "" : `<button class="btn" data-action="go" data-view="${S.session ? "profile" : "signin"}">${S.session ? "Finish my profile" : "Get started"}</button>` },
      { title: `${BGCHECK} and ${ORIENT.toLowerCase()}`, text: "After you create your profile, we'll contact you to complete a background check form and meet our volunteer coordinator.", done: !!cleared, action: "" },
      { title: "Choose your shifts", text: "Sign up online in a few taps, or call us and we'll do it for you.", done: hasAny,
        action: `<button class="btn quiet" data-action="go" data-view="events">See open shifts</button>` },
    ];
    const upcoming = S.events.slice(0, 2);
    const localImg = (u) => safeUrl(u) || (/^(assets\/|data:image\/)/.test(u || "") ? u : "");
    const heroImg = localImg(cfg.heroImage);
    const story = cfg.story || {};
    const storyImg = localImg(story.image);
    const first = (p.full_name || "").split(" ")[0];
    // "Volunteer with Good Hope" -> "Volunteer with <em>Good Hope</em>"
    const accent = (t) => { const m = String(t || "").match(/^(.*\b(?:with|to|get|for)\s)(.+)$/i); return m ? `${h(m[1])}<em>${h(m[2])}</em>` : h(t); };
    const callBtn = cfg.phone ? `<a class="btn lg ghost-dark" href="tel:${h(cfg.phone.replace(/[^\d+]/g, ""))}">${ICON.phone}Call ${h(cfg.phone)}</a>` : "";

    $app.innerHTML = `<div class="home">
      <section class="home-hero" ${heroImg ? `style="--hero-img:url('${h(heroImg)}')"` : ""}>
        <div class="home-hero-in">
          <h1>${accent(cfg.heroTitle || "Volunteer with us")}</h1>
          <p class="lead">${h(cfg.heroText || cfg.tagline || "")}</p>
          <div class="row">
            <button class="btn lg light" data-action="go" data-view="events">Find a shift</button>
            ${S.session ? `<button class="btn lg outline-light" data-action="go" data-view="my">My shifts</button>` : `<button class="btn lg outline-light" data-action="scroll" data-target="how">How it works</button>`}
          </div>
          ${cfg.phone ? `<p class="hero-phone">${ICON.phone}<span>Questions? Call <strong class="num">${h(cfg.phone)}</strong></span></p>` : ""}
        </div>
      </section>

      ${cfg.impact?.items?.length ? `<section class="impact-band" aria-label="Our impact"><div class="wrap-in">
        <div class="impact">${cfg.impact.items.map(([n, l]) => `<div><b class="num">${h(n)}</b><span>${h(l)}</span></div>`).join("")}</div>
        ${cfg.impact.source ? `<p class="impact-src">${h(cfg.impact.source)}</p>` : ""}
      </div></section>` : ""}

      ${(S.session && next) || (S.session && !onboarded()) || pinned ? `<div class="wrap-in status-stack">
        ${S.session && next ? `<section class="welcome">
            <div><p class="muted">Welcome back${first ? ", " + h(first) : ""}. Your next shift</p>
              <h2>${h(next.shift.event.title)} <span class="muted-ink">· ${h(next.shift.role)}</span></h2>
              <div class="meta"><span>${ICON.clock}${h(fmtRange(next.shift.starts_at, next.shift.ends_at))}</span>${next.shift.event.location ? `<span>${ICON.pin}${h(next.shift.event.location)}</span>` : ""}</div></div>
            <div class="row"><button class="btn" data-action="go" data-view="my">My shifts</button>
              <a class="btn quiet" target="_blank" rel="noopener" href="${h(gcalLink(`${next.shift.event.title} (${next.shift.role})`, next.shift.starts_at, next.shift.ends_at, next.shift.event.location, "Volunteer shift with " + (cfg.orgName || "")))}">Add to calendar</a></div>
          </section>` : ""}
        ${S.session && !onboarded() ? `<div class="banner"><div><strong>Finish your volunteer profile</strong><p class="small">It takes about 5 minutes, and you'll need it before you can sign up for a shift.</p></div>
          <button class="btn" data-action="go" data-view="profile">Finish my profile</button></div>` : ""}
        ${pinned ? `<section class="notice-pin"><span class="notice-date">News · ${h(fmtDate(pinned.created_at, { month: "short", day: "numeric" }))}</span>
          <strong>${h(pinned.title)}</strong>${pinned.body ? `<p class="desc">${h(pinned.body.length > 280 ? pinned.body.slice(0, 280) + "…" : pinned.body)}</p>` : ""}
          <button class="linkish small" data-action="go" data-view="notices">All news</button></section>` : ""}
      </div>` : ""}

      <section id="how" class="section"><div class="wrap-in">
        <div class="section-head"><h2>How to get <em>started</em></h2><p>From your first visit to your first shift, in four steps.</p></div>
        <ol class="timeline">
          ${steps.map((st, i) => `<li class="${S.session && st.done ? "done" : ""}">
            <span class="tl-n" aria-hidden="true">${S.session && st.done ? ICON.check : i + 1}</span>
            <h3>${h(st.title)}${S.session && st.done ? ` <span class="sr">(done)</span>` : ""}</h3>
            <p>${h(st.text)}</p>${st.action ? `<div class="tl-action">${st.action}</div>` : ""}
          </li>`).join("")}
        </ol>
      </div></section>

      ${story.quote ? `<section class="section soft"><div class="wrap-in story">
        ${storyImg ? `<figure class="story-img"><img src="${h(storyImg)}" alt="Neighbors collecting groceries at the Good Hope food pantry" loading="lazy"></figure>` : ""}
        <div class="story-text">
          <blockquote>${h(story.quote)}</blockquote>
          ${story.cite ? `<cite>${h(story.cite)}</cite>` : ""}
          ${story.text ? `<p>${h(story.text)}</p>` : ""}
          <div><button class="btn" data-action="go" data-view="events">Volunteer at the pantry</button></div>
        </div>
      </div></section>` : ""}

      ${cfg.roles?.length ? `<section class="section"><div class="wrap-in">
        <div class="section-head"><h2>Ways to <em>help</em></h2><p>Most volunteers start at the pantry. Try different roles as you go.</p></div>
        <div class="ways">${cfg.roles.map((r) => `<article>
          <h3>${h(r.title)}</h3><p>${h(r.text)}</p>
          <dl>${r.when ? `<div><dt>When</dt><dd>${h(r.when)}</dd></div>` : ""}${r.where ? `<div><dt>Where</dt><dd>${h(r.where)}</dd></div>` : ""}</dl>
        </article>`).join("")}</div>
      </div></section>` : ""}

      <section class="section soft"><div class="wrap-in">
        <div class="section-head split"><div><h2>Coming <em>up</em></h2><p>Sign up right here, or see every date on the calendar.</p></div>
          <div class="row"><button class="btn quiet" data-action="go" data-view="calendar">Calendar</button><button class="btn" data-action="go" data-view="events">All shifts</button></div></div>
        <div class="event-list">${upcoming.length ? upcoming.map(eventCard).join("") : `<div class="empty"><p>New dates are posted regularly. Check back soon${cfg.phone ? ` or call ${h(cfg.phone)}` : ""}.</p></div>`}</div>
      </div></section>

      <section class="section"><div class="wrap-in two-col">
        ${cfg.firstShiftTips?.length ? `<div>
          <div class="section-head"><h2>Your first <em>shift</em></h2></div>
          <ul class="ticks">${cfg.firstShiftTips.map((t) => `<li>${ICON.check}<span>${h(t)}</span></li>`).join("")}</ul>
        </div>` : ""}
        ${cfg.faq?.length ? `<div>
          <div class="section-head"><h2>Common <em>questions</em></h2></div>
          <div class="faq">${cfg.faq.map(([q, a]) => `<details><summary>${h(q)}</summary><p>${h(a)}</p></details>`).join("")}</div>
        </div>` : ""}
      </div></section>

      <section class="cta-band"><div class="wrap-in cta-in">
        <div><h2>${accent(cfg.ctaTitle || "Ready to lend a hand?")}</h2>${cfg.ctaText ? `<p>${h(cfg.ctaText)}</p>` : ""}</div>
        <div class="row"><button class="btn lg" data-action="go" data-view="events">Find a shift</button>${callBtn}</div>
      </div></section>
    </div>`;
  };

  VIEWS.events = async () => {
    await loadOpportunities();
    const cats = [...new Set(S.events.map((e) => e.category).filter(Boolean))].sort();
    const list = S.events.filter((e) => !S.category || e.category === S.category);
    const banner = S.session && !onboarded()
      ? `<div class="banner"><div><strong>Finish your volunteer profile</strong><p class="small">It takes about 5 minutes, and you'll need it before you can sign up for a shift.</p></div>
          <button class="btn" data-action="go" data-view="profile">Complete profile</button></div>` : "";
    $app.innerHTML = `<div class="stack-lg">
      <section class="hero">
        <h1>Find a shift</h1>
        <p>Choose an event, then the shift that fits your schedule. ${S.session ? "" : "The first time you sign up, you'll create a free volunteer account."}</p>
        ${helpLine()}
      </section>
      ${banner}
      ${cats.length > 1 ? `<div class="row"><label class="row" style="font-weight:400">Show
        <select id="cat-filter" data-change="category" style="width:auto">
          <option value="">All types</option>${cats.map((c) => `<option ${c === S.category ? "selected" : ""}>${h(c)}</option>`).join("")}
        </select></label></div>` : ""}
      <div class="stack">
        ${list.length ? list.map(eventCard).join("") : `<div class="empty"><h3>No upcoming opportunities right now</h3><p>New events are added regularly. Check back soon.</p></div>`}
      </div></div>`;
  };

  function eventCard(ev) {
    const d = new Date(ev.starts_at);
    const shifts = S.shifts.filter((s) => s.event_id === ev.id);
    return `<article class="card event">
      <div class="datechip" aria-hidden="true">
        <span class="mon">${h(d.toLocaleDateString(undefined, { month: "short" }))}</span>
        <span class="day">${d.getDate()}</span>
        <span class="dow">${h(d.toLocaleDateString(undefined, { weekday: "short" }))}</span>
      </div>
      <div class="event-body">
        <div class="row">${ev.category ? `<span class="chip">${h(ev.category)}</span>` : ""}</div>
        <h2>${h(ev.title)}</h2>
        <div class="meta"><span>${ICON.clock}${h(fmtRange(ev.starts_at, ev.ends_at))}</span>${ev.location ? `<span>${ICON.pin}${h(ev.location)}</span>` : ""}</div>
        ${ev.description ? `<p class="desc">${h(ev.description)}</p>` : ""}
        <div class="shifts">
          ${shifts.length ? shifts.map((s) => shiftRow(s, ev)).join("") : `<p class="muted small">Shifts for this event will be posted soon.</p>`}
        </div>
      </div></article>`;
  }

  function shiftRow(s, ev) {
    const filled = S.fill[s.id] || 0;
    const left = Math.max(0, s.capacity - filled);
    const mine = S.mine.has(s.id);
    const started = new Date(s.starts_at) < new Date();
    const pct = Math.min(100, Math.round((filled / s.capacity) * 100));
    let action;
    if (mine) action = `<div class="row"><span class="chip ok">✓ You're signed up</span><button class="btn sm quiet" data-action="cancel-shift" data-id="${s.id}">Cancel</button></div>`;
    else if (started) action = `<span class="chip off">Started</span>`;
    else if (left === 0) action = `<span class="chip off">Full</span>`;
    else action = `<button class="btn sm" data-action="signup" data-id="${s.id}">Sign up</button>`;
    return `<div class="shift ${mine ? "mine" : ""}">
      <div class="stack" style="gap:4px">
        <span class="shift-title">${h(s.role)}</span>
        <span class="small muted num">${h(fmtTime(s.starts_at))}–${h(fmtTime(s.ends_at))}${new Date(s.starts_at).toDateString() !== new Date(ev.starts_at).toDateString() ? " · " + h(fmtDate(s.starts_at)) : ""}</span>
        <span class="spots num"><span class="meter ${left === 0 ? "full" : ""}"><span style="width:${pct}%"></span></span>${left === 0 ? "No spots left" : `${left} of ${s.capacity} spot${s.capacity === 1 ? "" : "s"} open`}</span>
        ${s.notes ? `<span class="small muted">${h(s.notes)}</span>` : ""}
      </div>
      <div>${action}</div></div>`;
  }

  function helpLine() {
    return cfg.phone ? `<p class="help-line">${ICON.phone}<span>Prefer to talk to someone? Call <strong class="num">${h(cfg.phone)}</strong> and we'll sign you up.</span></p>` : "";
  }

  VIEWS.signin = async () => {
    if (S.session) return go("home");
    $app.innerHTML = `<div class="card stack signin">
      <h1>Sign in or create your account</h1>
      <p>Enter your email address. We'll send you an email with a sign-in link and a 6-digit code. There's no password to remember.</p>
      ${S.pendingShift ? `<p class="panel small">After you sign in and finish your profile, we'll save the shift you picked.</p>` : ""}
      <form data-form="signin" class="stack">
        <label for="signin-email">Your email address<input id="signin-email" name="email" type="email" autocomplete="email" required placeholder="name@example.com"></label>
        <button class="btn lg" type="submit">Continue</button>
      </form>
      <div id="signin-sent" hidden class="stack">
        <div class="panel"><strong>Check your email.</strong> We sent a message to <strong id="sent-to"></strong>. Tap the button in that email, or type the 6-digit code below.</div>
        <form data-form="code" class="stack">
          <label for="signin-code">6-digit code<input id="signin-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required class="code-input"></label>
          <button class="btn lg" type="submit">Sign in</button>
        </form>
        <p class="small muted">Nothing yet? It can take a minute, so check your spam or junk folder too. <button type="button" class="linkish" data-action="signin-restart">Use a different email</button></p>
      </div>
      ${helpLine()}
    </div>`;
  };

  // ----- onboarding / profile -----
  const STEPS = ["About you", "Interests & availability", "Emergency contact", "Agreements"];

  VIEWS.profile = async (opts = {}) => {
    if (!opts.draft || !S.profile) await loadProfile();
    const p = S.profile || {};
    const checks = (name, options, selected) => `<div class="checks">${options.map((o, i) => `
      <label class="check" for="${name}-${i}"><input type="checkbox" id="${name}-${i}" name="${name}" value="${h(o)}" ${(selected || []).includes(o) ? "checked" : ""}><span>${h(o)}</span></label>`).join("")}</div>`;
    const sel = (v, opts) => opts.map((o) => `<option ${o === v ? "selected" : ""}>${h(o)}</option>`).join("");
    const done = onboarded();

    $app.innerHTML = `<div class="stack-lg" style="max-width:820px">
      <section class="hero">
        <h1>${done ? `Hi ${h((p.full_name || "").split(" ")[0] || "there")}` : "Welcome! Let's get you set up"}</h1>
        <p>${done ? "Keep your details up to date so our coordinators can reach you." : "Four short steps. Your answers help us match you with the right roles and keep everyone safe."}</p>
      </section>
      ${!done && cfg.infoVideoUrl ? `<div class="panel row" style="justify-content:space-between"><span><strong>New to ${h(cfg.orgName || "us")}?</strong> Start by watching our short information session about how we work and what volunteers do.</span>
        <a class="btn sm ghost" href="${h(cfg.infoVideoUrl)}" target="_blank" rel="noopener">Watch the video</a></div>` : ""}
      ${done ? statusPanel(p) : ""}
      <ol class="steps" aria-label="Onboarding steps">${STEPS.map((t, i) => `<li><button type="button" data-action="step" data-step="${i}" ${i === S.step ? 'aria-current="step"' : ""} class="${i < S.step || done ? "done" : ""}"><span class="n">${done || i < S.step ? "✓" : i + 1}</span>${t}</button></li>`).join("")}</ol>

      <form data-form="profile" class="card stack" novalidate>
        <fieldset data-step="0" class="stack" ${S.step !== 0 ? "hidden" : ""}>
          <legend><h2>About you</h2></legend>
          <div class="grid-2">
            <label for="full_name">Full name<input id="full_name" name="full_name" type="text" autocomplete="name" required value="${h(p.full_name)}"></label>
            <label for="pronouns">Pronouns <span class="hint">Optional</span><input id="pronouns" name="pronouns" type="text" value="${h(p.pronouns)}"></label>
            <label for="phone">Mobile phone<input id="phone" name="phone" type="tel" autocomplete="tel" required value="${h(p.phone)}"></label>
            <label for="city">City / neighborhood<input id="city" name="city" type="text" autocomplete="address-level2" value="${h(p.city)}"></label>
            <label for="age_group">Age<select id="age_group" name="age_group" required><option value="">Choose…</option>${sel(p.age_group, ["18+", "16-17", "under 16"])}</select>
              <span class="hint">Volunteers under 18 need a parent or guardian to sign the waiver.</span></label>
            <label for="how_heard">How did you hear about us?<select id="how_heard" name="how_heard"><option value="">Choose…</option>${sel(p.how_heard, cfg.howHeard || [])}</select></label>
          </div>
        </fieldset>

        <fieldset data-step="1" class="stack" ${S.step !== 1 ? "hidden" : ""}>
          <legend><h2>Interests & availability</h2></legend>
          <div class="stack"><strong>What would you like to help with?</strong>${checks("interests", cfg.interests || [], p.interests)}</div>
          <div class="stack"><strong>When are you usually available?</strong>${checks("availability", cfg.availability || [], p.availability)}</div>
          <div class="grid-2">
            <label for="skills">Skills or experience <span class="hint">Cooking, teaching, first aid, a truck…</span><textarea id="skills" name="skills">${h(p.skills)}</textarea></label>
            <label for="languages">Languages you speak<input id="languages" name="languages" type="text" value="${h(p.languages)}"></label>
          </div>
          <label class="check" for="email_announcements"><input type="checkbox" id="email_announcements" name="email_announcements" ${p.email_announcements !== false ? "checked" : ""}><span>Email me announcements and new volunteer opportunities. <span class="muted">You'll always get confirmations and reminders for shifts you sign up for.</span></span></label>
        </fieldset>

        <fieldset data-step="2" class="stack" ${S.step !== 2 ? "hidden" : ""}>
          <legend><h2>Emergency contact</h2></legend>
          <p class="muted">Who should we call if something happens while you're volunteering?</p>
          <div class="grid-2">
            <label for="emergency_name">Contact name<input id="emergency_name" name="emergency_name" type="text" required value="${h(p.emergency_name)}"></label>
            <label for="emergency_phone">Contact phone<input id="emergency_phone" name="emergency_phone" type="tel" required value="${h(p.emergency_phone)}"></label>
            <label for="emergency_relation">Relationship to you<input id="emergency_relation" name="emergency_relation" type="text" placeholder="Parent, partner, friend…" value="${h(p.emergency_relation)}"></label>
          </div>
        </fieldset>

        <fieldset data-step="3" class="stack" ${S.step !== 3 ? "hidden" : ""}>
          <legend><h2>Agreements</h2></legend>
          <div class="stack"><strong>Volunteer code of conduct</strong><ul class="conduct">${(cfg.codeOfConduct || []).map((c) => `<li>${h(c)}</li>`).join("")}</ul></div>
          <label class="check" for="agreed_code_of_conduct"><input type="checkbox" id="agreed_code_of_conduct" name="agreed_code_of_conduct" required ${p.agreed_code_of_conduct ? "checked" : ""}><span>I have read and agree to follow the code of conduct.</span></label>
          <div class="stack"><strong>Liability waiver</strong><div class="waiver" tabindex="0">${h(cfg.waiverText || "")}</div></div>
          <label for="waiver_signed_name">Type your full name to sign the waiver
            <span class="hint">If you're under 18, a parent or guardian types their name here.</span>
            <input id="waiver_signed_name" name="waiver_signed_name" type="text" required value="${h(p.waiver_signed_name)}"></label>
          ${p.waiver_signed_at ? `<p class="small muted">Signed ${h(fmtDate(p.waiver_signed_at))}</p>` : ""}
          <label class="check" for="photo_consent"><input type="checkbox" id="photo_consent" name="photo_consent" ${p.photo_consent ? "checked" : ""}><span>You may use photos of me taken at events in newsletters and social media. <span class="muted">(Optional)</span></span></label>
        </fieldset>

        <div class="form-foot">
          <button type="button" class="btn quiet" data-action="step" data-step="${S.step - 1}" ${S.step === 0 ? "hidden" : ""}>Back</button>
          <span></span>
          ${done ? `<button type="submit" class="btn" data-submit="save">Save changes</button>` : ""}
          ${S.step < STEPS.length - 1 ? `<button type="button" class="btn ${done ? "ghost" : ""}" data-action="next-step">Next: ${STEPS[S.step + 1]}</button>`
            : done ? "" : `<button type="submit" class="btn" data-submit="finish">Finish onboarding</button>`}
        </div>
      </form></div>`;
  };

  function statusPanel(p) {
    const item = (ok, label, todo) => `<div><span class="chip ${ok ? "ok" : "warn"}">${ok ? "✓" : "•"} ${label}</span>${!ok && todo ? `<p class="small muted" style="margin-top:4px">${todo}</p>` : ""}</div>`;
    return `<div class="panel stack"><strong>Your onboarding checklist</strong><div class="grid-2">
      ${item(true, "Profile complete")}
      ${item(!!p.waiver_signed_at, "Waiver signed")}
      ${p.background_check !== "not required" ? item(p.background_check === "cleared", BGCHECK + (p.background_check === "cleared" ? ": cleared" : ": pending"), cfg.backgroundCheckTodo || "We'll contact you about this.") : ""}
      ${item(p.orientation_completed, ORIENT, cfg.orientationTodo || "A coordinator will mark this after your first orientation session.")}
    </div></div>`;
  }

  function collectProfile(form) {
    const fd = new FormData(form);
    const text = ["full_name", "pronouns", "phone", "city", "age_group", "how_heard", "skills", "languages", "emergency_name", "emergency_phone", "emergency_relation", "waiver_signed_name"];
    const out = {};
    text.forEach((k) => (out[k] = String(fd.get(k) || "").trim()));
    out.interests = fd.getAll("interests");
    out.availability = fd.getAll("availability");
    out.agreed_code_of_conduct = fd.get("agreed_code_of_conduct") === "on";
    out.photo_consent = fd.get("photo_consent") === "on";
    out.email_announcements = fd.get("email_announcements") === "on";
    return out;
  }

  function validateStep(form, i) {
    const fs = form.querySelector(`fieldset[data-step="${i}"]`);
    for (const el of fs.querySelectorAll("[required]")) {
      if (!el.checkValidity()) { fs.hidden = false; el.reportValidity(); el.focus(); return false; }
    }
    return true;
  }

  async function saveProfile(form, finish) {
    const done = onboarded();
    if (finish || done) {
      for (let i = 0; i < STEPS.length; i++) {
        const fs = form.querySelector(`fieldset[data-step="${i}"]`);
        if ([...fs.querySelectorAll("[required]")].some((el) => !el.checkValidity())) {
          rememberDraft(); S.step = i;
          await go("profile", { draft: true, keepScroll: true });
          validateStep($app.querySelector('form[data-form="profile"]'), i);
          return;
        }
      }
    }
    const data = collectProfile(form);
    if (data.waiver_signed_name && data.waiver_signed_name !== S.profile.waiver_signed_name) data.waiver_signed_at = new Date().toISOString();
    if (finish && !done) data.onboarding_completed_at = new Date().toISOString();
    const btns = form.querySelectorAll("button"); btns.forEach((b) => (b.disabled = true));
    const { error } = await sb.from("profiles").update(data).eq("id", S.session.user.id);
    btns.forEach((b) => (b.disabled = false));
    if (error) return toast(errMsg(error), true);
    await loadProfile();
    if (finish && !done) {
      toast("You're all set. Welcome aboard!");
      S.step = 0;
      if (S.pendingShift) { const id = S.pendingShift; S.pendingShift = null; await go("events"); return signup(id); }
      return go("events");
    }
    toast("Profile saved");
    go("profile", { keepScroll: true });
  }

  // Changing steps re-renders, so keep typed answers by saving a draft into S.profile first.
  function rememberDraft() {
    const form = $app.querySelector('form[data-form="profile"]');
    if (form && S.profile) S.profile = { ...S.profile, ...collectProfile(form) };
  }

  // ----- my shifts -----
  VIEWS.my = async () => {
    const { data, error } = await sb.from("signups")
      .select("id, checked_in, shift:shifts(id, role, starts_at, ends_at, notes, event:events(title, location, description))")
      .eq("volunteer_id", S.session.user.id);
    if (error) throw error;
    const rows = data.filter((r) => r.shift && r.shift.event).sort((a, b) => new Date(a.shift.starts_at) - new Date(b.shift.starts_at));
    const now = new Date();
    const upcoming = rows.filter((r) => new Date(r.shift.ends_at) >= now);
    const past = rows.filter((r) => new Date(r.shift.ends_at) < now).reverse();
    const served = past.filter((r) => r.checked_in).reduce((t, r) => t + hours(r.shift.starts_at, r.shift.ends_at), 0);
    S._myRows = rows;

    // "Sign up again": upcoming shifts for the same events and roles this volunteer has done before.
    await loadOpportunities();
    const keyOf = (title, role) => title + "\u0000" + role;
    const done = new Set(rows.map((r) => keyOf(r.shift.event.title, r.shift.role)));
    const evById = Object.fromEntries(S.events.map((e) => [e.id, e]));
    const again = S.shifts.filter((sh) => {
      const ev = evById[sh.event_id];
      return ev && done.has(keyOf(ev.title, sh.role)) && !S.mine.has(sh.id) && new Date(sh.starts_at) > now && (S.fill[sh.id] || 0) < sh.capacity;
    }).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)).slice(0, 8);

    const card = (r, isPast) => `<div class="shift ${isPast ? "" : "mine"}">
      <div class="stack" style="gap:4px">
        <span class="shift-title">${h(r.shift.event.title)} · ${h(r.shift.role)}</span>
        <span class="small muted num">${h(fmtRange(r.shift.starts_at, r.shift.ends_at))}</span>
        ${r.shift.event.location ? `<span class="small muted">${ICON.pin}${h(r.shift.event.location)}</span>` : ""}
        ${r.shift.notes ? `<span class="small muted">${h(r.shift.notes)}</span>` : ""}
      </div>
      <div class="row">${isPast
        ? (r.checked_in ? `<span class="chip ok">✓ Attended</span>` : `<span class="chip off">Not checked in</span>`)
        : `<a class="btn sm quiet" target="_blank" rel="noopener" href="${h(gcalLink(`${r.shift.event.title} (${r.shift.role})`, r.shift.starts_at, r.shift.ends_at, r.shift.event.location, "Volunteer shift with " + (cfg.orgName || "")))}">Add to calendar</a>
           <button class="btn sm quiet" data-action="cancel-shift" data-id="${r.shift.id}">Cancel</button>`}</div></div>`;

    $app.innerHTML = `<div class="stack-lg">
      <section class="hero"><h1>Your volunteer schedule</h1></section>
      <div class="stats">
        <div class="stat"><span class="muted small">Upcoming shifts</span><b>${upcoming.length}</b></div>
        <div class="stat"><span class="muted small">Shifts completed</span><b>${past.filter((r) => r.checked_in).length}</b></div>
        <div class="stat"><span class="muted small">Hours served</span><b>${served % 1 ? served.toFixed(1) : served}</b></div>
      </div>
      ${again.length ? `<section class="stack again"><div class="spread"><h2>Sign up again</h2>
          ${again.length > 1 ? `<button class="btn" data-action="signup-many" data-ids="${again.map((x) => x.id).join(",")}">Sign me up for all ${again.length}</button>` : ""}</div>
        <p class="muted">Upcoming dates for the shifts you've done before.</p>
        <div class="shifts">${again.map((sh) => { const ev = evById[sh.event_id]; return `<div class="shift">
          <div class="stack" style="gap:4px"><span class="shift-title">${h(ev.title)} · ${h(sh.role)}</span>
            <span class="small muted num">${h(fmtRange(sh.starts_at, sh.ends_at))}</span>
            <span class="small muted num">${sh.capacity - (S.fill[sh.id] || 0)} of ${sh.capacity} spots open</span></div>
          <div><button class="btn sm" data-action="signup" data-id="${sh.id}">Sign up</button></div></div>`; }).join("")}</div>
      </section>` : ""}
      <section class="stack"><h2>Coming up</h2>
        ${upcoming.length ? `<div class="shifts">${upcoming.map((r) => card(r, false)).join("")}</div>`
          : `<div class="empty"><p>You haven't signed up for anything yet.</p><p style="margin-top:12px"><button class="btn" data-action="go" data-view="events">Find a shift</button></p></div>`}
      </section>
      ${past.length ? `<section class="stack"><div class="spread"><h2>Past shifts</h2>
          <button class="btn quiet" data-action="go" data-view="hours">Print my hours</button></div>
        <div class="shifts">${past.map((r) => card(r, true)).join("")}</div></section>` : ""}
    </div>`;
  };

  async function signupMany(ids) {
    let ok = 0, failed = 0;
    for (const id of ids) {
      const { error } = await sb.rpc("sign_up_for_shift", { p_shift: id });
      if (error) failed++;
      else { ok++; callEmail({ type: "confirmation", shift_id: id }).catch(() => {}); }
    }
    toast(`Signed up for ${ok} shift${ok === 1 ? "" : "s"}${failed ? `. ${failed} had just filled up.` : ". Thank you!"}`, !!failed && !ok);
    go(S.view, { keepScroll: true });
  }

  // Printable record of attended shifts, for school or community-service hours.
  VIEWS.hours = async () => {
    if (!S._myRows) {
      const { data, error } = await sb.from("signups").select("id, checked_in, shift:shifts(id, role, starts_at, ends_at, event:events(title, location))").eq("volunteer_id", S.session.user.id);
      if (error) throw error;
      S._myRows = data.filter((r) => r.shift && r.shift.event);
    }
    const rows = S._myRows.filter((r) => r.checked_in && new Date(r.shift.ends_at) < new Date())
      .sort((a, b) => new Date(a.shift.starts_at) - new Date(b.shift.starts_at));
    const total = rows.reduce((t, r) => t + hours(r.shift.starts_at, r.shift.ends_at), 0);
    const fmtH = (x) => (Math.round(x * 10) / 10).toString();
    $app.innerHTML = `<div class="stack-lg hours-record">
      <div class="row no-print"><button class="btn quiet" data-action="go" data-view="my">Back to my shifts</button><button class="btn" data-action="print">Print or save as PDF</button></div>
      <div class="card stack">
        <div class="spread"><div><h1>Volunteer hours record</h1><p class="muted">${h(cfg.orgName || "")}${cfg.address ? " · " + h(cfg.address) : ""}</p></div>
          <img src="assets/goodhope-logo.png" alt="" width="72" height="72" class="record-logo"></div>
        <div class="kv"><div><span>Volunteer</span>${h(S.profile?.full_name || S.session.user.email)}</div><div><span>Email</span>${h(S.session.user.email)}</div>
          <div><span>Total hours</span><strong class="num">${fmtH(total)}</strong></div><div><span>Printed</span>${h(fmtDate(new Date().toISOString()))}</div></div>
        ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Activity</th><th>Role</th><th>Time</th><th>Hours</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td class="num">${h(fmtDate(r.shift.starts_at))}</td><td>${h(r.shift.event.title)}</td><td>${h(r.shift.role)}</td>
            <td class="num">${h(fmtTime(r.shift.starts_at))}–${h(fmtTime(r.shift.ends_at))}</td><td class="num">${fmtH(hours(r.shift.starts_at, r.shift.ends_at))}</td></tr>`).join("")}
          <tr class="total"><td colspan="4"><strong>Total</strong></td><td class="num"><strong>${fmtH(total)}</strong></td></tr></tbody></table></div>`
          : `<p class="muted">No hours recorded yet. Hours are added when a coordinator checks you in at a shift.</p>`}
        <p class="small muted">Hours are recorded when a coordinator checks the volunteer in. For a signed letter, contact ${h(cfg.contactEmail || "us")}${cfg.phone ? " or " + h(cfg.phone) : ""}.</p>
      </div></div>`;
  };

  async function signup(shiftId) {
    if (!S.session) { S.pendingShift = shiftId; return go("signin"); }
    if (!onboarded()) { S.pendingShift = shiftId; toast("Please finish your profile first. It only takes a few minutes."); return go("profile"); }
    const { error } = await sb.rpc("sign_up_for_shift", { p_shift: shiftId });
    if (error) { toast(errMsg(error), true); return go(S.view, { keepScroll: true }); }
    toast("You're signed up. Thank you! A confirmation email is on its way.");
    callEmail({ type: "confirmation", shift_id: shiftId }).catch((e) => console.warn("Confirmation email not sent:", e.message));
    go(S.view, { keepScroll: true });
  }

  async function cancelSignup(shiftId) {
    if (!window.confirm("Cancel this shift? Your spot will open up for someone else.")) return;
    const { error } = await sb.from("signups").delete().eq("shift_id", shiftId).eq("volunteer_id", S.session.user.id);
    if (error) return toast(errMsg(error), true);
    toast("Shift cancelled");
    go(S.view, { keepScroll: true });
  }

  // ----- admin: events -----
  VIEWS["admin-events"] = async () => {
    let q = sb.from("events").select("*, shifts(id, capacity)").order("starts_at", { ascending: !S.adminShowPast });
    q = S.adminShowPast ? q.lt("ends_at", new Date().toISOString()) : q.gte("ends_at", new Date().toISOString());
    const [{ data, error }, fill] = await Promise.all([q, sb.rpc("shift_fill")]);
    if (error) throw error;
    if (fill.error) throw fill.error;
    S.fill = Object.fromEntries(fill.data.map((r) => [r.shift_id, r.filled]));
    S.adminEvents = data;
    const rows = data.map((e) => {
      const cap = e.shifts.reduce((t, s) => t + s.capacity, 0);
      const filled = e.shifts.reduce((t, s) => t + (S.fill[s.id] || 0), 0);
      return `<tr>
        <td><strong>${h(e.title)}</strong>${e.category ? `<br><span class="small muted">${h(e.category)}</span>` : ""}</td>
        <td class="num">${h(fmtRange(e.starts_at, e.ends_at))}</td>
        <td>${e.is_published ? `<span class="chip ok">Published</span>` : `<span class="chip off">Draft</span>`}</td>
        <td class="num">${e.shifts.length}</td>
        <td class="num">${filled} / ${cap}</td>
        <td><div class="row" style="gap:6px;flex-wrap:nowrap">
          <button class="btn sm" data-action="roster" data-id="${e.id}">Roster</button>
          <button class="btn sm quiet" data-action="edit-event" data-id="${e.id}">Edit</button>
          <button class="btn sm quiet" data-action="dup-event" data-id="${e.id}" title="Copy this event to a new date">Duplicate</button>
        </div></td></tr>`;
    }).join("");
    $app.innerHTML = `<div class="stack-lg">
      <div class="spread"><div class="hero"><h1>Manage events</h1></div>
        <button class="btn" data-action="new-event">+ New event</button></div>
      <div class="row">
        <button class="btn sm ${S.adminShowPast ? "quiet" : ""}" data-action="admin-past" data-past="0">Upcoming</button>
        <button class="btn sm ${S.adminShowPast ? "" : "quiet"}" data-action="admin-past" data-past="1">Past</button>
      </div>
      ${data.length ? `<div class="table-wrap"><table><thead><tr><th>Event</th><th>When</th><th>Status</th><th>Shifts</th><th>Filled</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="empty"><p>No ${S.adminShowPast ? "past" : "upcoming"} events.</p>${S.adminShowPast ? "" : `<p style="margin-top:12px"><button class="btn" data-action="new-event">Create your first event</button></p>`}</div>`}
    </div>`;
  };

  VIEWS["admin-edit"] = async () => {
    const e = S.editing || {};
    let shifts = e.shifts || [];
    if (e.id && !e._dup) {
      const r = await sb.from("shifts").select("*").eq("event_id", e.id).order("starts_at");
      if (r.error) throw r.error;
      shifts = r.data;
    }
    const isNew = !e.id || e._dup;
    $app.innerHTML = `<div class="stack-lg" style="max-width:900px">
      <div class="hero"><button class="linkish small" data-action="go" data-view="admin-events" style="justify-self:start">← All events</button>
        <h1>${isNew ? "New event" : "Edit event"}</h1></div>
      <form data-form="event" class="card stack" novalidate>
        <div class="grid-2">
          <label for="ev-title">Event name<input id="ev-title" name="title" type="text" required value="${h(e.title)}" placeholder="Saturday food distribution"></label>
          <label for="ev-category">Type <span class="hint">Used to filter, e.g. Food pantry</span><input id="ev-category" name="category" type="text" list="cat-list" value="${h(e.category)}">
            <datalist id="cat-list">${(cfg.interests || []).map((i) => `<option value="${h(i)}">`).join("")}</datalist></label>
          <label for="ev-start">Starts<input id="ev-start" name="starts_at" type="datetime-local" required value="${h(toLocalInput(e.starts_at))}"></label>
          <label for="ev-end">Ends<input id="ev-end" name="ends_at" type="datetime-local" required value="${h(toLocalInput(e.ends_at))}"></label>
        </div>
        <label for="ev-location">Location<input id="ev-location" name="location" type="text" value="${h(e.location)}" placeholder="Address, room, or meeting point"></label>
        <label for="ev-desc">Description <span class="hint">What volunteers will do, what to wear or bring, parking…</span><textarea id="ev-desc" name="description" rows="5">${h(e.description)}</textarea></label>
        <label class="check" for="ev-pub" style="max-width:420px"><input type="checkbox" id="ev-pub" name="is_published" ${e.is_published !== false ? "checked" : ""}><span><strong>Published</strong><br><span class="small muted">Visible to volunteers. Uncheck to keep it as a draft.</span></span></label>

        <div class="spread"><h2>Shifts</h2><button type="button" class="btn sm ghost" data-action="add-shift">+ Add shift</button></div>
        <p class="small muted" style="margin-top:-8px">Each shift is a role with a time and a number of spots. Volunteers pick a shift, not the whole event.</p>
        <div id="shift-list" class="stack">${shifts.map((s, i) => shiftEditor(s, i)).join("")}</div>

        <div class="form-foot">
          ${!isNew ? `<button type="button" class="btn danger" data-action="delete-event" data-id="${e.id}">Delete event</button>` : "<span></span>"}
          <div class="row"><button type="button" class="btn quiet" data-action="go" data-view="admin-events">Cancel</button>
          <button type="submit" class="btn">Save event</button></div>
        </div>
      </form></div>`;
    if (!shifts.length) addShiftRow();
  };

  let shiftKey = 1000;
  function shiftEditor(s, i) {
    const k = s.id || `new${i}-${shiftKey++}`;
    return `<div class="shift-edit" data-shift="${h(k)}" data-id="${h(s.id || "")}">
      <label class="role" for="sr-${k}">Role<input id="sr-${k}" name="role" type="text" required value="${h(s.role || "General volunteer")}"></label>
      <label for="ss-${k}">Starts<input id="ss-${k}" name="starts_at" type="datetime-local" required value="${h(toLocalInput(s.starts_at))}"></label>
      <label for="se-${k}">Ends<input id="se-${k}" name="ends_at" type="datetime-local" required value="${h(toLocalInput(s.ends_at))}"></label>
      <label for="sc-${k}">Spots<input id="sc-${k}" name="capacity" type="number" min="1" required value="${h(s.capacity || 5)}"></label>
      <button type="button" class="btn sm danger" data-action="remove-shift" aria-label="Remove shift">Remove</button>
      <label class="notes" for="sn-${k}">Notes for volunteers <span class="hint">Optional</span><input id="sn-${k}" name="notes" type="text" value="${h(s.notes || "")}" placeholder="e.g. Must be able to lift 25 lbs"></label>
    </div>`;
  }
  function addShiftRow() {
    const list = document.getElementById("shift-list");
    const form = $app.querySelector('form[data-form="event"]');
    const last = list.lastElementChild;
    const start = last ? fromLocalInput(last.querySelector('[name="ends_at"]').value) : fromLocalInput(form.starts_at.value);
    let end = null;
    if (start) {
      const evEnd = fromLocalInput(form.ends_at.value);
      end = evEnd && new Date(evEnd) > new Date(start) && !last ? evEnd : new Date(new Date(start).getTime() + 2 * 36e5).toISOString();
    }
    list.insertAdjacentHTML("beforeend", shiftEditor({ starts_at: start, ends_at: end }, list.children.length));
  }

  async function saveEvent(form) {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const fd = new FormData(form);
    const ev = {
      title: String(fd.get("title")).trim(), category: String(fd.get("category") || "").trim(),
      location: String(fd.get("location") || "").trim(), description: String(fd.get("description") || "").trim(),
      starts_at: fromLocalInput(fd.get("starts_at")), ends_at: fromLocalInput(fd.get("ends_at")),
      is_published: fd.get("is_published") === "on",
    };
    if (new Date(ev.ends_at) < new Date(ev.starts_at)) return toast("The event ends before it starts. Check the times.", true);
    const shiftEls = [...form.querySelectorAll(".shift-edit")];
    const shifts = shiftEls.map((el) => ({
      id: el.dataset.id || null,
      role: el.querySelector('[name="role"]').value.trim(),
      starts_at: fromLocalInput(el.querySelector('[name="starts_at"]').value),
      ends_at: fromLocalInput(el.querySelector('[name="ends_at"]').value),
      capacity: parseInt(el.querySelector('[name="capacity"]').value, 10),
      notes: el.querySelector('[name="notes"]').value.trim(),
    }));
    if (shifts.some((s) => new Date(s.ends_at) <= new Date(s.starts_at))) return toast("A shift ends before it starts. Check the shift times.", true);

    const editing = S.editing || {};
    const isNew = !editing.id || editing._dup;
    const submit = form.querySelector('button[type="submit"]'); submit.disabled = true;
    try {
      let eventId = editing.id;
      if (isNew) {
        const r = await sb.from("events").insert(ev).select("id").single();
        if (r.error) throw r.error;
        eventId = r.data.id;
      } else {
        const r = await sb.from("events").update(ev).eq("id", eventId);
        if (r.error) throw r.error;
      }
      if (!isNew) {
        const keep = shifts.filter((s) => s.id).map((s) => s.id);
        const existing = await sb.from("shifts").select("id").eq("event_id", eventId);
        if (existing.error) throw existing.error;
        const remove = existing.data.map((r) => r.id).filter((id) => !keep.includes(id));
        if (remove.length) {
          const taken = remove.reduce((t, id) => t + (S.fill[id] || 0), 0);
          if (taken && !window.confirm(`You removed shifts that ${taken} volunteer(s) signed up for. Their sign-ups will be deleted. Continue?`)) { submit.disabled = false; return; }
          const d = await sb.from("shifts").delete().in("id", remove);
          if (d.error) throw d.error;
        }
      }
      for (const s of shifts) {
        const { id, ...body } = s;
        const r = id && !isNew ? await sb.from("shifts").update(body).eq("id", id) : await sb.from("shifts").insert({ ...body, event_id: eventId });
        if (r.error) throw r.error;
      }
      toast("Event saved");
      S.editing = null;
      go("admin-events");
    } catch (e) {
      submit.disabled = false;
      toast(errMsg(e), true);
    }
  }

  // ----- admin: roster -----
  VIEWS["admin-roster"] = async () => {
    const id = S.rosterEvent;
    const [evR, shR] = await Promise.all([
      sb.from("events").select("*").eq("id", id).single(),
      sb.from("shifts").select("*, signups(id, checked_in, created_at, guest_name, guest_phone, guest_email, volunteer:profiles(id, full_name, email, phone, orientation_completed, emergency_name, emergency_phone))").eq("event_id", id).order("starts_at"),
    ]);
    if (evR.error) throw evR.error;
    if (shR.error) throw shR.error;
    const ev = evR.data, shifts = shR.data;
    const everyone = shifts.flatMap((s) => s.signups.map((g) => ({ ...g, shift: s })));
    S._roster = { ev, everyone };
    const emails = [...new Set(everyone.map((g) => g.volunteer?.email || g.guest_email).filter(Boolean))];

    $app.innerHTML = `<div class="stack-lg">
      <div class="hero"><button class="linkish small" data-action="go" data-view="admin-events" style="justify-self:start">← All events</button>
        <h1>${h(ev.title)}</h1>
        <div class="meta"><span>${ICON.clock}${h(fmtRange(ev.starts_at, ev.ends_at))}</span>${ev.location ? `<span>${ICON.pin}${h(ev.location)}</span>` : ""}</div></div>
      <div class="row">
        <button class="btn sm" data-action="copy-emails" data-emails="${h(emails.join(", "))}" ${emails.length ? "" : "disabled"}>Copy all ${emails.length} email${emails.length === 1 ? "" : "s"}</button>
        <button class="btn sm quiet" data-action="email-event" data-id="${ev.id}" ${everyone.length ? "" : "disabled"}>Email these volunteers</button>
        <button class="btn sm quiet" data-action="roster-csv" ${everyone.length ? "" : "disabled"}>Download CSV</button>
        <button class="btn sm quiet" data-action="edit-event" data-id="${ev.id}">Edit event</button>
      </div>
      ${shifts.length ? shifts.map((s) => `<section class="stack">
        <div class="spread"><h2>${h(s.role)} <span class="muted small num">${h(fmtTime(s.starts_at))}–${h(fmtTime(s.ends_at))}</span></h2>
          <span class="chip ${s.signups.length >= s.capacity ? "ok" : "warn"} num">${s.signups.length} / ${s.capacity} filled</span></div>
        ${s.signups.length ? `<div class="table-wrap"><table><thead><tr><th>Checked in</th><th>Name</th><th>Email</th><th>Phone</th><th>Emergency contact</th><th>${h(ORIENT)}</th><th></th></tr></thead><tbody>
          ${s.signups.map((g) => `<tr>
            <td><input type="checkbox" aria-label="Checked in" data-change="checkin" data-id="${g.id}" ${g.checked_in ? "checked" : ""}></td>
            <td><strong>${h(g.volunteer?.full_name || g.guest_name || "(no name)")}</strong>${g.volunteer ? "" : `<br><span class="chip off">Added by phone</span>`}</td>
            <td>${h(g.volunteer?.email || g.guest_email)}</td><td class="num">${h(g.volunteer?.phone || g.guest_phone)}</td>
            <td class="small">${h(g.volunteer?.emergency_name)}${g.volunteer?.emergency_phone ? "<br>" + h(g.volunteer.emergency_phone) : ""}</td>
            <td>${!g.volunteer ? `<span class="muted">—</span>` : g.volunteer.orientation_completed ? `<span class="chip ok">Done</span>` : `<span class="chip warn">Not yet</span>`}</td>
            <td><button class="btn sm danger" data-action="remove-signup" data-id="${g.id}">Remove</button></td></tr>`).join("")}
        </tbody></table></div>` : `<p class="muted small">No one has signed up yet.</p>`}
        <details class="add-guest"><summary>Add someone who called or walked in</summary>
          <form data-form="guest" data-shift="${s.id}" class="grid-3">
            <label for="gn-${s.id}">Name<input id="gn-${s.id}" name="name" type="text" required></label>
            <label for="gp-${s.id}">Phone<input id="gp-${s.id}" name="phone" type="tel"></label>
            <label for="ge-${s.id}">Email <span class="hint">For reminders</span><input id="ge-${s.id}" name="email" type="email"></label>
            <div><button class="btn" type="submit">Add to this shift</button></div>
          </form></details>
      </section>`).join("") : `<div class="empty">This event has no shifts yet.</div>`}
    </div>`;
  };

  // ----- admin: volunteers -----
  VIEWS["admin-volunteers"] = async () => {
    const [{ data, error }, su] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }),
      sb.from("signups").select("volunteer_id, checked_in, shift:shifts(starts_at, ends_at)"),
    ]);
    if (error) throw error;
    if (su.error) throw su.error;
    const stats = {};
    su.data.forEach((r) => {
      const s = (stats[r.volunteer_id] ||= { shifts: 0, hours: 0 });
      s.shifts++;
      if (r.checked_in && r.shift) s.hours += hours(r.shift.starts_at, r.shift.ends_at);
    });
    S.volunteers = data.map((p) => ({ ...p, _stats: stats[p.id] || { shifts: 0, hours: 0 } }));
    renderVolunteers();
  };

  function renderVolunteers() {
    const q = S.volSearch.toLowerCase();
    const list = S.volunteers.filter((p) => !q || [p.full_name, p.email, p.phone, p.city, ...(p.interests || [])].join(" ").toLowerCase().includes(q));
    const total = S.volunteers.length;
    const onb = S.volunteers.filter((p) => p.onboarding_completed_at).length;
    const needOrient = S.volunteers.filter((p) => p.onboarding_completed_at && !p.orientation_completed).length;
    const opt = (v, list) => list.map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("");
    $app.innerHTML = `<div class="stack-lg">
      <div class="hero"><h1>Volunteers</h1></div>
      <div class="stats">
        <div class="stat"><span class="muted small">Signed up</span><b>${total}</b></div>
        <div class="stat"><span class="muted small">Onboarding complete</span><b>${onb}</b></div>
        <div class="stat"><span class="muted small">Waiting for ${h(ORIENT.toLowerCase())}</span><b>${needOrient}</b></div>
        <div class="stat"><span class="muted small">Hours served (all time)</span><b>${Math.round(S.volunteers.reduce((t, p) => t + p._stats.hours, 0))}</b></div>
      </div>
      <div class="spread">
        <input id="vol-search" type="search" placeholder="Search name, email, interest…" value="${h(S.volSearch)}" data-input="vol-search" style="max-width:360px" aria-label="Search volunteers">
        <div class="row">
          <button class="btn sm" data-action="copy-emails" data-emails="${h(list.filter((p) => p.email).map((p) => p.email).join(", "))}">Copy ${list.length} email${list.length === 1 ? "" : "s"}</button>
          <button class="btn sm quiet" data-action="vol-csv">Download CSV</button>
        </div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Contact</th><th>Onboarding</th><th>${h(ORIENT)}</th><th>${h(BGCHECK)}</th><th>Status</th><th>Shifts</th><th>Hours</th></tr></thead><tbody>
      ${list.map((p) => `<tr>
        <td><button class="linkish" data-action="vol-open" data-id="${p.id}"><strong>${h(p.full_name || "(not provided yet)")}</strong></button>${p.is_admin ? ` <span class="chip">Admin</span>` : ""}<br><span class="small muted">Joined ${h(fmtDate(p.created_at, { month: "short", day: "numeric", year: "numeric" }))}</span></td>
        <td class="small">${h(p.email)}<br>${h(p.phone)}</td>
        <td>${p.onboarding_completed_at ? `<span class="chip ok">Complete</span>` : `<span class="chip warn">In progress</span>`}</td>
        <td><input type="checkbox" aria-label="${h(ORIENT)} done" data-change="vol-field" data-field="orientation_completed" data-id="${p.id}" ${p.orientation_completed ? "checked" : ""}></td>
        <td><select aria-label="${h(BGCHECK)}" data-change="vol-field" data-field="background_check" data-id="${p.id}">${opt(p.background_check, ["not required", "pending", "cleared"])}</select></td>
        <td><select aria-label="Status" data-change="vol-field" data-field="status" data-id="${p.id}">${opt(p.status, ["new", "active", "inactive"])}</select></td>
        <td class="num">${p._stats.shifts}</td><td class="num">${Math.round(p._stats.hours * 10) / 10}</td></tr>
        ${S.volOpen === p.id ? volDetail(p) : ""}`).join("") || `<tr><td colspan="8" class="muted">No volunteers match your search.</td></tr>`}
      </tbody></table></div></div>`;
  }

  function volDetail(p) {
    const kv = (k, v) => `<div><span>${k}</span>${h(Array.isArray(v) ? v.join(", ") : v) || "—"}</div>`;
    return `<tr class="detail"><td colspan="8"><div class="stack">
      <div class="kv">
        ${kv("Pronouns", p.pronouns)}${kv("Age", p.age_group)}${kv("City", p.city)}${kv("Heard about us", p.how_heard)}
        ${kv("Interests", p.interests)}${kv("Availability", p.availability)}${kv("Skills", p.skills)}${kv("Languages", p.languages)}
        ${kv("Emergency contact", [p.emergency_name, p.emergency_relation, p.emergency_phone].filter(Boolean).join(" · "))}
        ${kv("Code of conduct", p.agreed_code_of_conduct ? "Agreed" : "Not yet")}
        ${kv("Waiver", p.waiver_signed_at ? `Signed by ${p.waiver_signed_name} on ${fmtDate(p.waiver_signed_at)}` : "Not signed")}
        ${kv("Photo consent", p.photo_consent ? "Yes" : "No")}
      </div>
      <label for="notes-${p.id}">Coordinator notes <span class="hint">Only admins can see these</span>
        <textarea id="notes-${p.id}" data-notes="${p.id}">${h(p.admin_notes)}</textarea></label>
      <div class="row">
        <button class="btn sm" data-action="save-notes" data-id="${p.id}">Save notes</button>
        <label class="row" style="font-weight:400"><input type="checkbox" data-change="vol-field" data-field="is_admin" data-id="${p.id}" ${p.is_admin ? "checked" : ""} ${p.id === S.session.user.id ? "disabled" : ""}> Admin access</label>
      </div></div></td></tr>`;
  }

  // ----- calendar -----
  S.notices = [];
  S.calEvents = [];

  VIEWS.calendar = async () => {
    if (S.calYear == null) { const t = new Date(); S.calYear = t.getFullYear(); S.calMonth = t.getMonth(); }
    const first = new Date(S.calYear, S.calMonth, 1);
    const gridStart = new Date(S.calYear, S.calMonth, 1 - first.getDay());
    const gridEnd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + 42);
    let q = sb.from("events").select("*").gte("starts_at", gridStart.toISOString()).lt("starts_at", gridEnd.toISOString()).order("starts_at");
    if (!isAdmin()) q = q.eq("is_published", true);
    const { data, error } = await q;
    if (error) throw error;
    S.calEvents = data;
    await loadShiftData(data);
    renderCalendar();
  };

  function renderCalendar() {
    const first = new Date(S.calYear, S.calMonth, 1);
    const gridStart = new Date(S.calYear, S.calMonth, 1 - first.getDay());
    const todayKey = new Date().toDateString();
    const byDay = {};
    S.calEvents.forEach((e) => (byDay[new Date(e.starts_at).toDateString()] ||= []).push(e));
    const monthLabel = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const dow = [...Array(7)].map((_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(undefined, { weekday: "short" })); // Feb 1 2026 is a Sunday
    const pill = (e) => {
      const fullShifts = S.shifts.filter((s) => s.event_id === e.id);
      const open = fullShifts.reduce((t, s) => t + Math.max(0, s.capacity - (S.fill[s.id] || 0)), 0);
      const mine = fullShifts.some((s) => S.mine.has(s.id));
      return `<button type="button" class="cal-pill ${mine ? "mine" : ""} ${e.is_published ? "" : "draft"} ${S.calSelected === e.id ? "on" : ""}" data-action="cal-pick" data-id="${e.id}"
        title="${h(e.title)}${fullShifts.length ? ` · ${open} spot${open === 1 ? "" : "s"} open` : ""}">
        <span class="num">${h(fmtTime(e.starts_at))}</span> ${h(e.title)}</button>`;
    };
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      if (i === 35 && d.getMonth() !== S.calMonth) break; // skip an all-next-month last row
      const evs = byDay[d.toDateString()] || [];
      cells += `<div class="cal-day ${d.getMonth() !== S.calMonth ? "out" : ""} ${d.toDateString() === todayKey ? "today" : ""}">
        <span class="cal-num num">${d.getDate()}</span>${evs.map(pill).join("")}</div>`;
    }
    const monthEvents = S.calEvents.filter((e) => new Date(e.starts_at).getMonth() === S.calMonth);
    const agenda = monthEvents.length ? monthEvents.map((e) => {
      const d = new Date(e.starts_at);
      return `<button type="button" class="cal-agenda-item ${S.calSelected === e.id ? "on" : ""}" data-action="cal-pick" data-id="${e.id}">
        <span class="datechip sm"><span class="mon">${h(d.toLocaleDateString(undefined, { weekday: "short" }))}</span><span class="day">${d.getDate()}</span></span>
        <span class="stack" style="gap:2px;text-align:left"><strong>${h(e.title)}</strong><span class="small muted num">${h(fmtTime(e.starts_at))}–${h(fmtTime(e.ends_at))}${e.location ? " · " + h(e.location) : ""}</span></span></button>`;
    }).join("") : `<p class="muted">No events this month.</p>`;
    const sel = S.calEvents.find((e) => e.id === S.calSelected);

    $app.innerHTML = `<div class="stack-lg">
      <div class="spread"><div class="hero"><h1>${h(monthLabel)}</h1></div>
        <div class="row">
          <button class="btn sm quiet" data-action="cal-move" data-dir="-1" aria-label="Previous month">‹ Prev</button>
          <button class="btn sm quiet" data-action="cal-move" data-dir="0">Today</button>
          <button class="btn sm quiet" data-action="cal-move" data-dir="1" aria-label="Next month">Next ›</button>
        </div></div>
      <div class="cal-legend small muted row"><span><i class="dot"></i>Event</span>${S.session ? `<span><i class="dot mine"></i>You're signed up</span>` : ""}${isAdmin() ? `<span><i class="dot draft"></i>Draft (only admins see it)</span>` : ""}</div>
      <div class="cal" role="grid" aria-label="${h(monthLabel)}">
        ${dow.map((d) => `<div class="cal-dow">${h(d)}</div>`).join("")}
        ${cells}
      </div>
      <div class="cal-agenda stack">${agenda}</div>
      <div id="cal-detail">${sel ? eventCard(sel) : `<p class="muted small">Select an event to see its shifts and sign up.</p>`}</div>
    </div>`;
  }

  // ----- notices -----
  VIEWS.notices = async () => {
    const { data, error } = await sb.from("announcements").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    S.notices = data.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    const n = S.editingNotice;
    const composer = isAdmin() ? (n ? `<form data-form="notice" class="card stack">
        <h2>${n.id ? "Edit notice" : "New notice"}</h2>
        <label for="nt-title">Title<input id="nt-title" name="title" type="text" required maxlength="200" value="${h(n.title)}" placeholder="Pantry closed Thanksgiving Day"></label>
        <label for="nt-body">Message<textarea id="nt-body" name="body" rows="6" placeholder="Details volunteers need to know">${h(n.body)}</textarea></label>
        <div class="checks">
          <label class="check" for="nt-pinned"><input type="checkbox" id="nt-pinned" name="pinned" ${n.pinned ? "checked" : ""}><span><strong>Pin it</strong><br><span class="small muted">Shows at the top of the Opportunities page</span></span></label>
          <label class="check" for="nt-public"><input type="checkbox" id="nt-public" name="public" ${n.public ? "checked" : ""}><span><strong>Public</strong><br><span class="small muted">Visible to visitors who aren't signed in</span></span></label>
          ${n.id ? "" : `<label class="check" for="nt-email"><input type="checkbox" id="nt-email" name="email"><span><strong>Also email it</strong><br><span class="small muted">Sends to all volunteers who get announcements</span></span></label>`}
        </div>
        <div class="form-foot"><button type="button" class="btn quiet" data-action="notice-cancel">Cancel</button><button type="submit" class="btn">${n.id ? "Save notice" : "Post notice"}</button></div>
      </form>` : `<div><button class="btn" data-action="notice-new">+ New notice</button></div>`) : "";

    $app.innerHTML = `<div class="stack-lg" style="max-width:820px">
      <div class="hero"><h1>News for volunteers</h1>
        <p>Schedule changes, closures, needs and thank-yous from our coordinators.</p></div>
      ${composer}
      <div class="stack">${S.notices.length ? S.notices.map((x) => `<article class="card stack notice ${x.pinned ? "pinned" : ""}">
          <div class="spread"><span class="small muted">${h(fmtDate(x.created_at))}</span>
            <div class="row" style="gap:6px">${x.pinned ? `<span class="chip">Pinned</span>` : ""}${isAdmin() ? `${x.public ? `<span class="chip off">Public</span>` : `<span class="chip off">Volunteers only</span>`}${x.emailed_at ? `<span class="chip ok">Emailed ${h(fmtDate(x.emailed_at, { month: "short", day: "numeric" }))}</span>` : ""}` : ""}</div></div>
          <h2>${h(x.title)}</h2>
          ${x.body ? `<p class="desc">${h(x.body)}</p>` : ""}
          ${isAdmin() ? `<div class="row">
            <button class="btn sm quiet" data-action="notice-edit" data-id="${x.id}">Edit</button>
            <button class="btn sm quiet" data-action="notice-pin" data-id="${x.id}">${x.pinned ? "Unpin" : "Pin"}</button>
            ${x.emailed_at ? "" : `<button class="btn sm quiet" data-action="notice-email" data-id="${x.id}">Email to volunteers</button>`}
            <button class="btn sm danger" data-action="notice-delete" data-id="${x.id}">Delete</button></div>` : ""}
        </article>`).join("") : `<div class="empty"><p>No notices yet.</p>${S.session ? "" : `<p class="small" style="margin-top:8px">Volunteers see more notices after signing in.</p>`}</div>`}</div>
    </div>`;
  };

  async function saveNotice(form) {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const fd = new FormData(form);
    const row = { title: String(fd.get("title")).trim(), body: String(fd.get("body") || "").trim(), pinned: fd.get("pinned") === "on", public: fd.get("public") === "on" };
    const id = S.editingNotice?.id;
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true;
    const r = id ? await sb.from("announcements").update(row).eq("id", id).select("id").single()
                 : await sb.from("announcements").insert(row).select("id").single();
    if (r.error) { btn.disabled = false; return toast(errMsg(r.error), true); }
    S.editingNotice = null;
    if (fd.get("email") === "on") {
      try {
        const res = await callEmail({ type: "message", audience: { kind: "all" }, subject: row.title, body: row.body || row.title, announcement_id: r.data.id });
        toast(`Posted and emailed to ${res.sent} volunteer${res.sent === 1 ? "" : "s"}${res.failed ? ` (${res.failed} failed)` : ""}`, !!res.failed);
      } catch (e) { toast("Notice posted, but the email wasn't sent: " + errMsg(e), true); }
    } else toast(id ? "Notice saved" : "Notice posted");
    go("notices");
  }

  // ----- admin: email -----
  VIEWS["admin-email"] = async () => {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [evR, logR] = await Promise.all([
      sb.from("events").select("id, title, starts_at, shifts(id, role, starts_at)").gte("ends_at", since).order("starts_at"),
      sb.from("email_log").select("*").order("sent_at", { ascending: false }).limit(50),
    ]);
    if (evR.error) throw evR.error;
    S.emailEvents = evR.data;
    const preset = S.emailPreset || { kind: "all" };
    S.emailPreset = null;
    const log = logR.error ? null : logR.data; // table missing until part 2 SQL is run
    const kindLabel = { message: "Message", confirmation: "Sign-up confirmation", reminder: "Shift reminders" };

    $app.innerHTML = `<div class="stack-lg">
      <div class="hero"><h1>Email volunteers</h1>
        <p>Messages go out one by one, so volunteers never see each other's addresses. Replies come back to your organization's reply-to address.</p></div>
      <form data-form="email" class="card stack" style="max-width:820px" novalidate>
        <div class="grid-2">
          <label for="em-to">Send to
            <select id="em-to" name="to" data-change="email-audience">
              <option value="all">All volunteers (who get announcements)</option>
              ${S.emailEvents.length ? `<optgroup label="Everyone signed up for an event">${S.emailEvents.map((e) => `<option value="event:${e.id}" ${preset.kind === "event" && preset.event_id === e.id ? "selected" : ""}>${h(e.title)} · ${h(fmtDate(e.starts_at, { month: "short", day: "numeric" }))}</option>`).join("")}</optgroup>` : ""}
            </select></label>
          <label for="em-shift" id="em-shift-wrap" hidden>Which shift
            <select id="em-shift" name="shift" data-change="email-audience"></select></label>
        </div>
        <p id="em-count" class="small muted" aria-live="polite">&nbsp;</p>
        <label for="em-subject">Subject<input id="em-subject" name="subject" type="text" required maxlength="200" placeholder="Parking update for Saturday"></label>
        <label for="em-body">Message <span class="hint">Each person's email starts with "Hi" and their first name. Leave a blank line between paragraphs.</span>
          <textarea id="em-body" name="body" rows="9" required></textarea></label>
        <div class="form-foot"><span></span><button type="submit" class="btn">Send email</button></div>
      </form>
      <section class="stack"><h2>Sent emails</h2>
        ${log === null ? `<p class="muted small">Email history appears here once the part 2 database setup has been run (see the setup guide).</p>`
          : log.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Type</th><th>To</th><th>Subject</th><th>Sent</th></tr></thead><tbody>
            ${log.map((l) => `<tr><td class="num">${h(new Date(l.sent_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</td>
              <td>${h(kindLabel[l.kind] || l.kind)}</td><td>${h(l.audience)}</td><td>${h(l.subject)}</td>
              <td class="num">${l.recipients}${l.failed ? ` <span class="chip warn">${l.failed} failed</span>` : ""}</td></tr>`).join("")}
          </tbody></table></div>` : `<p class="muted small">Nothing sent yet.</p>`}
      </section></div>`;
    updateEmailAudience();
  };

  function currentAudience() {
    const to = document.getElementById("em-to").value;
    if (to === "all") return { kind: "all" };
    const shift = document.getElementById("em-shift").value;
    return shift ? { kind: "shift", shift_id: shift } : { kind: "event", event_id: to.slice(6) };
  }

  let countSeq = 0;
  async function updateEmailAudience(rebuildShifts = true) {
    const to = document.getElementById("em-to").value;
    const wrap = document.getElementById("em-shift-wrap");
    const shiftSel = document.getElementById("em-shift");
    if (rebuildShifts) {
      const ev = to.startsWith("event:") && S.emailEvents.find((e) => e.id === to.slice(6));
      wrap.hidden = !ev || ev.shifts.length < 2;
      shiftSel.innerHTML = ev ? `<option value="">All shifts</option>` + ev.shifts.slice().sort((a, b) => a.starts_at < b.starts_at ? -1 : 1)
        .map((s) => `<option value="${s.id}">${h(s.role)} · ${h(fmtTime(s.starts_at))}</option>`).join("") : "";
    }
    const out = document.getElementById("em-count");
    const seq = ++countSeq;
    out.textContent = "Counting recipients…";
    try {
      const r = await callEmail({ type: "count", audience: currentAudience() });
      if (seq !== countSeq) return;
      S.emailCount = r.count;
      out.textContent = r.count ? `This will go to ${r.count} ${r.count === 1 ? "person" : "people"}.` : "No one matches this yet.";
    } catch (e) {
      if (seq !== countSeq) return;
      S.emailCount = null;
      out.textContent = errMsg(e);
    }
  }

  async function sendEmail(form) {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const n = S.emailCount;
    if (!window.confirm(n ? `Send this email to ${n} ${n === 1 ? "person" : "people"}?` : "Send this email?")) return;
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = "Sending…";
    try {
      const r = await callEmail({ type: "message", audience: currentAudience(), subject: form.elements.subject.value.trim(), body: form.elements.body.value.trim() });
      toast(`Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}${r.failed ? `, ${r.failed} failed` : ""}`, !!r.failed);
      go("admin-email");
    } catch (e) {
      btn.disabled = false; btn.textContent = "Send email";
      toast(errMsg(e), true);
    }
  }


  // ---------- event delegation ----------
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    if (el.tagName === "A" && a === "go") ev.preventDefault();
    switch (a) {
      case "go": if (el.dataset.view === "profile" && !onboarded()) S.step = 0; return go(el.dataset.view);
      case "signout": await sb.auth.signOut(); return;
      case "signup": return signup(id);
      case "cancel-shift": return cancelSignup(id);
      case "step": { rememberDraft(); S.step = Number(el.dataset.step); return go("profile", { draft: true, keepScroll: true }); }
      case "next-step": {
        const form = $app.querySelector('form[data-form="profile"]');
        if (!validateStep(form, S.step)) return;
        rememberDraft(); S.step++; return go("profile", { draft: true });
      }
      case "new-event": S.editing = { is_published: true }; return go("admin-edit");
      case "edit-event": S.editing = S.adminEvents.find((e) => e.id === id) || S._roster?.ev || { id }; return go("admin-edit");
      case "dup-event": {
        const src = S.adminEvents.find((e) => e.id === id);
        const r = await sb.from("shifts").select("*").eq("event_id", id).order("starts_at");
        if (r.error) return toast(errMsg(r.error), true);
        const wk = 7 * 864e5, shift = (iso) => new Date(new Date(iso).getTime() + wk).toISOString();
        S.editing = { ...src, _dup: true, title: src.title, starts_at: shift(src.starts_at), ends_at: shift(src.ends_at),
          shifts: r.data.map((s) => ({ ...s, id: null, starts_at: shift(s.starts_at), ends_at: shift(s.ends_at) })) };
        toast("Copied with dates moved one week later. Adjust and save.");
        return go("admin-edit");
      }
      case "add-shift": return addShiftRow();
      case "remove-shift": return el.closest(".shift-edit").remove();
      case "delete-event": {
        if (!window.confirm("Delete this event, all its shifts and all sign-ups? This can't be undone.")) return;
        const { error } = await sb.from("events").delete().eq("id", id);
        if (error) return toast(errMsg(error), true);
        toast("Event deleted"); S.editing = null; return go("admin-events");
      }
      case "admin-past": S.adminShowPast = el.dataset.past === "1"; return go("admin-events");
      case "roster": S.rosterEvent = id; return go("admin-roster");
      case "remove-signup": {
        if (!window.confirm("Remove this volunteer from the shift?")) return;
        const { error } = await sb.from("signups").delete().eq("id", id);
        if (error) return toast(errMsg(error), true);
        toast("Removed from shift"); return go("admin-roster", { keepScroll: true });
      }
      case "copy-emails": return copyText(el.dataset.emails);
      case "signup-many": el.disabled = true; return signupMany(el.dataset.ids.split(","));
      case "print": return window.print();
      case "scroll": return document.getElementById(el.dataset.target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      case "signin-restart": return go("signin");
      case "email-event": S.emailPreset = { kind: "event", event_id: id }; return go("admin-email");
      case "cal-move": {
        const d = new Date(S.calYear, S.calMonth + Number(el.dataset.dir), 1);
        if (el.dataset.dir === "0") { const t = new Date(); d.setFullYear(t.getFullYear(), t.getMonth(), 1); }
        S.calYear = d.getFullYear(); S.calMonth = d.getMonth(); S.calSelected = null;
        return go("calendar", { keepScroll: true });
      }
      case "cal-pick": {
        S.calSelected = id; renderCalendar();
        document.getElementById("cal-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      case "notice-edit": S.editingNotice = S.notices.find((n) => n.id === id) || null; return go("notices");
      case "notice-new": S.editingNotice = {}; return go("notices");
      case "notice-cancel": S.editingNotice = null; return go("notices", { keepScroll: true });
      case "notice-pin": {
        const n = S.notices.find((x) => x.id === id);
        const { error } = await sb.from("announcements").update({ pinned: !n.pinned }).eq("id", id);
        if (error) return toast(errMsg(error), true);
        toast(n.pinned ? "Unpinned" : "Pinned to the Opportunities page"); return go("notices", { keepScroll: true });
      }
      case "notice-delete": {
        if (!window.confirm("Delete this notice?")) return;
        const { error } = await sb.from("announcements").delete().eq("id", id);
        if (error) return toast(errMsg(error), true);
        toast("Notice deleted"); return go("notices", { keepScroll: true });
      }
      case "notice-email": {
        const n = S.notices.find((x) => x.id === id);
        if (!window.confirm(`Email "${n.title}" to all volunteers who get announcements?`)) return;
        el.disabled = true;
        try {
          const r = await callEmail({ type: "message", audience: { kind: "all" }, subject: n.title, body: n.body || n.title, announcement_id: n.id });
          toast(`Emailed to ${r.sent} volunteer${r.sent === 1 ? "" : "s"}${r.failed ? ` (${r.failed} failed)` : ""}`, !!r.failed);
        } catch (e) { toast(errMsg(e), true); }
        return go("notices", { keepScroll: true });
      }
      case "roster-csv": {
        const { ev: e, everyone } = S._roster;
        return downloadCsv(`roster-${e.title.replace(/\W+/g, "-").toLowerCase()}.csv`, [
          ["Shift", "Shift start", "Name", "Email", "Phone", "Emergency contact", "Emergency phone", "Checked in"],
          ...everyone.map((g) => [g.shift.role, new Date(g.shift.starts_at).toLocaleString(), g.volunteer?.full_name || g.guest_name, g.volunteer?.email || g.guest_email, g.volunteer?.phone || g.guest_phone, g.volunteer?.emergency_name, g.volunteer?.emergency_phone, g.checked_in ? "yes" : "no"]),
        ]);
      }
      case "vol-open": S.volOpen = S.volOpen === id ? null : id; return renderVolunteers();
      case "vol-csv": return downloadCsv("volunteers.csv", [
        ["Name", "Email", "Phone", "City", "Age", "Interests", "Availability", "Skills", "Languages", "Emergency contact", "Emergency phone", "Onboarded", "Waiver signed", ORIENT, BGCHECK, "Status", "Photo consent", "Shifts", "Hours", "Joined"],
        ...S.volunteers.map((p) => [p.full_name, p.email, p.phone, p.city, p.age_group, p.interests, p.availability, p.skills, p.languages, p.emergency_name, p.emergency_phone,
          p.onboarding_completed_at ? fmtDate(p.onboarding_completed_at) : "", p.waiver_signed_at ? fmtDate(p.waiver_signed_at) : "", p.orientation_completed ? "yes" : "no",
          p.background_check, p.status, p.photo_consent ? "yes" : "no", p._stats.shifts, Math.round(p._stats.hours * 10) / 10, fmtDate(p.created_at)]),
      ]);
      case "save-notes": {
        const val = $app.querySelector(`[data-notes="${id}"]`).value;
        const { error } = await sb.from("profiles").update({ admin_notes: val }).eq("id", id);
        if (error) return toast(errMsg(error), true);
        const p = S.volunteers.find((v) => v.id === id); if (p) p.admin_notes = val;
        return toast("Notes saved");
      }
    }
  });

  document.addEventListener("change", async (ev) => {
    const el = ev.target.closest("[data-change]");
    if (!el) return;
    const kind = el.dataset.change;
    if (kind === "category") { S.category = el.value; return go("events", { keepScroll: true }); }
    if (kind === "email-audience") return updateEmailAudience(el.id === "em-to");
    if (kind === "checkin") {
      const { error } = await sb.from("signups").update({ checked_in: el.checked }).eq("id", el.dataset.id);
      if (error) { el.checked = !el.checked; return toast(errMsg(error), true); }
      return toast(el.checked ? "Checked in" : "Check-in removed");
    }
    if (kind === "vol-field") {
      const field = el.dataset.field;
      const value = el.type === "checkbox" ? el.checked : el.value;
      const { error } = await sb.from("profiles").update({ [field]: value }).eq("id", el.dataset.id);
      if (error) { toast(errMsg(error), true); return renderVolunteers(); }
      const p = S.volunteers.find((v) => v.id === el.dataset.id); if (p) p[field] = value;
      toast("Saved");
      if (field === "is_admin") renderVolunteers();
    }
  });

  document.addEventListener("input", (ev) => {
    if (ev.target.dataset.input === "vol-search") {
      S.volSearch = ev.target.value;
      const pos = ev.target.selectionStart;
      renderVolunteers();
      const box = document.getElementById("vol-search");
      box.focus(); box.setSelectionRange(pos, pos);
    }
  });

  document.addEventListener("submit", async (ev) => {
    const form = ev.target.closest("form[data-form]");
    if (!form) return;
    ev.preventDefault();
    const kind = form.dataset.form;
    if (kind === "signin") {
      const email = form.email.value.trim();
      const btn = form.querySelector("button"); btn.disabled = true;
      try { localStorage.setItem("vh:pending", S.pendingShift || ""); } catch {}
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      btn.disabled = false;
      if (error) return toast(errMsg(error), true);
      S.signinEmail = email;
      form.hidden = true;
      document.getElementById("sent-to").textContent = email;
      document.getElementById("signin-sent").hidden = false;
      document.getElementById("signin-code").focus();
    }
    if (kind === "code") {
      const token = form.code.value.replace(/\s+/g, "");
      const btn = form.querySelector("button"); btn.disabled = true;
      const { error } = await sb.auth.verifyOtp({ email: S.signinEmail, token, type: "email" });
      btn.disabled = false;
      if (error) return toast(/expired|invalid/i.test(error.message || "") ? "That code didn't work. Use the code from the newest email, or start again for a new one." : errMsg(error), true);
      return;
    }
    if (kind === "guest") {
      const row = { shift_id: form.dataset.shift, volunteer_id: null, guest_name: form.name.value.trim(), guest_phone: form.phone.value.trim(), guest_email: form.email.value.trim() };
      if (!row.guest_name) return form.reportValidity();
      const { error } = await sb.from("signups").insert(row);
      if (error) return toast(errMsg(error), true);
      toast(`${row.guest_name} added to the shift`);
      return go("admin-roster", { keepScroll: true });
    }
    if (kind === "profile") return saveProfile(form, ev.submitter?.dataset.submit === "finish");
    if (kind === "event") return saveEvent(form);
    if (kind === "notice") return saveNotice(form);
    if (kind === "email") return sendEmail(form);
  });

  // ---------- boot ----------
  let booted = false;
  async function onSession(session) {
    S.session = session;
    try { await loadProfile(); } catch (e) { console.error(e); }
    if (!booted) {
      booted = true;
      let start = "home";
      try {
        start = sessionStorage.getItem("vh:view") || "home";
        const pending = localStorage.getItem("vh:pending");
        if (pending && session) { S.pendingShift = pending; localStorage.removeItem("vh:pending"); }
      } catch {}
      if (session && !onboarded()) start = "profile";
      if (start === "signin" && session) start = "home";
      if (location.hash.includes("access_token") || location.hash.includes("error")) history.replaceState(null, "", location.pathname);
      return go(start);
    }
    go(session ? (S.view === "signin" ? (S.pendingShift || !onboarded() ? (onboarded() ? "events" : "profile") : "home") : S.view) : "home");
  }

  sb.auth.getSession().then(({ data }) => onSession(data.session));
  sb.auth.onAuthStateChange((event, session) => {
    if (!booted) return;
    if (event === "SIGNED_IN" && S.session?.user?.id === session?.user?.id) { S.session = session; return; }
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") onSession(session);
    else if (session) S.session = session;
  });
})();
