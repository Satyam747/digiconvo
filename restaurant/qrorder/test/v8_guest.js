"use strict";
/* =============================================================================
   v8_guest.js - Additive v8.0 Guest Experience on top of v7 dark/gold theme
   Preserves 100% of v7 customer.css, Offer Carousel, Dish Lightbox & Half/Full pills!
   Adds:
     * Floating Waiter Call / Water / Bill Bell on menu.html
     * Smart 5-Star Review Router on success.html (4-5★ -> Google Maps, 1-3★ -> Manager)
   ============================================================================= */
(function () {
  window.addEventListener("DOMContentLoaded", () => {
    const page = location.pathname.split("/").pop() || "index.html";

    const isMenu = document.body.classList.contains("page-menu") || page === "menu.html";
    const isSuccess = document.body.classList.contains("page-success") || page === "success.html";

    // Call Staff handler on menu.html (docked cleanly in sticky bar — zero floating overlap)
    if (isMenu) {
      const btn = document.getElementById("callStaffBtn");
      if (btn) {
        let callBusy = false;
        btn.addEventListener("click", async () => {
          if (callBusy || typeof R === "undefined" || !R || !R.id) return;
          callBusy = true;
          btn.disabled = true;
          try {
            let choice = "waiter";
            const hasSess = !!(await getSession());
            let callCaptchaPromise = null;
            const id = await Dialog.open({
              title: "Call staff",
              body: `<p class="dlgText">What does your table need?</p>
                <select id="v8CallType" class="dlgInput">
                  <option value="waiter">Call Waiter</option>
                  <option value="water">Request Water</option>
                  <option value="bill">Bring Bill</option>
                  <option value="clean">Clean Table</option>
                </select>
                ${!hasSess ? `<div id="v8CallCaptcha" class="captchaBox" style="margin-top:10px;"></div>` : ""}`,
              buttons: [{ id: "cancel", label: "Cancel" }, { id: "call", label: "Notify Staff", kind: "primaryButton" }],
              onOpen() {
                if (!hasSess && typeof Captcha !== "undefined") {
                  const box = document.getElementById("v8CallCaptcha");
                  if (box) callCaptchaPromise = Captcha.render(box, () => {});
                }
              },
              async onClick(btnId) {
                if (btnId !== "call") return;
                choice = document.getElementById("v8CallType").value;
                if (!hasSess && typeof ensureGuestSession === "function") {
                  if (callCaptchaPromise && !(await callCaptchaPromise)) {
                    const box = document.getElementById("v8CallCaptcha");
                    if (box) callCaptchaPromise = Captcha.render(box, () => {});
                  }
                  try { await ensureGuestSession(callCaptchaPromise); }
                  catch (err) { return { error: (err && err.message) || "Verification failed. Please retry." }; }
                }
              }
            });
            if (id !== "call") return;
            const gObj = typeof Guest !== "undefined" && Guest.get ? Guest.get() : null;
            const tbl = (gObj && gObj.table) || new URLSearchParams(location.search).get("table") || "Table";
            const tok = (gObj && gObj.token) || new URLSearchParams(location.search).get("k") || new URLSearchParams(location.search).get("m") || null;
            try {
              const res = await rpc("v8_call_waiter", { p_restaurant: R.id, p_table: String(tbl), p_call_type: choice.trim().toLowerCase(), p_token: tok });
              if (res && res.ok === false) { showToast(res.message || "Could not notify staff.", "error"); return; }
              showToast((res && res.message) || "Staff notified!", "success");
            } catch (e) {
              showToast((e && e.message) || "Could not notify staff.", "error");
            }
          } finally {
            callBusy = false;
            btn.disabled = false;
          }
        });
      }
    }

    // Smart 5-Star Review Router on success.html
    if (isSuccess) {
      const container = document.querySelector(".page-success .container");
      if (!container) return;
      const box = document.createElement("div");
      box.id = "v8ReviewBox";
      box.hidden = true;
      box.style.cssText = "margin:16px 0;background:var(--bg-card,#ffffff);border:1px solid var(--border-col,#e5dfd3);border-radius:16px;padding:16px;text-align:center;color:var(--text-main,#18181b);box-shadow:0 2px 10px rgba(15,23,42,.04);";
      box.innerHTML = `
        <div style="font-size:13.5px;font-weight:700;color:var(--primary,#9a6b2f);margin-bottom:8px;">Enjoying your meal? Tap to rate us:</div>
        <div id="v8Stars" role="group" aria-label="Rate your dining experience" style="display:inline-flex;gap:6px;">
          ${[1,2,3,4,5].map((s) => `<button type="button" data-star="${s}" aria-label="Rate ${s} out of 5 stars" style="background:none;border:0;font-size:28px;line-height:1;padding:6px;min-width:44px;min-height:44px;cursor:pointer;">⭐</button>`).join("")}
        </div>
        <div id="v8RateMsg" style="font-size:12px;color:#57534e;margin-top:6px;"></div>`;
      const keepOpen = document.getElementById("keepOpen");
      if (keepOpen && keepOpen.parentElement === container) container.insertBefore(box, keepOpen);
      else container.appendChild(box);
      let ratingBusy = false;
      box.querySelectorAll("[data-star]").forEach((st) => {
        st.addEventListener("click", async () => {
          if (ratingBusy || typeof R === "undefined" || !R || !R.id) return;
          const stars = Number(st.dataset.star);
          let comment = "";
          if (stars <= 3) {
            const p = await Dialog.prompt({
              title: "Help us improve",
              label: "We're sorry! Tell the manager what we can improve right away:",
              multiline: true,
              maxlength: 500
            });
            if (p === null) return;
            comment = p;
          }
          const oid = document.body.dataset.selectedOrderId || null;
          const rateMsg = document.getElementById("v8RateMsg");
          ratingBusy = true;
          try {
            const res = await rpc("v8_submit_feedback", { p_restaurant: R.id, p_order_id: oid, p_rating: stars, p_comment: comment });
            const safeRev = res && res.review_link && typeof safeUrl === "function" ? safeUrl(res.review_link) : "";
            if (res && res.route_to_google && safeRev) {
              rateMsg.innerHTML = `Thank you for the feedback! <a href="${esc(safeRev)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary,#c5a880);text-decoration:underline;font-weight:700;">Tap here to open Google Reviews &rarr;</a>`;
              try { window.open(safeRev, "_blank", "noopener,noreferrer"); } catch (_) {}
            } else if (res && res.ok === false) {
              showToast(res.message || "Could not submit feedback.", "error");
            } else {
              rateMsg.textContent = "Thank you! Your feedback has been sent directly to the manager.";
            }
          } catch (e) {
            showToast((e && e.message) || "Could not submit feedback.", "error");
          } finally {
            ratingBusy = false;
          }
        });
      });
    }
  });
})();
