// Reveal a thank-you note after a visitor genuinely reads the full Privacy Policy.
// Zero network requests, zero cookies, zero localStorage.
(() => {
  const article = document.querySelector(".policy-layout article");
  if (!article) return;

  const headings = [...article.querySelectorAll("h2[id]")];
  const tail = article.lastElementChild;
  if (!headings.length || !tail) return;

  const MIN_READ_MS = 45000;
  const seen = new Set();
  const targets = [...headings];
  if (!targets.includes(tail)) targets.push(tail);

  let visibleMs = 0;
  let visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  let revealed = false;
  let timerId = null;

  const elapsedVisibleMs = () =>
    visibleMs + (visibleSince === null ? 0 : Math.max(0, Date.now() - visibleSince));

  const inViewport = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  };

  const markVisibleTargets = () => {
    if (document.visibilityState !== "visible") return;
    for (const el of targets) {
      if (inViewport(el)) seen.add(el);
    }
  };

  const buildNote = () => {
    const box = document.createElement("aside");
    box.id = "privacy-reader-note";
    box.className = "policy-reader-note";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");

    const eyebrow = document.createElement("p");
    eyebrow.className = "policy-eyebrow";
    eyebrow.textContent = "Thank you for reading";

    const heading = document.createElement("h3");
    heading.textContent = "You actually read the whole privacy policy.";

    const offer = document.createElement("p");
    offer.textContent =
      "Most people scroll straight past this page. As a thank you for reading Krotri\u2019s privacy policy from start to finish, you\u2019ve earned one free month of service on a new yearly Krotri subscription\u2014stacking on top of all other discounts.";

    const claim = document.createElement("p");
    claim.append("To claim it, email ");
    const link = document.createElement("a");
    link.href =
      "mailto:support@krotri.com?subject=Privacy%20policy%20reader%20%E2%80%94%20free%20month";
    link.textContent = "support@krotri.com";
    claim.append(
      link,
      " when you start a new yearly subscription and mention that you read the privacy policy in full."
    );

    box.append(eyebrow, heading, offer, claim);
    return box;
  };

  let observer = null;

  const cleanup = () => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };

  const maybeReveal = () => {
    if (revealed) return;
    if (seen.size < targets.length) return;
    if (elapsedVisibleMs() < MIN_READ_MS) return;

    revealed = true;
    cleanup();
    article.append(buildNote());
  };

  const onScroll = () => {
    markVisibleTargets();
    maybeReveal();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      if (visibleSince === null) visibleSince = Date.now();
      markVisibleTargets();
      maybeReveal();
    } else if (visibleSince !== null) {
      visibleMs += Math.max(0, Date.now() - visibleSince);
      visibleSince = null;
    }
  };

  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        if (document.visibilityState !== "visible") return;
        for (const entry of entries) {
          if (entry.isIntersecting) seen.add(entry.target);
        }
        maybeReveal();
      },
      { threshold: 0.1 }
    );
    for (const el of targets) observer.observe(el);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  timerId = window.setInterval(maybeReveal, 1000);

  markVisibleTargets();
})();
