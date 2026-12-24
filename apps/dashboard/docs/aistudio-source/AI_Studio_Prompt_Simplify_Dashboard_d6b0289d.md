# Prompt: simplify the dashboard (paste into Google AI Studio chat for the existing app)

---

Redesign ONLY the look and layout of the existing app to be **simple, calm and very easy to use**. Keep all current features, data, routes and business rules. Do not remove functionality, but hide secondary details behind clicks. Goal: a brand-new customer care agent should know what to do within 5 seconds of opening the dashboard.

## Problems to fix
The current dashboard feels cluttered: a loud orange gradient banner, too many colors, six equal KPI cards, long text in the urgent list, a chart competing for attention, too many sidebar groups and too many badges per row.

## Design rules
1. **One calm look.** White cards on a very light gray background (`#F8FAFC`). One brand color (teal) for buttons and active items. Use red ONLY for urgent, amber ONLY for "waiting", green ONLY for "done". Remove gradients, orange banners, and decorative colors.
2. **Fewer things per screen.** At most 3 sections above the fold. Use generous white space (24px between sections, 20px card padding), larger text (16px body, 20px section titles, 28px page title), and a maximum content width of 1200px.
3. **Plain language.** No jargon or codes. Use short labels such as "Call now", "Verify", "Send to Team Lead". Truncate long medical text to one line and show the full text on the booking page.
4. **One main action per row and per screen,** as a big teal button. Secondary actions go inside a "⋯" menu.
5. **Status = small colored dot + text** (e.g. ● Waiting for call). No more than 2 badges per row. Show priority only if it is Urgent.
6. Round corners (12px), thin borders (`1px #E2E8F0`), almost no shadows. Icons are only for navigation and the main action, with no icon next to every label.

## Dashboard layout (top to bottom)
1. **Header:** "Good morning, Priya" with today's date. On the right, a small "Refresh" text button with "Updated 3 min ago". Remove the long subtitle.
2. **"Do this next" card:** a plain white card with a thin red left border (not a gradient). It shows: patient name and age, one-line reason, waiting time, and ONE big "Call now" button. Below it, a small link "See the next 5 cases".
3. **Four simple number tiles** (not six): *Waiting for call · Need verification · Ready for Team Lead · Live chats waiting*. Big number, short label, and the whole tile is clickable. Move "Handed over today" and "Active trips" into a small text line under the tiles ("Today: 4 handed over · 3 trips in progress").
4. **"Urgent cases" list:** max 3 rows, each row = ● Urgent · name, age · waiting time · "Open" button. If more exist, a "View all urgent (N)" link.
5. **Move "Requests by hour" chart** into a separate "Reports" page and remove it from the dashboard.
6. **Remove** "Recent activity" from the dashboard (keep it on the Notifications page).

## Sidebar
Reduce to **6 items** with no section headers: Dashboard · Live Chat (with count badge) · Requests (one page with tabs: *New · Waiting for call · Needs verification · Ready for Team Lead · Sent to Team Lead*) · Active Trips · Done (resolved/cancelled) · Notifications. Active item is a soft teal background. Keep the sidebar collapsible, and a compact icon-only version on tablet.

## Top bar
Keep only: search box, notifications bell, profile menu. Move "Demo data" into a small gray text tag in the footer of the sidebar, move "Help" and the dark-mode toggle into the profile menu, and move "Customer View" into a "Preview customer chat" link on the Live Chat page.

## Requests page (merge the 6 queue pages into one)
- Tabs on top, with a count on each tab. A single search box and ONE "Filters" button that opens a side panel (default filters hidden).
- Table columns only: **Patient** · **From → To** (short) · **Waiting** · **Status** · **Action button**. Rows are about 64px high with comfortable spacing. On mobile they become simple cards.
- Sort: Urgent first, then longest waiting.

## Booking details page
- Top: patient name, reference, status dot, and ONE primary button that depends on status (Call now / Continue verification / Send to Team Lead).
- Below, 4 collapsible sections: **Patient & need · Route & time · Call history · Timeline**. Only the first two are open by default.
- Keep the Confirmed / Unconfirmed / Unknown wording as small text next to a field, not as colored chips.

## Call & verify screen
- A 3-step progress bar at the top (1 Call → 2 Verify → 3 Review). Show one step at a time, with large tappable options, a single "Next" button and a "Back" link. Use a simple checklist with big toggles. Keep the red "Escalate" button visible but not dominant, at the top right.

## Live Chat page
- Two panes by default (conversation list + chat). Move the customer/booking details and AI Copilot into a right drawer that opens with an "Info" button. Use soft bubbles: customer in light gray, agent in teal, bot in white with a small "Bot" label.

## Keep unchanged
All business rules, mock data, safety messages (emergency banner, "not a clinical triage"), accessibility (focus rings, labels, keyboard use), and loading/empty/error states, restyled to match. Don't invent new features.

When done, give me a short list of what changed. Do this in this order: global styles and sidebar, dashboard, Requests page, booking details, call & verify, then Live Chat.
