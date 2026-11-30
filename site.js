"use strict";
const DIGICONVO_WA = "919424739009";

function waLink(msg) {
  return `https://wa.me/${DIGICONVO_WA}?text=${encodeURIComponent(msg)}`;
}

function showBrandFallback(img) {
  img.style.display = "none";
  const fb = img.nextElementSibling;
  if (fb && fb.classList.contains("brand-fallback")) {
    fb.style.display = "inline-flex";
  }
}

function initBrandFallbacks() {
  document.querySelectorAll("img.brand-logo").forEach((img) => {
    if (img.dataset.fallbackBound) return;
    img.dataset.fallbackBound = "1";
    img.addEventListener("error", () => showBrandFallback(img));
    if (img.complete && img.naturalWidth === 0) {
      showBrandFallback(img);
    }
  });
}

// Run immediately so already-failed logo.png swaps before/at first paint
initBrandFallbacks();
window.addEventListener("load", initBrandFallbacks);

document.addEventListener("DOMContentLoaded", () => {
  initBrandFallbacks();

  // Mobile menu toggle
  const nav = document.getElementById("siteNav");
  const btn = document.getElementById("menuToggle");
  if (nav && btn) {
    const setMenuOpen = (isOpen) => {
      nav.classList.toggle("open", isOpen);
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      btn.textContent = isOpen ? "✕" : "☰";
    };

    btn.addEventListener("click", () => {
      setMenuOpen(!nav.classList.contains("open"));
    });

    nav.querySelectorAll(".nav-links a, .nav-cta a").forEach((link) => {
      link.addEventListener("click", () => setMenuOpen(false));
    });

    document.addEventListener("click", (e) => {
      if (nav.classList.contains("open") && !nav.contains(e.target)) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("open")) {
        setMenuOpen(false);
        btn.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760 && nav.classList.contains("open")) {
        setMenuOpen(false);
      }
    });
  }

  // Pricing page tab switcher
  const tabBtns = Array.from(document.querySelectorAll("[data-pricing-tab]"));
  if (tabBtns.length) {
    const activateTab = (target) => {
      const hasTarget = tabBtns.some((b) => b.dataset.pricingTab === target);
      if (!hasTarget) return;
      tabBtns.forEach((x) => {
        const isSelected = x.dataset.pricingTab === target;
        x.classList.toggle("active", isSelected);
        x.setAttribute("aria-selected", isSelected ? "true" : "false");
        x.setAttribute("tabindex", isSelected ? "0" : "-1");
      });
      document.querySelectorAll("[data-pricing-panel]").forEach((p) => {
        p.classList.toggle("hidden", p.dataset.pricingPanel !== target);
      });
    };

    tabBtns.forEach((b, idx) => {
      b.addEventListener("click", () => activateTab(b.dataset.pricingTab));
      b.addEventListener("keydown", (e) => {
        let nextIdx = -1;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabBtns.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = tabBtns.length - 1;
        if (nextIdx !== -1) {
          e.preventDefault();
          tabBtns[nextIdx].focus();
          activateTab(tabBtns[nextIdx].dataset.pricingTab);
        }
      });
    });

    const syncTabFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const queryTab = params.get("tab");
      const hashTab = window.location.hash.replace(/^#/, "");
      if (queryTab === "clinics" || queryTab === "restaurants") {
        activateTab(queryTab);
      } else if (hashTab === "clinics" || hashTab === "restaurants") {
        activateTab(hashTab);
      }
    };

    syncTabFromUrl();
    window.addEventListener("hashchange", syncTabFromUrl);
  }

  // Contact page WhatsApp demo form
  const form = document.getElementById("waDemoForm");
  if (form) {
    const nameInput = document.getElementById("cName");
    const bizInput = document.getElementById("cBiz");
    const cityInput = document.getElementById("cCity");
    const productSelect = document.getElementById("cProduct");
    const planSelect = document.getElementById("cPlan");

    [nameInput, bizInput, cityInput].forEach((input) => {
      if (input) {
        input.addEventListener("input", () => input.setCustomValidity(""));
      }
    });

    if (productSelect && planSelect) {
      const allPlanOptions = Array.from(planSelect.querySelectorAll("option")).map((opt) => ({
        value: opt.value,
        text: opt.textContent,
        product: opt.dataset.product || ""
      }));

      const syncPlanOptions = () => {
        const selectedProduct = productSelect.value;
        const matching = allPlanOptions.filter((opt) => !opt.product || opt.product === selectedProduct);
        const currentVal = planSelect.value;
        planSelect.innerHTML = "";
        matching.forEach((opt) => {
          const el = document.createElement("option");
          el.value = opt.value;
          el.textContent = opt.text;
          if (opt.product) el.dataset.product = opt.product;
          planSelect.appendChild(el);
        });
        if (matching.some((opt) => opt.value === currentVal)) {
          planSelect.value = currentVal;
        }
      };

      productSelect.addEventListener("change", syncPlanOptions);
      syncPlanOptions();
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const requiredFields = [
        { el: nameInput, label: "your name" },
        { el: bizInput, label: "your restaurant or clinic name" },
        { el: cityInput, label: "your city" }
      ];
      for (const field of requiredFields) {
        if (!field.el) continue;
        const trimmed = field.el.value.trim();
        if (!trimmed) {
          field.el.setCustomValidity(`Please enter ${field.label}.`);
          field.el.reportValidity();
          field.el.focus();
          return;
        }
        field.el.value = trimmed;
      }

      const name = nameInput.value;
      const biz = bizInput.value;
      const city = cityInput.value;
      const product = productSelect ? productSelect.value : "";
      const plan = planSelect ? planSelect.value : "";
      const msg = `Hi DigiConvo Team! I'm ${name} from ${biz} (${city}). I'd like a live demo of ${product} (${plan}).`;
      const url = waLink(msg);

      let statusEl = document.getElementById("waFormStatus");
      if (!statusEl) {
        statusEl = document.createElement("p");
        statusEl.id = "waFormStatus";
        statusEl.className = "form-status";
        statusEl.setAttribute("role", "status");
        form.appendChild(statusEl);
      }
      statusEl.innerHTML = 'WhatsApp didn\'t open automatically? <a target="_blank" rel="noopener noreferrer">Tap here to open WhatsApp chat →</a>';
      const fallbackLink = statusEl.querySelector("a");
      if (fallbackLink) fallbackLink.href = url;

      const popup = window.open(url, "_blank", "noopener,noreferrer");
      if (!popup) {
        window.location.href = url;
      }
    });
  }
});
