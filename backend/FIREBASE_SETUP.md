# eParcel Firebase backend — setup checklist

Selected platform: Firebase Spark (free) plan.

## Services
- Firebase Authentication: Email/Password provider is used internally as a no-SMS sign-in mechanism. The website asks the user only for an Indian mobile number and a 6-digit numeric PIN. It converts the mobile number to an internal login ID such as `919876543210@login.eparcel.invalid`; users do not enter or need a personal email address.
- Cloud Firestore: users, franchises, customers, bookings, rateMaster, ledgerEntries and trackingEvents.
- GitHub Pages remains the website host. Firebase Hosting is not required.

## Firebase Console setup
1. Open https://console.firebase.google.com/project/eparcel7.
2. Keep the project on the Spark plan. Do not add a billing account.
3. The Web app named eParcel Website is registered. Its browser config is stored in `firebase-config.js`; this config is intended to be public and is not a service-account key.
4. In Authentication > Sign-in method, enable **Email/Password**. Do not enable Phone/SMS provider for this PIN-based first phase.
5. Create Cloud Firestore in production mode. Review and test `firestore.rules` in Rules Playground / Emulator before using real customer data.
6. In Authentication > Settings > Authorized domains, ensure `eparcel7.github.io` is listed.

## How the mobile + PIN login works
- Login page accepts an Indian mobile number and exactly six numeric PIN digits.
- The browser normalizes the number to country code 91 and constructs the internal login ID `91XXXXXXXXXX@login.eparcel.invalid`.
- Firebase Authentication verifies that internal ID and PIN. The PIN is not stored in Firestore or browser code.
- After authentication, the website reads `users/{uid}`. Only a profile with an approved role can proceed.
- Supported roles: `super_admin`, `franchise`, `customer`, `sales_executive`.
- The UI does not offer public signup and does not let a user select their own role.
- This is a practical no-SMS workaround, not phone-number ownership verification. A person could register a number they do not own if an account is provisioned incorrectly. Verify each user's identity/number outside the app before issuing an account.
- A six-digit PIN has limited entropy. Use a unique random PIN, never reuse a bank/UPI PIN, do not share PINs in public chats, and limit failed attempts. Firebase Authentication applies abuse protections, but this is not equivalent to OTP verification.

## First admin and user provisioning (manual first phase)
1. In Firebase Console > Authentication > Users > Add user, create the first admin with email `91ADMINMOBILENUMBER@login.eparcel.invalid` (replace with the admin's 12 digits including 91) and a unique 6-digit temporary PIN as the password.
2. Copy the generated Firebase Auth UID.
3. In Firestore, create `users/{UID}` with fields:
   - `displayName` (string)
   - `phone` (string, e.g. `+919876543210`)
   - `role` (string: `super_admin`)
   - `active` (boolean: `true`)
   - `franchiseId` (string or null)
4. For each additional account, create an Auth user the same way using that user's mobile-derived internal ID and a unique temporary PIN. Then create the matching `users/{UID}` profile with the correct role and, for franchise users, the correct `franchiseId`.
5. Give each user their temporary PIN privately and ask them to change it through a future PIN-change feature. Do not ask users to send their chosen PIN to eParcel over WhatsApp.
6. If a PIN is forgotten in this first phase, an authorized admin must reset that Auth user's password in Firebase Console and communicate a new temporary PIN privately. A self-service PIN reset is not implemented yet.

**Important:** The website currently authenticates users and verifies their role profile, but role dashboards, account provisioning UI, PIN-change flow, and all business data operations are not implemented yet. Do not treat a successful login as proof that all portal features are ready.

## Initial Firestore data model
- `users/{uid}`: displayName, phone, role, franchiseId (nullable), customerId (nullable), active, createdAt.
- `franchises/{franchiseId}`: name, code, contactName, phone, active.
- `customers/{customerId}`: name, phone, email, authUid (nullable), franchiseId (nullable), createdAt.
- `rateMaster/{rateId}`: destinationCountry, carrier, service, minWeightKg, maxWeightKg, baseRate, franchiseMargin, customerMargin, oneTimeRate, gstPercent, active, effectiveFrom, updatedAt.
- `bookings/{bookingId}`: bookingNo, shipperName, shipperPhone, destinationCountry, weightKg, parcelDescription, customerUid, franchiseId, salesUid, carrier, service, rateId, rateSnapshot, amount, paymentStatus, shipmentStatus, createdAt, updatedAt.
- `ledgerEntries/{entryId}`: accountType, accountId, customerUid, franchiseId, bookingId, entryType (debit/credit), amount, note, createdAt.
- `trackingEvents/{eventId}`: bookingId, trackingNo, status, description, customerUid, franchiseId, salesUid, createdAt.

## Security rules and role provisioning
- Deploy `firestore.rules` only after testing it in Firebase Emulator / Rules Playground.
- Create the first owner account in Authentication, then manually create its `users/{uid}` profile in Firestore with role `super_admin`. Never let public users create or edit their own role profile.
- The current rules allow only an existing super_admin to create/update user profiles. The first admin profile must therefore be seeded manually in Firebase Console.
- The current login code checks for a profile and recognized role. The role dashboard and profile active-state enforcement still need a separate implementation/test before production.
- Never put a service-account private key or Admin SDK credential in browser code.

## Free-plan guardrails
- Firebase Spark avoids a billing account for the services used in this first phase, subject to current Firebase quotas and terms. Check current limits before launch.
- No SMS OTP is sent in this PIN phase. Phone/SMS verification, Cloud Functions and several server-side services are not part of this no-billing first phase.
- Do not enable billing unless the owner explicitly approves it.

## Existing Google Sheets
Do not delete or overwrite the existing Sheets data. First export/inspect the exact headers in BOOKINGS, SHIPPER and CONSIGNEE, map the fields, then perform a test import and reconciliation. Booking form keeps shipper name and mobile number only (no address).
