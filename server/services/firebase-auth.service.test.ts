import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { verifyFirebaseIdToken } from "./firebase-auth.service";

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" }
});

const TEST_PROJECT_ID = "refirebase-3f357";
const TEST_KID = "test-kid-1";

function makeFirebaseToken(
  overrides: Record<string, unknown> = {},
  headerOverrides: Record<string, unknown> = {}
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    aud: TEST_PROJECT_ID,
    auth_time: now - 5,
    sub: "firebase-google-uid-123",
    iat: now - 5,
    exp: now + 3600,
    email: "Aravind.Dev@Gmail.com",
    email_verified: true,
    name: "Aravind Jinna",
    picture: "https://lh3.googleusercontent.com/a/avatar",
    firebase: {
      sign_in_provider: "google.com"
    },
    ...overrides
  };

  return jwt.sign(payload, privateKey, {
    algorithm: "RS256",
    keyid: TEST_KID,
    ...headerOverrides
  });
}

describe("verifyFirebaseIdToken", () => {
  const certLoader = async () => ({ [TEST_KID]: publicKey });

  it("verifies a valid Firebase Google ID token and normalizes profile fields", async () => {
    const token = makeFirebaseToken();
    const user = await verifyFirebaseIdToken(token, {
      projectId: TEST_PROJECT_ID,
      getCerts: certLoader
    });

    assert.equal(user.uid, "firebase-google-uid-123");
    assert.equal(user.email, "aravind.dev@gmail.com");
    assert.equal(user.emailVerified, true);
    assert.equal(user.fullName, "Aravind Jinna");
    assert.equal(user.avatarUrl, "https://lh3.googleusercontent.com/a/avatar");
  });

  it("refreshes certificates once when encountering a rotated kid", async () => {
    let calls = 0;
    const token = makeFirebaseToken({}, { keyid: "rotated-kid-2" });
    const user = await verifyFirebaseIdToken(token, {
      projectId: TEST_PROJECT_ID,
      getCerts: async (forceRefresh): Promise<Record<string, string>> => {
        calls += 1;
        return forceRefresh ? { "rotated-kid-2": publicKey } : { [TEST_KID]: publicKey };
      }
    });

    assert.equal(calls, 2);
    assert.equal(user.uid, "firebase-google-uid-123");
  });

  it("rejects tokens with mismatched audience (projectId)", async () => {
    const token = makeFirebaseToken({ aud: "other-project-999" });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(token, {
          projectId: TEST_PROJECT_ID,
          getCerts: certLoader
        }),
      /Invalid Google authentication token/
    );
  });

  it("rejects tokens with mismatched issuer", async () => {
    const token = makeFirebaseToken({ iss: "https://accounts.google.com" });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(token, {
          projectId: TEST_PROJECT_ID,
          getCerts: certLoader
        }),
      /Invalid Google authentication token/
    );
  });

  it("rejects expired tokens", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = makeFirebaseToken({ iat: now - 7200, exp: now - 3600 });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(token, {
          projectId: TEST_PROJECT_ID,
          nowSeconds: now,
          getCerts: certLoader
        }),
      /expired/
    );
  });

  it("rejects unverified Google email tokens", async () => {
    const token = makeFirebaseToken({ email_verified: false });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(token, {
          projectId: TEST_PROJECT_ID,
          getCerts: certLoader
        }),
      /verified before signing in/
    );
  });

  it("rejects non-Google Firebase sign-in providers", async () => {
    const token = makeFirebaseToken({
      firebase: { sign_in_provider: "password" }
    });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(token, {
          projectId: TEST_PROJECT_ID,
          getCerts: certLoader
        }),
      /Only Google Sign-In tokens/
    );
  });
});
