import type { Child, Parent, Routine } from "./db/schema";
import { env } from "./env";
import { formatLongDate } from "./time";
import { coachingFor, HELD_ROLE_ACTION, HELD_ROLE_ROLES, ROLE_HELD_BOOKS, type CoachingInput } from "./coaching";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function layout(body: string, preheader = "") {
  const logo = `${env.APP_URL.replace(/\/$/, "")}/brand/approved-logo.png`;
  return `<!doctype html><html><body style="margin:0;background:#F6F3EC;font-family:'DM Sans',Helvetica,Arial,sans-serif;color:#161616">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#F6F3EC"><tr><td align="center" style="padding:28px 16px">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;background:#F6F3EC;border:1.5px solid #161616">
<tr><td align="center" style="padding:24px 24px 4px">
<div style="font-size:11px;letter-spacing:4px;text-transform:lowercase">15 mins / day</div>
<img src="${logo}" width="180" alt="The Reading Routine" style="display:block;margin:12px auto 4px">
</td></tr>
<tr><td style="padding:12px 28px 28px;font-size:15px;line-height:1.55">${body}</td></tr>
</table>
<p style="font-size:11px;color:#5b5b5b;max-width:520px">You're receiving this because you signed up for The Reading Routine. <a href="${env.APP_URL}/account" style="color:#5b5b5b">Change delivery time, pause or cancel</a>.</p>
</td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#161616;color:#F6F3EC;text-decoration:none;padding:12px 20px;font-weight:700">${esc(label)}</a>`;
const smallButton = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;border:1.5px solid #161616;color:#161616;text-decoration:none;padding:8px 12px;margin:3px;font-size:13px">${esc(label)}</a>`;

export function routineEmail(opts: {
  parent: Parent;
  child: Child;
  routine: Routine;
  /** `book` is set when tonight's printed book is delivered by download link instead of attached. */
  links: { pdf: string; screen: string; book?: string; phone?: string; account?: string; feedback: (v: "too_hard" | "just_right" | "too_easy") => string };
  /** The printed book's format from the send order, e.g. "Foldable mini-book, Letter landscape". */
  bookFormat?: string;
  /** The printed book's purpose from the send order, e.g. "Phonics", "Assisted story". */
  bookPurpose?: string;
  /** Set when book delivery is on but tonight has no printable book: the reason, e.g. "not-placed". */
  bookHold?: string;
  /** The book's title from the send order, used as the coaching example. */
  bookTitle?: string;
}) {
  const { child, routine, links, bookFormat, bookPurpose, bookHold, bookTitle } = opts;
  const heldRole = Boolean(routine.bookId && ROLE_HELD_BOOKS.has(routine.bookId));
  const chapter = routine.mode === "chapter";
  const hasBook = Boolean(links.book);
  const waiting = bookHold !== undefined;
  const foldable = !hasBook || (bookFormat ?? "").startsWith("Foldable");
  const linkDays = env.BOOK_LINK_DAYS;
  const name = esc(child.firstName);
  const words = routine.sparkWords.map((w) => w.word);
  // The grown-up read-aloud carries its own two words; show that one list, not a second one.
  const sharedVocab = !chapter && (routine.story?.vocab?.length ?? 0) > 0;
  const subject = chapter
    ? `${child.firstName}'s chapter for tonight: ${routine.story?.title ?? ""}`
    : `Tonight's Reading Routine for ${child.firstName}`;
  const intro = hasBook
    ? `Tonight's routine for ${name} is ready (${esc(formatLongDate(routine.forDate))}). Tap the button to download tonight's book as a PDF to print. The link works for ${linkDays} days.`
    : waiting
      ? `Tonight's routine for ${name} is ready (${esc(formatLongDate(routine.forDate))}). There is no printable book tonight, but the grown-up read-aloud below is ready.`
      : `Tonight's routine for ${name} is ready (${esc(formatLongDate(routine.forDate))}). It's attached as a PDF you can print or flip through on your phone or tablet.`;
  const button_ = hasBook
    ? `<p style="text-align:center;margin:22px 0 8px">${button(links.book!, "Download tonight's book")}</p>`
    : waiting
      ? ""
      : `<p style="text-align:center;margin:22px 0 8px">${button(links.pdf, "Print tonight's routine")}</p>`;
  const body = chapter
    ? `<p style="${"text-align:center;margin:0 0 22px;font-size:14px"}"><a href="${links.screen}">Reading from a phone or tablet tonight? Open this version</a></p>
<p>${name} reads tonight's chapter to you: <em>${esc(routine.story?.title ?? "")}</em>.</p>`
    : `${turnsBlock({ firstName: child.firstName, purpose: heldRole ? "held-role" : bookPurpose, bookHold, hasBook, story: routine.story, account: links.account })}`;
  const coaching = coachingFor({
    hasBook,
    bookId: routine.bookId ?? null,
    purpose: bookPurpose ?? null,
    bookTitle: bookTitle ?? null,
    bookAction: routine.bookAction ?? null,
    hold: bookHold,
  } as CoachingInput);
  const html = layout(
    `<p>${intro}</p>
${button_}
${hasBook && links.phone ? `<p style="text-align:center;margin:0 0 18px">${button(links.phone, "Read on my phone")}</p>` : ""}
${coachingBlock(coaching)}
<p style="text-align:center;margin:0 0 22px;font-size:14px"><a href="${links.screen}">Reading from a phone or tablet tonight? Open this version</a></p>
${body}
${!chapter && hasBook && foldable ? `<p style="font-size:14px;background:#fffdf8;border:1px solid #161616;padding:10px 12px"><strong>Making the little book:</strong> print page 1 single-sided. Fold it in half the long way and open it. Fold it in half the short way, then in half again, and open it. Fold it in half the short way and cut along the dashed line, from the fold to where the creases cross. Open it, fold it the long way, push the ends together so the middle opens, and fold the pages into a book with the cover on the front.</p>` : ""}
${sharedVocab ? "" : `<p><strong>Tonight's Spark Words:</strong> ${words.map((w) => `<em>${esc(w)}</em>`).join(", ")}</p>`}
<hr style="border:none;border-top:1px solid #161616;margin:22px 0">
<p style="text-align:center;margin-bottom:6px">After reading, how was it for ${name}?</p>
<p style="text-align:center;margin:0">${smallButton(links.feedback("too_hard"), "Too hard")}${smallButton(links.feedback("just_right"), "Just right")}${smallButton(links.feedback("too_easy"), "Too easy")}</p>`,
    sharedVocab ? "" : `Spark Words: ${words.join(", ")}`,
  );
  const delivery = hasBook
    ? `Tonight's book for ${child.firstName} is ready to download (link works for ${linkDays} days): ${links.book}\nRead on my phone (upright pages, no printing): ${links.phone ?? links.screen}`
    : waiting
      ? `There is no printable book for ${child.firstName} tonight. ${holdMessage(bookHold)}\nOr read it on a phone or tablet: ${links.screen}`
      : `Tonight's routine for ${child.firstName} is attached. Print it: ${links.pdf}\nOr read it on a phone or tablet: ${links.screen}`;
  const storyText = !chapter && routine.story?.paragraphs?.length
    ? `\n\nGrown-up reads: ${routine.story.title}\n\n${routine.story.paragraphs.join("\n\n")}\n\nTwo words for tonight:\n${(routine.story.vocab ?? []).map((v) => `${v.word}: ${v.meaning}`).join("\n")}\n\nAsk: ${routine.story.talkQuestion}`
    : "";
  const text = `${delivery}
${coachingText(coaching)}${storyText}
${sharedVocab ? "" : `Spark Words: ${words.join(", ")}\n`}How was it? Too hard: ${links.feedback("too_hard")}
Just right: ${links.feedback("just_right")}
Too easy: ${links.feedback("too_easy")}`;
  return { subject, html, text };
}

/** Plain words for the child's turn when there is no printable book tonight. Nothing is assigned silently. */
function holdMessage(reason: string | undefined): string {
  switch (reason) {
    case "not-placed":
      return "Your child's printable book starts once you choose a starting point in your account.";
    case "teacher-check":
      return "Your child's printable book is waiting for the reading check to suggest a starting point. Nothing has been assigned.";
    case "paused":
      return "Your child's printable book is paused. Restart it in your account when you are ready.";
    default:
      return "Your child's printable book is not available tonight.";
  }
}

/** "Say this tonight": one action for the grown-up, before the two readings. Every email has one. */
function coachingBlock(c: ReturnType<typeof coachingFor>): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 18px"><tr><td style="padding:12px 14px;border:2px solid #161616;background:#F6F3EC">
<p style="margin:0 0 4px"><strong>Say this tonight</strong></p>
<p style="margin:0 0 6px">${esc(c.action)}</p>
<p style="margin:0;font-size:14px;color:#3d3d3d">${esc(c.roles)}</p>${c.example ? `
<p style="margin:6px 0 0;font-size:14px;color:#3d3d3d">${esc(c.example)}</p>` : ""}
</td></tr></table>`;
}

function coachingText(c: ReturnType<typeof coachingFor>): string {
  return `Say this tonight: ${c.action} ${c.roles}${c.example ? ` ${c.example}` : ""}`;
}

/** "Your child's turn" (practice) and "Your turn" (grown-up read-aloud). Both appear every night, labelled separately. */
function turnsBlock(opts: {
  firstName: string;
  purpose: string | undefined;
  bookHold: string | undefined;
  hasBook: boolean;
  story: Routine["story"];
  account: string | undefined;
}): string {
  const { firstName, purpose, bookHold, hasBook, story, account } = opts;
  const name = esc(firstName);
  const p = (purpose ?? "").toLowerCase();
  const childTurn = hasBook
    ? p === "held-role"
      ? `${esc(HELD_ROLE_ROLES)} ${esc(HELD_ROLE_ACTION)}`
      : p.includes("assisted")
      ? `Grown-up reads this one. Read the page aloud and point to each word. ${name} can join in on the words that repeat.`
      : p.includes("child-read") || p.includes("child read")
        ? `${name} reads this one to you. Point to the words and let ${name} try first.`
        : `Point to the letters. Say the sounds and blend them. If it's still tricky, say the word together, then reread the sentence.`
    : `${esc(holdMessage(bookHold))}`;
  const vocab = (story?.vocab ?? [])
    .map((v) => `<li><em>${esc(v.word)}</em>: ${esc(v.meaning)}</li>`)
    .join("");
  const paragraphs = (story?.paragraphs ?? []).map((para) => `<p style="margin:0 0 10px">${esc(para)}</p>`).join("");
  const storyBlock = story?.paragraphs?.length
    ? `<p style="margin:0 0 4px"><strong>Grown-up reads: ${esc(story.title)}</strong></p>
<p style="margin:0 0 10px;font-size:14px;color:#3d3d3d">Read this aloud tonight. ${name} can listen, or join in on the words that repeat.</p>
${paragraphs}
<p style="margin:0 0 4px"><strong>Two words for tonight</strong></p>
<ul style="margin:0 0 10px;padding-left:20px">${vocab}</ul>
<p style="margin:0"><strong>Ask:</strong> <em>${esc(story.talkQuestion)}</em></p>
<p style="margin:10px 0 0;font-size:14px;color:#3d3d3d">${
      story.personalised
        ? `This is the personalised version. You can swap to another story in your account.`
        : `Want a story about ${name}? Add a nickname and an interest in your account, or swap to another story. You can always read your own book instead.`
    }${account ? ` <a href="${account}">Open your account</a>.` : ""}</p>`
    : "";
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 18px"><tr><td style="padding:12px 14px;border:1px solid #161616;background:#fffdf8">
<p style="margin:0 0 4px"><strong>Your child's turn</strong> <span style="font-size:13px;color:#5b5b5b">(practice)</span></p>
<p style="margin:0">${childTurn}</p>
</td></tr><tr><td style="height:10px"></td></tr><tr><td style="padding:12px 14px;border:1px solid #161616">
<p style="margin:0 0 8px"><strong>Your turn</strong> <span style="font-size:13px;color:#5b5b5b">(grown-up read-aloud)</span></p>
${storyBlock}
</td></tr><tr><td style="height:10px"></td></tr><tr><td style="font-size:14px;color:#3d3d3d;padding:0 2px">
<p style="margin:0">Hard night? Read a page your child already knows well, or repeat the story. You can pause the book from your account. Nothing is missed when you pause.</p>
<p style="margin:6px 0 0">This is home practice alongside your child's school reading lessons. It doesn't replace them.</p>
</td></tr></table>`;
}

export function loginEmail(link: string) {
  return {
    subject: "Your sign-in link for The Reading Routine",
    html: layout(
      `<p>Here's your sign-in link. It works once and expires in 30 minutes.</p><p style="text-align:center;margin:22px 0">${button(link, "Sign in")}</p><p style="font-size:13px;color:#5b5b5b">If you didn't ask for this, you can ignore this email.</p>`,
    ),
    text: `Sign in to The Reading Routine: ${link}\nThis link works once and expires in 30 minutes.`,
  };
}

export function welcomeEmail(opts: { childNames: string[]; deliveryTime: string; trialEnds: Date | null; accountLink: string }) {
  const kids = opts.childNames.map(esc).join(" and ");
  return {
    subject: `Welcome to The Reading Routine`,
    html: layout(
      `<p>Welcome! ${kids}'s first routine arrives today at ${esc(opts.deliveryTime)}, and every day after that.</p>
<p><strong>How it works:</strong> your child reads a short book to you, you read two words and a talk prompt together, then you read a separate story aloud, with a short tip for the grown-up. About 15 minutes, start to finish.</p>
<p>Everything in The Reading Routine was designed by Sarah, a BC public school teacher and mom with over 20 years in the classroom and a Master of Education in Literacy, so you can relax and simply enjoy reading together. No teaching background needed.</p>
${opts.trialEnds ? `<p>Your free trial runs until ${esc(opts.trialEnds.toLocaleDateString("en-CA", { month: "long", day: "numeric" }))}.</p>` : ""}
<p style="text-align:center;margin:22px 0">${button(opts.accountLink, "Your account")}</p>`,
    ),
    text: `Welcome! ${opts.childNames.join(" and ")}'s first routine arrives today at ${opts.deliveryTime}. Your account: ${opts.accountLink}`,
  };
}
