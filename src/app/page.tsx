import Link from "next/link";
import s from "./page.module.css";
import { STAGING } from "@/lib/siteMode";

const research = [
  {
    title: "A nightly routine helps children sleep",
    body: "In a survey of about 10,000 mothers in 14 countries, young children with a bedtime routine every night fell asleep faster, woke less and slept longer. The more nights a week families kept their routine, the better children slept.",
    source: "Mindell et al., Sleep, 2015",
    href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4402657",
  },
  {
    title: "Reading together brings you closer",
    body: "In a randomized trial with 293 families, sharing books with babies was linked to more parental warmth and less parenting stress a year later. In another study, reading together at age one went with less harsh parenting at age three.",
    source: "Canfield et al., Developmental Psychology, 2020; J. Developmental & Behavioral Pediatrics, 2019",
    href: "https://reachoutandread.org/canfield_2020_beyond-language-impacts-of-shared-reading-on-parenting-stress-and-early-parent-child-relational-health",
  },
  {
    title: "Explaining a word first helps it stick",
    body: "When adults briefly explained word meanings during repeated story reading, children learned nearly twice as many new words (22% vs 12%), and kept them weeks later. Children need to meet a word many times to learn it, so Spark Words come back two and four weeks later.",
    source: "Biemiller & Boote, Journal of Educational Psychology, 2006",
    href: "https://www.readingrockets.org/article/vocabulary-development-during-read-alouds-primary-practices",
  },
  {
    title: "Stories about them teach more",
    body: `Preschoolers knew more about new words from the parts of a book that were personalized to them than from the parts that weren't. ${STAGING ? "Personalised stories are coming later." : "Every bedtime story stars your child, with their people, pets and favourite things."}`,
    source: "Kucirkova, Messer & Sheehy, First Language, 2014",
    href: "https://oro.open.ac.uk/40613",
  },
  {
    title: "Books they can sound out build real readers",
    body: "Decodable books use only the letter sounds a child has been taught, so they practise sounding words out instead of guessing. Your child's book always matches their level, and moves up when they're ready.",
    source: "Reading Rockets: decodable books",
    href: "https://www.readingrockets.org/classroom/choosing-and-using-texts/decodable-books",
  },
];

const faqs = [
  {
    q: "Is this an app?",
    a: "No. There's nothing for your child to download or play with on their own. Each day's routine comes by email, ready to print or to open on your phone or tablet, and you read it together, the old-fashioned way.",
  },
  {
    q: "Who made The Reading Routine?",
    a: "I'm Sarah, a BC public school teacher and a mom, with over 20 years in the classroom and a Master of Education in Literacy. I built The Reading Routine because finding the right little book at the right time was hard, even for me. I write and review every little book myself, with help from AI tools.",
  },
  {
    q: "What ages is it for?",
    a: "Children who are learning to read, usually around ages 4 to 8. Levels are not set by age or grade. A short parent-guided reading check, done together, suggests a starting point, and a teacher confirms it before any book is chosen.",
  },
  {
    q: "How does the little book work? Do I have to print it?",
    a: "Some books print as a folding little book: print one page, fold it, make one snip, and it becomes an 8-page little book, with no stapler or tape. Others print as a single page, and not every printable folds. Not near a printer? Every book also has a phone and tablet version.",
  },
  {
    q: "How long does it take?",
    a: "About 15 minutes, in two parts: about 5 minutes for your child to read to you, then about 10 minutes for you to read to them, with two words, one talk prompt, the story and a tip.",
  },
  {
    stagingHide: true,
    q: "What happens when my child finishes all 40 levels?",
    a: "The routine keeps going. Graduates get a chapter of an ongoing book every day, starring them, which they read aloud to you. The focus moves to fluency and vocabulary, and you still read together.",
  },
  {
    q: "How does it know if the level is right?",
    a: "After each routine you tap Too hard, Just right or Too easy. Each level lasts about two weeks. Three \"too easy\" nights in a row move your child up sooner, and three \"too hard\" nights step them back to build confidence.",
  },
  {
    stagingHide: true,
    q: "Where is my child's information kept?",
    a: "In Canada. Your child's name, interests and stories are stored and processed on Canadian servers. Payments are handled by Stripe, which never sees your child's details.",
  },
  {
    stagingHide: true,
    q: "Can I use it for more than one child?",
    a: "Yes. Each child gets their own level, books and stories. The first child is $10 a month and each brother or sister is $8 ($2 off).",
  },
];

export default function Home() {
  return (
    <>
      <section className={`${s.hero} stripes`}>
        <div className="container">
          <div className={`card ${s.heroCard}`}>
            <div className="kicker">15 mins / day</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/approved-logo.png" alt="The Reading Routine logo" width={240} height={153} />
            <h1>The Reading Routine</h1>
            <p className={s.lede}>
              A little book your child reads to you, and a bedtime story you read to them. Each night follows a short reading check you do together, and takes about fifteen minutes. Print it, or open it on your phone.
            </p>
            <div className={s.cta}>
              {!STAGING && (
                <Link href="/start" className="btn">
                  Start your 14-day free trial
                </Link>
              )}
              <Link href="#how" className="btn btn-ghost">
                See how it works
              </Link>
            </div>
            <p className="small" style={{ marginTop: 14 }}>
              <Link href="/research#why-two-turns">Why these two turns?</Link>
            </p>
            {!STAGING && (
              <p className="small muted" style={{ marginTop: 14 }}>
                Then $10 a month. Cancel anytime.
              </p>
            )}
            <p className={s.teacherBadge}>
              Made by Sarah, a public school teacher and a mom
            </p>
          </div>
        </div>
      </section>

      <section className={s.section} id="teacher">
        <div className="container">
          <div className={s.teacher}>
            <div>
              <div className="kicker">who made this</div>
              <h2 className={s.left}>Built by a teacher and a mom</h2>
              <p>
                I&apos;m Sarah, a BC public school teacher and a mom, with over 20 years in the classroom and a Master of Education in Literacy. I&apos;ve also taught in Ontario, the UK and Austria. I know how much it matters to send a child home with a little
                book that lets them practise the very thing we&apos;ve been working on in class. I also know how hard it is to find
                that book. Sets are expensive, the skills don&apos;t always come in the same order I teach them, and there&apos;s only
                so much time in a school day. I do my best, but what goes home isn&apos;t always bang on.
              </p>
              <p>
                Then I&apos;d get home to my own kids. I knew what to do. Fitting it in was the hard part. Between getting dinner on
                the table and making lunches for tomorrow, I didn&apos;t want to hunt for a book or wonder if I&apos;d picked the right
                one. And sometimes a whole week would go by before we got to it.
              </p>
              <p>
                I built The Reading Routine to make that part easier. Each day, there&apos;s a little book or phonics activity matched
                to the skills your child is ready to practise, a quick tip on what to say if they get stuck, and a story for you to
                read to them. {STAGING ? "Making the story about your child is coming later." : "You can make that story about your child and something they love."} Print it if you like having a real
                little book in their hands. If there&apos;s no time to print, pull it up on your phone.
              </p>
              <p>
                I want kids to get little wins often enough that they&apos;re willing to try again tomorrow. And I want them to have
                the good part of reading, too: snuggling up with you and hearing what happens next.
              </p>
              <p className="small muted">&mdash; Sarah, teacher and mom</p>
              <ul className={s.teacherList}>
                <li>Start from what your child can already do. A short reading check finds their level.</li>
                <li>Each day: a little book or phonics activity, a quick tip for when they get stuck, and a story for you to read.</li>
                <li>{STAGING ? "Making the story about your child is coming later." : "Make the story about your child and something they love, if you like."}</li>
                <li>Print it for a real little book in their hands, or pull it up on your phone.</li>
                <li>I write and review every little book myself, with help from AI tools.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className={`${s.section} stripes`} id="research">
        <div className="container">
          <div className={`card ${s.researchCard}`}>
            <div className="kicker">research-backed · evidence-based</div>
            <blockquote className={s.bigQuote}>
              &ldquo;Literacy-rich home environments contribute more powerfully to children&apos;s early successful literacy
              development than do excellent preschool and kindergarten classrooms.&rdquo;
            </blockquote>
            <p className="small muted">Tracey &amp; Morrow, Lenses on Reading, 2017</p>
            <p>
              Learning to read is eight skills that build on each other: oral language, sounds, decoding, fluency, vocabulary,
              word parts, writing and comprehension. Most programs focus on one or two. The Reading Routine is designed to touch all eight, every night, in about 15 minutes.
            </p>
            <div className={s.skills}>
              {["Oral language", "Phonological awareness", "Decoding", "Fluency", "Vocabulary", "Morphology", "Writing", "Comprehension"].map(
                (k) => (
                  <span key={k}>{k}</span>
                ),
              )}
            </div>
            <Link href="/research" className="btn btn-ghost">
              See the research behind every page
            </Link>
          </div>
        </div>
      </section>

      <section className={s.section} id="how">
        <div className="container">
          <h2>How it works</h2>
          <p className={s.sectionLede}>Set it up once. Then every day, tonight&apos;s reading is waiting in your inbox.</p>
          <ol className={`${s.steps} grid-2`}>
            <li>
              <h3>Tell us about your child</h3>
              <p>A few details to set up the routine, and a few things they love: dinosaurs, hockey, fairies, bugs.</p>
            </li>
            <li>
              <h3>A 5-minute reading check</h3>
              <p>Together, you do a short reading check. Your child reads words aloud while you tap. It suggests a starting point, and a teacher confirms it before any book is chosen.</p>
            </li>
            <li>
              <h3>Pick your time</h3>
              <p>Choose when the email arrives, like just before dinner. Print the book if you like, or open it on a phone or tablet. Not every printable folds into a little book.</p>
            </li>
            <li>
              <h3>Read, clap, and tell us how it went</h3>
              <p>One tap after reading (too hard, just right or too easy) helps keep the level right. It is not a test score.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className={s.section} id="two-turns">
        <div className="container">
          <h2>Why these two turns?</h2>
          <p>
            I’ve spent over 20 years teaching children to read and have a master’s in literacy. Then I had kids of my own and
            realised how hard it is to find the right thing to practise and fit it into a busy night. So I built The Reading Routine
            around two parts:
          </p>
          <p>
            <strong>First, they read to you.</strong> A little book or activity matches the skill your child is learning, with a quick
            tip on what to say if they get stuck.
          </p>
          <p>
            <strong>Then, you read to them.</strong> Snuggle up with a story they’ll want to hear. They’ll meet words they can’t sound
            out yet and get to enjoy reading with you. I want that to be what brings them back tomorrow, even when the practice gets
            hard.
          </p>
          <p>Both turns are ready for you. No hunting for the right book.</p>
          <p className="small muted">About 15 minutes, on paper or on your phone.</p>
          <p className="small">
            <Link href="/research#why-two-turns">What the research says, and what it doesn’t prove</Link>
          </p>
        </div>
      </section>

      <section className={s.section}>
        <div className="container">
          <h2>Tonight&apos;s routine</h2>
          <p className={s.sectionLede}>Two parts, about fifteen minutes, start to finish.</p>
          <div className={s.tonight}>
            <div>
              <div className={s.mins}>5 MIN</div>
              <h3>They read to you</h3>
              <p>One new practice book or phonics activity, written only with the sounds your child has learned so far, so they can really read it.</p>
              <div className={s.readerSample}>The pup dug in the mud.</div>
              <p className="small" style={{ marginTop: 12 }}>
                <strong>Coaching cue:</strong> if they get stuck, ask them to say the first sound, then blend the sounds into the word.
              </p>
            </div>
            <div>
              <div className={s.mins}>10 MIN</div>
              <h3>You read to them</h3>
              <p>
                A separate story for you to read aloud, with two oral vocabulary words, each with a simple meaning, and one talk prompt
                to ask together. A brief tip for the grown-up comes with it.
              </p>
              <div className={s.sparkSample}>
                <strong>enormous</strong>
                Very, very big.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className={s.section} id="together">
        <div className="container">
          <h2>Old-fashioned reading, not another app</h2>
          <p className={s.sectionLede}>
            There are no games, points or ads here, and nothing for your child to tap through alone. Just the kind of reading
            you remember: a grown-up and a child, snuggled up with a story. Print it or open it on your phone or tablet: either
            way, you read it together.
          </p>
          <div className="grid-3">
            <div className={s.point}>
              <h3>Time together</h3>
              <p>
                Fifteen minutes where nothing else matters. Your child reads to you, you read to them, and you both look forward
                to it. That&apos;s the part they&apos;ll remember.
              </p>
            </div>
            <div className={s.point}>
              <h3>Reading for fun</h3>
              <p>
                The bedtime story is just for enjoyment: no quizzes, no pressure. Children who love stories read more, and
                reading for pleasure is linked to bigger gains in vocabulary as they grow.{" "}
                <a href="https://cls.ucl.ac.uk/reading-for-pleasure-puts-children-ahead-in-the-classroom-study-finds/" target="_blank" rel="noreferrer">
                  UCL, 2013
                </a>
              </p>
            </div>
            <div className={s.point}>
              <h3>Real practice</h3>
              <p>
                Their own little book, at exactly their level, gives them a chance to practise the sounds they&apos;re learning
                and feel the pride of reading it to you, start to finish.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className={`${s.section} stripes`}>
        <div className="container">
          <div className={s.quote}>
            <div className="kicker" style={{ textAlign: "center", marginBottom: 10 }}>
              from a sample story
            </div>
            <p>
              Maya pressed her ear to the cold rock. &quot;Nana,&quot; she whispered, &quot;I think this is a <u>fossil</u>.&quot;
              Biscuit sniffed it and sneezed. It was <u>enormous</u>, bigger than the whole picnic blanket.
            </p>
            <p className="small muted" style={{ margin: 0 }}>
              A grown-up story for tonight, with two words woven in and a talk prompt to finish, that winds down gently for
              sleep.
            </p>
          </div>
        </div>
      </section>

      <section className={s.section} id="why">
        <div className="container">
          <h2>Why a routine works</h2>
          <p className={s.sectionLede}>
            It isn&apos;t about one perfect night. It&apos;s fifteen minutes, again and again. Here&apos;s what the research says.
          </p>
          <div className={s.research}>
            {research.map((r) => (
              <article key={r.title}>
                <h3>{r.title}</h3>
                <p style={{ margin: 0 }}>{r.body}</p>
                <p className={s.source}>
                  <a href={r.href} target="_blank" rel="noreferrer">
                    {r.source}
                  </a>
                </p>
              </article>
            ))}
          </div>
          <p className="small muted" style={{ textAlign: "center", marginTop: 24 }}>
            The Canadian Paediatric Society encourages families to read with children every day and to make story time a cuddly,
            shared moment.{" "}
            <a href="https://cps.ca/documents/position/read-speak-sing-promoting-literacy" target="_blank" rel="noreferrer">
              Read, Speak, Sing (2021)
            </a>
          </p>
        </div>
      </section>

      <section className={s.section}>
        <div className="container">
          <h2>40 levels, then chapter books</h2>
          <p className={s.sectionLede}>
            Each level builds on the one before, in the order children learn to read. Every little book only uses sounds your
            child has already been taught.
          </p>
          <div className={s.levels}>
            <div>
              <strong>1–12</strong>
              Letter sounds and short-vowel words: <em>sat, pin, stomp</em>
            </div>
            <div>
              <strong>13–24</strong>
              Letter teams, silent e, endings: <em>ship, cake, jumping</em>
            </div>
            <div>
              <strong>25–40</strong>
              Vowel teams and bigger words: <em>rain, night, kindness</em>
            </div>
            <div>
              <strong>40+</strong>
              {STAGING ? "Coming later: a chapter a day, starring them" : "A chapter a day they read to you, starring them"}
            </div>
          </div>
        </div>
      </section>

      {!STAGING && (
        <>
      <section className={`${s.section} stripes`} id="pricing">
        <div className="container">
          <div className={`card ${s.priceCard}`}>
            <div className="kicker">pricing</div>
            <div className={s.price}>$10</div>
            <div>per month, CAD</div>
            <ul className={s.priceList}>
              <li>14-day free trial, cancel anytime</li>
              <li>A new routine every day, at the time you choose</li>
              <li>Bedtime stories starring your child</li>
              <li>Add a brother or sister for $8/month ($2 off)</li>
            </ul>
            <Link href="/start" className="btn">
              Start your free trial
            </Link>
          </div>
        </div>
      </section>
        </>
      )}

      <section className={s.section}>
        <div className="container" style={{ maxWidth: 760 }}>
          <h2>Questions</h2>
          <div className={s.faq}>
            {faqs.filter((f) => !(STAGING && f.stagingHide)).map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
