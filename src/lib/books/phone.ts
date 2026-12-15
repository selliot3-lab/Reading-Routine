/**
 * The "Read on my phone" page. It shows the printable's pages, upright and in
 * reading order, one under another, so nothing needs a sideways pan. Each page
 * has a text version for screen readers. When a book has no verified phone
 * pages, the page says so and offers the PDF instead.
 */
export type PhonePage = { label: string; role: string; alt: string; text: string; url: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function phoneReaderHtml(opts: { title: string; pages: PhonePage[] | null; pdfUrl: string }): string {
  const title = esc(opts.title);
  const pdf = esc(opts.pdfUrl);
  const body =
    opts.pages && opts.pages.length > 0
      ? opts.pages
          .map(
            (p) => `<figure>
<img src="${esc(p.url)}" alt="${esc(p.alt)}" loading="lazy">
<figcaption><span class="role">${esc(p.role)}</span>${p.label ? ` · ${esc(p.label)}` : ""}</figcaption>
<p class="sr-only">${esc(p.text)}</p>
</figure>`,
          )
          .join("\n")
      : `<p class="notice">Read on my phone is not ready for this book yet. Please use the printable PDF on a computer or print it.</p>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title}: read on my phone</title>
<style>
:root { color-scheme: light; }
body { margin: 0; font: 18px/1.5 system-ui, -apple-system, Helvetica, Arial, sans-serif; color: #161616; background: #F6F3EC; }
main { max-width: 640px; margin: 0 auto; padding: 16px; box-sizing: border-box; }
h1 { font-size: 26px; line-height: 1.2; margin: 8px 0 12px; }
img { display: block; width: 100%; max-width: 100%; height: auto; border: 1px solid #161616; background: #fff; }
figure { margin: 0 0 24px; }
figcaption { font-size: 16px; margin: 8px 0 0; }
.role { font-weight: 700; }
.notice { border: 2px solid #161616; padding: 12px; background: #fffdf8; }
.button { display: inline-block; min-height: 44px; line-height: 44px; padding: 0 18px; border: 2px solid #161616; background: #fff; color: #161616; font-weight: 700; text-decoration: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
:focus-visible { outline: 3px solid #161616; outline-offset: 3px; }
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>Read on your phone. Pages are in reading order: scroll down to turn the page.</p>
<p><a class="button" href="${pdf}">Download the printable PDF</a></p>
${body}
</main>
</body>
</html>`;
}
