/**
 * Local Stripe test double for the owner pilot browser test. Loopback only; never talks to
 * Stripe. It implements just the endpoints the app calls, a hosted Checkout page with a test
 * billing form, signed webhooks to the real app, and a cancel control for the test runner.
 */
import http from "node:http";
import crypto from "node:crypto";

export const PRICES = {
  price_e2e_monthly_cad: { id: "price_e2e_monthly_cad", amount: 1000, interval: "month" },
  price_e2e_annual_cad: { id: "price_e2e_annual_cad", amount: 10000, interval: "year" },
};

/** Parses Stripe's form encoding, including nested keys like line_items[0][price]. */
export function parseForm(text) {
  const out = {};
  for (const [k, v] of new URLSearchParams(text)) {
    const path = [...k.matchAll(/([^[\]]+)|\[(\d*)\]/g)].map((m) => m[1] ?? m[2]);
    let node = out;
    path.forEach((seg, i) => {
      const last = i === path.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(path[i + 1]);
      if (last) node[seg] = v;
      else {
        if (node[seg] === undefined) node[seg] = nextIsIndex ? [] : {};
        node = node[seg];
      }
    });
  }
  return out;
}

export function startStripeMock({ port, appUrl, webhookSecret, log = () => {} }) {
  const sessions = new Map();
  const subs = new Map();
  const customers = new Map();
  let seq = 0;
  const id = (p) => `${p}_e2e_${Date.now().toString(36)}${(++seq).toString(36)}`;

  function signedWebhook(type, object) {
    const event = { id: id("evt"), object: "event", api_version: "2025-01-01", created: Math.floor(Date.now() / 1000), livemode: false, type, data: { object }, request: null, pending_webhooks: 1 };
    const payload = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const v1 = crypto.createHmac("sha256", webhookSecret).update(`${t}.${payload}`).digest("hex");
    return fetch(`${appUrl}/api/stripe/webhook`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${v1}` }, body: payload }).then(async (r) => ({ status: r.status, body: await r.text() }));
  }

  const json = (res, code, body) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const html = (res, body) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(body);
  };
  const redirect = (res, to) => {
    res.writeHead(303, { location: to });
    res.end();
  };
  const readBody = (req) => new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });

  function priceObject(priceId) {
    const p = PRICES[priceId];
    if (!p) return null;
    return { id: p.id, object: "price", active: true, currency: "cad", unit_amount: p.amount, type: "recurring", recurring: { interval: p.interval, interval_count: 1 }, product: "prod_e2e" };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const p = url.pathname;
    try {
      // ---- Stripe API (what the app calls) ----
      if (req.method === "POST" && p === "/v1/customers") {
        const f = parseForm(await readBody(req));
        const c = { id: id("cus"), object: "customer", email: f.email ?? null, metadata: f.metadata ?? {} };
        customers.set(c.id, c);
        return json(res, 200, c);
      }
      if (req.method === "GET" && p.startsWith("/v1/prices/")) {
        const price = priceObject(decodeURIComponent(p.slice("/v1/prices/".length)));
        return price ? json(res, 200, price) : json(res, 404, { error: { type: "invalid_request_error", message: "No such price" } });
      }
      if (req.method === "POST" && p === "/v1/checkout/sessions") {
        const f = parseForm(await readBody(req));
        const priceId = f.line_items?.[0]?.price;
        if (!priceOk(priceId)) return json(res, 400, { error: { type: "invalid_request_error", message: "Unknown price" } });
        const sid = id("cs");
        const session = {
          id: sid,
          object: "checkout.session",
          mode: f.mode,
          status: "open",
          livemode: false,
          customer: f.customer,
          subscription: null,
          metadata: f.metadata ?? {},
          subscription_data: f.subscription_data ?? {},
          managed_payments: { enabled: f.managed_payments?.enabled === "true" },
          currency: "cad",
          url: `http://127.0.0.1:${port}/checkout/${sid}`,
          success_url: f.success_url,
          cancel_url: f.cancel_url,
          customer_details: null,
          line_items: [{ price: priceId, quantity: 1 }],
          _priceId: priceId,
        };
        sessions.set(sid, session);
        log(`checkout created ${sid} for ${session.metadata.parentId ?? "?"}`);
        return json(res, 200, session);
      }
      if (req.method === "GET" && p.startsWith("/v1/checkout/sessions/")) {
        const s = sessions.get(p.slice("/v1/checkout/sessions/".length));
        return s ? json(res, 200, publicSession(s)) : json(res, 404, { error: { type: "invalid_request_error", message: "No such session" } });
      }
      if (req.method === "GET" && p.startsWith("/v1/subscriptions/")) {
        const s = subs.get(p.slice("/v1/subscriptions/".length));
        return s ? json(res, 200, publicSub(s)) : json(res, 404, { error: { type: "invalid_request_error", message: "No such subscription" } });
      }

      // ---- hosted Checkout page (the browser's view of Stripe) ----
      if (req.method === "GET" && p.startsWith("/checkout/") && !p.includes("/complete") && !p.includes("/cancel")) {
        const s = sessions.get(p.slice("/checkout/".length));
        if (!s) return json(res, 404, { error: "no such checkout" });
        const priceName = s._priceId.includes("annual") ? "CA$100 a year" : "CA$10 a month";
        return html(
          res,
          `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Test Checkout (mock)</title></head><body style="font-family:sans-serif;max-width:560px;margin:40px auto">
<p style="background:#fff3cd;padding:8px">Test mode mock of Stripe Checkout. No real payment.</p>
<h1>Start your free trial</h1><p>${priceName} after 14 days free. Test card only.</p>
<form method="post" action="/checkout/${s.id}/complete">
<label>Billing country <select name="country"><option value="CA" selected>Canada</option><option value="US">United States</option></select></label><br>
<label>Province or state <input name="state" value="ON"></label><br><br>
<button id="start-trial" type="submit">Start free trial</button>
</form>
<form method="get" action="/checkout/${s.id}/cancel" style="margin-top:12px"><button id="cancel-checkout" type="submit">Back without subscribing</button></form>
</body></html>`,
        );
      }
      if (req.method === "POST" && p.startsWith("/checkout/") && p.endsWith("/complete")) {
        const sid = p.slice("/checkout/".length, -"/complete".length);
        const s = sessions.get(sid);
        if (!s) return json(res, 404, {});
        const f = parseForm(await readBody(req));
        const subId = id("sub");
        const trialEnd = Math.floor(Date.now() / 1000) + 14 * 86400;
        const sub = { id: subId, object: "subscription", livemode: false, status: "trialing", customer: s.customer, trial_end: trialEnd, metadata: s.subscription_data?.metadata ?? {}, items: { data: [{ price: priceObject(s._priceId) }] }, created: Math.floor(Date.now() / 1000) };
        subs.set(subId, sub);
        s.subscription = subId;
        s.status = "complete";
        s.customer_details = { address: { country: f.country ?? "CA", state: f.state ?? "ON" } };
        const r = await signedWebhook("checkout.session.completed", publicSession(s));
        log(`checkout completed ${sid}: webhook ${r.status}`);
        return redirect(res, (s.success_url ?? "").replace("{CHECKOUT_SESSION_ID}", sid));
      }
      if (req.method === "GET" && p.startsWith("/checkout/") && p.endsWith("/cancel")) {
        const s = sessions.get(p.slice("/checkout/".length, -"/cancel".length));
        return redirect(res, s?.cancel_url ?? "/start");
      }

      // ---- test-runner control (loopback only; used to cancel a subscription) ----
      if (req.method === "POST" && p.startsWith("/__cancel/")) {
        const sub = subs.get(p.slice("/__cancel/".length));
        if (!sub) return json(res, 404, {});
        sub.status = "canceled";
        const r = await signedWebhook("customer.subscription.deleted", publicSub(sub));
        return json(res, 200, { webhook: r.status });
      }
      if (req.method === "GET" && p === "/__state") {
        return json(res, 200, { sessions: [...sessions.values()].map(publicSession), subscriptions: [...subs.values()].map(publicSub) });
      }
      return json(res, 404, { error: { type: "invalid_request_error", message: "not mocked" } });
    } catch (e) {
      log(`mock error: ${e instanceof Error ? e.message : String(e)}`);
      return json(res, 500, { error: { type: "api_error", message: "mock failure" } });
    }
  });

  function priceOk(priceId) {
    return Boolean(priceId && PRICES[priceId]);
  }
  function publicSession(s) {
    const rest = { ...s };
    delete rest._priceId;
    return rest;
  }
  function publicSub(s) {
    return s;
  }

  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, sessions, subs, close: () => new Promise((r) => server.close(r)) })));
}
