import type { Metadata } from "next";
import { INTERESTS } from "@/lib/content";
import { TIMEZONES } from "@/lib/time";
import { Onboarding } from "./Onboarding";
import { STAGING } from "@/lib/siteMode";
import { StagingNotice } from "../StagingNotice";

export const metadata: Metadata = { title: "Start your free trial — The Reading Routine" };

export default function StartPage() {
  if (STAGING) {
    return <StagingNotice>Sign-ups are not open yet. This is a private preview: nothing is charged, and no account is created here.</StagingNotice>;
  }
  return (
    <div className="stripes" style={{ padding: "40px 0", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 720 }}>
        <Onboarding interests={INTERESTS} timezones={TIMEZONES} />
      </div>
    </div>
  );
}
