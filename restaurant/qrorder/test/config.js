"use strict";
/* =============================================================================
   PUBLIC configuration - nothing in this file is secret and nothing here grants access.
   (The Supabase "anon" key is designed to be public; Row Level Security in the database
    decides what it can do. NEVER put the service_role key anywhere in this project.)

   ONE Supabase project now serves ALL restaurants. A restaurant is selected by the web address:
       customer QR :  /index.html?restaurant=<slug>&table=<no>&k=<token>
       staff login :  /dashboard.html?restaurant=<slug>
       DigiConvo   :  /admin.html
   ============================================================================= */
const CONFIG = Object.freeze({
  APP: Object.freeze({ NAME: "DigiConvo QR Ordering", VERSION: "8.0.0" }),

  SUPABASE: Object.freeze({
    URL: "https://ninecqyodlnzswuootjt.supabase.co",
    ANON_KEY: "sb_publishable_ip47j42iXPXAFadVov-K7A_3igHZfsh"
  }),

  /* Cloudflare Turnstile SITE key (public). Hostnames serving the app must be whitelisted in your
     Cloudflare Turnstile dashboard, and the matching SECRET key must be set in Supabase -> Auth -> Attack Protection.
     For local dev without a domain whitelist, use Cloudflare's test key "1x00000000000000000000AA". */
  TURNSTILE_SITE_KEY: "0x4AAAAAAGQLuZt8RmUdSnq6",

  DASHBOARD: Object.freeze({
    /* auto sign-out after this many idle minutes (0 = never, e.g. for a wall-mounted kitchen screen) */
    IDLE_LOCK_MINUTES: Object.freeze({ owner: 15, chain_owner: 15, admin: 15, captain: 15, staff: 0, kitchen: 0 })
  }),

  CART: Object.freeze({ TTL_HOURS: 8, MAX_QTY: 20 }),

  /* shown in the UI only; the database enforces the real number (private.retention_days()) */
  RETENTION_DAYS_FALLBACK: 0
});
