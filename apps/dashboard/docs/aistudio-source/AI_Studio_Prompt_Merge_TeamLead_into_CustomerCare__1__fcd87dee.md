# Prompt: merge Team Lead into Customer Care (paste into the AI Studio chat of your EXISTING app)

---

**CHANGE OF REQUIREMENT.** The client no longer wants a separate Team Lead role or module. Merge all Team Lead functions into the existing Customer Care dashboard, so ONE Customer Care agent can handle a request from first call to the quote sent to the customer. Keep the current simple, clean look, plus every existing feature that isn't listed below (live chat, chatbot, profile page, call & verify flow, urgent handling, escalation, audit timeline, empty/error/loading states). Edit the existing app, don't rebuild it.

## 1. New end-to-end workflow (single owner: Customer Care agent)
`New request → Call customer → Verify details → Prepare quote → Send quote to customer → Customer decision (Accepted / Rejected / Asked a question / Expired) → Ready for dispatch`
(plus Cancelled at any stage).

- **Remove everywhere:** the "Send to Team Lead" / "Team Lead Handover" step, the Team Lead handover review page, handover dialogs and results, the "Ready for Team Lead" tile and tab, the Team Lead role/labels, and every "handed over" wording.
- **Replace with:** after verification succeeds, the booking becomes **"Ready for quote"** and the primary button becomes **"Prepare quote"**.
- Status labels (plain English): *New · Waiting for call · Needs verification · Ready for quote · Quote draft · Quote sent – waiting for customer · Accepted – ready for dispatch · Rejected · Expired · Cancelled*. Keep a safe fallback label for unknown statuses ("Status requires review") with read-only actions.
- Role is now just **Customer Care Agent**. Add an optional demo **Supervisor** role (switch in the profile menu) who only approves discounts above the agent limit.

## 2. Simplified navigation (still 6 items, no section headers)
Dashboard · Live Chat (count badge) · **Requests** · Active Trips · Done · Notifications.
- **Requests** page uses tabs with counts: **New · Call · Verify · Quote · Waiting for customer · Accepted**. Rows keep the same simple columns: Patient · From → To · Waiting / quote expiry · Status · one primary action button (Call now / Continue verification / Prepare quote / Send quote / Follow up / Open).
- **Done** = Rejected, Expired and Cancelled (plus completed trips).
- Add **"Price list"** inside the profile menu (visible to Supervisor, read-only for agents).

## 3. Dashboard (keep it calm, 4 sections)
1. Greeting + Refresh.
2. **"Do this next"** card (red left border, one big button). The next best action now covers the whole workflow: call an urgent patient, finish a verification, **send a ready quote**, or **follow up an expiring quote**.
3. Four big number tiles: **Waiting for call · Need verification · Quotes to prepare/send · Waiting for customer reply**. Under them, one small text line: "Today: 4 quotes sent · 2 accepted · 3 trips in progress". Live chats waiting stay as the Live Chat sidebar badge.
4. **Urgent cases** list (max 3 rows) with "View all". Add a second small list, **"Quotes expiring soon"** (max 3 rows, each with a "Follow up" button).

## 4. Booking page: simple progress tracker
Add a horizontal 5-step tracker at the top: **Call → Verify → Quote → Send → Customer reply**, with the current step highlighted. One primary button for the current step. Keep the collapsible sections (Patient & need · Route & time · Call history · **Quotes** · Timeline). The new **Quotes** section lists all quote versions with status, total, sent time and expiry.

## 5. Quote builder (new, `/bookings/:id/quote/new`) – keep it clean
Two columns. **Left = form, right = live preview of exactly what the customer will see.**
- **Booking summary strip** (patient, route, time, requirements) and a green check if verification is complete. If the booking is not verified, block the builder and show "Finish verification first" with a button back.
- **Line items** (each is editable and has a clear label): Base fare by ambulance type (Basic / ALS / ICU / Ventilator / Neonatal – pick one), Distance (km × rate; km pre-filled as "Estimated – confirm", editable), Equipment add-ons (oxygen, ventilator, monitor, doctor, paramedic), Waiting time, Night/holiday surcharge, Tax, Discount (optional).
- **Pricing comes from a mock "Price list" config** (rates per ambulance type, per-km rate, add-on prices, night surcharge %, tax %, quote validity hours, agent discount limit %). Label it clearly as **"Demo rates – replace with approved pricing"**. Put it behind a `calculateQuote()` function in the repository (TODO: replace with a server-side calculation). In the UI, show **"Estimate"** while editing and **"Official total"** only after Save/Issue returns from the (mock) server. Never invent prices outside this config.
- **Discount:** optional. A reason is mandatory. Up to the agent limit is allowed. Above the limit, show "Needs supervisor approval" (Supervisor role can approve in-app). Never expose internal margin or costs.
- **Validity & terms:** validity (default from config, e.g. 24 h) shows the expiry date/time, plus standard terms text (editable by Supervisor only) and a note that the quote is not a confirmed dispatch.
- **Actions:** *Save draft* (persisted in the mock API, and the UI says "Draft saved" only after success), *Preview*, **Send to customer**.
- **Send dialog:** choose channel (WhatsApp / SMS / Email / Chat link; mock send), show the recipient phone/email (masked, e.g. `+91 98•••• 99001`) and a message preview. Confirm button disabled while sending. Sending must be **idempotent**, with no duplicate quotes on double-click or retry. After the mock server confirms, re-fetch and show **"Quote sent"** with the time. Never show success before confirmation.
- **Quote versions:** once sent, a quote is read-only. "Revise quote" creates **v2**, marks v1 "Superseded", and keeps full history. Show a simple "what changed" summary between versions.
- Warn before leaving with unsaved changes ("Discard changes?").

## 6. Waiting for customer + decision
- **Quote detail page:** status, version, sent time, channel, expiry countdown computed from the server timestamp (not a local timer), line items, total, and the customer's decision.
- Actions: **Send reminder**, **Resend**, **Revise quote**, **Call customer** (opens the existing call logging flow), **Mark customer asked a question** (with a note).
- For the demo only, add a small, clearly labelled **"Demo: simulate customer reply"** control (Accept / Reject / Ask question) that updates status through the mock API. Don't present it as a real feature.
- Rules: **accepted ≠ paid ≠ dispatched.** On Accepted, the status becomes **"Accepted – ready for dispatch"** and the screen says "Payment and ambulance assignment are handled outside this dashboard." Never say a vehicle is assigned, dispatched or en route unless the Active Trips data says so. On Rejected / Expired, offer **Revise & resend** or **Close request** (with reason). Expired quotes are never shown as valid.
- Notifications: quote sent, customer replied, quote expiring in 2 h, quote expired.

## 7. Live chat and chatbot updates
- Agent can click **"Create quote from chat"** and **"Send quote link in chat"** from the right-hand info drawer.
- Chatbot: after booking intake, say "A care agent will call you to verify, and then send you a quotation." It must **never quote a price, ETA or availability** by itself, and a customer asking about price is handed to an agent. Replace any text mentioning "Team Lead".

## 8. Data and code changes
- Add to the typed domain model and mock API: `Quote` (id, bookingId, version, status, lineItems, subtotal, tax, discount + reason, total, currency INR, createdBy, sentAt, channel, expiresAt, decision, decisionAt), `PriceConfig`, `QuoteStatus` (draft, sent, accepted, rejected, expired, superseded, withdrawn). Add repository methods `getPriceConfig()`, `calculateQuote()`, `saveQuoteDraft()`, `sendQuote()` (idempotency key), `reviseQuote()`, `getQuotes(bookingId)`, `recordCustomerDecision()` (demo), `sendQuoteReminder()`. Add `// TODO: replace with Supabase RPC` comments, and keep components away from raw mock data.
- Remove dead Team Lead code, routes, mock data and types. Update the README and Help guide to the new 5-step flow (Call → Verify → Quote → Send → Follow up).
- Preserve audit timeline entries: quote created, sent (channel), revised, reminder sent, customer decision, discount approval. The history is read-only.
- Keep the "Demo data" label, accessibility (labels, focus, keyboard), responsive layout, and all loading, empty, error and stale states. Format money as ₹ with Indian digit grouping.
- Don't log phone numbers, emails or quote amounts to the console. Put no patient details in URLs.

## 9. Design rules (unchanged)
Calm white cards on light gray, one teal brand color, red only for urgent, amber only for waiting, green only for done. Plain English labels, one primary button per row and per screen, max 2 badges per row, generous spacing, no gradients.

## 10. Acceptance checklist (verify before finishing)
- No "Team Lead" text or route remains anywhere.
- Happy path works: new request → call → verify → Prepare quote → Send → (demo) customer accepts → "Accepted – ready for dispatch".
- Quote cannot be built for an unverified booking. A double-click on Send creates only one quote. Revising creates v2 and marks v1 superseded.
- Discount above the limit needs Supervisor approval. Expired quotes show as expired and offer Revise & resend.
- Rejected, expired, cancel, escalation, no-answer and bot-to-agent handoff paths still work.
- Keyboard-only use works for the full call → verify → quote → send flow.

Work in this order: (1) rename statuses and remove Team Lead pieces, (2) navigation + Requests tabs, (3) dashboard, (4) price config + quote builder, (5) send flow + quote detail + decision, (6) live chat and chatbot updates, (7) README/Help. At the end, give me a short list of what changed.
