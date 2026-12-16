# eParcel backend — Supabase

Production website: https://eparcel7.github.io/EParcel/  
Supabase project: `eparcel-production` · Mumbai (`ap-south-1`)  
Project URL: https://ckhygmowbapqgzypmlhv.supabase.co

The browser uses only the Supabase publishable key in `supabase-client.js`. Never put a service-role key or database password in website or Android code.

## Phone-first portal

- Login starts with a mobile number.
- Existing accounts continue with their 6-digit MPIN and open the role-specific dashboard.
- New customers enter their name and MPIN, confirm it, verify the mobile number with SMS OTP, and are signed in automatically.
- A new Auth profile stays inactive until OTP verification is complete; only then does the database assign Customer / Franchise / Super Admin. Admin-disabled accounts cannot reactivate themselves.
- Forgot MPIN: customer must contact the admin; no self-service reset is enabled.
- Owner / only Super Admin phone: **+91 8128558182**. The database trigger assigns Super Admin only to this verified phone and protects it from role changes.
- A phone matching an active franchise record receives the Franchise role when that phone is verified through OTP. Add the franchise record from the Super Admin portal first.
- Other verified new numbers become Customer accounts.
- Do not ask users to share their OTP or MPIN.

### Required Supabase Auth setup

1. Supabase Dashboard → Authentication → Sign In / Providers → enable **Phone**.
2. Configure an SMS provider (for example Twilio) with the provider credentials and sender settings required by Supabase.
3. Ensure phone OTP delivery is enabled and test delivery to the owner number before public launch.
4. Do not disable phone verification. The first signup requires OTP to prevent someone from claiming another person's mobile number.

Without an SMS provider, existing MPIN sign-in can work, but new-account creation and first-time owner activation cannot complete.

## Data and access model

- Tables: `profiles`, `franchises`, `customers`, `rate_master`, `bookings`, `addresses`, `support_tickets`, `riders`, `portal_settings`, `ledger_entries`, `tracking_events`, `public_enquiries`.
- RLS is enabled on all 12 public tables.
- Franchise role is linked to its active franchise record and is scoped to that branch.
- Customer role sees its own portal data.
- Free-text customer, address, booking, support and tracking fields are normalized to UPPERCASE in the browser and database. Phone, MPIN, and email authentication values are not uppercased.
- Public booking requests call `submit_public_enquiry`; public tracking calls `track_shipment`; public quote calculation calls `get_public_rates`.

## Operational setup still required before launch

- Activate phone OTP delivery and test owner/customer/franchise signup on real mobile numbers.
- Owner must complete first OTP + MPIN setup using +91 8128558182.
- Add real franchise records and real courier rates. No rates are fabricated.
- Carrier API integration is not configured; tracking updates are manual.
- Payment collection, automated invoices, email/SMS notifications beyond Auth OTP, and commission automation are not connected.
- Verify GitHub Pages is enabled and serving the latest `main` branch. Configure custom-domain DNS separately if using eparcels.in.
- Complete live booking, rate, tracking, role-isolation, and RLS tests before accepting payments or announcing launch.

## Firebase

The repository's Firebase client/config/functions have been removed. The Firebase cloud project itself is separate and has not been deleted. Keep it until Supabase production verification is complete.


### Customer signup without SMS OTP

New customer accounts use phone + MPIN signup without SMS verification. In Supabase Dashboard, enable Phone as an Auth provider and turn OFF **Confirm phone** so `signUp({ phone, password })` returns an active session without sending SMS. Unverified registrations are activated as Customer only; Super Admin and Franchise assignment still require a verified phone number. This lowers account-recovery assurance because phone ownership is not verified.
