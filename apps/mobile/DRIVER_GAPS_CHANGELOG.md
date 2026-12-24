# Driver module gap changes (D1–D13)

Scope: `Ambulance/ambulance_first_driver_flutter_app` only. Customer, Operations, Admin and Provider source are not included in this project folder.

## Frontend changes made
- **D1:** Demo driver picker/login replaced by a blocked authentication gate. No fake driver session is granted.
- **D2:** Removed the `reassignAssignment` operation from the Driver assignment repository. Reassignment is an Operations action; Driver only observes revoked assignments.
- **D3:** Removed the clinical-notes field and clinical vitals/notes entry from handover. Legacy local trip payload is erased by the persistence adapter.
- **D4:** Local persistence now stores only a booking ID, trip stage and save timestamp. It deletes the old full trip payload. Patient, address, contact, crew and GPS details must be re-fetched from the authenticated backend.
- **D5:** GPS continues to use device fixes for local navigation, but the UI now states clearly that GPS is not sent to a dispatch server. Server GPS ingestion/batching/offline queue is still required.
- **D6:** Driver cannot mark handover/trip complete locally. Final completion is blocked until the server records and confirms it.
- **D7:** Readiness checklist remains a local preview and explicitly says no submission occurred; Operations must review a backend submission.
- **D8:** Drug catalogue is still a bundled preview list; replace it with the shared server catalogue before production.
- **D9:** Existing rehabilitation connection/centre/customer confirmation fields remain typed and the assignment acceptance guard requires the centre and customer confirmations.
- **D10:** Removed hard-coded ratings and licence claims from the profile presentation. Verified data must come from the authenticated driver record.
- **D11:** Assignment schedule/allocation fields now use optional UTC `DateTime` values instead of text such as “5 min ago”; the UI formats timestamps for display and shows “Not provided” when no timestamp exists. New milestone event timestamps are generated as UTC instants in the prototype; the server must remain authoritative in production.
- **D12:** Existing assignment-change listener clears an active trip when its assignment is cancelled/reassigned. A true server refresh on app resume remains pending because no server repository exists.
- **D13:** Maps API key is injected through build configuration / web bootstrap rather than a hard-coded source constant. Restrict the key to the required Maps APIs and application identifiers.

## Backend work still required
Real Supabase/Auth sign-in; driver-scoped RLS and assignment query; append-only allocation history and Operations-only reassignment; server trip-stage RPC; GPS upload endpoint/table with retention and offline retry; vehicle inspection submission and Operations approval; shared drug catalogue; rehab request linkage; verified driver credential/rating query; authoritative refresh on resume/reconnect; Android/iOS Maps key restrictions.

The app is intentionally gated until real driver authentication is connected. Do not treat local fixtures or device-only GPS as dispatch records.


### D1 follow-up — development-only demo login
- Sample-driver selection is on by default in `kDebugMode`, so local debug runs work without a database or extra command-line flags.
- Debug users can disable demo fixtures with `--dart-define=ENABLE_DRIVER_DEMO_LOGIN=false`; profile/release builds always keep demo login disabled.
- Demo identities and assignments are synthetic and unsuitable for production data.
- The demo screen clearly labels the identities and assignments as synthetic and unsuitable for production data.
