const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

if (getApps().length === 0) initializeApp();

const REGION = "asia-south1";
const PROJECT_ID = "eparcel7";
const ALLOWED_ORIGINS = new Set([
  "https://eparcel7.github.io",
  "http://localhost:5000",
  "http://127.0.0.1:5000"
]);

function setCors(req, res) {
  const origin = req.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return false;
  if (origin) res.set("Access-Control-Allow-Origin", origin);
  res.set("Vary", "Origin");
  res.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.set("Access-Control-Max-Age", "3600");
  return true;
}

function sendError(res, status, code, message) {
  return res.status(status).json({ ok: false, error: { code, message } });
}

async function requireUser(req) {
  const header = req.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    const error = new Error("Authentication required.");
    error.status = 401;
    error.code = "AUTH_REQUIRED";
    throw error;
  }
  try {
    return await getAuth().verifyIdToken(match[1], true);
  } catch {
    const error = new Error("Session is invalid or expired. Please sign in again.");
    error.status = 401;
    error.code = "INVALID_SESSION";
    throw error;
  }
}

exports.api = onRequest(
  { region: REGION, cors: false, maxInstances: 10, timeoutSeconds: 15 },
  async (req, res) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");

    if (!setCors(req, res)) {
      return sendError(res, 403, "ORIGIN_NOT_ALLOWED", "This website origin is not allowed.");
    }
    if (req.method === "OPTIONS") return res.status(204).send("");
    if (req.method !== "GET") {
      res.set("Allow", "GET, OPTIONS");
      return sendError(res, 405, "METHOD_NOT_ALLOWED", "Only GET requests are supported.");
    }

    const path = (req.path || "/").replace(/\/+$/, "") || "/";
    if (path === "/health") {
      return res.status(200).json({
        ok: true,
        service: "eparcel-firebase-api",
        projectId: PROJECT_ID,
        region: REGION
      });
    }

    if (path === "/v1/me") {
      try {
        const decoded = await requireUser(req);
        const snapshot = await getFirestore().collection("users").doc(decoded.uid).get();
        if (!snapshot.exists) {
          return sendError(res, 404, "PROFILE_NOT_FOUND", "No eParcel profile is linked to this account.");
        }

        const profile = snapshot.data() || {};
        if (profile.active === false) {
          return sendError(res, 403, "ACCOUNT_INACTIVE", "This eParcel account is inactive.");
        }

        // Return only the signed-in user's approved profile fields.
        return res.status(200).json({
          ok: true,
          user: {
            uid: decoded.uid,
            displayName: typeof profile.displayName === "string" ? profile.displayName : "",
            phone: typeof profile.phone === "string" ? profile.phone : "",
            role: typeof profile.role === "string" ? profile.role : "",
            franchiseId: typeof profile.franchiseId === "string" ? profile.franchiseId : null,
            active: profile.active !== false
          }
        });
      } catch (error) {
        return sendError(
          res,
          error.status || 500,
          error.code || "INTERNAL_ERROR",
          error.status ? error.message : "The request could not be completed."
        );
      }
    }

    return sendError(res, 404, "NOT_FOUND", "API route not found.");
  }
);
