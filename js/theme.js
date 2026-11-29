// Theme switch: follows OS prefers-color-scheme by default; visitor choice persists in localStorage.
(function () {
  const key = "zentri-theme";
  const root = document.documentElement;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  let darkSources = null;
  let manualTheme = null;

  function stored() {
    if (manualTheme) return manualTheme;
    try {
      const value = localStorage.getItem(key);
      return value === "light" || value === "dark" ? value : null;
    } catch {
      return null;
    }
  }

  function current() {
    return stored() || (media.matches ? "dark" : "light");
  }

  function syncThemeColor(theme, isOverride) {
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((meta) => {
      if (!meta.dataset.scheme) {
        meta.dataset.scheme = meta.media.includes("dark") ? "dark" : "light";
      }
      if (!isOverride) {
        meta.media = `(prefers-color-scheme: ${meta.dataset.scheme})`;
      } else {
        meta.media = meta.dataset.scheme === theme ? "all" : "not all";
      }
    });
  }

  function syncPictures(theme, isOverride) {
    if (!darkSources) {
      darkSources = [...document.querySelectorAll('picture source[media="(prefers-color-scheme: dark)"]')];
    }
    darkSources.forEach((source) => {
      source.media = !isOverride ? "(prefers-color-scheme: dark)" : theme === "dark" ? "all" : "not all";
    });
  }

  function apply(theme, isOverride) {
    root.setAttribute("data-theme", theme);
    syncThemeColor(theme, isOverride);
    if (document.readyState !== "loading") {
      syncPictures(theme, isOverride);
    }
    const btn = document.querySelector(".rail-theme");
    if (btn) {
      const isDark = theme === "dark";
      btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      const label = btn.querySelector(".rail-theme-label");
      if (label) label.textContent = isDark ? "Light" : "Dark";
    }
  }

  apply(current(), Boolean(stored()));

  media.addEventListener("change", () => {
    if (!stored()) apply(current(), false);
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      manualTheme = null;
      apply(current(), Boolean(stored()));
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    apply(current(), Boolean(stored()));
    const btn = document.querySelector(".rail-theme");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      manualTheme = next;
      try {
        localStorage.setItem(key, next);
      } catch {}
      apply(next, true);
    });
  });
})();
