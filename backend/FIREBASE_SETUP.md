# eParcel Firebase backend — setup checklist

Selected platform: Firebase Spark (free) plan.

## Services
- Firebase Authentication: Email/password for staff and customers initially. Phone/SMS OTP is not enabled because SMS verification can incur charges.
- Cloud Firestore: users, franchises, customers, bookings, rateMaster, ledgerEntries and trackingEvents.
- GitHub Pages remains the website host for now.

## Create the Firebase project
1. Open https://console.firebase.google.com/ and select the existing project whose Project ID is `eparcel7`.
2. Keep the project on the Spark plan. Do not add a billing account.
3. The Web app named eParcel Website is registered. Its browser config is stored in the public repository file `firebase-config.js`; Firebase web config is not a password or service-account key.
4. The website now loads the Firebase Web SDK and initializes Authentication and Firestore clients. No sign-in or database read/write flow is enabled yet.
5. Enable Authentication > Sign-in method > Email/Password.
6. Create Cloud Firestore in production mode. Review and test `firestore.rules` in Rules Playground / Emulator before publishing; do not use untested rules for production data.
7. Register the authorized website domain `eparcel7.github.io` in Authentication > Settings > Authorized domains.

## Initial Firestore data model
- `users/{uid}`: displayName, email, role, franchiseId (nullable), customerId (nullable), active, createdAt.
- `franchises/{franchiseId}`: name, code, contactName, phone, active.
- `customers/{customerId}`: name, phone, email, authUid (nullable), franchiseId (nullable), createdAt.
- `rateMaster/{rateId}`: destinationCountry, carrier, service, minWeightKg, maxWeightKg, baseRate, franchiseMargin, customerMargin, oneTimeRate, gstPercent, active, effectiveFrom, updatedAt.
- `bookings/{bookingId}`: bookingNo, shipperName, shipperPhone, destinationCountry, weightKg, parcelDescription, customerUid, franchiseId, salesUid, carrier, service, rateId, rateSnapshot, amount, paymentStatus, shipmentStatus, createdAt, updatedAt.
- `ledgerEntries/{entryId}`: accountType, accountId, customerUid, franchiseId, bookingId, entryType (debit/credit), amount, note, createdAt.
- `trackingEvents/{eventId}`: bookingId, trackingNo, status, description, customerUid, franchiseId, salesUid, createdAt.

## Security rules and role provisioning
- Deploy `firestore.rules` before adding real records.
- Create the first owner account through Firebase Authentication.
- Create its `users/{uid}` profile manually in Firestore Console with role `super_admin`. Never let public registration choose a role.
- Create staff/customer auth accounts and assign their role and franchiseId from the trusted admin workflow only.
- Never put a service-account private key or Admin SDK credential in browser code.
- Rules are a starting policy and must be tested in Firebase Emulator / Rules Playground before production use.

## Free-plan guardrails
Firestore Spark quota currently includes 1 GiB stored data, 50,000 reads/day, 20,000 writes/day and 20,000 deletes/day. If a Spark quota is exceeded, the affected service can stop for the rest of the month. Check current limits before launch.
Phone authentication SMS, Cloud Functions and several server-side services are not suitable for this no-billing first phase. Do not enable billing unless the owner explicitly approves it.

## Existing Google Sheets
Do not delete or overwrite the existing Sheets data. First export/inspect the exact headers in BOOKINGS, SHIPPER and CONSIGNEE, map the fields, then perform a test import and reconciliation. Booking form keeps shipper name and mobile number only (no address).
