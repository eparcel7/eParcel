# eParcel backend setup

The public website is deployed on GitHub Pages. This repository now contains a Supabase PostgreSQL starter schema at `backend/schema.sql`.

## What is live in the current website
- Responsive eParcel homepage, services, contact and WhatsApp booking enquiry
- Rate calculator and tracking entry points with honest "not connected yet" messages
- PWA install metadata and offline shell
- Portal role overview for Super Admin, Franchise, Customer and Sales Executive

## What is not live yet
Secure OTP/MPIN login, customer accounts, admin CRUD, private franchise dashboards, live rates, payment ledger, carrier API tracking and a production APK are not activated by this static GitHub Pages deployment. Do not enter passwords, OTPs, MPINs or payment details into a demo page.

## Backend required to activate the system
1. Create a Supabase project owned by eParcel.
2. Review and run `backend/schema.sql` in the Supabase SQL editor.
3. Configure phone OTP authentication and SMS provider.
4. Promote the verified owner profile to `admin` using the SQL editor. Never let public users set their own role or franchise assignment.
5. Add server-side pricing/booking functions. The server must select the matching active rate rule and store a price snapshot.
6. Connect the website to Supabase using only the project URL and anon/publishable key. Never place the service-role key in browser code.
7. Configure and test RLS policies, franchise data isolation, audit logging, backups and payment reconciliation before real customer data is used.

## Agreed pricing rules
- Franchise: admin controls franchise rates/margins.
- Regular customer: admin controls customer rates/margins.
- One-time booking: admin controls one-time rates/margins.
- Sales Executive: separate role; commission is calculated per KG.
- Franchise and Sales Executive are separate roles and earnings are not combined by default.

## Android app
The Capacitor configuration currently wraps the GitHub Pages website. A successful GitHub Actions debug build is required to obtain an APK. This wrapper is not a native production app and cannot provide secure accounts until the backend is connected.


## Business contact
- Phone / WhatsApp: +91 81285 58182
- Email: parcelvala@gmail.com
