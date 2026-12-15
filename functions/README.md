# eParcel Firebase API

This is a minimal server-side Firebase integration for the existing eParcel web app.

## What it exposes

- `GET /health`: non-sensitive deployment health check.
- `GET /v1/me`: verifies the Firebase Authentication ID token and returns only the signed-in user's allowlisted `users/{uid}` profile fields.

All Firestore access uses the Cloud Functions runtime service account through Firebase Admin SDK. No service-account JSON, private key, or Firebase Admin credential is stored in this repository.

## Deploy (project owner action required)

1. Open the eParcel Firebase project: https://console.firebase.google.com/project/eparcel7/overview
2. Confirm the project has the billing plan required for deploying Cloud Functions (Blaze may be required).
3. On a trusted computer, install Node.js 22 and Firebase CLI:
   ```sh
   npm install -g firebase-tools
   ```
4. Authenticate with the Google account that has permission to deploy to project `eparcel7`:
   ```sh
   firebase login
   firebase use eparcel7
   ```
5. From the repository root, install function dependencies and deploy only the function:
   ```sh
   cd functions
   npm install
   cd ..
   firebase deploy --only functions:api
   ```

Do not paste passwords, OTPs, access tokens, or service-account private keys into chat or commit them to GitHub.

## Verify

After deployment, Firebase CLI prints the HTTPS function URL. Open that URL with `/health` appended. The response should identify service `eparcel-firebase-api`, project `eparcel7`, and region `asia-south1`.

The authenticated `/v1/me` route expects:
`Authorization: Bearer <Firebase Authentication ID token>`

## Security notes

- CORS allows the deployed eParcel GitHub Pages origin and localhost development origins.
- The API is read-only; it has no public booking-write or admin-write endpoint.
- Firebase Admin SDK bypasses Firestore Security Rules. Keep this API limited and review every future endpoint before deployment.
- This backend does not itself give ChatGPT direct Firebase account access. It creates a secure server-side integration point for the eParcel app. A separate approved ChatGPT connector/integration would be needed for ChatGPT to call it directly.
