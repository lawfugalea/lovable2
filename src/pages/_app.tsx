// src/pages/_app.tsx
import { SessionProvider, useSession } from "next-auth/react";
import type { AppProps } from "next/app";
import { useRouter } from "next/router";
import { useEffect } from "react";
import "../styles/globals.css";

function InviteBanner() {
  const { query, replace } = useRouter();
  const joined = query.joined === "1";
  const household =
    typeof query.household === "string" ? query.household : null;
  const inviteError =
    typeof query.invite_error === "string" ? query.invite_error : null;

  // import/use this so we can refresh the session after server-side change
  const { update } = useSession();

  // Single effect: activate -> refresh session -> strip query
  useEffect(() => {
    (async () => {
      if (joined && household) {
        try {
          await fetch("/api/household/activate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ householdId: household }),
          });
          // refresh the NextAuth session snapshot so other pages see the new activeHouseholdId
          await update();
        } catch {
          // ignore
        } finally {
          // remove query params so other logic doesn't misinterpret them
          replace("/", undefined, { shallow: true });
        }
      }
    })();
  }, [joined, household, replace, update]);

  if (!joined && !inviteError) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 pt-4">
      {joined && (
        <div className="mb-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-green-900 shadow-sm">
          <div className="font-semibold">You’ve joined the household ✅</div>
          {household && (
            <div className="mt-1 text-sm opacity-80">
              Household: <code>{household}</code>
            </div>
          )}
        </div>
      )}
      {inviteError && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800 shadow-sm">
          <div className="font-semibold">We couldn’t accept your invite</div>
          <div className="mt-1 text-sm opacity-80">
            {inviteError === "missing_token" && "The invite link is incomplete."}
            {inviteError === "not_found" && "This invite link is invalid or has been revoked."}
            {inviteError === "expired" && "This invite has expired. Ask the sender to resend it."}
            {inviteError === "email_mismatch" && "You’re signed in with a different email than the invite was sent to."}
            {inviteError === "no_user" && "We couldn't match your session to a user. Please sign out and sign in again."}
            {inviteError === "server_error" && "A server error occurred. Please try again."}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App({
  Component,
  pageProps: { session, ...pageProps },
}: AppProps) {
  return (
    <SessionProvider session={session}>
      <InviteBanner />
      <Component {...pageProps} />
    </SessionProvider>
  );
}
