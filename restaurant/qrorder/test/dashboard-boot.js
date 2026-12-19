(function () {
  var KEY = "digiconvo_saved_restaurant";
  var SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
  var params = new URLSearchParams(location.search);
  if (params.get("reset") === "1") {
    try { localStorage.removeItem(KEY); } catch (_) {}
  }

  function validSlug(v) {
    var s = String(v || "").trim().toLowerCase();
    return SLUG_RE.test(s) ? s : "";
  }

  var fromUrl = validSlug(params.get("restaurant"));
  if (fromUrl) {
    try { localStorage.setItem(KEY, fromUrl); } catch (_) {}
    return;
  }
  if (params.get("restaurant")) {
    try { localStorage.removeItem(KEY); } catch (_) {}
  }

  var saved = "";
  try { saved = validSlug(localStorage.getItem(KEY)); } catch (_) {}
  if (saved) {
    params.set("restaurant", saved);
    params.delete("reset");
    location.replace("dashboard.html?" + params.toString());
    return;
  }
  try { localStorage.removeItem(KEY); } catch (_) {}

  window.addEventListener("DOMContentLoaded", function () {
    var box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:999999;background:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;";
    box.innerHTML =
      '<div style="background:#fff;width:100%;max-width:380px;border-radius:18px;padding:26px;box-shadow:0 16px 40px rgba(15,23,42,.12);text-align:center;">' +
        '<h2 style="margin:0 0 8px;color:#0f172a;font-size:22px;">DigiConvo POS</h2>' +
        '<p style="margin:0 0 18px;color:#475569;font-size:14px;">Enter your Restaurant ID (or paste your DigiConvo dashboard link) once to connect this device.</p>' +
        '<input id="dc-slug-in" type="text" placeholder="e.g. my-cafe" style="width:100%;box-sizing:border-box;padding:12px 14px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:15px;margin-bottom:8px;" />' +
        '<div id="dc-slug-err" style="min-height:18px;color:#b91c1c;font-size:13px;margin-bottom:10px;"></div>' +
        '<button id="dc-slug-go" type="button" style="width:100%;padding:13px;border:0;border-radius:10px;background:#0284c7;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">Open Dashboard</button>' +
      "</div>";
    document.body.appendChild(box);

    var inp = document.getElementById("dc-slug-in");
    var err = document.getElementById("dc-slug-err");
    function submitSlug() {
      var val = (inp.value || "").trim();
      if (val.includes("restaurant=")) {
        try { val = new URL(val).searchParams.get("restaurant") || val; }
        catch (_) { val = val.split("restaurant=")[1].split("&")[0]; }
      }
      var slug = validSlug(val);
      if (!slug) {
        err.textContent = "Enter a valid Restaurant ID (3-40 lowercase letters, numbers, or hyphens).";
        inp.focus();
        return;
      }
      try { localStorage.setItem(KEY, slug); } catch (_) {}
      params.set("restaurant", slug);
      params.delete("reset");
      location.replace("dashboard.html?" + params.toString());
    }
    document.getElementById("dc-slug-go").onclick = submitSlug;
    inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); submitSlug(); } });
    inp.focus();
  });
})();
