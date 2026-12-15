import type { Metadata } from "next";
import { INTERESTS } from "@/lib/content";
import { TIMEZONES } from "@/lib/time";
import { Onboarding } from "./Onboarding";
import { PilotStart } from "./PilotStart";
import { STAGING } from "@/lib/siteMode";
import { env } from "@/lib/env";
import { StagingNotice } from "../StagingNotice";

export const metadata: Metadata = {
  title: "Start your free trial — The Reading Routine",
  ...(env.PILOT_MODE ? { robots: { index: false, follow: false } } : {}),
};

export default function StartPage() {
  if (STAGING) {
    return <StagingNotice>Sign-ups are not open yet. This is a private preview: nothing is charged, and no account is created here.</StagingNotice>;
  }
  return (
    <div className="stripes" style={{ padding: "40px 0", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 720 }}>
        {/* Owner pilot: adult-only checkout. The child form and reading check live behind the confirmed account. */}
        {env.PILOT_MODE ? <PilotStart /> : <Onboarding interests={INTERESTS} timezones={TIMEZONES} />}
      </div>
    </div>
  );
}
