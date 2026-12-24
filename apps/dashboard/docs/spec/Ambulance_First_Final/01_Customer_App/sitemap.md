# Ambulance First — Customer App: Production Sitemap

Companions: `include screens.md` (screen inventory), `customer prd.md` (requirements). Detailed visual-system specifications and production platform/provider decisions are outside these files or remain open.
`S#` = production screen number in `include screens.md`. The fixed four-tab production structure and this 64-screen inventory are authoritative.

---

## 1. Structure at a glance

Three navigation layers:

1. **Pre-auth stack** (signed out): entry, sign-in, verification, recovery, urgent help.
2. **Signed-in shell** with exactly **four production tabs**: Home, Bookings, Services, Profile. Support is a Profile destination; there is no Support tab or alternate production tab set.
3. **Pushed flows** that hide the tab bar: request wizard, map picker, quote decision, payment hand-off, legal readers, deletion.

Always reachable: **Urgent help (S3)**, **Notifications (S43)** (bell on Home), **Legal readers (S53, S54)**.

```mermaid
flowchart TD
  L["S1 Launch / session restore / service status"]
  L -->|signed out| PRE["Pre-auth stack"]
  L -->|signed in| SHELL["Signed-in shell: 4 tabs"]
  L -->|maintenance / min version| BLOCK["Blocked state with retry and support"]

  PRE --> S2["S2 Region, language, area"]
  PRE --> S4["S4 Welcome"]
  PRE --> S3["S3 Urgent help (no account)"]
  S4 --> S5["S5 Create account"]
  S4 --> S8["S8 Sign in"]
  S4 --> S7["S7 Google / Apple return and linking"]
  S5 --> S6["S6 Verify email / mobile"]
  S8 --> S9["S9 Recover / reset"]
  S7 --> S10["S10 Complete profile"]
  S6 --> S10
  S10 --> SHELL

  SHELL --> H["Home tab"]
  SHELL --> B["Bookings tab"]
  SHELL --> SV["Services tab"]
  SHELL --> P["Profile tab"]
```

---

## 2. Full sitemap (tree)

```
Ambulance First (Customer)
│
├─ S1  Launch, session restore, service status                    /launch
│
├─ PRE-AUTH STACK
│   ├─ S2  Region, language, service area                         /setup/region
│   ├─ S3  Urgent help / emergency information   (also global)    /urgent-help
│   ├─ S4  Welcome and sign-in method                             /welcome
│   │    ├─ S5  Create account                                    /auth/create
│   │    │    └─ S6  Verify email / mobile                        /auth/verify
│   │    ├─ S8  Sign in                                           /auth/sign-in
│   │    │    └─ S9  Recover / reset credentials                  /auth/recover
│   │    └─ S7  Google / Apple return, account linking            /auth/provider-return
│   └─ S10 Complete or update profile (first run)                 /profile/complete
│         └─ S11 Location permission explainer (sheet, on demand)
│
├─ SIGNED-IN SHELL  [ Home | Bookings | Services | Profile ]
│   │
│   ├─ HOME TAB                                                   /home
│   │    ├─ S12 Home (request entries, activity, all service categories, urgent help row)
│   │    ├─ S43 Notifications inbox and detail (bell)             /notifications
│   │    └─ REQUEST WIZARD (tab bar hidden)
│   │         ├─ S15 Coverage result / availability exception
│   │         ├─ S16 Step 1  Service & timing                     /request/1
│   │         ├─ S17 Step 2  Patient details                      /request/2
│   │         ├─ S18 Step 3  Pickup & destination                 /request/3
│   │         │    └─ S19 Shared map picker (nested, not a step)  /request/map/:end
│   │         │         └─ S11 Location permission explainer (sheet)
│   │         ├─ S20 Step 4  Review request                       /request/4
│   │         └─ S21 Request submitted / status (acknowledgement) /request/submitted/:id
│   │
│   ├─ BOOKINGS TAB                                               /bookings
│   │    ├─ S22 Bookings list  [Upcoming/Active | Past]
│   │    ├─ S23 Booking detail and status timeline                /bookings/:id
│   │    │    ├─ S24 Cancel request (sheet)
│   │    │    ├─ S63 Provider data-sharing consent (only after Operations contact + verification)
│   │    │    ├─ S64 Provider visit status + customer-visible summary (clinical records remain with provider)
│   │    │    ├─ S25 Quotations list                              /quotes
│   │    │    │    └─ S26 Quote detail                            /quotes/:id
│   │    │    │         └─ S27 Accept / reject (sheet)
│   │    │    ├─ PAYMENT FLOW (tab bar hidden)
│   │    │    │    ├─ S28 Payment due / amount summary           /pay/:quoteId
│   │    │    │    ├─ S29 Payment method selection
│   │    │    │    ├─ S30 Secure provider checkout   [provider-owned]
│   │    │    │    ├─ S31 Bank / issuer authentication and return [provider-owned + return]
│   │    │    │    ├─ S32 Payment processing / pending
│   │    │    │    ├─ S33 Payment success / receipt
│   │    │    │    └─ S34 Payment failed / cancelled / uncertain
│   │    │    └─ TRIP
│   │    │         ├─ S39 Active trip tracker                    /trip/:id
│   │    │         ├─ S40 Trip contact and safety (sheet)
│   │    │         ├─ S41 Arrival, handoff, completion
│   │    │         └─ S42 Feedback / complaint / incident
│   │
│   ├─ SERVICES TAB                                               /services
│   │    ├─ S13 Services catalogue (transport, home services, rehabilitation)
│   │    ├─ S14 Service detail → transport wizard or provider directory
│   │    ├─ S59 Provider directory + filters (verified organizations/clinics/rehab centres and independent doctors/nurses/therapists)
│   │    │    └─ S60 Provider details → customer chooses provider
│   │    ├─ S61 Home-service request details (minimum coordination data)
│   │    └─ S62 Rehabilitation coordination request (no platform payment)
│   │
│   └─ PROFILE TAB                                                /profile
│        ├─ S46 Profile overview
│        ├─ S47 Edit profile and contact details
│        ├─ S48 Guardian / emergency contact management
│        ├─ S49 Saved patient profiles and addresses
│        ├─ S50 Preferences and accessibility
│        ├─ S51 Security and signed-in sessions
│        ├─ PAYMENTS
│        │    ├─ S35 Transaction detail and payment methods
│        │    ├─ S36 Refund status
│        │    ├─ S37 Invoice list
│        │    └─ S38 Invoice detail and document access
│        ├─ SUPPORT
│        │    ├─ S44 Help centre and support request
│        │    └─ S45 Support case detail
│        ├─ PRIVACY AND LEGAL
│        │    ├─ S52 Privacy centre and data requests
│        │    ├─ S53 Privacy Policy
│        │    └─ S54 Terms, transport conditions, cancellation/refund policy
│        ├─ ACCOUNT DELETION  (visible, not buried)
│        │    ├─ S55 Deletion explanation and impact
│        │    ├─ S56 Verify identity and confirm deletion
│        │    └─ S57 Deletion request received / completion status
│        └─ Sign out
│
└─ EXTERNAL
    └─ S58 Public account-deletion web page (HTTPS, no app required)
```

Why quotes, payments and invoices are **not** top-level tabs: they belong to a booking. They are reached from Booking detail, a notification, or Profile > Payments. Keeping four tabs preserves the confirmed rule that quotes, payments and invoices do not add top-level navigation tabs.

---

## 3. Tab bar and chrome rules

| Rule | Behavior |
|---|---|
| Tabs | Home (`house`), Bookings (`clipboard-list`), Services (`ambulance`), Profile (`user-round`) — identical on every tab root |
| Visible | On the four tab roots and their first-level lists |
| Hidden | In the transport request wizard, service request/consent, map picker, quote decision, payment flow, trip full screen, legal readers, deletion flow |
| Tab re-tap | Scrolls to top; second re-tap pops to the tab root |
| Tab state | Each tab keeps its own back stack and scroll position |
| Back | System back and swipe-back work everywhere; wizard back preserves the draft |
| Header | Back arrow, title, optional trailing action; transport wizard adds "Step n of 4" and a progress bar |
| Urgent help | Welcome (pill), Home (row), Profile > Help; never more than one tap from any tab root |

---

## 4. Key flows

### 4.1 Account access

```mermaid
flowchart LR
  W["S4 Welcome"] --> E["Email + password"]
  W --> M["Mobile + OTP"]
  W --> G["Google"]
  W --> A["Apple (iOS)"]
  E --> C["S5 Create account"] --> V["S6 Verify"] --> P["S10 Complete profile"] --> H["S12 Home"]
  M --> V
  G --> R["S7 Provider return"]
  A --> R
  R -->|new identity| P
  R -->|matches existing account| LNK["Link: sign in to link"] --> H
  R -->|cancelled / error| W
  W --> SI["S8 Sign in"] --> H
  SI --> RC["S9 Recover"] --> SI
  W --> UH["S3 Urgent help"]
```

### 4.2 Request wizard (four steps, price-free)

```mermaid
flowchart LR
  ST["Entry: Home, Services, Service detail"] --> CV["S15 Coverage check"]
  CV -->|available / review required| S1["S16 Step 1 Service & timing"]
  CV -->|not available| ALT["Alternatives / contact support (draft kept)"]
  S1 --> S2["S17 Step 2 Patient details"]
  S2 --> S3["S18 Step 3 Pickup & destination"]
  S3 <--> MP["S19 Map picker (nested)"]
  MP -.-> PERM["S11 Location explainer sheet"]
  S3 --> S4["S20 Step 4 Review"]
  S4 -->|Submit request| ACK["S21 Request submitted"]
  S4 -->|Edit link| S1
  S4 -->|Edit link| S2
  S4 -->|Edit link| S3
  ACK --> BK["S23 Booking detail"]
  ACK --> SUP["Support"]
```

### 4.3 Provider selection, Operations verification, and consent (home services / rehabilitation)

A customer can browse and select a verified organization/clinic/rehab centre or independent doctor, nurse or therapist, using filters made only from verified and approved directory attributes. Choosing a provider is the customer’s choice; it does not authorize Operations or the platform to disclose request data.

After submission, Operations contacts the customer and verifies the request. **The provider is not notified on submit.** Only after this Operations contact/verification does the app request explicit, recorded customer consent to share the stated minimum necessary request data with the chosen provider. No provider notification or data share occurs before a recorded grant; declining consent preserves the request and explains the coordination limitation.

Home-service quotes reuse S25–S27; customer payment, if enabled, reuses S28–S38. The 10% platform commission / 90% provider share is internal; customer sees the service total, never the split. Collection/payout timing and tax rules are **Open**. Rehabilitation is a connection/booking coordination service with no commission and no platform payment flow unless separately approved; each centre’s commercial/payment terms are **Open**. Platform records only the request, provider/visit status and customer-visible summary; clinical notes/records remain with providers.

### 4.4 Booking → quote → payment → trip

```mermaid
flowchart TD
  BK["S23 Booking detail + timeline"] -->|quote ready| QL["S25 Quotes list"]
  QL --> QD["S26 Quote detail"]
  QD --> DEC["S27 Accept / reject"]
  DEC -->|reject| BK
  DEC -->|accept, payment required| PD["S28 Payment due"]
  DEC -->|accept, pay later| BK
  PD --> PM["S29 Method selection"]
  PM --> CO["S30 Provider checkout"]
  CO --> AU["S31 Issuer authentication and return"]
  CO --> PR["S32 Processing / pending"]
  AU --> PR
  PR -->|server confirmed| OK["S33 Success / receipt"]
  PR -->|failed / cancelled| FL["S34 Failed / cancelled / uncertain"]
  FL -->|safe to retry| PM
  OK --> BK
  BK -->|assigned| TK["S39 Trip tracker"]
  TK --> CT["S40 Contact and safety"]
  TK --> AR["S41 Arrival and completion"]
  AR --> FB["S42 Feedback / incident"]
  BK --> CN["S24 Cancel request"]
  OK --> INV["S37 Invoices → S38 Invoice detail"]
  OK -.refund.-> RF["S36 Refund status"]
```

### 4.5 Account deletion (in-app and external)

```mermaid
flowchart LR
  PF["S46 Profile"] --> D1["S55 Impact and retention"]
  D1 --> D2["S56 Verify + final confirm"]
  D2 --> D3["S57 Request ID + status"]
  D2 -->|cancel| PF
  WEB["S58 Public web page"] --> VER["Verify identifier + code"] --> REF["Reference issued"] --> D3
```

### 4.6 Privacy and legal

```mermaid
flowchart LR
  W["S4 Welcome"] -.links.-> S53["S53 Privacy Policy"]
  W -.links.-> S54["S54 Terms"]
  C["S5 Create account"] -.links.-> S53
  C -.links.-> S54
  QD["S26 Quote / S28 Payment"] -.summary + link.-> S54
  PF["S46 Profile"] --> S52["S52 Privacy centre"]
  S52 --> S53
  PF --> S54
```

---

## 5. Entry points and deep links

Deep links carry **opaque IDs only**; never names, addresses, coordinates or phone numbers.

| Source | Opens | Notes |
|---|---|---|
| Push: request received / status changed | S23 `/bookings/:id` | Safe title only on lock screen |
| Push: quote ready | S26 `/quotes/:id` | Operations-issued ambulance or home-service quote; rehab has no platform quote/payment flow unless separately approved |
| Push: payment confirmed / failed | S33 / S34 | Server status verified on open |
| Push: refund update | S36 | |
| Push: trip assigned / arrived | S39 / S41 | Ambulance only; shows stale state if no fresh location |
| Provider consent requested (in-app event/inbox) | S63 `/bookings/:id/provider-consent` | Only after Operations contact and verification; explicit consent recorded before provider notification/share |
| Provider/visit status update | S64 `/visits/:id` | Customer-visible status/summary only; clinical notes and records remain with provider |
| Push: support reply | S45 | |
| Payment provider return (URL scheme / app link) | S31 → S32 | Verifies server-side before showing success |
| Email verification link | S6 | Link verifies, then returns to S10 or Home |
| Password reset link | S9 | Expired link → request new |
| Legal links | S53 / S54 | Public HTTPS equivalents exist |
| Store listing "Delete account" link | S58 | External, no app needed |
| Universal/App Links for the above | App if installed, web fallback otherwise | |

**Signed-out deep link behavior:** open sign-in, then resume the original target. If the target belongs to another account, show not-found rather than leaking existence.

---

## 6. Role of each tab

| Tab | Purpose | Primary content |
|---|---|---|
| **Home** | Start something and see what's active | Planned/Urgent request entries, honest active summary, transport options, urgent-help row, bell |
| **Bookings** | Everything about requests already made | Upcoming/Active and Past lists; booking detail; ambulance/home-service quotes and supported payments; ambulance trip; provider visit status |
| **Services** | Learn what is offered, browse verified providers, and choose a provider | Transport/home-service/rehabilitation categories, provider filters and provider details, "Start request" |
| **Profile** | Account, money records, privacy | Details, contacts, saved items, preferences, security, payments/invoices, help, privacy/legal, deletion, sign-out |

---

## 7. Access rules by state

| State | Allowed | Blocked |
|---|---|---|
| Signed out | S1–S9, S3, S53, S54, S58 | Everything else |
| Signed in, profile incomplete | S10, S3, S52–S54, sign-out, deletion | Submitting requests until required fields present |
| Signed in, verified | Full shell | Payment/tracking only when the feature flag and backend state allow |
| Offline | Cached lists (read-only), S3 static content, legal text if cached | Submission, quote decisions, payment, deletion submit |
| Maintenance / minimum version | S1 blocked state, S3 | All booking actions |
| Active request exists | Cancel (if allowed), contact, track | Deletion proceeds with an impact warning, not an indefinite block |

---

## 8. Sitemap consistency checks

- [ ] Exactly four production tabs: Home, Bookings, Services, Profile; Support is under Profile; no fifth tab
- [ ] The map picker (S19) never appears as a wizard step or in the progress count; home-service and rehabilitation forms remain separate from the four-step transport flow
- [ ] Acknowledgement (S21) is outside the "Step n of 4" progress
- [ ] Quotes, payments and invoices have no top-level tab; home-service quotes/payments reuse existing flows; rehabilitation has no platform payment flow unless separately approved
- [ ] Urgent help (S3) is reachable from signed-out and signed-in states
- [ ] Delete account is visible on Profile overview, and S58 works without the app
- [ ] All 64 production screens in `include screens.md` appear in this tree and use the same numbering
- [ ] Every deep link in §5 resolves to an existing screen and degrades safely when signed out
