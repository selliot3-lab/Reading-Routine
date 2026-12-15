import Link from "next/link";
import type { Metadata } from "next";
import { env } from "@/lib/env";
import { currentParent } from "@/lib/auth";
import { entitledParentFor } from "@/lib/pilot/accountGate";

// No force-dynamic here: the production page stays static. The pilot branch reads the session
// cookie, which makes only that render dynamic.
export const metadata: Metadata = env.PILOT_MODE ? { robots: { index: false, follow: false } } : {};

export default async function Welcome() {
  if (env.PILOT_MODE) return <PilotWelcome />;
  return <ProductionWelcome />;
}

/**
 * Owner pilot: the return page after Checkout. It never grants access from the URL: the
 * session_id query is ignored. What is shown comes from the signed-in account, read on the server.
 */
async function PilotWelcome() {
  const parent = await currentParent();
  const entitled = parent ? await entitledParentFor(parent.id) : null;
  return (
    <div className="stripes" style={{ padding: "48px 0", minHeight: "60vh" }}>
      <div className="container" style={{ maxWidth: 600 }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div className="kicker">Owner pilot · test mode</div>
          <h1 className="script" style={{ fontSize: 48 }}>
            {entitled ? "Your trial is confirmed" : "Confirming your trial"}
          </h1>
          {entitled ? (
            <>
              <p>Next, create your child&apos;s profile. Then a short reading check decides where to start. Nothing is sent until that is done.</p>
              <Link className="btn" href="/pilot/profile">
                Create your child&apos;s profile
              </Link>
            </>
          ) : parent ? (
            <>
              <p>Your trial is still being confirmed. Refresh this page in a minute. Your child&apos;s profile opens only once it is confirmed.</p>
              <Link href="/account">Check status</Link>
            </>
          ) : (
            <>
              <p>Check your email for the sign-in link. It is single-use and expires after 30 minutes.</p>
              <p className="muted small">Nothing on this page unlocks your account. Only the sign-in link does.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductionWelcome() {
  return (
    <div className="stripes" style={{ padding: "48px 0", minHeight: "60vh" }}>
      <div className="container" style={{ maxWidth: 600 }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div className="kicker">15 mins / day</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/approved-logo.png" alt="" width={180} height={115} style={{ marginTop: 12 }} />
          <h1 className="script" style={{ fontSize: 48 }}>
            You&apos;re all set!
          </h1>
          <p>
            Your first reading routine arrives today at the time you chose. We&apos;ve also emailed you a link to your account, where
            you can change the time, update interests or pause anytime.
          </p>
          <p className="muted small">Tip: add hello@thereadingroutine.ca to your contacts so each day&apos;s routine never lands in spam.</p>
          <Link className="btn" href="/">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
