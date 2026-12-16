"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentParent, endSession } from "@/lib/auth";
import { INTERESTS } from "@/lib/content";
import { env, isStripeConfigured } from "@/lib/env";
import { getStripe } from "@/lib/stripe";
import { runForChild } from "@/lib/routine";
import { loadBookSequence } from "@/lib/books/db";
import { nextLessonAfter, placeAtLesson, placeFromStart } from "@/lib/books/policy";
import { cleanInterest, cleanNickname } from "@/lib/story/grownUp";

async function requireParent() {
  const parent = await currentParent();
  if (!parent) redirect("/account/login");
  return parent;
}

export async function updateSchedule(formData: FormData) {
  const parent = await requireParent();
  const deliveryTime = String(formData.get("deliveryTime") ?? "");
  const timezone = String(formData.get("timezone") ?? "");
  const patch: Partial<typeof schema.parents.$inferInsert> = {};
  if (/^\d{2}:\d{2}$/.test(deliveryTime)) patch.deliveryTime = deliveryTime;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    patch.timezone = timezone;
  } catch {
    /* ignore unknown zones */
  }
  await db.update(schema.parents).set(patch).where(eq(schema.parents.id, parent.id));
  revalidatePath("/account");
}

export async function setPaused(formData: FormData) {
  const parent = await requireParent();
  await db
    .update(schema.parents)
    .set({ paused: formData.get("paused") === "1" })
    .where(eq(schema.parents.id, parent.id));
  revalidatePath("/account");
}

/** Lines like "Nana - grandma" become { name, relation }. */
function parsePairs(text: string, key: "relation" | "kind") {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10)
    .map((l) => {
      const [name, ...rest] = l.split(/\s+[-–—]\s+|,\s*/);
      return { name: name.slice(0, 40), [key]: rest.join(" ").slice(0, 40) } as never;
    });
}

export async function updateChild(formData: FormData) {
  const parent = await requireParent();
  const childId = String(formData.get("childId"));
  const known = new Set(INTERESTS.map((i) => i.id));
  await db
    .update(schema.children)
    .set({
      interests: formData.getAll("interests").map(String).filter((i) => known.has(i)),
      favouriteThings: String(formData.get("favouriteThings") ?? "").slice(0, 400) || null,
      specialPeople: parsePairs(String(formData.get("specialPeople") ?? ""), "relation"),
      pets: parsePairs(String(formData.get("pets") ?? ""), "kind"),
      inStorytime: formData.get("inStorytime") === "on",
      inReadingProgram: formData.get("inReadingProgram") === "on",
    })
    .where(and(eq(schema.children.id, childId), eq(schema.children.parentId, parent.id)));
  revalidatePath("/account");
}

/** Builds and sends today's routine right away (e.g. if an email went missing). */
export async function sendNow(formData: FormData) {
  const parent = await requireParent();
  const child = await db.query.children.findFirst({
    where: and(eq(schema.children.id, String(formData.get("childId"))), eq(schema.children.parentId, parent.id)),
  });
  if (!child) return;
  // Owner pilot: no send until the reading check has been applied.
  if (env.PILOT_MODE && !child.placementVerifiedAt) return;
  // Sends today's routine if it hasn't gone out yet; re-sends nothing that was already delivered.
  await runForChild(child, parent);
  revalidatePath("/account");
}

export async function openBillingPortal() {
  const parent = await requireParent();
  if (!isStripeConfigured() || !parent.stripeCustomerId) redirect("/account?billing=unavailable");
  const session = await getStripe().billingPortal.sessions.create({
    customer: parent.stripeCustomerId!,
    return_url: `${env.APP_URL}/account`,
  });
  redirect(session.url);
}

export async function signOut() {
  await endSession();
  redirect("/");
}

/**
 * Printed-book placement, chosen by the parent: "start" (from the beginning),
 * "lesson" (the lesson the teacher says the child is working on) or "unsure"
 * (nothing is sent until a teacher check). There is no default placement.
 */
export async function setBookPlacement(formData: FormData) {
  const parent = await requireParent();
  const childId = String(formData.get("childId"));
  const child = await db.query.children.findFirst({
    where: and(eq(schema.children.id, childId), eq(schema.children.parentId, parent.id)),
  });
  if (!child) return;
  // Owner pilot: the starting book is chosen only after the reading check is applied.
  if (env.PILOT_MODE && !child.placementVerifiedAt) return;
  const mode = String(formData.get("placementMode"));
  if (mode === "unsure") {
    await db.update(schema.children).set({ placementMode: "unsure", placementLesson: null, allowedThroughLesson: null, bookCursor: 0 }).where(eq(schema.children.id, child.id));
  } else if (mode === "start" || mode === "lesson") {
    const seq = await loadBookSequence();
    // No printed library loaded yet: nothing is placed or sent. Say so instead of failing.
    if (seq.length === 0) redirect("/account?library=empty");
    const lesson = mode === "lesson" ? Number(formData.get("lesson")) : null;
    const placed = mode === "start" ? placeFromStart(seq) : placeAtLesson(seq, lesson!);
    await db
      .update(schema.children)
      .set({ placementMode: mode, placementLesson: lesson, allowedThroughLesson: placed.allowedThroughLesson, bookCursor: placed.bookCursor })
      .where(eq(schema.children.id, child.id));
  }
  revalidatePath("/account");
}

/** Pause or restart the printed book. Pausing never moves the child's place. */
export async function setBookPaused(formData: FormData) {
  const parent = await requireParent();
  await db
    .update(schema.children)
    .set({ bookPaused: formData.get("paused") === "1" })
    .where(and(eq(schema.children.id, String(formData.get("childId"))), eq(schema.children.parentId, parent.id)));
  revalidatePath("/account");
}

/** Ask for tonight's book again. It's sent once, then the place stays where it was. */
export async function requestBookRepeat(formData: FormData) {
  const parent = await requireParent();
  await db
    .update(schema.children)
    .set({ bookRepeat: true })
    .where(and(eq(schema.children.id, String(formData.get("childId"))), eq(schema.children.parentId, parent.id)));
  revalidatePath("/account");
}

/** The teacher has confirmed the child has moved on to the next lesson. */
export async function confirmNextLesson(formData: FormData) {
  const parent = await requireParent();
  const child = await db.query.children.findFirst({
    where: and(eq(schema.children.id, String(formData.get("childId"))), eq(schema.children.parentId, parent.id)),
  });
  if (!child || child.allowedThroughLesson === null) return;
  const seq = await loadBookSequence();
  if (seq.length === 0) redirect("/account?library=empty");
  const next = nextLessonAfter(seq, child.allowedThroughLesson);
  if (next !== null) {
    await db.update(schema.children).set({ allowedThroughLesson: next }).where(eq(schema.children.id, child.id));
  }
  revalidatePath("/account");
}

/** Grown-up read-aloud settings: a preset interest, a valid nickname, the personalised toggle, or swap to another default story. */
export async function setGrownUpStory(formData: FormData) {
  const parent = await requireParent();
  const childId = String(formData.get("childId"));
  const child = await db.query.children.findFirst({ where: and(eq(schema.children.id, childId), eq(schema.children.parentId, parent.id)) });
  if (!child) redirect("/account");
  if (formData.get("swap") === "1") {
    await db.update(schema.children).set({ storySwap: child.storySwap + 1 }).where(eq(schema.children.id, child.id));
  } else {
    const interest = cleanInterest(String(formData.get("interest") ?? ""));
    const nickname = cleanNickname(String(formData.get("nickname") ?? ""));
    await db
      .update(schema.children)
      .set({ storyInterest: interest, storyNickname: nickname, storyPersonal: formData.get("personal") === "on" && interest !== null })
      .where(eq(schema.children.id, child.id));
  }
  revalidatePath("/account");
}
