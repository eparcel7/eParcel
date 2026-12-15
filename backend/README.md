# eParcel backend setup

The public website is hosted on GitHub Pages. The selected backend is **Firebase Spark (free)**.

## Firebase setup
Follow [FIREBASE_SETUP.md](./FIREBASE_SETUP.md). The repository now includes:
- `firestore.rules` — initial role and branch-isolation rules
- `firebase-config.example.js` — safe template for the Firebase web-app config

Do not run the old `schema.sql`; it is a legacy Supabase draft and is not used by Firebase.

## Current website status
- Public website, rate calculator UI, tracking entry point and WhatsApp booking enquiry
- Portal role preview for Super Admin, Franchise, Customer, Sales Executive and One-time Booking
- Secure authentication and private dashboards are **not connected yet**.

## Agreed roles and business rules
- Super Admin: full business control, rate master, franchises, customers, bookings, ledger and settings.
- Franchise: access limited to its own branch.
- Customer: access limited to their own profile, bookings and ledger.
- Sales Executive: separate role, own attributed bookings and per-KG commission.
- One-time Booking: enquiry without account; shipper form asks only name and mobile number (no address).
- Franchise and Sales Executive are separate roles and earnings are not combined by default.
- Admin controls franchise, regular customer and one-time booking rates/margins.
- Each confirmed booking must store a rate snapshot so later rate changes do not alter old booking charges.

## Safety
- Never allow public users to assign their own role or franchise.
- Never put service-account private keys or Admin SDK credentials in browser code.
- Do not expose private booking/customer data until rules have been tested.
- Public unauthenticated Firestore writes remain disabled. The existing WhatsApp enquiry remains available until a spam-protected endpoint is designed.
- Phone/SMS OTP, Cloud Functions and paid Google Cloud services are not part of the free first phase.

## Existing Google Sheets
The existing Google Sheets data is not being deleted or overwritten. Before migration, inspect exact headers in BOOKINGS, SHIPPER and CONSIGNEE, map fields, test-import a copy, and reconcile record counts.

## Android app
The Capacitor wrapper currently displays the website. It will need to be rebuilt after the Firebase client is connected and tested.
