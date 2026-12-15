/**
 * FAQ answers. Each answer must match what the product does today. Items marked
 * "coming" describe features that are not switched on yet and say so.
 */
export type FaqItem = { id: string; question: string; answer: string[]; status: "live" | "coming" };

export const FAQ: FaqItem[] = [
  {
    id: "nightly",
    question: "What arrives each night?",
    status: "live",
    answer: [
      "Each evening, at the time you chose, an email arrives with a practice book or phonics activity for your child, two oral vocabulary words with one talk prompt, a separate story for you to read aloud, and a brief tip for the grown-up.",
      "Print the practice book if you like. Not every printable folds into a little book, so some print as a single page. A phone or tablet version of the same book is linked from the email too.",
    ],
  },
  {
    id: "print-ahead",
    question: "Can I print ahead?",
    status: "coming",
    answer: [
      "Not yet. Printing ahead for the coming week is planned, and it will only offer books your child is already working through at a lesson you or a teacher have confirmed. Until it is available, print the book from each night's email.",
    ],
  },
  {
    id: "start",
    question: "How do I choose where my child starts, or ask a teacher?",
    status: "live",
    answer: [
      "In your account, open your child's section and choose a starting point: from the beginning, or at a lesson a teacher has confirmed for your child.",
      "If you are not sure, choose “Not sure: ask a teacher first.” Nothing is sent as a printed book until a teacher has checked the starting point with you.",
    ],
  },
  {
    id: "repeat-pause",
    question: "When should I repeat or pause?",
    status: "live",
    answer: [
      "Repeat when your child would like the same book again, or it was a little tricky. Use “Repeat tonight's book” in your account.",
      "Pause when you need a break. “Pause the book” stops new books until you restart it. Pausing the reading never cancels your billing.",
      "Missed nights and pauses never move your child on to a new lesson, and there is no penalty for repeating or pausing.",
    ],
  },
  {
    id: "unita",
    question: "Does this complement a structured literacy program such as UFLI?",
    status: "live",
    answer: [
      "The Reading Routine is an independent product. It is not made by, endorsed by, or affiliated with UFLI or any school board, and it is not an official UFLI resource.",
      "It is home practice that works alongside your child's school reading instruction. It is not a replacement for school instruction, and it does not promise that any child will learn to read.",
    ],
  },
  {
    id: "which-turn",
    question: "Which turn does my child read, and which do I read?",
    status: "live",
    answer: [
      "“Your child's turn” is the practice in the email: your child reads the printed book, or sounds out words with you. The email tells you whether it is a book your child reads to you or one you read aloud together.",
      "“Your turn” is optional: you read a bedtime story aloud, then ask one question about what it means.",
    ],
  },
  {
    id: "own-read-aloud",
    question: "Can I use my own read-aloud, or have a story made about my child?",
    status: "coming",
    answer: [
      "You can always read any book you choose aloud as your “Your turn” read. Stories written about your child, with a nickname and an interest, are planned. They will be available only after our founder has reviewed them.",
    ],
  },
  {
    id: "iphone",
    question: "Can I print from an iPhone?",
    status: "coming",
    answer: [
      "We have not yet tested printing from an iPhone with the printed book. Until we have, please print from a computer, or open the book on a phone or tablet and read it there.",
    ],
  },
  {
    id: "printer",
    question: "Do I need a printer?",
    status: "live",
    answer: [
      "The printed book needs a printer. The phone or tablet version of the routine works without one, and it is linked from each email.",
    ],
  },
  {
    id: "cancel",
    question: "How do I cancel, and how do I get support?",
    status: "live",
    answer: [
      "Open your account and choose “Billing or cancel.” This opens our payment provider's page, where you can cancel your subscription. Cancelling stops future billing. See the Cancellation and refunds page for the details.",
      "For help, email hello@thereadingroutine.ca.",
    ],
  },
  {
    id: "nickname",
    question: "What happens to my child's nickname and interests?",
    status: "live",
    answer: [
      "We keep the details you give us only to make the routine for your child. We do not use them for advertising, and we do not share them with anyone else. If a nickname for stories is added later, it will be handled the same way.",
      "Personal details are used only once personalised stories are turned on for your family. You can change them in your account at any time. To remove your child or delete all of their information, email hello@thereadingroutine.ca. See the Privacy page for how long we keep information.",
    ],
  },
];
