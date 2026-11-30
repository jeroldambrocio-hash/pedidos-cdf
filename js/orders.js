// Office view (admin): calendar, filters by status and channel, the day's orders on a timeline,
// search, orders at risk, bulk actions, archiving and the CSV export.

function renderOrders() {
  if (!S.me || S.tab !== "orders") return;
  // Florists and drivers get their own to-do list. A florist also has the calendar, to look ahead at what
  // is assigned to her (the database only ever gives her her own orders); the day's office view is the admin's.
  const florist = isFlorist();
  $("ordersView").classList.toggle("solo", !isStaff() && !florist);
  $("ordersView").classList.toggle("florist", florist);
  if (!isStaff()) { $("completedSlot").replaceChildren(); if (florist) renderCal(); renderAgenda(); renderAttentionPanel([]); return; }
  renderCal(); renderDay(); renderTools();
}

// ---------- calendar ----------
let calShown = null;
function renderCal() {
  const m = S.month, y = m.getFullYear(), mo = m.getMonth();
  $("mLabel").textContent = cap(m.toLocaleDateString(locale(), { month: "long", year: "numeric" }));
  const counts = {};
  for (const o of S.orders) counts[o.date] = (counts[o.date] || 0) + 1;
  const max = Math.max(1, ...Object.values(counts));
  const cal = $("cal"); cal.replaceChildren();
  // The month slides in from the side it came from
  const key = y * 12 + mo;
  if (calShown != null && calShown !== key && !prefersReducedMotion()) { cal.classList.remove("slide-l", "slide-r"); void cal.offsetWidth; cal.classList.add(key > calShown ? "slide-l" : "slide-r"); }
  calShown = key;
  t("dow").forEach((d, i) => cal.append(el("div", { class: "dow" + (i === 6 ? " sun" : ""), "aria-hidden": "true" }, d)));
  const first = new Date(y, mo, 1), start = new Date(y, mo, 1 - ((first.getDay() + 6) % 7));
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = iso(d), n = counts[k] || 0;
    if (i >= 35 && d.getMonth() !== mo) break;
    // The day's load shows as a soft fill in three steps (no colour, so it never competes with the states)
    const level = n ? Math.min(3, Math.ceil((n / max) * 3)) : 0;
    cal.append(el("button", {
      type: "button",
      class: (d.getMonth() !== mo ? "out" : "") + (k === S.today ? " today" : "") + (!S.period && k === S.sel ? " sel" : "") + (S.period && k >= S.period.from && k <= S.period.to ? " in-period" : "") + (level ? " lvl-" + level : ""),
      "aria-label": d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" }) + (n ? ", " + dayCount(n) : ""),
      "aria-current": k === S.sel ? "date" : null, title: n ? dayCount(n) : null,
      onclick: () => { selectDay(k); $("calendarToggle").setAttribute("aria-expanded", "false"); $("calendarBody").classList.remove("expanded"); },
    }, String(d.getDate()), n ? el("span", { class: "calendar-load", "aria-hidden": "true" }, String(n)) : null));
  }
}
function selectDay(k) {
  S.sel = k; S.month = monthOf(k); S.period = null;
  if (!isStaff()) { if (!inRange(k)) loadOrders(); else renderOrders(); return; }
  clearSearch(false);
  if (!inRange(k)) loadOrders(); else { renderCal(); flipDay(); renderTools(); }
}
function shiftMonth(n) {
  S.month = new Date(S.month.getFullYear(), S.month.getMonth() + n, 1);
  const [from, to] = wantedRange();
  if (!S.range || from < S.range[0] || to > S.range[1]) loadOrders(); else renderCal();
}

// ---------- period: the picked day, the next 7 or 30 days, or any dates ----------
const periodLabel = (p) => p.from === p.to ? longDate(p.from) : shortDate(p.from) + " – " + shortDate(p.to);
function setPeriod(p, from, to) {
  if (p === "day") S.period = null;
  else if (p === "custom") {
    from ||= S.period?.from || S.sel; to ||= S.period?.to || addDays(from, 6);
    if (from > to) [from, to] = [to, from];
    S.period = { p, from, to };
  } else S.period = { p, from: S.today, to: addDays(S.today, +p - 1) };
  clearSearch(false);
  if (S.period) S.month = monthOf(S.period.from);
  const [a, b] = wantedRange();
  if (!S.range || a < S.range[0] || b > S.range[1]) loadOrders(); else { renderCal(); flipDay(); renderTools(); }
}
function renderPeriod() {
  const bar = $("periodBar"); if (!bar) return;
  bar.hidden = !isStaff() || !!S.hits;
  const cur = S.period?.p || "day";
  $("periodSeg").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === cur)));
  $("periodDates").hidden = cur !== "custom";
  if (cur === "custom") { $("periodFrom").value = S.period.from; $("periodTo").value = S.period.to; }
  if (!bar.hidden) requestAnimationFrame(() => placePill($("periodSeg")));
}

// ---------- orders at risk ----------
// Today: should already be out (its slot has started and it is still in the studio), or no florist with less
// than three hours to go. Before today: anything not delivered.
function riskOf(o) {
  const st = stepOf(o);
  if (!isOpen(o) || (S.cap.archive && o.archived_at)) return null;
  if (o.date < S.today) return "late";
  if (o.date !== S.today) return null;
  const now = manilaMinutes(), start = slotStart(o.slot);
  // A pickup is on time once it is ready at the shop; a delivery once it has left
  if (isPickup(o) ? st === 0 && now >= start : st <= 1 && now >= start) return isPickup(o) ? "notReadyPickup" : "shouldBeOut";
  if (!o.vendor_email && st === 0 && start - now <= 180) return "noFlorist";
  return null;
}
function attentionOf(o) {
  if (!isOpen(o) || o.archived_at) return null;
  const risk = riskOf(o), step = stepOf(o);
  if (risk) return risk;
  if (step === 0 && !o.vendor_email) return "attentionFlorist";
  if (step === 1 && !isPickup(o) && feature("drivers") && S.cap.carrier && !o.carrier_email) return "attentionCarrier";
  if ((isPickup(o) ? step === 0 : step <= 1) && o.date === S.today && slotStart(o.slot) - manilaMinutes() <= 60) return "attentionSoon";
  return null;
}
function renderRisk() {
  if (!isStaff() || S.tab !== "orders" || S.hits || sheet) return;
  if (S.sel === S.today) renderDay();
}

// ---------- filters: status (with "pending", "no florist" and "at risk") and channel ----------
function filterMatch(o) {
  const f = S.filter;
  if (S.chan && (o.channel || "") !== S.chan) return false;
  if (S.kind && (S.kind === "pickup") !== isPickup(o)) return false;
  if (f == null) return true;
  if (f === "pending") return isOpen(o);
  if (f === "unassigned") return !o.vendor_email;
  if (f === "risk") return !!riskOf(o);
  if (f === "attention") return attentionIds.has(o.id);
  if (f === "completed") return isCompleted(o);
  if (f === 3) return stepOf(o) === 3 && !isCompleted(o);
  return stepOf(o) === f;
}
function setFilter(k) { S.filter = k; flipDay(); }
function setChan(c) { S.chan = c; flipDay(); }
function setKind(k) { S.kind = k; flipDay(); }
// Redraw the day with cards sliding to their new place instead of jumping
const flipDay = () => flip($("list"), renderDay);

const STEP_ICON = ["box", "check", "truck", "check", "alert", "close"];
// The orders the day shows: search hits, or the day plus anything overdue when looking at today
function dayOrders() {
  if (S.hits) return S.hits.slice().sort(byTime);
  if (S.period) {
    const { from, to } = S.period;
    const lateOnes = from <= S.today ? S.orders.filter((o) => o.date < from && isOpen(o)).sort(byTime) : [];
    return [...lateOnes, ...S.orders.filter((o) => o.date >= from && o.date <= to).sort(byTime)];
  }
  const lateOnes = S.sel === S.today ? S.orders.filter((o) => o.date < S.today && isOpen(o)).sort(byTime) : [];
  return [...lateOnes, ...S.orders.filter((o) => o.date === S.sel).sort(byTime)];
}
function renderFilters(day) {
  const box = $("filters"), prev = Object.fromEntries([...box.querySelectorAll("[data-key] .count")].map((c) => [c.parentElement.dataset.key, c.textContent]));
  const focused = box.contains(document.activeElement) ? document.activeElement : null;
  const focusAttr = focused && ["data-key", "data-kind", "data-channel"].find((attr) => focused.hasAttribute(attr));
  const inKind = (o) => !S.kind || (S.kind === "pickup") === isPickup(o);
  const n = (fn) => day.filter((o) => (!S.chan || (o.channel || "") === S.chan) && inKind(o) && fn(o)).length;
  const row = (key, label, glyph, count, color, extra = {}) => {
    const c = el("span", { class: "count" + (color ? "" : " neutral"), style: color ? `background:var(--${color}-solid);color:var(--${color}-on)` : null }, String(count));
    if (prev[String(key)] != null && prev[String(key)] !== String(count)) requestAnimationFrame(() => bump(c));
    return el("button", { class: "filter", type: "button", "data-key": String(key), "aria-pressed": String(S.filter === key), onclick: () => setFilter(S.filter === key ? null : key), ...extra },
      el("span", { style: color ? `color:var(--${color === "all" ? "all-solid" : color})` : "color:var(--faint)" }, icon(glyph)), label, c);
  };
  const risky = n((o) => !!riskOf(o)), unassigned = n((o) => !o.vendor_email);
  fill($("filterStatuses"),
    el("h3", {}, t("statusH")),
    isAdmin() ? row("attention", t("attention"), "alert", n((o) => attentionIds.has(o.id)), "prep") : null,
    row(null, t("allOrders"), "orders", n(() => true), "all"),
    // "Cancelled" only shows up once there is one (or while it is the active filter)
    ...STEPS.map((s, i) => i === CANCELLED && !n((o) => stepOf(o) === i) && S.filter !== i ? null : row(i, stepName(i), STEP_ICON[i], n((o) => stepOf(o) === i && (i !== 3 || !isCompleted(o))), s.k)),
    n(isCompleted) || S.filter === "completed" ? row("completed", t("st_completed"), "check", n(isCompleted), "done") : null,
    !S.hits && risky ? row("risk", t("summaryRisk"), "alert", risky, null) : null,
    unassigned ? row("unassigned", t("summaryUnassigned"), "user", unassigned, null) : null);
  const active = Number(!!S.kind) + Number(!!S.chan);
  const indicator = $("filterActiveCount");
  indicator.hidden = !active;
  indicator.textContent = active ? String(active) : "";
  if (active) indicator.setAttribute("aria-label", t("activeFilters", { n: active }));
  else indicator.removeAttribute("aria-label");
  fill($("filterOptions"),
    // Type (12/11/2026): delivery or pickup, combined with the status and the channel
    ...(S.cap.pickupMode ? [el("h3", { class: "grp" }, t("kindH")),
      ...[["delivery", "truck"], ["pickup", "box"]].map(([k, glyph]) => el("button", { class: "filter kind-filter", type: "button", "data-kind": k, "aria-pressed": String(S.kind === k), onclick: () => setKind(S.kind === k ? null : k) },
        el("span", { style: "color:var(--faint)" }, icon(glyph)), t(k === "pickup" ? "modePickup" : "modeDelivery"),
        el("span", { class: "count neutral" }, String(day.filter((o) => (!S.chan || (o.channel || "") === S.chan) && (k === "pickup") === isPickup(o)).length))))] : []),
    el("h3", { class: "grp" }, t("channelH")),
    ...CHANNELS.map((ch) => {
      const c = el("span", { class: "count neutral" }, String(day.filter((o) => o.channel === ch).length));
      return el("button", { class: "filter chan-filter", type: "button", "data-channel": ch, style: "--cc:" + chanColor(ch), "aria-pressed": String(S.chan === ch), onclick: () => setChan(S.chan === ch ? null : ch) },
        el("span", { class: "chan-logo sm" }, chanMark(ch)), ch, c);
    }));
  if (focusAttr) {
    const replacement = [...box.querySelectorAll("button")].find((button) => button.getAttribute(focusAttr) === focused.getAttribute(focusAttr));
    (replacement || box.querySelector('[data-key="null"]'))?.focus({ preventScroll: true });
  }
  // Phones: the same filters as a select next to the search box
  const sel = $("statusMobile");
  sel.replaceChildren(el("option", { value: "" }, t("allStatuses")), ...STEPS.map((s, i) => el("option", { value: String(i) }, stepName(i))), el("option", { value: "completed" }, t("st_completed")),
    ...(isAdmin() ? [el("option", { value: "attention" }, t("attention"))] : []), el("option", { value: "risk" }, t("summaryRisk")), el("option", { value: "unassigned" }, t("summaryUnassigned")));
  sel.value = S.filter == null ? "" : String(S.filter);
}

// ---------- the day ----------
function renderDay() {
  const searching = !!S.hits, day = dayOrders();
  $("clearSearch").hidden = !searching;
  $("dLabel").textContent = searching ? (S.hitsTitle || t("searchResults")) : S.period ? periodLabel(S.period) : longDate(S.sel);
  renderPeriod();
  $("dSub").textContent = dayCount(day.length) + " · " + t("manila");
  renderAttentionPanel(day);
  renderFilters(day);

  // Summary: small, read-only, one line (dot in the state's colour + number + state)
  const c = (i) => day.filter((o) => stepOf(o) === i).length;
  const items = [[0, "sumPrep"], [1, "sumReady"], [2, "sumTransit"], [3, "sumDone"], ...(c(4) ? [[4, "sumFail"]] : []), ...(c(CANCELLED) ? [[CANCELLED, "sumCancel"]] : [])];
  const sum = $("summary"), sig = items.map(([i]) => c(i)).join(",");
  sum.replaceChildren(...items.map(([i, k]) => el("span", { class: "sum-item", style: `--c:var(--${STEPS[i].k})` }, icon(STEP_ICON[i]), el("b", {}, String(c(i))), " " + t(k))));
  if (sum.dataset.sig && sum.dataset.sig !== sig && !prefersReducedMotion()) sum.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  sum.dataset.sig = sig;

  const box = $("list");
  const completedSlot = $("completedSlot");
  const previousGroup = completedSlot.firstElementChild;
  if (previousGroup && !previousGroup.hasAttribute("data-forced")) completedGroupOpen = previousGroup.open;
  const groupFocused = previousGroup?.firstElementChild === document.activeElement;
  if (!S.selecting) {
    for (const row of completedSlot.querySelectorAll(".completed-row")) {
      if (!row.dataset.bulk) row.open ? expandedCompleted.add(row.dataset.id) : expandedCompleted.delete(row.dataset.id);
    }
  }
  box.replaceChildren();
  completedSlot.replaceChildren();
  box.setAttribute("aria-busy", String(!S.loaded));
  const empty = (title, sub, action) => box.append(el("div", { class: "empty" }, el("img", { src: "/img/emblem.webp", alt: "" }), el("b", {}, title), sub ? el("span", {}, sub) : null, action));
  if (S.loadError && !S.loaded) { empty(t("loadFail"), null, el("button", { class: "btn", type: "button", onclick: () => loadOrders() }, t("retry"))); return; }
  if (!S.loaded) {
    box.append(...[0, 1, 2].map(() => el("div", { class: "skel-card", "aria-hidden": "true" }, el("div", { class: "skel", style: "height:72px" }),
      el("div", { class: "skel-lines" }, el("div", { class: "skel", style: "height:12px;width:30%" }), el("div", { class: "skel", style: "height:16px;width:55%" }), el("div", { class: "skel", style: "height:12px;width:70%" })))));
    return;
  }
  if (!day.length) { empty(t(searching ? "emptySearch" : S.period ? "noOrdersPeriod" : "noOrdersDay"), searching ? null : t("emptyAdmin")); renderBulk(); return; }
  const list = day.filter(filterMatch);
  if (!list.length) { empty(t("noneFiltered"), null, el("button", { class: "btn", type: "button", onclick: () => { S.filter = null; S.chan = null; S.kind = null; flipDay(); $("workspace").focus({ preventScroll: true }); } }, t("showAll"))); renderBulk(); return; }
  const firstDraw=!box.dataset.entered;
  const completed = [];
  for (const o of list) {
    const withDate = searching || !!S.period || o.date !== S.sel;
    if (isCompleted(o)) completed.push(completedEntry(o, withDate));
    else box.append(timelineEntry(o, withDate));
  }
  if (completed.length) {
    const forced = S.selecting || S.filter === "completed";
    const group = el("details", { class: "completed-orders", "data-forced": forced || null },
      el("summary", {}, t("st_completed"), el("span", { class: "count neutral" }, String(completed.length))),
      el("div", { class: "completed-rows" }, ...completed));
    group.open = forced || completedGroupOpen;
    completedSlot.append(group);
    if (groupFocused) group.firstElementChild.focus({ preventScroll: true });
  }
  if(firstDraw){stagger(box);box.dataset.entered="true";}
  renderBulk();
}

// ---------- one order on the timeline ----------
const NEXT_LABEL = { 0: "actReady", 1: "actOut", 2: "actDelivered", 4: "actOutAgain" };
const NEXT_LABEL_PICKUP = { 0: "actReady", 1: "actPickedUp", 4: "actPickedUp" };
function timelineEntry(o, withDate) {
  const [a, z] = String(o.slot || "").split(/\s*-\s*/);
  const fmt = formatSlot12;
  return el("div", { class: "entry", "data-id": o.id },
    el("div", { class: "when", style: `--c:var(--${STEPS[stepOf(o)].k})` }, el("span", {}, withDate ? el("small", {}, shortDate(o.date)) : null, el("b", {}, fmt(a) || o.slot), el("small", {}, fmt(z)))),
    orderCard(o));
}
function completedEntry(o, withDate) {
  const row = el("details", { class: "completed-row", "data-id": o.id },
    el("summary", {},
      el("span", { class: "completed-time" }, (withDate ? shortDate(o.date) + " · " : "") + formatSlot12(o.slot)),
      el("span", { class: "completed-person" }, el("small", {}, "#" + o.num), el("b", {}, o.customer_name || t("noName"))),
      badge(stepOf(o), o)));
  const mountCard = () => {
    if (row.childElementCount === 1) row.append(orderCard(o));
  };
  row.open = expandedCompleted.has(o.id) || S.selecting;
  if (S.selecting) row.dataset.bulk = "true";
  if (row.open) mountCard();
  // Mount before the delegated disclosure animation measures the open row.
  row.firstElementChild.addEventListener("click", () => { if (!row.open) mountCard(); });
  row.addEventListener("toggle", () => { if (row.open) mountCard(); });
  return row;
}
let completedGroupOpen = false;
const expandedCompleted = new Set();
let attentionIds = new Set();

function renderAttentionPanel(day = dayOrders()) {
  const body = $("attentionOrders");
  const groups = new Map();
  const add = (o, reason, action = () => openOrder(o)) => {
    if (!groups.has(o.id)) groups.set(o.id, { o, action, reasons: new Set() });
    groups.get(o.id).reasons.add(reason);
  };
  if (isStaff() && S.tab === "orders") {
    for (const o of day) {
      const reason = attentionOf(o);
      if (reason) add(o, t(reason === "attentionFlorist" ? "gapNoFlorist" : "risk_" + reason));
    }
    if (!S.hits && !S.period) {
      for (const o of S.orders) {
        if (o.missed_on === S.sel && o.date !== S.sel) {
          add(o, t("missedBanner", { n: 1 }) + " · " + shortDate(o.date) + " · " + formatSlot12(o.slot),
            () => { selectDay(o.date); openOrder(o); });
        }
      }
    }
    for (const { o, reasons } of orderGaps()) {
      for (const reason of reasons) add(o, reason);
    }
    for (const c of awayConflicts) {
      const o = S.orders.find((order) => order.id === c.id) || c;
      add(o, memberName(c.vendor_email) + " · " + awayText(c, c.date), () => openConflict(c));
    }
  }
  attentionIds = new Set(groups.keys());
  const focused = body.contains(document.activeElement) ? document.activeElement.dataset.attentionOrder : null;
  body.replaceChildren(...[...groups.values()].map(({ o, reasons, action }) =>
    el("article", { class: "attention-order" },
      el("button", { class: "linkish", type: "button", "data-attention-order": o.id, onclick: action },
        "#" + o.num + (o.customer_name ? " · " + o.customer_name : ""),
        el("small", {}, shortDate(o.date) + (o.slot ? " · " + formatSlot12(o.slot) : ""))),
      el("ul", {}, ...[...reasons].map((reason) => el("li", {}, reason))))));
  if (focused) [...body.querySelectorAll("button")].find((b) => b.dataset.attentionOrder === focused)?.focus();
  updateAttentionVisibility();
}
function updateAttentionVisibility() {
  const count = $("attentionOrders").childElementCount;
  $("attentionCount").textContent = String(count);
  $("attentionCount").hidden = !count;
  $("attentionPanel").hidden = !count && $("notifBanner").hidden;
}
const badge = (i, o) => el("span", { class: "badge s-" + STEPS[i].k }, icon(STEP_ICON[i]), stepName(i, o));
// Pickup: where the customer collects it, instead of an address to deliver to
const pickupLine = (o, cls = "o-addr") => {
  const shop = pickupShop(o);
  const text = shop?.branch ? t("pickupAt", { shop: shop.branch }) : t("pickupNoShop");
  return shop?.address ? el("a", { class: cls, href: mapsUrl(shop.address), target: "_blank", rel: "noopener" }, icon("box"), text)
    : el("span", { class: cls + " note" }, icon("box"), text);
};
const retryTag = (o) => o.attempts > 0 && isOpen(o)
  ? el("span", { class: "tag fail" }, icon("alert"), o.missed_on ? t("retryTag", { n: o.attempts + 1, date: shortDate(o.missed_on) }) : t("retryTagNoDate", { n: o.attempts + 1 })) : null;
// Quick pay from the card: records what is left as one payment (the same server check as the order's payment
// section). Proofs and the method are still added from the details.
async function quickPay(o) {
  const gen = sessionNow();
  const due = dueOf(o);
  if (!(due > 0) || S.pending.has(o.id)) return;
  const ok = await askConfirm(t("quickPayAsk", { num: o.num }), t("quickPayOk"),
    { detail: pricesOn() ? t("quickPayDetail", { sum: paymentPesos(due) }) : t("quickPayDetailHidden") });
  if (stale(gen) || !ok || S.pending.has(o.id)) return;
  S.pending.add(o.id); render();
  try {
    const total = +o.amount;
    const { data, error } = await sb.rpc("cdf_record_payment", { p_order: o.id, p_request: crypto.randomUUID(), p_amount: due,
      p_proofs: [], p_price: total, p_seen_price: total, p_reverses: null, p_reason: "" });
    if (stale(gen)) return;
    if (error || !data) {
      const key = { cdf_payment_above_due: "payAboveDue", cdf_price_changed: "payChangedMeanwhile", cdf_invalid_payment: "payInvalid" }[error?.message];
      if (key) await attachPrices([o]).catch(() => {});
      if (stale(gen)) return;
      throw new Error(t(key || "payRetry"));
    }
    o.amount = data.amount == null ? null : +data.amount; o.paid = data.paid == null ? null : +data.paid;
    invalidateStats();
    upsertLocal(o);
    toast(t("quickPayDone", { num: o.num }), { action: t("details"), onAction: () => { if (!stale(gen)) openOrder(o); } });
  } catch (e) { if (!stale(gen)) toastErr(e.message); }
  finally { if (!stale(gen)) { S.pending.delete(o.id); render(); } }
}
function orderCard(o) {
  const cur = stepOf(o), k = STEPS[cur].k, next = nextOf(o, cur), busy = S.pending.has(o.id), risk = S.filter === "attention" ? attentionOf(o) : riskOf(o);
  const pickup = isPickup(o);
  const phone = intlPhone(o.customer_phone);
  const archived = S.cap.archive && o.archived_at;
  const open = () => openOrder(o);
  // The status badge is also a select: picking a step goes through the same checks as the progress line
  const cancelled = cur === CANCELLED;
  const statusSel = cancelled ? el("span", { class: "badge-sel" }, badge(cur, o)) : el("label", { class: "badge-sel" }, badge(cur, o),
    el("select", { "aria-label": t("status") + " · #" + o.num, disabled: busy || archived, onchange: (e) => { const v = +e.target.value; e.target.value = String(cur); requestStep(o, v); } },
      stepIdsOf(o).map((i) => el("option", { value: String(i), selected: i === cur }, stepName(i, o)))));
  const pick = S.selecting ? el("label", { class: "pick" }, el("input", { type: "checkbox", checked: S.selected.has(o.id), "aria-label": t("selectOrder", { num: o.num }),
    onchange: (e) => { e.target.checked ? S.selected.add(o.id) : S.selected.delete(o.id); card.classList.toggle("picked", e.target.checked); renderBulk(); } })) : null;
  const ride = typeof llRowOf === "function" && !cancelled ? llRowOf(o) : null, due = cancelled ? null : dueOf(o);
  const tags = [cancelled ? el("span", { class: "tag cancel" }, icon("close"), t("cancelledTag")) : null, pickup ? el("span", { class: "tag pickup" }, icon("box"), t("modePickup")) : null, retryTag(o),
    // Lalamove: where the rider is, or that Lalamove dropped it
    ride?.ll_order_id && isOpen(o) ? el("span", { class: "tag " + (llDropped(o) ? "fail" : LL_ACTIVE.has(ride.status) ? "risk" : "") }, icon("truck"), "Lalamove · " + (t("ll_" + ride.status) || ride.status)) : null,
    // Payment: paid, or what is still owed (the amount only when prices are shown on screen)
    due == null ? null : due <= 0 ? el("span", { class: "tag ok" }, icon("paidReceipt"), t("payPaid")) : (isAdmin() && !archived ? el("button", { class: "tag due tag-btn", type: "button", disabled: busy, "aria-label": t("quickPayTap", { num: o.num }), title: t("quickPayOk"), onclick: (e) => { e.stopPropagation(); quickPay(o); } }, icon("clock"), pricesOn() ? t("payDue", { sum: paymentPesos(due) }) : t("payPending")) : el("span", { class: "tag due" }, icon("clock"), pricesOn() ? t("payDue", { sum: paymentPesos(due) }) : t("payPending"))), risk ? el("span", { class: "tag risk" }, icon("clock"), t("risk_" + risk)) : null, archived ? el("span", { class: "tag muted" }, icon("archive"), t("archived")) : null].filter(Boolean);
  const card = el("article", { class: "order k-" + k + (risk ? " at-risk" : "") + (S.selected.has(o.id) ? " picked" : "") + (busy ? " saving" : ""), "data-order": o.id },
    el("div", { class: "o-top" + (pick ? " picking" : "") }, pick,
      el("button", { class: "thumb-btn", type: "button", "aria-label": t("order", { num: o.num }) + " · " + (o.customer_name || t("noName")), onclick: open }, thumb(o)),
      el("div", { class: "o-main" },
        el("div", { class: "o-meta" }, el("span", { class: "no" }, "#" + o.num), chanChip(o.channel), chatChip(o), pricesOn() && o.amount ? el("span", { class: "amt" }, peso(o.amount)) : null),
        el("button", { class: "o-name", type: "button", onclick: open }, o.customer_name || t("noName")),
        floristPicker(o),
        tags.length ? el("div", { class: "o-tags" }, tags) : null,
        el("div", { class: "o-sub" },
          isAdmin() && feature("drivers") && S.cap.carrier && isOpen(o) ? el("span", { class: "o-driver" }, icon("truck"), o.carrier_email ? t(cur === 2 ? "driverOnRoute" : "driverAssigned", { name: memberName(o.carrier_email) }) : t("driverUnassigned")) : null,
          /^\d{7,15}$/.test(phone) ? el("a", { href: "tel:+" + phone }, icon("orderPhone"), phoneNice(phone)) : null,
          pickup ? pickupLine(o) : o.address ? el("a", { class: "o-addr", href: mapsUrl(o.address), target: "_blank", rel: "noopener" }, icon("locationPin"), o.address) : el("span", { class: "note" }, t("noAddress"))),
        cancelled && o.cancel_reason ? el("div", { class: "o-cancel" }, el("b", {}, t("cancelReasonShort")), " " + o.cancel_reason) : null,
        o.card_message || o.notes ? el("div", { class: "o-card" }, icon("giftNote"), o.card_message || o.notes) : null),
      statusSel),
    el("div", { class: "o-bottom" }, stepper(o),
      el("div", { class: "actions" },
        feature("tracking") ? el("button", { class: "btn icon", type: "button", "aria-label": t("notify"), title: t("notify"), onclick: async () => { await openFresh(o); document.querySelector(".sheet #f-link")?.scrollIntoView({ block: "center" }); } }, icon("message")) : null,
        cancelled && isAdmin() && !archived ? el("button", { class: "btn", type: "button", disabled: busy, onclick: () => reinstateOrder(o) }, t("reinstate")) : null,
        cur === 2 && !archived ? el("button", { class: "btn to-fail", type: "button", disabled: busy, onclick: () => missedDialog(o) }, t("actMissed")) : null,
        pickup && cur === 1 && !archived ? el("button", { class: "btn to-fail", type: "button", disabled: busy, onclick: () => requestStep(o, 4) }, t("actNotCollected")) : null,
        cur === 4 && !archived ? el("button", { class: "btn danger", type: "button", disabled: busy, onclick: () => missedDialog(o) }, t("reschedule")) : null,
        next != null && !archived ? el("button", { class: "btn primary to-" + STEPS[next].k, type: "button", disabled: busy, onclick: async () => {
          // Head out (again) with Lalamove set up: book the rider instead of moving the order by hand
          if (next === 2 && typeof llHeadOut === "function" && await llHeadOut(o)) return;
          requestStep(o, next);
        } }, t((pickup ? NEXT_LABEL_PICKUP : NEXT_LABEL)[cur])) : null,
        el("button", { class: "btn", type: "button", onclick: open }, icon("note"), t("details")))));
  return card;
}
// The progress line is the one status control: a tap moves the order, and steps with consequences ask first.
function stepper(o) {
  // A cancelled order shows where it stopped, greyed out and not tappable
  const off = stepOf(o) === CANCELLED, cur = baseStep(o), pickup = isPickup(o);
  // A pickup has three places: Preparing, Ready for pickup, then Picked up (or Not collected)
  const line = pickup ? [0, 1, cur === 4 ? 4 : 3] : [0, 1, 2, cur === 4 ? 4 : 3];
  const idx = Math.max(0, line.indexOf(cur));
  const box = el("div", { class: "steps" + (off ? " off" : "") + (pickup ? " three" : ""), role: "group", "aria-label": t("status") });
  // "Nobody home" takes the last place, after On the way
  line.forEach((s, i) => {
    if (i) box.append(el("span", { class: "link" + (i <= idx ? " on" : "") }));
    box.append(el("button", { type: "button", class: "step" + (i < idx ? " done" : i === idx ? " cur" : ""), "aria-pressed": String(i === idx), "aria-label": stepName(s, o),
      disabled: off || S.pending.has(o.id) || (S.cap.archive && o.archived_at), onclick: () => requestStep(o, s) },
      el("span", { class: "node" }), el("span", { class: "t" }, stepName(s, o))));
  });
  return box;
}
// Change the florist straight from the card (the server emails them when assigned)
function floristPicker(o) {
  const s = el("select", { "aria-label": t("vendor") + " · #" + o.num },
    el("option", { value: "" }, t("unassigned")), ...vendorOptions(o.date, o.vendor_email));
  s.addEventListener("change", async () => {
    const before = o.vendor_email || null, v = s.value || null;
    if (v && !(await okToAssign(v, [o.date]))) { s.value = before || ""; return; }
    const { data, error } = await sb.from("cdf_orders").update({ vendor_email: v }).eq("id", o.id).select().single();
    if (error) { s.value = before || ""; toast(t("saveFail", { msg: error.message }), { type: "error" }); return; }
    upsertLocal(data); render();
    toast(t("assignedTo", { name: v ? memberName(v) : t("unassigned") }), { action: t("undo"), onAction: async () => {
      const r = await sb.from("cdf_orders").update({ vendor_email: before }).eq("id", o.id).select().single();
      if (!r.error) { upsertLocal(r.data); render(); }
    } });
  });
  return el("label", { class: "o-vendor" + (o.vendor_email ? "" : " unset") }, icon("florist"), s);
}

// ---------- bulk actions ----------
function setSelecting(on) {
  S.selecting = on; S.selected.clear();
  $("selectBtn").setAttribute("aria-pressed", String(on));
  renderDay();
}
function renderBulk() {
  const bar = $("bulk");
  const picked = S.orders.concat(S.hits || []).filter((o, i, a) => S.selected.has(o.id) && a.findIndex((x) => x.id === o.id) === i);
  bar.hidden = !S.selecting;
  if (!S.selecting) return;
  const vend = el("select", { class: "input", "aria-label": t("assignFlorist") }, el("option", { value: "" }, t("assignFlorist") + "…"),
    el("option", { value: "-" }, t("unassigned")), ...vendorOptions(picked.map((o) => o.date)));
  vend.onchange = async () => {
    const v = vend.value; if (!v) return;
    if (v !== "-" && !(await okToAssign(v, picked.map((o) => o.date)))) { vend.value = ""; return; }
    bulkUpdate(picked, { vendor_email: v === "-" ? null : v });
  };
  fill(bar, 
    el("span", { class: "num" }, t("nSelected", { n: picked.length })),
    el("button", { class: "btn", type: "button", onclick: () => { [...document.querySelectorAll("#list .entry[data-id], #completedSlot .completed-row[data-id]")].forEach((c) => S.selected.add(c.dataset.id)); renderDay(); } }, t("selectAll")),
    vend,
    el("button", { class: "btn", type: "button", disabled: !picked.some((o) => stepOf(o) === 0), onclick: () => bulkUpdate(picked.filter((o) => stepOf(o) === 0), { status: "Ready", delivery: "-" }) }, t("actReady")),
    S.cap.archive ? el("button", { class: "btn", type: "button", disabled: !picked.length, onclick: () => setArchived(picked, true) }, icon("archive"), t("archive")) : null,
    el("span", { class: "spacer" }),
    el("button", { class: "btn ghost", type: "button", onclick: () => setSelecting(false) }, t("done")));
}
async function bulkUpdate(list, patch) {
  if (!list.length) return;
  const { data, error } = await sb.from("cdf_orders").update(patch).in("id", list.map((o) => o.id)).select();
  if (error) { toast(t("saveFail", { msg: error.message }), { type: "error" }); return; }
  (data || []).forEach(upsertLocal);
  toast(t("bulkDone", { n: list.length }));
  S.selected.clear(); render();
}

// ---------- search across every date (server side, archived included) ----------
let searchT;
function onSearchInput() {
  clearTimeout(searchT);
  S.query = $("q").value.trim(); S.filter = null;
  if (!S.query) { clearSearch(); return; }
  searchT = setTimeout(runSearch, 250);
}
async function runSearch() {
 const q=S.query;if(!q)return;
 const {data,error}=await sb.rpc("cdf_search_orders",{p_query:q.replace(/^#/,"")});
 if(q!==S.query)return;
 if(error){toast(t("searchFailed"),{type:"error"});S.hits=[];S.hitsTitle=t("searchFailed");flipDay();return;}
 S.hits=(data||[]).filter((o)=>!o.deleted_at).slice(0,200);await attachPrices(S.hits);
 if(q!==S.query)return;
 S.hitsTitle=t("searchTitle",{q});if((data||[]).length>200)toast(t("searchLimit"),{type:"info"});flipDay();
}
function clearSearch(draw = true) {
  clearTimeout(searchT);
  $("q").value = ""; S.query = ""; S.hits = null; S.hitsTitle = null;
  if (draw) renderOrders();
}
// Archived orders of the month on screen
async function showArchived() {
  const m = S.month, from = iso(new Date(m.getFullYear(), m.getMonth(), 1)), to = iso(new Date(m.getFullYear(), m.getMonth() + 1, 0));
  let query = sb.from("cdf_orders").select("*").not("archived_at", "is", null).gte("date", from).lte("date", to);
  if (S.cap.trash) query = query.is("deleted_at", null);
  const { data, error } = await query.order("date");
  if (error) { toast(t("loadFail"), { type: "error" }); return; }
  S.hits = data; S.hitsTitle = t("archivedTitle", { month: $("mLabel").textContent }); S.filter = null;
  renderDay();
}

// ---------- sidebar tools: archive delivered, CSV ----------
function renderTools() {
  const box = $("adminTools");
  $("sidebarTools").hidden = !isStaff();
  if (!isStaff()) return;
  const delivered = S.orders.filter((o) => o.delivery === "Delivered" && o.date < S.today);
  fill(box, 
    S.cap.archive
      ? el("button", { class: "btn ghost", type: "button", disabled: !delivered.length, onclick: async () => {
        if (await askConfirm(t("archiveAsk", { n: delivered.length }), t("archive"), { detail: t("archiveHint") })) setArchived(delivered, true);
      } }, icon("archive"), t("archiveDelivered", { n: delivered.length }))
      : null,
    S.cap.archive ? el("button", { class: "btn ghost", type: "button", onclick: showArchived }, icon("archive"), t("seeArchived")) : null,
    S.cap.trash && isAdmin() ? el("button", { class: "btn ghost", type: "button", id: "trashBtn", onclick: () => openTrash() }, icon("trash"), t("trashOpen")) : null,
    el("button", { class: "btn ghost", type: "button", onclick: exportDialog }, icon("download"), t("exportCsv")));
}
// Old callers also respect successful-order retention.
async function purgeDelivered() {
  // Retained for compatibility with old callers: successful orders are never deleted.
  toast(t("retainSuccessful"), { type: "error", ms: 7000 });
}
function exportDialog() {
  const gen = sessionNow();
  const m = S.month;
  const iFrom = el("input", { type: "date", value: iso(new Date(m.getFullYear(), m.getMonth(), 1)) });
  const iTo = el("input", { type: "date", value: iso(new Date(m.getFullYear(), m.getMonth() + 1, 0)) });
  const iArch = el("input", { type: "checkbox", checked: true });
  miniSheet(t("exportTitle"), [el("div", { class: "row2" }, field(t("from"), iFrom), field(t("to"), iTo)),
    S.cap.archive ? checkRow(iArch, t("includeArchived")) : null,
    el("div", { class: "hint" }, t("exportHint"))], t("download"), async () => {
    if (!iFrom.value || !iTo.value || iTo.value < iFrom.value) return t("rangeInvalid");
    if (stale(gen)) return;
    const { data, error } = await allPages(() => {
      let q = sb.from("cdf_orders").select("*", { count: "exact" }).gte("date", iFrom.value).lte("date", iTo.value).order("date").order("id");
      if (S.cap.archive && !iArch.checked) q = q.is("archived_at", null);
      return S.cap.trash ? q.is("deleted_at", null) : q;
    });
    if (stale(gen)) return;
    if (error) return t("loadFail");
    const rows = data.filter((o) => !o.deleted_at);
    await attachPrices(rows);
    if (stale(gen)) return;
    downloadCsv(rows.sort(byTime), `pedidos-cdf_${iFrom.value}_${iTo.value}.csv`);
    await closeSheet(true);
    if (!stale(gen)) toast(t("exported", { n: rows.length }));
  });
}
function downloadCsv(rows, name) {
  const cols = [["num", "orderNum"], ["date", "date"], [(o) => formatSlot12(o.slot), "slot"], ["channel", "channel"], [(o) => stepName(stepOf(o), o), "status"],
    [(o) => memberName(o.vendor_email || ""), "vendor"], ["buyer_name", "buyerName"], ["buyer_phone", "buyerPhone"], ["customer_email", "email"],
    ["customer_name", "customerName"], ["customer_phone", "phone"], ["address", "deliveryAddr"], ["card_message", "cardMsg"], ["notes", "note"],
    ["attempts", "attempts"], ...(pricesOn() ? [["amount", "amount"]] : []), [(o) => (o.cancelled_at ? o.cancel_reason || "1" : ""), "cancelledCol"], [(o) => (o.archived_at ? "1" : ""), "archived"], [(o) => trackUrl(o), "customerLink"]];
  // A cell a spreadsheet could read as a formula (also behind leading tabs, spaces or other control
  // characters) gets an apostrophe; any comma, quote, semicolon or line break (CR or LF) is quoted.
  const cell = (v) => { const raw = String(v ?? ""); const s = /^[\s\x00-\x1f]*[=+@-]|^[\t\r]/.test(raw) ? "\'" + raw : raw; return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [cols.map(([, h]) => cell(t(h))).join(","), ...rows.map((o) => cols.map(([c]) => cell(typeof c === "function" ? c(o) : o[c])).join(","))];
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
