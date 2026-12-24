# AI Studio prompt: turn "Care Coordination" into a clean, view-only "Home Care & Rehab" section (paste everything below the line)

---

Modify ONLY the "Care Coordination" area of the existing app (sidebar section, its pages, routes, and the care parts of Booking details and Dashboard). Do not touch ambulance, quotation, verification, live chat, profile or any other section.

## Why
I am a Customer Care agent. I do NOT select, assign or notify providers, manage offers, handle provider exceptions or see settlements. Operations does that. I only need to VIEW all details and the progress of Home Care and Rehabilitation bookings so I can answer customers. So this section must become a simple, read-only, clean view.

## 1. Sidebar
Replace the "Care Coordination" section (Care Requests, Provider Offers, Scheduled Visits, Provider Exceptions, 10/90 Settlements) with a section titled **"Home Care & Rehab"** containing only 2 items:
1. **Care Bookings** (icon: heart-handshake) with a count badge of OPEN care bookings (not completed or cancelled), route `/ops/care/bookings`.
2. **Scheduled Visits** (icon: calendar-check), route `/ops/care/scheduled`.
Use the same teal active style as the other items. Remove the red/rose badge colors.

## 2. Remove (delete the files, routes and every link to them)
`ProviderOffersPage`, `ProviderExceptionsPage`, `ProviderSettlementPage`, `ProviderSelectionPage`, `HomeServiceFeePage`. Remove their routes (`care/offers`, `care/exceptions`, `care/settlements`, `bookings/:bookingId/care/provider`, `bookings/:bookingId/care/fee`). Redirect these old URLs, plus `care`, `care/requests` and `care/intake-routing`, to `/ops/care/bookings` so no link is ever broken. Nothing in the UI may call `recordProviderOfferResponse`, `updateCareConsent` or any provider dispatch/offer function (you may leave those repository methods in place, with a comment `// Operations only – not used by Customer Care UI`).
Hide from this agent everywhere: provider payout, platform share, 10%/90% split, settlement status, "Select Provider & Dispatch Offer", "Provider Directory", "Offers Outbox", screen-ID tags like "OPS-S31", and the two big compliance/economics banners.

## 3. Care Bookings page (`/ops/care/bookings`) – rebuild `CareRequestsPage`
Clean, calm layout using the app's existing design tokens: white cards on the light gray background, ONE teal brand color, 12px radius, thin borders, almost no shadow, generous spacing. No indigo, purple, rose or blue chips: use the same teal / amber / green / red status dots as the rest of the app.
- Header: title "Home Care & Rehab Bookings"; subtitle "View only. Providers are assigned by the Operations team." A small "Refresh" text button with "Updated 2 min ago".
- Tabs with counts: **All · Home Care · Rehab**. Next to the search box, ONE "Filters" dropdown for status (and a "Reset" link). Search by reference, patient, requester, phone, or service.
- One row per booking, 64–72px high. Columns: **Patient** (name, age · gender) · **Service** (small text "Home Care" or "Rehab" + the specialty, e.g. "Physiotherapy at home") · **Place** (area, city) · **Date & time** (visit slot, or "Not scheduled yet") · **Provider** (name, or "Not assigned yet") · **Status** (dot + short text) · one button **"View details"**. On small screens rows become cards.
- Status labels (plain language, mapped from `careRequest.status`): PENDING_VERIFICATION → "Being verified"; READY_FOR_OFFER → "Waiting for Operations"; OFFERED → "Waiting for provider reply"; SCHEDULED → "Visit scheduled"; COMPLETED → "Completed"; EXCEPTION → "Needs attention" (red dot). Unknown status → "Status under review", with no actions.
- Show at most 2 small badges per row. The consent badge shows only when consent is MISSING ("Consent pending", amber).
- Sort: "Needs attention" first, then newest. Pagination of 10 per page. Loading skeleton, friendly empty state ("No care bookings yet"), "No results – Clear filters", and an error state with Retry.

## 4. Care Booking details page (new, read-only) `/ops/care/bookings/:bookingId`
Used by "View details" (also reachable from Booking details). Layout:
- Top: "← Care Bookings", patient name, reference, service tag (Home Care / Rehab), status dot.
- A **read-only 6-step progress tracker**: Request received → Verified → Customer consent → Provider matched → Visit scheduled → Completed. Done steps in green with a check, the current step in teal, future steps gray. Derive it from real booking data, never from hard-coded values.
- Two-column cards (stack on tablet):
  1. **Customer & patient**: patient name, age, gender; requester name and relationship; phone with a small "Call" button (a plain `tel:` link, the only action allowed); address and city.
  2. **Service requested**: category, specialty/service, preferred date and time, and the **customer-visible summary** only. Do NOT show or store clinical notes, diagnosis or treatment details.
  3. **Customer consent** (read-only): "Consent recorded on <date>" with the scope, or "Consent not recorded yet". Never show "Recorded & Verified" unless `careRequest.consent.hasExplicitConsent` is true (the current Booking details section 4 hard-codes this; fix it).
  4. **Provider & visit** (read-only): provider name and type, offer status in plain words ("Waiting for provider reply", "Provider accepted"), visit date, time slot, address. If none: "No provider assigned yet. Operations will assign one." Never show payout or share figures.
  5. **Fee**: Home Care: "Service fee ₹X" only if available, else "Fee to be confirmed". Rehab: "Fees are agreed directly between the customer and the centre." Do not show the 10/90 split, platform share or settlement.
  6. **Timeline**: the booking's lifecycle events, newest first, using the existing `getBookingHistory`.
- A slim info line at the bottom: "To change a provider, reschedule, or report a problem, ask the Operations team." with ONE secondary button **"Ask Operations"** that opens the existing `EscalationDialog` (uses `escalateBooking`). This is the only action that writes anything.
- Handle loading, "booking not found / not a care booking" (friendly page with a back link), and error with Retry.

## 5. Scheduled Visits page (`/ops/care/scheduled`) – make it view-only
Keep the page but simplify: remove "OPS-S36 / S37" tag, the "View 10/90 Settlements" button, and the fee/provider payout/platform share/settlement block. Show visits grouped under headings **Today · Upcoming · Completed**. Each row/card: date and time slot, provider name, service (Home Care / Rehab), patient name, address/area, status dot (Scheduled, In progress, Completed, Cancelled), and a "View details" button to the care booking details page. Add one filter (All · Home Care · Rehab), a refresh button, and loading/empty/error states.

## 6. Other places that mention care (small edits)
- **BookingDetailsPage.tsx, section "4. Care Coordination & Provider Engagement"** (only for HOME_SERVICE / REHABILITATION): rename to "Home Care & Rehab details (view only)". Remove the "Provider Directory" button and the "Economics Model" and "Privacy" cards. Show real consent status, provider name (or "Not assigned yet"), visit date and slot, and a "Open full care details" button to `/ops/care/bookings/:id`. Remove the "View Care Intake Form" and "View 10/90 Fee Breakdown" buttons.
- **DashboardPage.tsx tile 5** ("Care"): change the label to "Open care bookings" (count = open care bookings), linking to `/ops/care/bookings`. Keep the tile style consistent with the other tiles.
- **ExceptionsPage.tsx**: for items with category PROVIDER_EXCEPTION, show them read-only with the label "Handled by Operations" and NO resolve button and NO link to provider selection.
- **HelpPage / GuidedTour / HelpGuideModal**: remove mentions of provider offers, provider exceptions and 10/90 settlements. Add one short line: "Home Care and Rehab bookings are view-only for Customer Care; Operations assigns providers."

## 7. Data and rules
- Bump the localStorage storage keys one version so old saved data does not interfere.
- Make sure the mock data has at least 8 care bookings (a mix of Home Care and Rehab) covering every status: being verified (one with consent missing), waiting for Operations, waiting for provider reply, scheduled today, scheduled later, completed, and one "needs attention".
- Keep the privacy rules: minimum necessary info, no clinical notes, no payout/settlement data in this agent's UI. Do not invent provider availability, consent, payment or visit completion; show what the data says, and "unknown" when it is missing.
- Accessibility: keyboard-friendly tabs and table, visible focus rings, labelled inputs, status shown with dot AND text (never colour alone).
- Do not change the visual style of other sections. Make sure the app builds without TypeScript errors, and a search for "offers", "settlements", "10/90", "care/provider" and "care/fee" in `src` finds no leftover links or labels (except the redirects and the comments).

When finished, reply with a short list of files changed, files deleted, and the click path to test each page.
