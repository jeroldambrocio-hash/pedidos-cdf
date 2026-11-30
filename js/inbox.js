/* Personal inbox preview using the events and access already available to this session. */
const inboxEnabled = () => window.CDF_CONFIG.features?.notificationCenter === true && typeof inboxPanel.showPopover === "function";
const inboxLimit = 160, inboxLifetime = 30 * 864e5;
const inboxKinds = {
  new: ["orders", "ncNew", "ncNewDesc"],
  request: ["inbox", "ncRequest", "ncRequestDesc"],
  message: ["chatBubble", "ncMessage", "ncMessageDesc"],
  assigned: ["user", "ncAssigned", "ncAssignedDesc"],
  attention: ["alert", "ncAttention", "ncAttentionDesc"],
  delivered: ["deliveredPackage", "ncDelivered", "ncDeliveredDesc"],
  transit: ["truck", "ncTransit", "ncTransitDesc"],
};
let inboxKey = "", inboxItems = [], inboxFilter = "all", inboxStorageError = false, inboxView;
const inboxMobile = matchMedia("(max-width: 860px)");
const inboxButton = el("button", { id: "inboxButton", class: "btn icon icon-tool inbox-trigger", type: "button",
  "aria-label": t("notifications"), "aria-expanded": "false", popovertarget: "inboxPanel", title: t("notifications") },
  icon("bell"), el("i", { class: "inbox-dot", "aria-hidden": "true", hidden: true }));
const inboxCount = el("span", { class: "count neutral", id: "inboxCount", "aria-live": "polite" });
const inboxList = el("div", { class: "inbox-list", id: "inboxList" });
const inboxMark = el("button", { type: "button", class: "linkish", "data-i18n": "ncMarkAll", onclick: () => {
  for (const item of inboxItems) if (inboxTarget(item)) item.read = true;
  saveInbox(); paintInbox();
}}, t("ncMarkAll"));
const inboxTabs = el("div", { class: "seg inbox-tabs", role: "group", "aria-label": t("notifications") },
  ...[["all", "ncAll"], ["unread", "ncUnread"]].map(([filter, label]) => el("button", { type: "button",
    "data-inbox-filter": filter, "data-i18n": label, onclick: () => { inboxFilter = filter; paintInbox(); } }, t(label))));
const inboxPanel = el("section", { id: "inboxPanel", class: "inbox-panel", popover: "auto", "aria-labelledby": "inboxTitle" },
  el("header", { class: "inbox-head" },
    el("h2", { id: "inboxTitle" }, el("span", { "data-i18n": "notifications" }, t("notifications")), inboxCount), inboxMark),
  inboxTabs, inboxList);
document.body.append(inboxPanel);

function inboxTarget(item) {
  if (item.kind === "request") return reqOn() ? RQ.list.find((request) => request.id === item.target) : null;
  if (item.kind === "message") {
    if (item.target === TEAM) return CH.on ? { id: TEAM } : null;
    if (CH.directs.has(item.target)) return CH.directs.get(item.target);
  }
  return S.orders.find((order) => order.id === item.target && inScope(order) && (isAdmin() || (isFlorist() && order.vendor_email === S.me.email) || (isCarrier() && order.carrier_email === S.me.email)));
}
function syncInboxAccount() {
  const key = inboxEnabled() && S.me && S.uid ? "cdf-inbox-v1:" + S.uid + ":" + S.me.email : "";
  if (key === inboxKey) return;
  inboxKey = key; inboxItems = []; inboxFilter = "all"; inboxStorageError = false;
  if (key) readInbox();
}
function readInbox() {
  try {
    const saved = JSON.parse(localStorage.getItem(inboxKey) || "[]");
    inboxItems = Array.isArray(saved) ? saved.filter((item) => item && Object.hasOwn(inboxKinds, item.kind) &&
      typeof item.target === "string" && typeof item.key === "string" && Number.isFinite(item.at) &&
      item.at >= Date.now() - inboxLifetime).slice(0, inboxLimit) : [];
  } catch { inboxStorageError = true; }
}
function saveInbox() {
  try { localStorage.setItem(inboxKey, JSON.stringify(inboxItems)); }
  catch { inboxStorageError = true; }
}
function inboxRelative(at) {
  const minutes = Math.max(0, Math.floor((Date.now() - at) / 60000));
  if (!minutes) return t("reqJustNow");
  const format = new Intl.RelativeTimeFormat(locale(), { numeric: "auto", style: "short" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 1440) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / 1440), "day");
}
function positionInbox() {
  const anchor = inboxButton.getBoundingClientRect();
  inboxPanel.style.insetInlineEnd = Math.max(8, innerWidth - anchor.right) + "px";
  inboxPanel.style.top = Math.max(8, anchor.bottom + 8) + "px";
}
function closeInbox() {
  if (typeof inboxPanel.hidePopover === "function" && inboxPanel.matches(":popover-open")) inboxPanel.hidePopover();
}
function placeInbox(view = inboxView) {
  inboxView = view;
  syncInboxAccount();
  const section = view && $(view);
  if (!inboxKey || !section?.classList.contains("page")) {
    closeInbox(); inboxButton.remove(); return;
  }
  closeInbox();
  const slot = inboxMobile.matches ? $("header") :
    section.querySelector(".day-tools,.stats-head,#addForm > h2");
  if (slot) slot.append(inboxButton);
  paintInbox();
}
function paintInbox() {
  syncInboxAccount();
  if (!inboxKey) return;
  const entries = inboxItems.map((item) => [item, inboxTarget(item)]).filter(([, target]) => target);
  const unread = entries.filter(([item]) => !item.read).length;
  inboxButton.querySelector(".inbox-dot").hidden = !unread;
  inboxButton.setAttribute("aria-label", t("notifications") + (unread ? " · " + t("ncUnreadCount", { n: unread }) : ""));
  inboxCount.textContent = String(unread);
  inboxMark.disabled = !unread;
  for (const button of inboxTabs.children) button.setAttribute("aria-pressed", String(button.dataset.inboxFilter === inboxFilter));
  if (!inboxPanel.matches(":popover-open")) return;
  const visible = entries.filter(([item]) => inboxFilter === "all" || !item.read);
  const focusKey = inboxList.contains(document.activeElement) ? document.activeElement.dataset.inboxKey : "";
  const status = inboxStorageError ? t("ncStorageError") : S.loadError && !S.loaded ? t("ncLoadError") : !S.loaded ? t("ncLoading") : "";
  fill(inboxList,
    status ? el("p", { class: "inbox-empty", role: "status" }, status) : null,
    !status && !visible.length ? el("p", { class: "inbox-empty" }, t("ncEmpty")) : null,
    ...visible.map(([item, target]) => {
      const [glyph, title, desc] = inboxKinds[item.kind];
      const reference = item.kind === "request" ? reqRef(target) : target.num ? "#" + target.num : "";
      return el("button", { class: "inbox-item" + (!item.read ? " unread" : ""), type: "button", "data-inbox-key": item.key,
        onclick: () => {
          if (!inboxTarget(item)) { paintInbox(); return; }
          item.read = true; saveInbox(); closeInbox(); paintInbox();
          if (item.kind === "request") { setTab("requests"); openRequest(target); }
          else if (item.kind === "message") openThread(item.target);
          else openOrder(target);
        }
      }, el("span", { class: "inbox-glyph" }, icon(glyph)),
      el("span", { class: "inbox-copy" }, el("b", {}, t(title)),
        el("span", {}, (reference ? reference + " · " : "") + t(desc)),
        el("small", {}, inboxRelative(item.at))),
      !item.read ? el("span", { class: "inbox-unread", "aria-label": t("ncUnread") }) : null);
    }));
  if (focusKey) ([...inboxList.querySelectorAll("button")].find((button) => button.dataset.inboxKey === focusKey) ||
    inboxTabs.querySelector('[aria-pressed="true"]'))?.focus({ preventScroll: true });
}
function addInboxItem(kind, target, identity, timestamp) {
  syncInboxAccount();
  if (!inboxKey || !target) return;
  const at = Date.parse(timestamp) || Date.now(), key = kind + ":" + target + ":" + identity;
  if (inboxItems.some((item) => item.key === key) || !inboxTarget({ kind, target })) return;
  inboxItems = [{ key, kind, target, at, read: false }, ...inboxItems.filter((item) => item.at >= Date.now() - inboxLifetime)]
    .sort((a, b) => b.at - a.at).slice(0, inboxLimit);
  saveInbox(); paintInbox();
}
function inboxOrderEvent(payload, prior, row) {
  if (!inboxEnabled() || !row || payload.eventType === "DELETE" || !inScope(row) || row.deleted_at) return;
  const time = row.updated_at || payload.commit_timestamp;
  const old = prior || payload.old || {};
  let kind;
  if (payload.eventType === "INSERT" && isAdmin()) kind = "new";
  else if (row.vendor_email && row.vendor_email !== old.vendor_email && (isAdmin() || row.vendor_email === S.me?.email)) kind = "assigned";
  else if (row.carrier_email && row.carrier_email !== old.carrier_email && (isAdmin() || row.carrier_email === S.me?.email)) kind = "assigned";
  else if (row.delivery === "Failed" && row.delivery !== old.delivery) kind = "attention";
  else if (row.delivery === "Delivered" && row.delivery !== old.delivery) kind = "delivered";
  else if (row.delivery === "In transit" && row.delivery !== old.delivery) kind = "transit";
  if (kind) addInboxItem(kind, row.id, kind === "new" ? row.id : (time || row.delivery || ""), time);
}
function seedDemoInbox() {
  if (!window.__notificationDemo || !inboxKey || inboxItems.length) return;
  const now = Date.now();
  const seed = (kind, id, minutes) => { if (id) addInboxItem(kind, id, "demo", new Date(now - minutes * 60000).toISOString()); };
  if (isAdmin()) {
    seed("new", S.orders.find((order) => order.num === "0124")?.id, 0);
    seed("request", RQ.list[0]?.id, 4);
  }
  seed("message", CH.msgs.find((message) => message.order_id && message.author_email !== S.me.email)?.order_id, 7);
  seed("attention", S.orders.find((order) => order.delivery === "Failed")?.id, 12);
  seed("delivered", S.orders.find((order) => order.delivery === "Delivered")?.id, 30);
}
inboxPanel.addEventListener("beforetoggle", (event) => {
  if (event.newState === "open") positionInbox();
});
inboxPanel.addEventListener("toggle", () => {
  const open = inboxPanel.matches(":popover-open");
  inboxButton.setAttribute("aria-expanded", String(open));
  if (open) { paintInbox(); inboxTabs.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); }
});
inboxMobile.addEventListener("change", () => placeInbox());
window.addEventListener("resize", () => { if (inboxKey && inboxPanel.matches(":popover-open")) positionInbox(); });
window.addEventListener("storage", (event) => { if (inboxKey && event.key === inboxKey) { readInbox(); paintInbox(); } });
document.addEventListener("langchange", () => { inboxButton.title = t("notifications"); inboxTabs.setAttribute("aria-label", t("notifications")); paintInbox(); });
