import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routineEmail } from "@/lib/emails";
import { STAGING } from "@/lib/siteMode";
import { DEMO_STORY, LOCKED_LEVEL, LOCKED_READER, PRETEND_CHILD, lockedCoaching } from "@/lib/testNight/fixture";
import { TestOneNight } from "./TestOneNight";

// Read the staging flag at request time, so a build cannot bake a preview page into a public one.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Test one night — private preview",
  robots: { index: false, follow: false, nocache: true },
};

/** Sample email from fixture data. Built only to display; nothing is sent. Links are placeholders. */
function sampleEmailText(): string {
  const parent = { id: "sample", email: "sample@example.invalid", timezone: "America/Toronto" };
  const child = { id: "sample-child", firstName: PRETEND_CHILD, level: LOCKED_LEVEL };
  const sparkWords = DEMO_STORY.vocab.map((v) => ({ word: v.word, definition: v.meaning, introTip: "", picture: null, isNew: true }));
  const routine = {
    forDate: "2026-12-16",
    mode: "standard",
    level: LOCKED_LEVEL,
    bookId: null,
    sparkWords,
    story: { storyId: "demo", title: DEMO_STORY.title, paragraphs: DEMO_STORY.paragraphs, talkQuestion: DEMO_STORY.talkQuestion, vocab: DEMO_STORY.vocab, personalised: false },
  };
  const base = "https://example.invalid/sample";
  const email = routineEmail({
    parent: parent as never,
    child: child as never,
    routine: routine as never,
    links: {
      pdf: `${base}/pdf`,
      screen: `${base}/screen`,
      book: `${base}/book`,
      phone: `${base}/phone`,
      account: `${base}/account`,
      feedback: (v) => `${base}/feedback?v=${v}`,
    },
    bookFormat: "Foldable mini-book, Letter landscape",
    bookPurpose: "Phonics",
    bookTitle: LOCKED_READER.title,
  });
  return email.text;
}

export default function TestOneNightPage() {
  // Outside staging this page does not exist.
  if (!STAGING) notFound();
  const coaching = lockedCoaching();
  return (
    <TestOneNight
      pretendChild={PRETEND_CHILD}
      level={LOCKED_LEVEL}
      reader={LOCKED_READER}
      story={DEMO_STORY}
      coaching={{ action: coaching.action, roles: coaching.roles }}
      emailText={sampleEmailText()}
    />
  );
}
