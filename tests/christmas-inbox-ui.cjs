const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");
const base = "http://127.0.0.1:" + (process.env.CDF_DEMO_PORT || 4391) + "/";
const screenshots = process.env.CDF_CAPTURE_DIR;
const capture = async (page, name) => {
  if (screenshots) await page.screenshot({ path: require("node:path").join(screenshots, name + ".png") });
};

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext({ viewport: { width: 2560, height: 1440 }, locale: "en-PH" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "?holiday=1");
    const bell = page.locator("#inboxButton"), panel = page.locator("#inboxPanel");
    const count = page.locator("#inboxCount");
    await bell.waitFor();
    await page.locator(".inbox-dot").waitFor();
    await page.waitForFunction(() => document.querySelector("#list .entry")?.getAnimations({ subtree: true }).every(a => a.playState !== "pending"));
    await page.waitForTimeout(260);
    await capture(page, "cdf-navidad-despues");
    await bell.click();
    await panel.waitFor();
    await panel.getByRole("button", { name: /New request/ }).waitFor();
    await page.waitForTimeout(200);
    await capture(page, "cdf-notificaciones");
    const initial = Number(await count.textContent());
    assert(initial >= 5);
    await panel.getByRole("button", { name: /New order/ }).click();
    await page.locator(".sheet").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".sheet").waitFor({ state: "hidden" });
    await bell.click();
    assert.equal(Number(await count.textContent()), initial - 1);
    await panel.getByRole("button", { name: "Unread", exact: true }).click();
    assert.equal(await panel.locator(".inbox-item").count(), initial - 1);
    await panel.getByRole("button", { name: "Mark all as read" }).click();
    assert.equal(await panel.locator(".inbox-item").count(), 0);
    assert.match(await panel.innerText(), /caught up/);
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    await page.reload();
    await bell.click();
    await panel.getByRole("button", { name: /New request/ }).waitFor();
    assert.equal(await count.textContent(), "0");
    assert.equal(await panel.locator(".inbox-item").count(), initial);
    await page.mouse.click(500, 400);
    await panel.waitFor({ state: "hidden" });
    const order = await page.evaluate(() => __orders.find(o => o.num === "0124"));
    await page.evaluate(order => {
      const row = { ...order, delivery: "Delivered", updated_at: new Date().toISOString() };
      for (let i = 0; i < 2; i++) window.__realtime({ eventType: "UPDATE", old: order, new: row });
    }, order);
    assert(await bell.locator(".inbox-dot").isVisible());
    await bell.click();
    assert.equal(await count.textContent(), "1");
    await page.evaluate(order => {
      const created_at = new Date().toISOString();
      const request = { ...__requests[0], id: "demo-live-request", ref: 43, created_at };
      window.__realtimeRequest({ eventType: "INSERT", new: request });
      window.__realtimeMsg({ new: { id: "demo-live-message", order_id: order.id, author_email: "ana@example.com",
        body: "Local fixture only", created_at } });
    }, order);
    await page.waitForFunction(() => document.querySelector("#inboxCount").textContent === "3");
    await panel.getByRole("button", { name: /R43/ }).waitFor();
    await panel.getByRole("button", { name: /R42/ }).click();
    await page.locator(".sheet").waitFor();
    assert(await page.locator("#requestsView").isVisible());
    await page.keyboard.press("Escape");
    await page.locator(".sheet").waitFor({ state: "hidden" });
    for (const tab of ["Chat", "Stats", "Team", "Orders"]) {
      await page.locator("#tab" + tab).click();
      await bell.waitFor();
    }
    await page.locator("#accountBtn").click();
    await page.locator('#account [data-goto="prefs"]').click();
    await page.locator("#seasonSelect").selectOption("standard");
    assert.equal(await page.locator("body.christmas").count(), 0);
    assert(!(await page.locator(".christmas-scene").isVisible()));
    await page.keyboard.press("Escape");
    await bell.waitFor();
    await page.waitForTimeout(200);
    await capture(page, "cdf-navidad-desactivada");
    await page.reload();
    await bell.waitFor();
    assert.equal(await page.locator("body.christmas").count(), 0);
    assert.deepEqual(errors, []);
    console.log("ok desktop: global bell, event deduplication, read persistence, routing, Escape, outside click and theme toggle");

    for (const role of ["vendor", "carrier"]) {
      const staff = await page.context().newPage();
      staff.setDefaultTimeout(8000);
      await staff.goto(base + "?role=" + role);
      await staff.locator("#inboxButton").waitFor();
      await staff.waitForFunction(() => S.loaded);
      const visible = await staff.evaluate(() => {
        const myOrder = { ...S.orders[0], id: "my-audit-order", date: S.sel, status: "Ready", delivery: "In transit",
          vendor_email: isFlorist() ? S.me.email : "other@example.com",
          carrier_email: isCarrier() ? S.me.email : null };
        for (const [id, own] of [["my-audit-order", true], ["another-audit-order", false]]) {
          const row = { ...myOrder, id, vendor_email: own ? myOrder.vendor_email : "other@example.com",
            carrier_email: own ? myOrder.carrier_email : "other@example.com" };
          applyChange({ eventType: "UPDATE", old: {}, new: row });
        }
        addInboxItem("request", "demo-request-42", "test", new Date().toISOString());
        return { mine: inboxItems.some(i => i.target === "my-audit-order"), other: inboxItems.some(i => i.target === "another-audit-order"),
          request: inboxItems.some(i => i.kind === "request"), admin: inboxItems.some(i => i.kind === "new") };
      });
      assert.deepEqual(visible, { mine: true, other: false, request: false, admin: false });
      await staff.close();
    }
    console.log("ok role isolation: florist and driver get their own assignments only; admin history stays separate");

    for (const [name, profile] of [["ios", devices["iPhone 13"]], ["android", devices["Pixel 7"]]]) {
      const mobile = await browser.newPage({ ...profile, locale: "en-PH", reducedMotion: "reduce" });
      await mobile.goto(base + "?holiday=1");
      await mobile.locator("#inboxButton").click();
      await mobile.locator("#inboxPanel").waitFor();
      const metrics = await mobile.evaluate(() => {
        const bounds = document.querySelector("#inboxPanel").getBoundingClientRect();
        return { inside: bounds.left >= 0 && bounds.right <= innerWidth,
          horizontal: document.documentElement.scrollWidth === innerWidth,
          snow: getComputedStyle(document.querySelector(".christmas-flake")).animationName };
      });
      assert.deepEqual(metrics, { inside: true, horizontal: true, snow: "christmas-drift" });
      await mobile.evaluate(() => { savePref("cdf-motion", "reduced"); applyPrefs(); });
      assert.equal(await mobile.locator(".christmas-flake").first().evaluate(el => getComputedStyle(el).animationName), "none");
      if (name === "ios") {
        await mobile.waitForTimeout(220);
        await capture(mobile, "cdf-notificaciones-movil");
      }
      await mobile.close();
    }
    console.log("ok mobile: iPhone and Android viewport/touch emulation, popover bounds and reduced motion");

    // Keep the mock backend but use the actual release feature flags, without seeding the inbox.
    const sandbox = { window: {} };
    require("node:vm").runInNewContext(require("node:fs").readFileSync(require("node:path").join(__dirname, "../config.js"), "utf8"), sandbox);
    const releaseConfig = sandbox.window.CDF_CONFIG;
    const release = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-PH" });
    await release.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname === "/config.js") return route.fulfill({ contentType: "text/javascript",
        body: "window.CDF_CONFIG = " + JSON.stringify({ url: new URL(base).origin, anonKey: "demo", bucket: "cdf-fotos",
          features: releaseConfig.features, season: releaseConfig.season }) });
      if (url.pathname === "/__mock.js") {
        const response = await route.fetch();
        return route.fulfill({ response, body: (await response.text()) +
          '\nwindow.__orders.push({...window.__orders[0], id:"future-order", num:"0999", date:"2099-12-31", updated_at:new Date().toISOString(), photo_path:null});' });
      }
      if (url.pathname === "/") {
        const response = await route.fetch();
        return route.fulfill({ response, body: (await response.text()).replace("window.__notificationDemo=true", "window.__notificationDemo=false") });
      }
      return route.continue();
    });
    const shipping = await release.newPage();
    shipping.setDefaultTimeout(8000);
    await shipping.goto(base + "?holiday=0");
    await shipping.waitForFunction(() => S.loaded && typeof window.__realtime === "function");
    const releaseBell = shipping.locator("#inboxButton"), releaseInbox = shipping.locator("#inboxPanel");
    await releaseBell.click();
    await releaseInbox.getByText(/caught up/).waitFor();
    await shipping.keyboard.press("Escape");
    await shipping.evaluate(() => window.__realtime({ eventType: "INSERT", new: __orders[0] }));
    await releaseBell.locator(".inbox-dot").waitFor();
    await releaseBell.click();
    await releaseInbox.getByRole("button", { name: /New order/ }).waitFor();
    assert.equal(await shipping.locator(".o-driver").count(), 0);
    await shipping.keyboard.press("Escape");
    assert.equal(await shipping.evaluate(() => byId("future-order")), undefined);
    await shipping.evaluate(() => window.__realtime({ eventType: "INSERT", new: __orders.find(order => order.id === "future-order") }));
    await releaseBell.click();
    await releaseInbox.getByRole("button", { name: /#0999/ }).click();
    await shipping.locator(".sheet").waitFor();
    assert.match(await shipping.locator(".sheet").innerText(), /0999/);
    assert.equal(await shipping.locator("#f-date").inputValue(), "2099-12-31");
    await shipping.reload();
    await shipping.waitForFunction(() => S.loaded && inboxOrders.has("future-order") && inboxOrders.get("future-order") !== undefined);
    await releaseBell.click();
    const futureNotice = releaseInbox.getByRole("button", { name: /#0999/ });
    await futureNotice.waitFor();
    assert(!await futureNotice.evaluate(button => button.classList.contains("unread")));
    await shipping.evaluate(() => { window.__orders = __orders.filter(order => order.id !== "future-order"); });
    await futureNotice.click();
    await futureNotice.waitFor({ state: "detached" });
    assert.equal(await shipping.locator(".sheet").count(), 0);
    assert.equal(await shipping.evaluate(() => byId("future-order")), undefined);
    await release.close();
    console.log("ok release flags: the inbox starts empty, receives a live event and keeps off-calendar order alerts after reloading, and works with tracking and drivers disabled");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
