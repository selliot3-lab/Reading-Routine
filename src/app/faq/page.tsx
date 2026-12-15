import type { Metadata } from "next";
import Link from "next/link";
import { FAQ } from "@/lib/faq";
import { STAGING } from "@/lib/siteMode";

// In the private preview, hide answers about billing, prices and data location until they are confirmed.
const UNCONFIRMED = /billing|subscription|\$|canad|trial|payment|stripe/i;
const SHOWN = STAGING ? FAQ.filter((i) => !UNCONFIRMED.test(`${i.question} ${i.answer.join(" ")}`)) : FAQ;

export const metadata: Metadata = {
  title: "Questions — The Reading Routine",
  description: "Answers about nightly emails, printing, starting, pausing, cancelling and your child's information.",
};

const page = { maxWidth: 720, margin: "0 auto", padding: "32px 16px 56px" } as const;

export default function Faq() {
  return (
    <div style={page}>
      <h1 className="script" style={{ fontSize: 44, lineHeight: 1.1, margin: "0 0 12px" }}>
        Questions
      </h1>
      <p style={{ fontSize: 17, lineHeight: 1.55, margin: "0 0 24px" }}>
        The Reading Routine is an independent home practice product. It is not made by or endorsed by any school or
        program. Select a question to open its answer.
      </p>
      <nav aria-label="Questions on this page" style={{ marginBottom: 20, fontSize: 16 }}>
        <ol style={{ paddingLeft: 22, margin: 0, lineHeight: 1.9 }}>
          {SHOWN.map((item) => (
            <li key={item.id}>
              <a href={`#${item.id}`}>{item.question}</a>
            </li>
          ))}
        </ol>
      </nav>
      <div>
        {SHOWN.map((item) => (
          <details id={item.id} key={item.id} style={{ borderTop: "1px solid #161616", padding: "2px 0" }}>
            <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 17, minHeight: 44, padding: "12px 28px 12px 0", listStylePosition: "outside" }}>
              {item.question}
              {item.status === "coming" && <span style={{ fontWeight: 400, fontSize: 14, marginLeft: 8 }}>(not available yet)</span>}
            </summary>
            <div style={{ fontSize: 16, lineHeight: 1.6, paddingBottom: 16 }}>
              {item.answer.map((para, i) => (
                <p key={i} style={{ margin: "0 0 10px" }}>
                  {STAGING ? para.replace("hello@thereadingroutine.ca", "[contact email to be confirmed]") : para}
                </p>
              ))}
            </div>
          </details>
        ))}
      </div>
      <p style={{ marginTop: 28, fontSize: 16 }}>
        Still stuck?{" "}
        {STAGING ? (
          "Contact details are to be confirmed for this preview."
        ) : (
          <>
            Email <a href="mailto:hello@thereadingroutine.ca">hello@thereadingroutine.ca</a>.
          </>
        )}{" "}
        See also{" "}
        <Link href="/cancellation">Cancellation and refunds</Link>, <Link href="/privacy">Privacy</Link> and{" "}
        <Link href="/terms">Terms</Link>.
      </p>
    </div>
  );
}
