import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  index,
} from "drizzle-orm/pg-core";

export type SpecialPerson = { name: string; relation: string };
export type Pet = { name: string; kind: string };

export const parents = pgTable("parents", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  firstName: text("first_name"),
  /** IANA zone, e.g. America/Toronto */
  timezone: text("timezone").notNull().default("America/Toronto"),
  /** ISO 3166-1 alpha-2 country, set at signup. Paid signup only for cleared countries. */
  country: text("country"),
  /** Local delivery time "HH:MM", 24h */
  deliveryTime: text("delivery_time").notNull().default("18:30"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** trialing | active | past_due | canceled | incomplete | none */
  subscriptionStatus: text("subscription_status").notNull().default("none"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  paused: boolean("paused").notNull().default(false),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const children = pgTable(
  "children",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => parents.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    age: integer("age"),
    /** she | he | they — used so stories refer to the child correctly */
    pronouns: text("pronouns").notNull().default("they"),
    interests: jsonb("interests").$type<string[]>().notNull().default([]),
    favouriteThings: text("favourite_things"),
    specialPeople: jsonb("special_people").$type<SpecialPerson[]>().notNull().default([]),
    pets: jsonb("pets").$type<Pet[]>().notNull().default([]),
    /** 1–40 = phonics levels; 41 = graduated to chapter mode */
    level: integer("level").notNull().default(1),
    /** Readers seen at the current level, so the library rotates. */
    levelStartedAt: date("level_started_at"),
    placement: jsonb("placement").$type<Record<string, boolean[]>>(),
    /** Owner pilot: when the account-bound reading check was applied. Nothing is sent before this. */
    placementVerifiedAt: timestamp("placement_verified_at", { withTimezone: true }),
    /** Graduate mode: the running book */
    chapterBook: jsonb("chapter_book").$type<{ title: string; summary: string; chapter: number } | null>(),
    active: boolean("active").notNull().default(true),
    /** Siblings who are in storytime join each other's bedtime stories. */
    inStorytime: boolean("in_storytime").notNull().default(false),
    /** Signed up for the full reading routine: this child gets their own little books. */
    inReadingProgram: boolean("in_reading_program").notNull().default(true),
    /**
     * Printed-book placement, chosen explicitly by the parent: "start" (from the
     * beginning), "lesson" (the lesson the teacher says the child is on), or
     * "unsure" (nothing is sent until a teacher check). Null means not placed yet.
     */
    placementMode: text("placement_mode"),
    /** The lesson the child is working on, from the send order's curriculum_reference. */
    placementLesson: integer("placement_lesson"),
    /** Highest lesson the teacher has confirmed; books from later lessons are never sent. */
    allowedThroughLesson: integer("allowed_through_lesson"),
    /** Index in the nightly sequence of the next book to send. Moves only when a book is sent. */
    bookCursor: integer("book_cursor").notNull().default(0),
    bookPaused: boolean("book_paused").notNull().default(false),
    /** Parent asked for tonight's book again. Cleared after it's sent. */
    bookRepeat: boolean("book_repeat").notNull().default(false),
    /** Grown-up story settings (all optional): a preset interest, a valid first name, and whether to use the personalised variant. */
    storyInterest: text("story_interest"),
    storyNickname: text("story_nickname"),
    storyPersonal: boolean("story_personal").notNull().default(false),
    /** Moves the default story rotation forward when the parent asks for another story. */
    storySwap: integer("story_swap").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("children_parent_idx").on(t.parentId)],
);

export type RoutineStory = {
  title: string;
  paragraphs: string[];
  talkQuestion: string;
  /** A prediction question to ask before reading, from the title. */
  beforeQuestion?: string;
  /** Which library story this was, so a child never hears the same one twice. */
  storyId?: string;
  /** Two words for the grown-up read-aloud, each with a tiny meaning. */
  vocab?: { word: string; meaning: string }[];
  /** True when the story is the child's personalised variant. */
  personalised?: boolean;
};

export type RoutineSparkWord = {
  word: string;
  definition: string;
  introTip: string;
  picture: string | null;
  isNew: boolean;
};

export const routines = pgTable(
  "routines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    childId: uuid("child_id")
      .notNull()
      .references(() => children.id, { onDelete: "cascade" }),
    /** The child's local date this routine is for */
    forDate: date("for_date").notNull(),
    level: integer("level").notNull(),
    /** standard (reader + bedtime story) | chapter (graduate) */
    mode: text("mode").notNull().default("standard"),
    readerId: text("reader_id"),
    /** The printed book sent tonight (from the send order), when book delivery is on. */
    bookId: text("book_id"),
    /** send | repeat | review: what tonight's book is. Only "send" moves the child's cursor. */
    bookAction: text("book_action"),
    sparkWords: jsonb("spark_words").$type<RoutineSparkWord[]>().notNull().default([]),
    reviewWords: jsonb("review_words").$type<string[]>().notNull().default([]),
    story: jsonb("story").$type<RoutineStory>(),
    includesCheck: boolean("includes_check").notNull().default(false),
    /** Public, unguessable token for the PDF and feedback links */
    token: text("token").notNull().unique(),
    status: text("status").notNull().default("pending"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    feedback: text("feedback"),
    feedbackAt: timestamp("feedback_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("routines_child_date_uq").on(t.childId, t.forDate)],
);

/** The printed books from the send order. The PDFs themselves live in private storage. */
export const bookFiles = pgTable("book_files", {
  bookId: text("book_id").primaryKey(),
  kind: text("kind").notNull(),
  week: integer("week"),
  night: integer("night"),
  title: text("title").notNull(),
  pdfPath: text("pdf_path").notNull(),
  curriculumReference: text("curriculum_reference").notNull().default(""),
  purpose: text("purpose").notNull().default(""),
  format: text("format").notNull().default(""),
  emailSubject: text("email_subject").notNull().default(""),
  reviewGate: text("review_gate").notNull().default(""),
  storageKey: text("storage_key").notNull(),
  sha256: text("sha256").notNull(),
  bytes: integer("bytes"),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  /** Phone pages derived from the printable (private storage keys). Null until derived. */
  screenPages: jsonb("screen_pages").$type<BookScreenPage[] | null>(),
  /** Set by the owner after checking the derived pages against the printable. Phone view needs it. */
  screenVerified: boolean("screen_verified").notNull().default(false),
});

export type BookScreenPage = { n: number; key: string; label: string; role: string; alt: string; text: string };

export const checks = pgTable("checks", {
  id: uuid("id").primaryKey().defaultRandom(),
  childId: uuid("child_id")
    .notNull()
    .references(() => children.id, { onDelete: "cascade" }),
  routineId: uuid("routine_id").references(() => routines.id, { onDelete: "set null" }),
  level: integer("level").notNull(),
  score: integer("score").notNull(),
  outOf: integer("out_of").notNull(),
  /** 1 word by word · 2 short phrases · 3 smooth with expression */
  fluency: integer("fluency"),
  decision: text("decision").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Every Spark Word a child has met, so words come back 2 and 4 weeks later. */
export const sparkWordHistory = pgTable(
  "spark_word_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    childId: uuid("child_id")
      .notNull()
      .references(() => children.id, { onDelete: "cascade" }),
    word: text("word").notNull(),
    firstSeen: date("first_seen").notNull(),
  },
  (t) => [uniqueIndex("spark_child_word_uq").on(t.childId, t.word)],
);

/** Words the story writer proposed when the bank had nothing for an interest. For review. */
export const proposedWords = pgTable("proposed_words", {
  id: uuid("id").primaryKey().defaultRandom(),
  word: text("word").notNull(),
  definition: text("definition").notNull(),
  interest: text("interest"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loginTokens = pgTable("login_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  parentId: uuid("parent_id")
    .notNull()
    .references(() => parents.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export type Parent = typeof parents.$inferSelect;
export type Child = typeof children.$inferSelect;
export type Routine = typeof routines.$inferSelect;

/** Owner pilot: every Stripe event ID we have claimed, so a replay does nothing twice. */
export const pilotProcessedEvents = pgTable("pilot_processed_events", {
  eventId: text("event_id").primaryKey(),
  eventType: text("event_type").notNull(),
  subscriptionId: text("subscription_id"),
  /** Stripe's event.created (unix seconds), used to recognise stale events for the same subscription. */
  eventCreated: integer("event_created").notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Owner pilot: written only after a Checkout Session passes confirmation (Managed, test mode,
 * billing matches the signup country, customer and price match). Entitlement needs this row.
 */
export const pilotSubscriptionChecks = pgTable("pilot_subscription_checks", {
  subscriptionId: text("subscription_id").primaryKey(),
  parentId: uuid("parent_id")
    .notNull()
    .references(() => parents.id, { onDelete: "cascade" }),
  priceId: text("price_id").notNull(),
  currency: text("currency").notNull(),
  billingCountry: text("billing_country").notNull(),
  billingRegion: text("billing_region").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});
