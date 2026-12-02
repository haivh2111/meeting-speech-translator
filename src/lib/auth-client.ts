/**
 * Better Auth client configuration
 *
 * This creates the auth client instance that connects to the Better Auth backend.
 * The client handles all authentication operations including sign in, sign up, and session management.
 *
 * Cloud authentication is off unless `isCloudAuthEnabled()` (VITE_ENABLE_KIZUNA_AI and a configured
 * VITE_BACKEND_URL). Off, the client is built on a placeholder address that can never resolve (`.invalid`, RFC 2606)
 * and a fetch that answers every request locally without touching the network, so `useSession` settles signed out
 * at startup and no request ever leaves the device.
 */

import {createAuthClient} from "better-auth/react";
import {emailOTPClient, oneTimeTokenClient} from "better-auth/client/plugins";
import {getBackendUrl, isCloudAuthEnabled} from "../utils/environment";

const OFFLINE_BASE_URL = 'http://cloud-auth-disabled.invalid';

/** Answers every auth request locally: no session, nothing sent. */
const offlineFetch: typeof fetch = async () =>
  new Response(JSON.stringify(null), { status: 200, headers: { 'Content-Type': 'application/json' } });

const cloudAuth = isCloudAuthEnabled();

export const authClient = createAuthClient({
  baseURL: cloudAuth ? getBackendUrl() : OFFLINE_BASE_URL,
  ...(cloudAuth ? {} : { fetchOptions: { customFetchImpl: offlineFetch } }),
  plugins: [
    emailOTPClient(),
    oneTimeTokenClient(),
  ],
});

// Export hooks for convenience
export const {
  useSession,
  signIn,
  signUp,
  signOut,
} = authClient;
