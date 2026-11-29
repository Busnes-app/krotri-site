// Mark the rail tab for the last section whose top has passed 45% of the viewport,
// or the last section once the page is scrolled to the bottom.
const nav = document.querySelector(".rail-tabs");
if (nav) {
  const tabs = [...nav.children].filter((tab) => tab.hash);
  const sections = tabs.map((tab) => document.getElementById(tab.hash.slice(1)));
  let marked;
  const mark = () => {
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    let index = atEnd ? sections.length - 1 : -1;
    if (!atEnd) sections.forEach((section, i) => {
      if (section && section.getBoundingClientRect().top <= innerHeight * 0.45) index = i;
    });
    const tab = tabs[index];
    if (tab === marked) return;
    marked?.removeAttribute("aria-current");
    marked = tab;
    if (!tab) return;
    tab.setAttribute("aria-current", "location");
    // Keep the marked tab in view when the rail is a scrolling strip.
    const gap = tab.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += gap - (nav.clientWidth - tab.clientWidth) / 2;
  };
  addEventListener("scroll", mark, { passive: true });
  addEventListener("resize", mark);
  mark();
}

// A link to a question opens it.
function openTarget(hash) {
  const target = hash.length > 1 && document.getElementById(hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link) openTarget(link.hash);
});
openTarget(location.hash);

// Privacy-preserving local conversion event hooks (zero third-party scripts or cookies).
// Dispatches CustomEvent("zentri:track") on window so an external or consent-gated
// adapter can subscribe later without adding trackers to the static marketing site.
const emitTrack = (eventName, detail = {}) => {
  const payload = { event: eventName, ...detail };
  window.dispatchEvent(new CustomEvent("zentri:track", { detail: payload }));
  return payload;
};
window.zentriTrack = emitTrack;

if (document.body?.dataset.page === "founders") {
  emitTrack("view_founders_page", { path: location.pathname });
}

document.addEventListener("click", (event) => {
  const tracked = event.target.closest("[data-track]");
  if (!tracked) return;
  const name = tracked.dataset.track;
  if (name === "begin_checkout") {
    emitTrack("begin_checkout", {
      plan_tier: tracked.dataset.plan || "",
      billing: tracked.dataset.billing || "annual",
      value: Number(tracked.dataset.value || 0),
      currency: tracked.dataset.currency || "USD",
    });
  } else if (name === "click_live_demo") {
    emitTrack("click_live_demo", { href: tracked.getAttribute("href") || "" });
  } else {
    emitTrack(name);
  }
});

const params = new URLSearchParams(location.search);
if (params.get("checkout") === "complete") {
  emitTrack("purchase_complete", {
    plan_tier: params.get("plan") || "",
    value: Number(params.get("value") || 0),
    currency: params.get("currency") || "USD",
  });
}
