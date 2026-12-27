/**
 * Structured guidance for Google-loopback providers (antigravity / agy) reached from a
 * non-true-localhost origin.
 *
 * Unlike the codex family, these providers have no fixed foreign port — the authorize
 * response supplies the callback URI. On a LAN origin that 127.0.0.1 is
 * the *browser's* machine, and Google's `firstparty/nativeapp` consent only releases the
 * authorization code once that loopback is reachable from the approving browser. When it
 * is not, the consent screen **never redirects at all** — it simply hangs.
 *
 * That is what made the previous copy actively misleading: it told the operator to wait
 * for the redirect and paste the callback URL, but no redirect arrives and there is
 * nothing to paste. Hence the two real remedies surfaced here:
 *
 * 1. the local login helper, which runs the OAuth on the operator's own machine (where
 *    127.0.0.1 works) and prints a credential blob the Step 2 field accepts;
 * 2. an SSH forward of the dashboard port, after which the callback reaches the server.
 *
 * See docs/guides/REMOTE-MODE.md → "Connecting Antigravity on a remote install".
 */

import { buildSshLocalForward, type LoopbackLocation } from "./loopbackTunnel";

/**
 * Providers the `omniroute login <provider>` helper can mint a blob for.
 *
 * `bin/cli/commands/login.mjs` pins `PROVIDER = "antigravity"`, and
 * `parsePastedCredentials()` refuses a blob whose embedded provider does not match the
 * route provider — so advertising the helper on the `agy` dialog would send the operator
 * to a blob that is guaranteed to be rejected. `agy` may still paste a blob, it just has
 * no CLI that produces one, so it gets the tunnel path only.
 */
const LOGIN_HELPER_PROVIDERS = new Set(["antigravity"]);

export type GoogleLoopbackHint = {
  provider: string;
  /** The loopback callback resolved by the authorize response. */
  redirectUri: string;
  /** The LAN host the operator typed — pre-filled into the tunnel command. */
  dashboardHost: string;
  /** Callback listener port, not the public dashboard's HTTPS port. */
  dashboardPort: string;
  /** Ready-to-copy SSH local-forward; only `<user>` is left for the operator. */
  tunnelCommand: string;
  /** Where to browse once the tunnel is up. */
  localDashboardUrl: string;
  /** Local login-helper command, or null when no CLI mints a blob for this provider. */
  helperCommand: string | null;
};

export function buildGoogleLoopbackHint(
  provider: string,
  location: LoopbackLocation,
  redirectUri: unknown
): GoogleLoopbackHint | null {
  // Public callbacks need no loopback forward. Without a valid resolved callback,
  // neither the browser's public port nor a guessed default identifies the listener.
  if (typeof redirectUri !== "string" || !redirectUri) return null;
  let callback: URL;
  try {
    callback = new URL(redirectUri);
  } catch {
    return null;
  }
  if (
    (callback.protocol !== "http:" && callback.protocol !== "https:") ||
    (callback.hostname !== "127.0.0.1" && callback.hostname !== "localhost") ||
    callback.username ||
    callback.password
  ) {
    return null;
  }
  const dashboardPort = callback.port || (callback.protocol === "https:" ? "443" : "80");

  return {
    provider,
    redirectUri,
    dashboardHost: location.hostname,
    dashboardPort,
    // Suggested setup only; the dashboard cannot establish or verify an SSH tunnel.
    tunnelCommand: buildSshLocalForward([dashboardPort], location.hostname),
    localDashboardUrl: callback.origin,
    helperCommand: LOGIN_HELPER_PROVIDERS.has(provider) ? `npx omniroute login ${provider}` : null,
  };
}
