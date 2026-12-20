/*
=========================================================
CLINICOS SAAS v11.1 - SHARED CORE ENGINE (common.js)
- 34-RPC Enterprise Bridge (Multi-User Staff + HQ RBAC)
- Egress-Safe Adaptive Poller & Static Metadata Caching
- Offline/Reconnecting Watcher & Service Worker Registration
- Safe SVG CAPTCHA Sanitizer & Session TTL Storage
- Clinical UI Helpers (SVG Icon Library, Audit Chips, Modals)
- Free Browser Voice-to-Text (en-IN / hi-IN) & Queued TV Voice Calling
- Complete Print Suite (NMC Rx, Multi-Item Fee Receipt with
  Balance Due, Lab Req, MCI Reg 1.3.3 Certificate, 80mm Token
  Slip, ISO-Verified SVG A4 QR Poster, Shift-Wise EOD Cash Report)
- Broadcast Banner Renderer, WhatsApp (wa.me) & Formula-Safe CSV Export
=========================================================
*/
"use strict";

const THEME_PRESETS = {
    ocean:   { primary: "#0f4c81", primaryDark: "#0a355c", accent: "#0284c7", bgSoft: "#eef5fb" },
    emerald: { primary: "#047857", primaryDark: "#065f46", accent: "#059669", bgSoft: "#ecfdf5" },
    indigo:  { primary: "#3730a3", primaryDark: "#312e81", accent: "#4f46e5", bgSoft: "#eef2ff" },
    rose:    { primary: "#9f1239", primaryDark: "#881337", accent: "#be123c", bgSoft: "#fff1f2" },
    slate:   { primary: "#1e293b", primaryDark: "#0f172a", accent: "#334155", bgSoft: "#f8fafc" }
};

const SPECIALTY_PRESETS = {
    general: { label: "General Medicine / OPD", fields: [
        { key: "bp", label: "BP (mmHg)", placeholder: "120/80" },
        { key: "pulse", label: "Pulse (/min)", placeholder: "78" },
        { key: "temp", label: "Temp (°F)", placeholder: "98.6" },
        { key: "spo2", label: "SpO2 (%)", placeholder: "99%" },
        { key: "weight", label: "Weight (kg)", placeholder: "65" }
    ]},
    eye: { label: "Ophthalmology / Eye Clinic", fields: [
        { key: "va_od", label: "Vision OD (R)", placeholder: "6/6" },
        { key: "va_os", label: "Vision OS (L)", placeholder: "6/9" },
        { key: "iop_od", label: "IOP OD (mmHg)", placeholder: "14" },
        { key: "iop_os", label: "IOP OS (mmHg)", placeholder: "15" },
        { key: "ar_note", label: "AR / Glass Power", placeholder: "-1.00 DS" }
    ]},
    dental: { label: "Dental Clinic", fields: [
        { key: "tooth_no", label: "Tooth No.", placeholder: "UR6 / 16" },
        { key: "bp", label: "BP (mmHg)", placeholder: "120/80" },
        { key: "sugar", label: "RBS (mg/dL)", placeholder: "110" },
        { key: "swelling", label: "Swelling/Pain", placeholder: "Mild" }
    ]},
    pediatrics: { label: "Pediatrics / Child Care", fields: [
        { key: "weight", label: "Weight (kg)", placeholder: "12.5" },
        { key: "height", label: "Height (cm)", placeholder: "88" },
        { key: "temp", label: "Temp (°F)", placeholder: "99.4" },
        { key: "spo2", label: "SpO2 (%)", placeholder: "99%" },
        { key: "vaccine", label: "Vaccination Due", placeholder: "DPT Booster" }
    ]},
    gynecology: { label: "Gynecology & Obstetrics", fields: [
        { key: "lmp", label: "LMP Date", placeholder: "DD/MM/YYYY" },
        { key: "bp", label: "BP (mmHg)", placeholder: "118/76" },
        { key: "weight", label: "Weight (kg)", placeholder: "58" },
        { key: "hb", label: "Hb (g/dL)", placeholder: "11.5" }
    ]},
    orthopedics: { label: "Orthopedics", fields: [
        { key: "site", label: "Affected Site", placeholder: "Right Knee" },
        { key: "pain_score", label: "Pain (1-10)", placeholder: "6/10" },
        { key: "xray", label: "X-Ray / MRI", placeholder: "Brought / Advised" },
        { key: "bp", label: "BP (mmHg)", placeholder: "124/80" }
    ]},
    dermatology: { label: "Dermatology / Skin", fields: [
        { key: "area", label: "Affected Area", placeholder: "Face / Forearms" },
        { key: "duration", label: "Duration", placeholder: "2 weeks" },
        { key: "itching", label: "Itching/Scaling", placeholder: "Moderate" }
    ]},
    cardiology: { label: "Cardiology", fields: [
        { key: "bp", label: "BP (mmHg)", placeholder: "136/86" },
        { key: "pulse", label: "Pulse (/min)", placeholder: "74" },
        { key: "spo2", label: "SpO2 (%)", placeholder: "98%" },
        { key: "ecg", label: "ECG Status", placeholder: "NSR" }
    ]},
    ent: { label: "ENT Clinic", fields: [
        { key: "side", label: "Ear/Nose/Throat", placeholder: "Right Ear" },
        { key: "temp", label: "Temp (°F)", placeholder: "98.6" },
        { key: "bp", label: "BP (mmHg)", placeholder: "120/80" }
    ]},
    custom: { label: "Custom Specialty", fields: [
        { key: "note_1", label: "Observation 1", placeholder: "Enter value" },
        { key: "note_2", label: "Observation 2", placeholder: "Enter value" },
        { key: "bp", label: "BP (mmHg)", placeholder: "120/80" }
    ]}
};

const DOSAGE_CHIPS = [
    { label: "1-0-1 (BD)", val: "1-0-1" },
    { label: "1-1-1 (TDS)", val: "1-1-1" },
    { label: "1-0-0 (OD Morning)", val: "1-0-0" },
    { label: "0-0-1 (HS Night)", val: "0-0-1" },
    { label: "SOS (ज़रूरत पर)", val: "SOS" },
    { label: "After Food / खाने के बाद", val: "After Food (खाने के बाद)" },
    { label: "Before Food / खाने से पहले", val: "Before Food (खाने से पहले)" },
    { label: "With Warm Water / गुनगुने पानी से", val: "With Warm Water (गुनगुने पानी से)" }
];

const INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu & Kashmir", "Jharkhand", "Karnataka",
    "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Chandigarh"
];

const DOCTOR_SPECIALTIES = [
    "General Physician", "Family Medicine", "Pediatrics", "Obstetrics & Gynecology",
    "Ophthalmology", "ENT", "Dermatology", "Orthopedics", "Cardiology", "Diabetology",
    "Dental Surgery", "Pulmonology", "Neurology", "Psychiatry", "Physiotherapy",
    "Ayurveda (BAMS)", "Homeopathy (BHMS)", "General Surgery", "Urology", "Gastroenterology"
];

const VISIT_PURPOSES = [
    "Consultation", "Follow-Up", "Report Review", "Procedure / Dressing",
    "Vaccination", "Health Checkup", "Medical Certificate", "Emergency"
];

const REFERRAL_SOURCES = [
    "Walk-in", "Old Patient / Recall", "Doctor Referral", "Google Maps / Search",
    "Justdial / Practo", "Friend / Family", "Camp / Corporate"
];

const DISCOUNT_REASONS = [
    "", "Senior Citizen", "Staff / Family", "Doctor Courtesy",
    "Follow-Up Adjustment", "BPL / Concession", "Package / Camp"
];

const PHARMACY_CATEGORIES = [
    "Tablet", "Capsule", "Syrup", "Injection", "Drops", "Ointment", "Inhaler", "Powder", "Surgical", "Other"
];

const SCHEDULE_TYPES = [
    { value: "OTC", label: "OTC (Over the Counter)" },
    { value: "H", label: "Schedule H (Rx Required)" },
    { value: "H1", label: "Schedule H1 (Strict Register)" },
    { value: "X", label: "Schedule X (Restricted)" }
];

const LAB_CATEGORIES = [
    "Hematology", "Biochemistry", "Serology & Immunology", "Endocrinology / Hormones",
    "Pathology / Urine & Stool", "Microbiology", "Cardiology (ECG/Echo)",
    "Radiology & Imaging", "Histopathology", "Other"
];

const LAB_SAMPLE_TYPES = [
    "EDTA Blood", "Serum / Plain Tube", "Fluoride Plasma", "Citrate Plasma",
    "Urine", "Stool", "Swab", "Sputum", "No Sample (Imaging)", "Other"
];

const LAB_CONTAINER_COLORS = {
    "Lavender": "#7c3aed",
    "Red/Yellow": "#dc2626",
    "Grey": "#64748b",
    "Blue": "#2563eb",
    "Sterile Cup": "#d97706",
    "None": "#cbd5e1"
};

function hasHospitalModule(clinic, mod = "pharmacy") {
    if (!clinic) return false;
    const pf = clinic.plan_features || {};
    const key = mod === "lab" ? "lab_module" : "pharmacy_module";
    if (Object.prototype.hasOwnProperty.call(pf, key)) return Boolean(pf[key]);
    return clinic.plan_tier === "hospital";
}

function estimatePrescribedQty(dosageStr, durationStr, medName = "") {
    const nm = String(medName || "").toLowerCase();
    if (/\b(syrup|susp|drops|eye drop|ear drop|ointment|cream|gel|inhaler|spray|sachet|powder|lotion|solution|infusion)\b/i.test(nm)) {
        return 1;
    }
    const d = String(dosageStr || "").toUpperCase();
    let perDay = 1;
    const dashMatch = d.match(/\b(\d)-(\d)-(\d)(?:-(\d))?\b/);
    if (dashMatch) {
        const s = Number(dashMatch[1]) + Number(dashMatch[2]) + Number(dashMatch[3]) + Number(dashMatch[4] || 0);
        perDay = s > 0 ? s : 1;
    } else if (/\bQID\b|4 TIMES/i.test(d)) perDay = 4;
    else if (/\bTDS\b|THRICE|3 TIMES/i.test(d)) perDay = 3;
    else if (/\bBD\b|TWICE|2 TIMES/i.test(d)) perDay = 2;
    else if (/\bOD\b|\bHS\b|ONCE|NIGHT|MORNING|\bSOS\b|\bSTAT\b/i.test(d)) perDay = 1;

    const dur = String(durationStr || "").toLowerCase();
    let days = 1;
    const numMatch = dur.match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
        const n = Number(numMatch[1]);
        if (/month|mo\b/.test(dur)) days = Math.round(n * 30);
        else if (/week|wk/.test(dur)) days = Math.round(n * 7);
        else days = Math.round(n);
    }
    if (/\bSTAT\b/i.test(d) || /\bSOS\b/i.test(d)) return Math.max(1, Math.min(days, 10));
    return Math.max(1, Math.min(perDay * Math.max(days, 1), 180));
}

function evaluateLabValue(valStr, param) {
    const raw = String(valStr ?? "").trim();
    if (!raw || !param) return "normal";
    const num = Number(raw);
    if (Number.isFinite(num)) {
        if (param.critical_low !== undefined && param.critical_low !== null && param.critical_low !== "" && num <= Number(param.critical_low)) return "critical";
        if (param.critical_high !== undefined && param.critical_high !== null && param.critical_high !== "" && num >= Number(param.critical_high)) return "critical";
        if (param.ref_low !== undefined && param.ref_low !== null && param.ref_low !== "" && num < Number(param.ref_low)) return "low";
        if (param.ref_high !== undefined && param.ref_high !== null && param.ref_high !== "" && num > Number(param.ref_high)) return "high";
        return "normal";
    }
    if (/\b(positive|reactive|detected|present|abnormal|critical)\b/i.test(raw) && !/\b(non[- ]?reactive|negative|absent|not detected)\b/i.test(raw)) {
        return "high";
    }
    return "normal";
}

const ALLERGY_CHIPS = [
    "NKDA (No Known Allergies)", "Penicillin / Amoxycillin", "Sulfa Drugs",
    "NSAIDs / Painkillers", "Aspirin", "Cephalosporins", "Latex / Adhesive"
];

const CHRONIC_CHIPS = [
    "Hypertension (HTN)", "Diabetes (T2DM)", "Asthma / COPD",
    "Thyroid Disorder", "CAD / Heart Disease", "CKD / Renal"
];

const RX_FREQUENCIES = [
    "1-0-1 (Twice Daily)", "1-1-1 (Thrice Daily)", "1-0-0 (Once Morning)",
    "0-0-1 (Once Night)", "0-1-0 (Once Afternoon)", "1-1-1-1 (QID)",
    "SOS (As Needed)", "STAT (Single Dose)", "1 drop 4 times/day",
    "1 drop 2 times/day", "2 puffs SOS", "Apply Thinly BD"
];

const RX_TIMINGS = [
    "After Food (खाने के बाद)", "Before Food (खाने से पहले)",
    "Empty Stomach (खाली पेट)", "At Bedtime (रात को सोते समय)",
    "With Breakfast", "With Warm Water (गुनगुने पानी से)",
    "External / Topical Only"
];

const RX_DURATIONS = [
    "1 day", "3 days", "5 days", "7 days", "10 days",
    "14 days", "15 days", "30 days (1 Month)", "Continue Regularly", "SOS"
];

const OPD_COMPLAINT_CHIPS = [
    "Fever", "Cough & Cold", "Sore Throat", "Body Ache / Fatigue", "Headache",
    "Acidity / Gastritis", "Abdominal Pain", "Loose Motions", "Joint / Back Pain",
    "Skin Rash / Itching", "BP / Sugar Check", "Follow-Up Review"
];

const LAB_PANEL_CHIPS = [
    "CBC", "CRP", "ESR", "LFT", "KFT / Creatinine", "Lipid Profile", "HbA1c",
    "FBS / PPBS", "RBS", "TSH / Thyroid Profile", "Urine R/M", "Dengue NS1 / IgM",
    "Malaria Antigen", "X-Ray Chest PA", "ECG (12-Lead)", "USG Whole Abdomen"
];

const ADVICE_CHIPS = [
    "Plenty of oral fluids & rest",
    "Avoid cold, oily & spicy food",
    "Complete full course of medicines",
    "Warm saline gargles 3 times daily",
    "Monitor BP / Blood Sugar regularly",
    "Review immediately if fever/pain persists >48h"
];

const WEEKDAY_LABELS = [
    { id: "0", short: "Sun", label: "Sunday" },
    { id: "1", short: "Mon", label: "Monday" },
    { id: "2", short: "Tue", label: "Tuesday" },
    { id: "3", short: "Wed", label: "Wednesday" },
    { id: "4", short: "Thu", label: "Thursday" },
    { id: "5", short: "Fri", label: "Friday" },
    { id: "6", short: "Sat", label: "Saturday" }
];

function buildSelectOptions(items, selectedVal = "", blankLabel = null) {
    const sel = String(selectedVal ?? "").trim();
    const out = [];
    if (blankLabel !== null) out.push(`<option value="">${escapeHTML(blankLabel)}</option>`);
    (items || []).forEach((it) => {
        const val = typeof it === "object" ? String(it.value ?? "") : String(it);
        const lbl = typeof it === "object" ? String(it.label ?? val) : String(it);
        if (!val && blankLabel !== null) return;
        out.push(`<option value="${escapeHTML(val)}"${val.toLowerCase() === sel.toLowerCase() ? " selected" : ""}>${escapeHTML(lbl)}</option>`);
    });
    if (sel && !(items || []).some((it) => String(typeof it === "object" ? it.value : it).toLowerCase() === sel.toLowerCase())) {
        out.push(`<option value="${escapeHTML(sel)}" selected>${escapeHTML(sel)}</option>`);
    }
    return out.join("");
}

function appendChipValue(inputEl, chipText, separator = ", ") {
    if (!inputEl) return;
    const chip = String(chipText || "").trim();
    if (!chip) return;
    if (/^NKDA/i.test(chip)) {
        inputEl.value = "NKDA";
        inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        return;
    }
    const existing = String(inputEl.value || "").split(/[,\n]+/).map((s) => s.trim()).filter((s) => s && !/^NKDA/i.test(s));
    if (!existing.some((s) => s.toLowerCase() === chip.toLowerCase())) {
        existing.push(chip);
    }
    inputEl.value = existing.join(separator);
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
}

function analyzeVitals(vitalsJson) {
    const v = (vitalsJson && typeof vitalsJson === "object") ? vitalsJson : {};
    const items = [];
    let abnormalCount = 0;
    let bmi = null;
    if (v.bp) {
        const m = String(v.bp).match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
        let flag = "ok";
        if (m) {
            const sys = Number(m[1]), dia = Number(m[2]);
            if (sys >= 140 || dia >= 90) flag = "high";
            else if (sys < 90 || dia < 60) flag = "low";
        }
        if (flag !== "ok") abnormalCount++;
        items.push({ key: "bp", label: "BP", value: `${v.bp} mmHg`, flag });
    }
    if (v.pulse !== undefined && String(v.pulse).trim() !== "") {
        const p = parseFloat(v.pulse);
        const flag = Number.isFinite(p) ? (p > 100 ? "high" : p < 55 ? "low" : "ok") : "ok";
        if (flag !== "ok") abnormalCount++;
        items.push({ key: "pulse", label: "Pulse", value: `${v.pulse}/min`, flag });
    }
    if (v.temp !== undefined && String(v.temp).trim() !== "") {
        const t = parseFloat(v.temp);
        const flag = Number.isFinite(t) ? (t >= 99.5 ? "high" : t < 96.5 ? "low" : "ok") : "ok";
        if (flag !== "ok") abnormalCount++;
        items.push({ key: "temp", label: "Temp", value: `${v.temp}°F`, flag });
    }
    if (v.spo2 !== undefined && String(v.spo2).trim() !== "") {
        const s = parseFloat(v.spo2);
        const flag = Number.isFinite(s) && s < 94 ? "low" : "ok";
        if (flag !== "ok") abnormalCount++;
        items.push({ key: "spo2", label: "SpO2", value: String(v.spo2).includes("%") ? String(v.spo2) : `${v.spo2}%`, flag });
    }
    const wt = parseFloat(v.weight), ht = parseFloat(v.height);
    if (Number.isFinite(wt) && wt > 0) {
        items.push({ key: "weight", label: "Wt", value: `${wt} kg`, flag: "ok" });
        if (Number.isFinite(ht) && ht > 40) {
            const hm = ht / 100;
            bmi = (wt / (hm * hm)).toFixed(1);
            const bNum = Number(bmi);
            const bFlag = bNum >= 30 ? "high" : bNum < 18.5 ? "low" : "ok";
            if (bFlag !== "ok") abnormalCount++;
            items.push({ key: "bmi", label: "BMI", value: bmi, flag: bFlag });
        }
    }
    const skipKeys = new Set(["bp", "pulse", "temp", "spo2", "weight", "height"]);
    Object.entries(v).forEach(([k, val]) => {
        if (!skipKeys.has(k) && String(val || "").trim() !== "") {
            items.push({ key: k, label: k.replace(/_/g, " ").toUpperCase(), value: String(val), flag: "ok" });
        }
    });
    return { items, abnormalCount, bmi };
}

function checkAllergyMatch(allergiesStr, medName) {
    const aRaw = String(allergiesStr || "").toLowerCase().trim();
    const mRaw = String(medName || "").toLowerCase().trim();
    if (!aRaw || !mRaw || /nkda|none|no known/i.test(aRaw)) return null;
    const crossClasses = [
        { trigger: ["penicillin", "amoxycillin", "amoxicillin", "ampicillin", "beta-lactam"], meds: ["amoxy", "amoxi", "ampicillin", "augmentin", "cloxacillin", "piperacillin", "penicillin"] },
        { trigger: ["sulfa", "sulfonamide", "cotrimoxazole"], meds: ["sulfa", "cotrimoxazole", "bactrim", "septran", "dapsone"] },
        { trigger: ["nsaid", "painkiller", "diclofenac", "ibuprofen", "aceclofenac"], meds: ["ibuprofen", "diclofenac", "aceclofenac", "zerodol", "combiflam", "ketorolac", "naproxen", "piroxicam", "nimesulide"] },
        { trigger: ["aspirin", "salicylate"], meds: ["aspirin", "ecosprin", "disprin"] },
        { trigger: ["cephalosporin", "cefixime", "ceftriaxone", "cefuroxime"], meds: ["cef", "ceft", "taxim", "zifi"] },
        { trigger: ["macrolide", "azithromycin"], meds: ["azithro", "erythromycin", "clarithromycin"] }
    ];
    for (const grp of crossClasses) {
        if (grp.trigger.some((t) => aRaw.includes(t)) && grp.meds.some((m) => mRaw.includes(m))) {
            return `ALLERGY WARNING: "${medName}" matches documented allergy (${allergiesStr})`;
        }
    }
    const tokens = aRaw.split(/[\s,;/()]+/).filter((t) => t.length >= 4);
    const direct = tokens.find((t) => mRaw.includes(t));
    return direct ? `ALLERGY WARNING: "${medName}" overlaps with allergy "${direct}"` : null;
}

// =========================================================
// 0. CLINICAL INLINE SVG ICON SYSTEM & AUDIT / MODAL HELPERS
// =========================================================
const _ICO_ATTR = `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
const ICONS = {
    mic: `<svg class="ico" ${_ICO_ATTR}><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`,
    alert: `<svg class="ico" ${_ICO_ATTR}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    print: `<svg class="ico" ${_ICO_ATTR}><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    whatsapp: `<svg class="ico" ${_ICO_ATTR}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>`,
    plus: `<svg class="ico" ${_ICO_ATTR}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    close: `<svg class="ico" ${_ICO_ATTR}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    refresh: `<svg class="ico" ${_ICO_ATTR}><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    check: `<svg class="ico" ${_ICO_ATTR}><polyline points="20 6 9 17 4 12"/></svg>`,
    file: `<svg class="ico" ${_ICO_ATTR}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
    lab: `<svg class="ico" ${_ICO_ATTR}><path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/></svg>`,
    transfer: `<svg class="ico" ${_ICO_ATTR}><polyline points="16 3 21 3 21 8"/><line x1="4" y1="14" x2="21" y2="3"/><polyline points="8 21 3 21 3 16"/><line x1="20" y1="10" x2="3" y2="21"/></svg>`,
    shield: `<svg class="ico" ${_ICO_ATTR}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    user: `<svg class="ico" ${_ICO_ATTR}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    volume: `<svg class="ico" ${_ICO_ATTR}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    expand: `<svg class="ico" ${_ICO_ATTR}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
    cross: `<svg class="ico" ${_ICO_ATTR}><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>`,
    trash: `<svg class="ico" ${_ICO_ATTR}><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    edit: `<svg class="ico" ${_ICO_ATTR}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    clock: `<svg class="ico" ${_ICO_ATTR}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    skip: `<svg class="ico" ${_ICO_ATTR}><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
    download: `<svg class="ico" ${_ICO_ATTR}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    qr: `<svg class="ico" ${_ICO_ATTR}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M18 18h3v3h-3z"/><path d="M14 20h2"/><path d="M20 14v2"/></svg>`
};

function icon(name, extraClass = "") {
    const raw = ICONS[name] || "";
    if (!extraClass) return raw;
    return raw.replace(`class="ico"`, `class="ico ${escapeHTML(extraClass)}"`);
}

let _activeDialogResolve = null;
function closeAllOpenModals() {
    document.querySelectorAll(".modal-bg").forEach((m) => m.classList.add("hidden"));
    const sys = document.getElementById("clinicosSysDialog");
    if (sys) sys.remove();
    if (_activeDialogResolve) {
        const res = _activeDialogResolve;
        _activeDialogResolve = null;
        res(null);
    }
}

function showConfirmModal({ title = "Confirm Action", message = "", confirmText = "Confirm", cancelText = "Cancel", danger = false, requireMatch = "", matchPlaceholder = "" } = {}) {
    closeAllOpenModals();
    return new Promise((resolve) => {
        const bg = document.createElement("div");
        bg.id = "clinicosSysDialog";
        bg.className = "modal-bg";
        bg.setAttribute("role", "dialog");
        bg.setAttribute("aria-modal", "true");
        const matchBlock = requireMatch
            ? `<label for="sysDlgMatchInput">Type <strong>${escapeHTML(requireMatch)}</strong> to confirm</label><input id="sysDlgMatchInput" type="text" autocomplete="off" placeholder="${escapeHTML(matchPlaceholder || requireMatch)}">`
            : "";
        bg.innerHTML = `<div class="modal modal-sm">
            <div class="modal-head"><h3>${escapeHTML(title)}</h3><button type="button" class="btn btn-soft btn-xs" id="sysDlgClose" aria-label="Close dialog">${icon("close")}</button></div>
            <p class="muted mt-0 mb-10" style="line-height:1.5;">${escapeHTML(message)}</p>
            ${matchBlock}
            <div id="sysDlgErr" class="muted hidden" style="color:var(--red);font-weight:600;margin-top:6px;"></div>
            <div class="modal-foot">
                <button type="button" class="btn btn-soft" id="sysDlgCancel">${escapeHTML(cancelText)}</button>
                <button type="button" class="btn ${danger ? "btn-red" : "btn-dark"}" id="sysDlgOk">${escapeHTML(confirmText)}</button>
            </div>
        </div>`;
        document.body.appendChild(bg);
        const inp = bg.querySelector("#sysDlgMatchInput");
        const err = bg.querySelector("#sysDlgErr");
        const cleanup = (val) => {
            document.removeEventListener("keydown", onKey);
            _activeDialogResolve = null;
            bg.remove();
            resolve(val);
        };
        const onConfirm = () => {
            if (requireMatch) {
                const entered = (inp ? inp.value : "").trim();
                if (entered !== String(requireMatch)) {
                    err.textContent = `Please enter "${requireMatch}" exactly to proceed.`;
                    err.classList.remove("hidden");
                    if (inp) inp.focus();
                    return;
                }
            }
            cleanup(true);
        };
        const onKey = (e) => {
            if (e.key === "Escape") { e.preventDefault(); cleanup(false); }
        };
        _activeDialogResolve = () => cleanup(false);
        document.addEventListener("keydown", onKey);
        bg.addEventListener("click", (e) => { if (e.target === bg) cleanup(false); });
        bg.querySelector("#sysDlgClose").onclick = () => cleanup(false);
        bg.querySelector("#sysDlgCancel").onclick = () => cleanup(false);
        bg.querySelector("#sysDlgOk").onclick = onConfirm;
        if (inp) inp.focus(); else bg.querySelector("#sysDlgOk").focus();
    });
}

function showPromptModal({ title = "Input Required", message = "", label = "Value", placeholder = "", defaultValue = "", inputType = "text", minLength = 0, min = null, max = null, step = null, required = true, confirmText = "Submit", cancelText = "Cancel" } = {}) {
    closeAllOpenModals();
    return new Promise((resolve) => {
        const bg = document.createElement("div");
        bg.id = "clinicosSysDialog";
        bg.className = "modal-bg";
        bg.setAttribute("role", "dialog");
        bg.setAttribute("aria-modal", "true");
        const attrs = [
            `type="${escapeHTML(inputType)}"`,
            `value="${escapeHTML(defaultValue)}"`,
            `placeholder="${escapeHTML(placeholder)}"`,
            min !== null && min !== undefined ? `min="${escapeHTML(String(min))}"` : "",
            max !== null && max !== undefined ? `max="${escapeHTML(String(max))}"` : "",
            step !== null && step !== undefined ? `step="${escapeHTML(String(step))}"` : "",
            inputType === "password" ? `autocomplete="new-password"` : `autocomplete="off"`
        ].filter(Boolean).join(" ");
        bg.innerHTML = `<div class="modal modal-sm">
            <div class="modal-head"><h3>${escapeHTML(title)}</h3><button type="button" class="btn btn-soft btn-xs" id="sysDlgClose" aria-label="Close dialog">${icon("close")}</button></div>
            ${message ? `<p class="muted mt-0 mb-10" style="line-height:1.5;">${escapeHTML(message)}</p>` : ""}
            <label for="sysDlgPromptInp">${escapeHTML(label)}</label>
            <input id="sysDlgPromptInp" ${attrs}>
            <div id="sysDlgErr" class="muted hidden" style="color:var(--red);font-weight:600;margin-top:6px;"></div>
            <div class="modal-foot">
                <button type="button" class="btn btn-soft" id="sysDlgCancel">${escapeHTML(cancelText)}</button>
                <button type="button" class="btn btn-dark" id="sysDlgOk">${escapeHTML(confirmText)}</button>
            </div>
        </div>`;
        document.body.appendChild(bg);
        const inp = bg.querySelector("#sysDlgPromptInp");
        const err = bg.querySelector("#sysDlgErr");
        const cleanup = (val) => {
            document.removeEventListener("keydown", onKey);
            _activeDialogResolve = null;
            bg.remove();
            resolve(val);
        };
        const submitVal = () => {
            const val = String(inp.value || "").trim();
            if (required && !val) { err.textContent = "This field is required."; err.classList.remove("hidden"); inp.focus(); return; }
            if (minLength > 0 && val.length < minLength) { err.textContent = `Minimum ${minLength} characters required.`; err.classList.remove("hidden"); inp.focus(); return; }
            if (inputType === "number") {
                const n = Number(val);
                const minNum = (min !== null && min !== undefined) ? Number(min) : 0.01;
                if (!Number.isFinite(n) || n < minNum) { err.textContent = minNum === 0 ? "Enter 0 or a valid positive number." : `Enter a number >= ${minNum}.`; err.classList.remove("hidden"); inp.focus(); return; }
                if (max !== null && max !== undefined && n > Number(max)) { err.textContent = `Maximum allowed is ${max}.`; err.classList.remove("hidden"); inp.focus(); return; }
            }
            cleanup(val);
        };
        const onKey = (e) => {
            if (e.key === "Escape") { e.preventDefault(); cleanup(null); }
            if (e.key === "Enter") { e.preventDefault(); submitVal(); }
        };
        _activeDialogResolve = () => cleanup(null);
        document.addEventListener("keydown", onKey);
        bg.addEventListener("click", (e) => { if (e.target === bg) cleanup(null); });
        bg.querySelector("#sysDlgClose").onclick = () => cleanup(null);
        bg.querySelector("#sysDlgCancel").onclick = () => cleanup(null);
        bg.querySelector("#sysDlgOk").onclick = submitVal;
        inp.focus();
        if (inputType !== "password") inp.select();
    });
}

// =========================================================
// 1. SUPABASE CLIENT & 36-RPC API LAYER
// =========================================================
let _sbClient = null;
function validateSupabaseConfig() {
    if (!CONFIG || !CONFIG.SUPABASE || !CONFIG.SUPABASE.URL || !CONFIG.SUPABASE.ANON_KEY) {
        throw new Error("Supabase configuration missing in config.js.");
    }
    const url = String(CONFIG.SUPABASE.URL).trim();
    const key = String(CONFIG.SUPABASE.ANON_KEY).trim();
    if (!url.startsWith("https://") || key.length < 20) {
        throw new Error("Invalid Supabase URL or key in config.js.");
    }
}

function getSupabase() {
    if (!_sbClient) {
        validateSupabaseConfig();
        if (!window.supabase || !window.supabase.createClient) {
            throw new Error("Supabase SDK failed to load. Check internet connection.");
        }
        _sbClient = window.supabase.createClient(CONFIG.SUPABASE.URL, CONFIG.SUPABASE.ANON_KEY, {
            auth: { persistSession: false, autoRefreshToken: false }
        });
    }
    return _sbClient;
}

function isTurnstileEnabled() {
    return Boolean(CONFIG.SECURITY && CONFIG.SECURITY.TURNSTILE_SITE_KEY && CONFIG.SECURITY.AUTH_PROXY_URL);
}

let _turnstilePromise = null;
function loadTurnstileScript() {
    if (window.turnstile) return Promise.resolve();
    if (_turnstilePromise) return _turnstilePromise;
    _turnstilePromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true; s.defer = true;
        s.onload = () => resolve();
        s.onerror = () => {
            _turnstilePromise = null;
            reject(new Error("Turnstile script failed to load."));
        };
        document.head.appendChild(s);
    });
    return _turnstilePromise;
}

async function callTurnstileGate(payload) {
    validateSupabaseConfig();
    const res = await fetch(CONFIG.SECURITY.AUTH_PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": CONFIG.SUPABASE.ANON_KEY },
        body: JSON.stringify(payload)
    });
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch (_) {
        return { success: false, message: `Security gateway error (HTTP ${res.status}). Please retry.` };
    }
}

async function rpcCall(fnName, params = {}) {
    const sb = getSupabase();
    const { data, error } = await sb.rpc(fnName, params);
    if (error) return { success: false, message: error.message || "Server error." };
    return (data === null || data === undefined) ? { success: false, message: "Empty server response." } : data;
}

async function api(action, data = {}) {
    try {
        switch (action) {
            case "getCaptcha":
                return await rpcCall("public_get_captcha");

            case "getPublicQueue":
                return await rpcCall("get_public_clinic_queue", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG,
                    p_booking_ref: data.booking_ref || null,
                    p_known_version: data.known_version ?? null,
                    p_dept_id: data.dept_id || null,
                    p_known_meta_version: data.known_meta_version ?? null,
                    p_known_day: data.known_day || null
                });

            case "submitBooking":
                if (isTurnstileEnabled()) {
                    if (!data.turnstileToken) return { success: false, message: "Please wait for the Cloudflare security check to complete." };
                    return await callTurnstileGate({ action: "submitBooking", slug: data.slug || CONFIG.TENANT.SLUG, payload: data.payload || {}, turnstileToken: data.turnstileToken });
                }
                return await rpcCall("public_submit_booking", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_payload: data.payload || {} });

            case "cancelPublicBooking":
                return await rpcCall("public_cancel_booking", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG,
                    p_booking_ref: data.booking_ref || "",
                    p_phone: data.phone || ""
                });

            case "staffLogin":
                if (isTurnstileEnabled()) {
                    if (!data.turnstileToken) return { success: false, message: "Please wait for the Cloudflare security check to complete." };
                    return await callTurnstileGate({ action: "staffLogin", slug: data.slug || CONFIG.TENANT.SLUG, username: data.username || "", password: data.password || "", portal: data.portal || "reception", turnstileToken: data.turnstileToken });
                }
                return await rpcCall("staff_login", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_username: data.username || "", p_password: data.password || "",
                    p_portal: data.portal || "reception", p_captcha_id: data.captcha_id || "", p_captcha_answer: data.captcha_answer || ""
                });

            case "saasLogin":
                if (isTurnstileEnabled()) {
                    if (!data.turnstileToken) return { success: false, message: "Please wait for the Cloudflare security check to complete." };
                    return await callTurnstileGate({ action: "saasLogin", username: data.username || "", secret: data.secret || "", turnstileToken: data.turnstileToken });
                }
                return await rpcCall("saas_login", {
                    p_username: data.username || "", p_secret: data.secret || "",
                    p_captcha_id: data.captcha_id || "", p_captcha_answer: data.captcha_answer || ""
                });

            case "revokeSession":
                return await rpcCall("revoke_session", { p_token: data.token || "", p_kind: data.kind || "staff" });

            case "getStaffDashboard":
                return await rpcCall("get_staff_clinic_dashboard", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_portal: data.portal || "reception",
                    p_token: data.token || "", p_known_version: data.known_version ?? null, p_day: data.day || null,
                    p_known_meta_version: data.known_meta_version ?? null, p_known_day: data.known_day || null
                });

            case "staffMutate":
                return await rpcCall("staff_mutate_clinic", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_action: data.action || "", p_payload: data.payload || {}
                });

            case "lookupPatient":
                return await rpcCall("staff_lookup_patient", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_query: data.query || "", p_filter: data.filter || "all"
                });

            case "getVisitHistory":
                return await rpcCall("staff_get_visit_history", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_from_date: data.from_date || null, p_to_date: data.to_date || null,
                    p_search: data.search || "", p_dept_id: data.dept_id || "", p_doctor_id: data.doctor_id || "",
                    p_limit: data.limit || 50, p_offset: data.offset || 0, p_pay_status: data.pay_status || ""
                });

            case "getFollowups":
                return await rpcCall("staff_get_followups", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_from_date: data.from_date || null, p_to_date: data.to_date || null, p_doctor_id: data.doctor_id || ""
                });

            case "getAuditLog":
                return await rpcCall("staff_get_audit_log", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_actor: data.actor || "", p_action: data.action || "", p_limit: data.limit || 60, p_offset: data.offset || 0
                });

            case "submitTicket":
                return await rpcCall("staff_submit_ticket", {
                    p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "",
                    p_category: data.category || "general", p_priority: data.priority || "normal",
                    p_subject: data.subject || "", p_description: data.description || ""
                });

            case "manageUsers":
                return await rpcCall("staff_manage_users", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_action: data.action || "list", p_payload: data.payload || {} });

            case "manageClinicSetup":
                return await rpcCall("staff_manage_clinic_setup", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_action: data.action || "", p_payload: data.payload || {} });

            case "changeOwnPassword":
                return await rpcCall("staff_change_own_password", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_old_password: data.old_password || "", p_new_password: data.new_password || "" });

            case "saveRxTemplate":
                return await rpcCall("staff_save_rx_template", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_doctor_id: data.doctor_id || "", p_action: data.action || "save", p_payload: data.payload || {} });

            case "saasListClinics":
                return await rpcCall("saas_list_clinics", {
                    p_token: data.token || "", p_search: data.search || "", p_city: data.city || "",
                    p_status: data.status || "", p_facility_type: data.facility_type || "", p_triage: data.triage || "",
                    p_limit: data.limit || 25, p_offset: data.offset || 0,
                    p_plan_tier: data.plan_tier || "", p_sort: data.sort || "newest"
                });

            case "saasUpsertClinic":
                return await rpcCall("saas_upsert_clinic", { p_token: data.token || "", p_data: data.data || {} });

            case "saasResetAdminPassword":
                return await rpcCall("saas_reset_clinic_admin_password", {
                    p_token: data.token || "", p_slug: data.slug || "", p_username: data.username || "",
                    p_new_password: data.new_password || "", p_reason: data.reason || ""
                });

            case "saasUnlockClinic":
                return await rpcCall("saas_unlock_clinic", { p_token: data.token || "", p_slug: data.slug || "" });

            case "saasToggleClinic":
                return await rpcCall("saas_toggle_clinic", { p_token: data.token || "", p_slug: data.slug || "" });

            case "forceLogoutAll":
                return await rpcCall("staff_force_logout_all", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "" });

            case "getPatientProfile":
                return await rpcCall("staff_get_patient_profile", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_patient_id: data.patient_id || "" });

            case "updatePatientProfile":
                return await rpcCall("staff_update_patient_profile", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_patient_id: data.patient_id || "", p_payload: data.payload || {} });

            case "saasListPayments":
                return await rpcCall("saas_list_payments", { p_token: data.token || "", p_limit: data.limit || 60 });

            case "saasExtendSub":
                return await rpcCall("saas_extend_clinic_sub", {
                    p_token: data.token || "", p_slug: data.slug || "", p_days: data.days || 30,
                    p_amount: data.amount ?? 0, p_gateway: data.gateway || "upi",
                    p_payment_ref: data.payment_ref || "", p_notes: data.notes || ""
                });

            case "saasDeleteClinic":
                return await rpcCall("saas_delete_clinic", { p_token: data.token || "", p_slug: data.slug || "" });

            case "saasManageStaff":
                return await rpcCall("saas_manage_staff", { p_token: data.token || "", p_action: data.action || "list", p_payload: data.payload || {} });

            case "saasManageTickets":
                return await rpcCall("saas_manage_tickets", { p_token: data.token || "", p_action: data.action || "list", p_payload: data.payload || {} });

            case "saasManageAnnouncements":
                return await rpcCall("saas_manage_announcements", { p_token: data.token || "", p_action: data.action || "list", p_payload: data.payload || {} });

            case "saasGetHqAuditLog":
                return await rpcCall("saas_get_hq_audit_log", { p_token: data.token || "", p_limit: data.limit || 60 });

            case "saasUpdateMasterConfig":
                return await rpcCall("saas_update_master_config", { p_token: data.token || "", p_current_secret: data.current_secret || "", p_new_secret: data.new_secret || null, p_support_phone: data.support_phone ?? null });

            case "pharmacyManage":
                return await rpcCall("pharmacy_manage", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_action: data.action || "", p_payload: data.payload || {} });

            case "labManage":
                return await rpcCall("lab_manage", { p_slug: data.slug || CONFIG.TENANT.SLUG, p_token: data.token || "", p_action: data.action || "", p_payload: data.payload || {} });

            default:
                return { success: false, message: "Unknown API action: " + action };
        }
    } catch (err) {
        return { success: false, message: err && err.message ? err.message : "Network error." };
    }
}

// =========================================================
// 2. SESSION TTL, SAFE SVG SANITIZER, EGRESS-SAFE POLLER & CORE HELPERS
// =========================================================
function setSessionToken(storageKey, token, ttlMs = 12 * 60 * 60 * 1000) {
    if (!storageKey || !token) return;
    try {
        sessionStorage.setItem(storageKey, JSON.stringify({
            token: String(token),
            expiresAt: Date.now() + ttlMs
        }));
    } catch (_) {}
}

function getSessionToken(storageKey) {
    if (!storageKey) return "";
    try {
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return "";
        if (raw.startsWith("{")) {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed.token !== "string" || !parsed.token) {
                sessionStorage.removeItem(storageKey);
                return "";
            }
            if (typeof parsed.expiresAt === "number" && Date.now() > parsed.expiresAt) {
                sessionStorage.removeItem(storageKey);
                return "";
            }
            return parsed.token;
        }
        setSessionToken(storageKey, raw);
        return raw;
    } catch (_) {
        try { sessionStorage.removeItem(storageKey); } catch (_) {}
        return "";
    }
}

function clearSessionToken(storageKey) {
    if (!storageKey) return;
    try { sessionStorage.removeItem(storageKey); } catch (_) {}
}

function renderSafeCaptchaSvg(containerId, svgStr) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const SVG_NS = "http://www.w3.org/2000/svg";
    const ALLOWED_TAGS = new Set(["svg", "rect", "g", "path", "line", "circle", "polyline", "polygon", "text"]);
    const ALLOWED_ATTRS = new Set([
        "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2",
        "cx", "cy", "r", "rx", "ry", "d", "transform", "fill", "stroke",
        "stroke-width", "stroke-linecap", "stroke-linejoin", "opacity", "points", "font-size"
    ]);
    try {
        const doc = new DOMParser().parseFromString(String(svgStr || ""), "image/svg+xml");
        if (doc.querySelector("parsererror")) { el.textContent = "CAPTCHA unavailable"; return; }
        const srcRoot = doc.documentElement;
        if (!srcRoot || srcRoot.tagName.toLowerCase() !== "svg") { el.textContent = "CAPTCHA unavailable"; return; }

        const cloneSafe = (node) => {
            if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent || "");
            if (node.nodeType !== Node.ELEMENT_NODE) return null;
            const tag = node.tagName.toLowerCase();
            if (!ALLOWED_TAGS.has(tag)) return null;
            const out = document.createElementNS(SVG_NS, tag);
            for (const attr of Array.from(node.attributes)) {
                const name = attr.name.toLowerCase();
                if (name.startsWith("on") || !ALLOWED_ATTRS.has(name)) continue;
                const val = String(attr.value || "");
                if (/javascript:|data:|expression\s*\(/i.test(val)) continue;
                out.setAttribute(attr.name, val);
            }
            for (const child of Array.from(node.childNodes)) {
                const safeChild = cloneSafe(child);
                if (safeChild) out.appendChild(safeChild);
            }
            return out;
        };

        const cleanSvg = cloneSafe(srcRoot);
        if (cleanSvg) el.replaceChildren(cleanSvg);
        else el.textContent = "CAPTCHA unavailable";
    } catch (_) {
        el.textContent = "CAPTCHA unavailable";
    }
}

function createAdaptivePoller(opts) {
    const baseMs = Math.max(Number(opts.baseMs || 10000), 3000);
    const maxMs = Math.max(Number(opts.maxMs || 45000), baseMs);
    const shouldRun = typeof opts.shouldRun === "function" ? opts.shouldRun : () => true;
    const pollFn = opts.pollFn;
    let timer = null;
    let inFlight = false;
    let pendingForce = false;
    let currentDelay = baseMs;
    let unchangedStreak = 0;
    let lastCompletedAt = 0;
    let stopped = false;

    const scheduleNext = () => {
        if (stopped) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => run(false), currentDelay);
    };

    const run = async (force = false) => {
        if (stopped) return;
        if (!force && (document.hidden || !navigator.onLine || !shouldRun())) {
            scheduleNext();
            return;
        }
        if (inFlight) {
            if (force) pendingForce = true;
            return;
        }
        inFlight = true;
        if (timer) { clearTimeout(timer); timer = null; }
        try {
            const changed = await pollFn(force);
            lastCompletedAt = Date.now();
            if (force || changed) {
                unchangedStreak = 0;
                currentDelay = baseMs;
            } else {
                unchangedStreak++;
                if (unchangedStreak >= 6) currentDelay = maxMs;
                else if (unchangedStreak >= 3) currentDelay = Math.min(Math.round(baseMs * 2), maxMs);
                else if (unchangedStreak >= 1) currentDelay = Math.min(Math.round(baseMs * 1.4), maxMs);
            }
        } finally {
            inFlight = false;
            if (pendingForce && !stopped) {
                pendingForce = false;
                run(true);
            } else {
                scheduleNext();
            }
        }
    };

    const onWake = () => {
        if (stopped || document.hidden || !shouldRun()) return;
        unchangedStreak = 0;
        currentDelay = baseMs;
        if (Date.now() - lastCompletedAt >= Math.min(baseMs, 4000)) {
            run(false);
        } else {
            scheduleNext();
        }
    };

    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);

    return {
        start(runImmediately = true) {
            stopped = false;
            pendingForce = false;
            if (runImmediately) run(true);
            else scheduleNext();
        },
        pollNow(force = false) { return run(force); },
        poke() {
            unchangedStreak = 0;
            currentDelay = baseMs;
            scheduleNext();
        },
        stop() {
            stopped = true;
            pendingForce = false;
            if (timer) clearTimeout(timer);
            timer = null;
        }
    };
}

function makeIdempotencyKey() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "idem_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
}

function initServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;
    navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function initOfflineBanner() {
    initServiceWorker();
    let el = document.getElementById("clinicosOfflineBar");
    if (!el) {
        el = document.createElement("div");
        el.id = "clinicosOfflineBar";
        el.className = "offline-bar hidden";
        el.setAttribute("role", "alert");
        el.textContent = "Internet connection lost — Offline Mode. Reconnecting automatically...";
        document.body.prepend(el);
    }
    const sync = () => el.classList.toggle("hidden", navigator.onLine);
    window.addEventListener("online", () => { sync(); showToast("Back online!"); });
    window.addEventListener("offline", sync);
    sync();
}

function renderAnnouncementBanner(containerId, announcements) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!Array.isArray(announcements) || !announcements.length) {
        el.classList.add("hidden");
        el.innerHTML = "";
        return;
    }
    el.classList.remove("hidden");
    el.innerHTML = announcements.map((a) => {
        const cls = a.severity === "urgent" ? "ann-urgent" : a.severity === "warn" ? "ann-warn" : "ann-info";
        return `<div role="status" class="ann-banner ${cls}"><strong>${escapeHTML(a.title)}:</strong> ${escapeHTML(a.message)}</div>`;
    }).join("");
}

function applyThemePreset(themeKey) {
    const t = THEME_PRESETS[themeKey] || THEME_PRESETS.ocean;
    const r = document.documentElement;
    r.style.setProperty("--primary", t.primary);
    r.style.setProperty("--primary-dark", t.primaryDark);
    r.style.setProperty("--accent", t.accent);
    r.style.setProperty("--bg-soft", t.bgSoft);
}

function getDeptIntakeFields(deptObj, clinicObj) {
    if (deptObj && Array.isArray(deptObj.intake_fields) && deptObj.intake_fields.length > 0) return deptObj.intake_fields;
    const presetKey = (deptObj && deptObj.specialty_preset) || (clinicObj && clinicObj.specialty_preset) || "general";
    return (SPECIALTY_PRESETS[presetKey] || SPECIALTY_PRESETS.general).fields;
}

function getAppLocale() {
    return (CONFIG && CONFIG.APP && CONFIG.APP.LOCALE) || "en-IN";
}

function getAppTimezone() {
    return (CONFIG && CONFIG.APP && CONFIG.APP.TIMEZONE) || "Asia/Kolkata";
}

function getTodayIST() {
    try {
        const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: getAppTimezone(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
        if (/^\d{4}-\d{2}-\d{2}$/.test(fmt)) return fmt;
    } catch (_) {}
    const now = new Date();
    const ist = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 5.5 * 3600000);
    return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, "0")}-${String(ist.getDate()).padStart(2, "0")}`;
}

function addDaysYMD(ymd, days) {
    const clean = normalizeYMD(ymd) || getTodayIST();
    const p = clean.split("-").map(Number);
    const dt = new Date(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1));
    dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
    return dt.toISOString().slice(0, 10);
}

function getDefaultShiftIST(clinic = null) {
    const cutoff = Number((clinic && (clinic.shift_cutoff_hour ?? (clinic.billing_config && clinic.billing_config.shift_cutoff_hour))) ?? 15);
    try {
        const parts = new Intl.DateTimeFormat("en-US", { timeZone: getAppTimezone(), hour: "numeric", hour12: false }).formatToParts(new Date());
        const hrPart = parts.find((p) => p.type === "hour");
        const hr = Number(hrPart ? hrPart.value : 0) % 24;
        return hr < cutoff ? "morning" : "evening";
    } catch (_) {
        const now = new Date();
        const ist = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 5.5 * 3600000);
        return ist.getHours() < cutoff ? "morning" : "evening";
    }
}

function normalizeYMD(val) {
    if (!val) return "";
    const s = String(val).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    return "";
}

function compareYMD(a, b) {
    const na = normalizeYMD(a), nb = normalizeYMD(b);
    if (!na || !nb) return null;
    const da = Date.UTC(...na.split("-").map((v, i) => i === 1 ? Number(v) - 1 : Number(v)));
    const db = Date.UTC(...nb.split("-").map((v, i) => i === 1 ? Number(v) - 1 : Number(v)));
    return da < db ? -1 : da > db ? 1 : 0;
}

function formatDateLabel(ymd) {
    if (!ymd) return "";
    const norm = normalizeYMD(ymd);
    if (!norm) return String(ymd);
    const p = norm.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString(getAppLocale(), { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

function formatDateTimeIST(isoStr) {
    if (!isoStr) return "";
    try { return new Date(isoStr).toLocaleString(getAppLocale(), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: getAppTimezone() }); }
    catch (_) { return isoStr; }
}

function escapeHTML(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function escapeJsAttr(str) {
    return String(str ?? "")
        .replace(/\\/g, "\\x5c")
        .replace(/'/g, "\\x27")
        .replace(/"/g, "\\x22")
        .replace(/&/g, "\\x26")
        .replace(/</g, "\\x3c")
        .replace(/>/g, "\\x3e")
        .replace(/`/g, "\\x60")
        .replace(/[\r\n\u2028\u2029]+/g, " ");
}

function _sanitizeAuditObject(details) {
    const REDACT_RE = /(password|secret|token|hash|otp|key|auth|pin)/i;
    const sanitize = (obj, depth = 0) => {
        if (depth > 3 || obj === null || obj === undefined) return obj;
        if (Array.isArray(obj)) return obj.slice(0, 10).map((v) => sanitize(v, depth + 1));
        if (typeof obj === "object") {
            const out = {};
            for (const [k, v] of Object.entries(obj)) {
                out[k] = REDACT_RE.test(k) ? "[REDACTED]" : sanitize(v, depth + 1);
            }
            return out;
        }
        return typeof obj === "string" && obj.length > 160 ? obj.slice(0, 160) + "…" : obj;
    };
    return sanitize(details || {});
}

function formatAuditDetailsSafe(details) {
    try {
        return JSON.stringify(_sanitizeAuditObject(details));
    } catch (_) {
        return "{}";
    }
}

function formatAuditDetailsHtml(details) {
    const clean = _sanitizeAuditObject(details);
    if (!clean || typeof clean !== "object" || Array.isArray(clean)) {
        const s = String(clean ?? "").trim();
        return s ? `<span class="audit-chip">${escapeHTML(s)}</span>` : `<span class="muted">-</span>`;
    }
    const entries = Object.entries(clean).filter(([, v]) => v !== "" && v !== null && v !== undefined);
    if (!entries.length) return `<span class="muted">-</span>`;
    return `<div class="audit-chips">${entries.map(([k, v]) => {
        const val = typeof v === "object" ? JSON.stringify(v) : String(v);
        return `<span class="audit-chip"><b>${escapeHTML(k)}:</b> ${escapeHTML(val)}</span>`;
    }).join("")}</div>`;
}

let _lastToastKey = "", _lastToastAt = 0;
function showToast(message, type = "success") {
    const msg = String(message || "");
    const now = Date.now();
    const key = type + "|" + msg;
    if (key === _lastToastKey && now - _lastToastAt < 1500) return;
    _lastToastKey = key; _lastToastAt = now;

    let box = document.getElementById("clinicosToastBox");
    if (!box) {
        box = document.createElement("div");
        box.id = "clinicosToastBox";
        box.className = "toast-box";
        box.setAttribute("aria-live", "polite");
        document.body.appendChild(box);
    }
    while (box.children.length >= 4) box.firstChild.remove();
    const item = document.createElement("div");
    item.className = `toast-item ${type === "error" ? "toast-error" : type === "warn" ? "toast-warn" : ""}`;
    item.setAttribute("role", type === "error" ? "alert" : "status");
    const txt = document.createElement("span");
    txt.textContent = msg;
    const xBtn = document.createElement("button");
    xBtn.type = "button";
    xBtn.className = "toast-close";
    xBtn.setAttribute("aria-label", "Dismiss notification");
    xBtn.innerHTML = icon("close");
    xBtn.onclick = () => item.remove();
    item.append(txt, xBtn);
    box.appendChild(item);
    setTimeout(() => { item.classList.add("toast-out"); setTimeout(() => item.remove(), 260); }, 3500);
}

// =========================================================
// 3. AUDIO CHIME, QUEUED TV VOICE CALLING & VOICE-TO-TEXT
// =========================================================
let _audioCtx = null;
function getAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!_audioCtx) _audioCtx = new Ctx();
    if (_audioCtx.state === "suspended") _audioCtx.resume().catch(() => {});
    return _audioCtx;
}

function playHospitalDingDong() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
        const now = ctx.currentTime;
        [880, 659.25].forEach((freq, idx) => {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = "sine"; osc.frequency.setValueAtTime(freq, now + idx * 0.22);
            gain.gain.setValueAtTime(0.001, now + idx * 0.22);
            gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.22 + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.22 + 0.55);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(now + idx * 0.22); osc.stop(now + idx * 0.22 + 0.58);
        });
    } catch (_) {}
}

function playOnlineRequestRing() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = "triangle"; osc.frequency.setValueAtTime(freq, now + idx * 0.12);
            gain.gain.setValueAtTime(0.14, now + idx * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.25);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(now + idx * 0.12); osc.stop(now + idx * 0.12 + 0.28);
        });
    } catch (_) {}
}

const _voiceQueue = [];
let _voiceSpeaking = false;

function _drainVoiceQueue() {
    if (_voiceSpeaking || !_voiceQueue.length) return;
    const item = _voiceQueue.shift();
    _voiceSpeaking = true;
    playHospitalDingDong();
    if (!("speechSynthesis" in window)) {
        setTimeout(() => { _voiceSpeaking = false; _drainVoiceQueue(); }, 900);
        return;
    }
    let finished = false;
    const done = () => {
        if (finished) return;
        finished = true;
        _voiceSpeaking = false;
        _drainVoiceQueue();
    };
    const safety = setTimeout(done, 10000);
    setTimeout(() => {
        try {
            const utter = new SpeechSynthesisUtterance(item);
            utter.lang = getAppLocale(); utter.rate = 0.92;
            utter.onend = () => { clearTimeout(safety); done(); };
            utter.onerror = () => { clearTimeout(safety); done(); };
            window.speechSynthesis.speak(utter);
        } catch (_) {
            clearTimeout(safety); done();
        }
    }, 550);
}

function announceTokenVoice(tokenLabel, patientName, roomLabel) {
    const cleanTok = String(tokenLabel || "").replace("#", "");
    const namePart = patientName ? `, ${patientName}` : "";
    const roomPart = roomLabel ? `, please proceed to ${roomLabel}` : ", please proceed to the doctor cabin";
    const text = `Token number ${cleanTok}${namePart}${roomPart}.`;
    if (_voiceQueue.length < 6) _voiceQueue.push(text);
    _drainVoiceQueue();
}

let _activeRecognition = null;
function startVoiceDictation(targetEl, btnEl, lang = "en-IN") {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast("Voice dictation requires Chrome or Edge.", "warn"); return; }
    if (_activeRecognition) { try { _activeRecognition.stop(); } catch (_) {} _activeRecognition = null; }
    const rec = new SR();
    rec.lang = lang || getAppLocale(); rec.interimResults = false; rec.maxAlternatives = 1;
    _activeRecognition = rec;
    const origHtml = btnEl ? btnEl.innerHTML : "";
    if (btnEl) { btnEl.textContent = "Listening..."; btnEl.classList.add("mic-listening"); }
    rec.onresult = (ev) => {
        const t = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
        if (t && targetEl) {
            const sep = targetEl.value && !targetEl.value.endsWith(" ") && !targetEl.value.endsWith("\n") ? " " : "";
            targetEl.value = (targetEl.value || "") + sep + t;
            targetEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
    };
    rec.onerror = () => showToast("Microphone error. Check browser permission.", "warn");
    rec.onend = () => { if (btnEl) { btnEl.innerHTML = origHtml; btnEl.classList.remove("mic-listening"); } _activeRecognition = null; };
    try { rec.start(); } catch (_) { showToast("Microphone busy.", "warn"); }
}

// =========================================================
// 4. WHATSAPP (wa.me) & FORMULA-SAFE CSV EXPORT
// =========================================================
function waNumber(raw, defaultCc) {
    const cc = String(defaultCc || (CONFIG && CONFIG.APP && CONFIG.APP.DEFAULT_COUNTRY_CODE) || "91").replace(/[^0-9]/g, "");
    const trimmed = String(raw || "").trim();
    const hasPlus = trimmed.startsWith("+");
    let d = trimmed.replace(/[^0-9]/g, "");
    if (!d) return "";
    if (hasPlus) return d;
    if (trimmed.startsWith("00") && d.length > 10) return d.slice(2);
    if (d.length === 11 && d.startsWith("0")) return cc + d.slice(1);
    if (d.length === 10) return cc + d;
    return d;
}

function openWhatsApp(phone, msg) {
    const num = waNumber(phone);
    if (!num || num.length < 10) { showToast("Valid 10-digit mobile number required.", "warn"); return; }
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function sendWhatsAppToken(visit, clinic) {
    const baseUrl = window.location.href.split("?")[0].replace(/[^/]+$/, "index.html");
    const liveUrl = `${baseUrl}?c=${encodeURIComponent((clinic && clinic.slug) || CONFIG.TENANT.SLUG)}`;
    const tok = visit.token_label || ("#" + visit.token_no);
    openWhatsApp(visit.phone, `*${(clinic && clinic.name) || "Clinic"}*\nNamaste ${visit.name || "Patient"} ji,\nYour OPD Token *${tok}* (${visit.doctor_name || "Doctor"}) is confirmed for *${formatDateLabel(visit.token_day)}* (${visit.shift_key || "morning"} shift).\n${visit.uhid ? "UHID: " + visit.uhid + "\n" : ""}Track Live Queue: ${liveUrl}`);
}

function sendWhatsAppRxSummary(visit, clinic) {
    const meds = Array.isArray(visit.rx_medicines) ? visit.rx_medicines : [];
    const medLines = meds.map((m, i) => `${i + 1}. ${m.name || ""} ${m.dosage || ""} (${m.duration || ""})`).join("\n");
    openWhatsApp(visit.phone, `*${(clinic && clinic.name) || "Clinic"} — Consultation Summary*\nPatient: ${visit.name || ""} ${visit.uhid ? "(" + visit.uhid + ")" : ""}\nDoctor: ${visit.doctor_name || ""}\n${visit.diagnosis ? "Diagnosis: " + visit.diagnosis + "\n" : ""}${medLines ? "\n*Medicines:*\n" + medLines + "\n" : ""}${visit.lab_tests ? "\n*Tests:* " + visit.lab_tests + "\n" : ""}${visit.advice ? "\n*Advice:* " + visit.advice + "\n" : ""}${visit.recall_due_date ? "\n*Follow-Up:* " + formatDateLabel(visit.recall_due_date) + "\n" : ""}\nGet well soon!`);
}

function sendWhatsAppFollowup(visit, clinic) {
    openWhatsApp(visit.phone, `Namaste ${visit.name || "Patient"} ji,\nGentle follow-up reminder from *${(clinic && clinic.name) || "Clinic"}* with *${visit.doctor_name || "Doctor"}* due on *${formatDateLabel(visit.recall_due_date)}*.\nCall ${(clinic && clinic.phone) || ""} to confirm.`);
}

function csvEscape(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function _triggerCsvBlobDownload(lines, filename) {
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function downloadCsv(filename, rows) {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return;
    const headers = Object.keys(list[0]);
    const lines = [headers.map(csvEscape).join(",")];
    list.forEach((r) => lines.push(headers.map((h) => csvEscape(r[h])).join(",")));
    _triggerCsvBlobDownload(lines, filename || `clinicos_export_${getTodayIST()}.csv`);
}

function exportVisitsToCsv(visits, clinic, filename) {
    const headers = ["Date","Shift","Token","UHID","Receipt No","Patient Name","Father/Guardian","Phone","Age","Gender","Address","Dept","Doctor","Status","Allergies","Diagnosis","Gross Fee","Discount","Paid","Balance Due","Refund","Mode","Pay Status","Staff","Follow-Up"];
    const lines = [headers.map(csvEscape).join(",")];
    (visits || []).forEach((v) => {
        lines.push([v.token_day, v.shift_key, v.token_label || ("#" + v.token_no), v.uhid || "", v.receipt_no || "", v.name, v.father_name || "", v.phone, v.age, v.gender, v.address || "", v.dept_code || "", v.doctor_name || "", v.status, v.drug_allergies || "", v.diagnosis || "", v.fee || 0, v.discount_amount || 0, v.paid_amount || 0, v.balance_due || 0, v.refund_amount || 0, v.payment_mode || "", v.payment_status || "", v.created_by || "", v.recall_due_date || ""].map(csvEscape).join(","));
    });
    _triggerCsvBlobDownload(lines, filename || `${(clinic && clinic.slug) || "clinicos"}_visits_${getTodayIST()}.csv`);
}

// =========================================================
// 5. LOCAL ZERO-EGRESS QR CODE SVG GENERATOR (ISO 18004, EC-M, V1-V9)
// =========================================================
const _QR_GF_EXP = new Uint8Array(512);
const _QR_GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        _QR_GF_EXP[i] = x; _QR_GF_EXP[i + 255] = x; _QR_GF_LOG[x] = i;
        x <<= 1; if (x & 0x100) x ^= 0x11d;
    }
})();
function _qrGfMul(a, b) { return (a === 0 || b === 0) ? 0 : _QR_GF_EXP[_QR_GF_LOG[a] + _QR_GF_LOG[b]]; }
function _qrRsGen(deg) {
    let g = [1];
    for (let i = 0; i < deg; i++) {
        const next = new Array(g.length + 1).fill(0);
        const factor = _QR_GF_EXP[i];
        for (let j = 0; j < g.length; j++) {
            next[j] ^= g[j];
            next[j + 1] ^= _qrGfMul(g[j], factor);
        }
        g = next;
    }
    return g;
}
function _qrRsEncode(data, ecCount) {
    const gen = _qrRsGen(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
            for (let j = 0; j < gen.length; j++) res[i + j] ^= _qrGfMul(gen[j], coef);
        }
    }
    return res.slice(data.length);
}
const _QR_SPEC_M = [
    null,
    { v: 1, sz: 21, ec: 10, g1b: 1, g1d: 16, g2b: 0, g2d: 0, align: [] },
    { v: 2, sz: 25, ec: 16, g1b: 1, g1d: 28, g2b: 0, g2d: 0, align: [6, 18] },
    { v: 3, sz: 29, ec: 26, g1b: 1, g1d: 44, g2b: 0, g2d: 0, align: [6, 22] },
    { v: 4, sz: 33, ec: 18, g1b: 2, g1d: 32, g2b: 0, g2d: 0, align: [6, 26] },
    { v: 5, sz: 37, ec: 24, g1b: 2, g1d: 43, g2b: 0, g2d: 0, align: [6, 30] },
    { v: 6, sz: 41, ec: 16, g1b: 4, g1d: 27, g2b: 0, g2d: 0, align: [6, 34] },
    { v: 7, sz: 45, ec: 18, g1b: 4, g1d: 31, g2b: 0, g2d: 0, align: [6, 22, 38] },
    { v: 8, sz: 49, ec: 22, g1b: 2, g1d: 38, g2b: 2, g2d: 39, align: [6, 24, 42] },
    { v: 9, sz: 53, ec: 22, g1b: 3, g1d: 36, g2b: 2, g2d: 37, align: [6, 26, 46] }
];

function _qrCountPattern11(arr, idx, len) {
    let cnt = 0;
    const isP1 = (s) => arr[s]===1 && arr[s+1]===0 && arr[s+2]===1 && arr[s+3]===1 && arr[s+4]===1 && arr[s+5]===0 && arr[s+6]===1 && arr[s+7]===0 && arr[s+8]===0 && arr[s+9]===0 && arr[s+10]===0;
    const isP2 = (s) => arr[s]===0 && arr[s+1]===0 && arr[s+2]===0 && arr[s+3]===0 && arr[s+4]===1 && arr[s+5]===0 && arr[s+6]===1 && arr[s+7]===1 && arr[s+8]===1 && arr[s+9]===0 && arr[s+10]===1;
    for (let i = 0; i <= len - 11; i++) {
        if (isP1(i) || isP2(i)) cnt++;
    }
    return cnt;
}

function buildQrSvg(text, sizePx = 280) {
    const bytes = new TextEncoder().encode(String(text || ""));
    const spec = _QR_SPEC_M.slice(1).find((s) => (s.g1b * s.g1d + s.g2b * s.g2d) >= bytes.length + 2);
    if (!spec) return `<div style="padding:16px;border:1px solid #cbd5e1;">URL too long for QR</div>`;

    const dataCap = spec.g1b * spec.g1d + spec.g2b * spec.g2d;
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    bytes.forEach((b) => pushBits(b, 8));
    for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    let padIdx = 0;
    while (bits.length < dataCap * 8) { pushBits(padIdx++ % 2 === 0 ? 0xEC : 0x11, 8); }

    const dataBytes = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
        let v = 0;
        for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
        dataBytes[i] = v;
    }

    const blocks = [], ecBlocks = [];
    let off = 0;
    for (let i = 0; i < spec.g1b; i++) { const sl = dataBytes.slice(off, off + spec.g1d); blocks.push(sl); ecBlocks.push(_qrRsEncode(sl, spec.ec)); off += spec.g1d; }
    for (let i = 0; i < spec.g2b; i++) { const sl = dataBytes.slice(off, off + spec.g2d); blocks.push(sl); ecBlocks.push(_qrRsEncode(sl, spec.ec)); off += spec.g2d; }

    const stream = [];
    const maxD = Math.max(spec.g1d, spec.g2d);
    for (let i = 0; i < maxD; i++) blocks.forEach((b) => { if (i < b.length) stream.push(b[i]); });
    for (let i = 0; i < spec.ec; i++) ecBlocks.forEach((eb) => stream.push(eb[i]));

    const N = spec.sz;
    const mod = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
    const isFn = Array.from({ length: N }, () => new Uint8Array(N));
    const setFn = (r, c, v) => { if (r >= 0 && r < N && c >= 0 && c < N) { mod[r][c] = v ? 1 : 0; isFn[r][c] = 1; } };

    const drawFinder = (r0, c0) => {
        for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
            const in7 = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = in7 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFn(r0 + dr, c0 + dc, dark ? 1 : 0);
        }
    };
    drawFinder(0, 0); drawFinder(0, N - 7); drawFinder(N - 7, 0);

    for (let i = 8; i < N - 8; i++) { setFn(6, i, i % 2 === 0 ? 1 : 0); setFn(i, 6, i % 2 === 0 ? 1 : 0); }
    setFn(N - 8, 8, 1);

    for (const r of spec.align) for (const c of spec.align) {
        if ((r <= 8 && c <= 8) || (r <= 8 && c >= N - 9) || (r >= N - 9 && c <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
            setFn(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0);
        }
    }

    // Reserve format & version info areas (while keeping (N-8, 8) fixed dark)
    for (let i = 0; i <= 8; i++) { if (!isFn[8][i]) isFn[8][i] = 1; if (!isFn[i][8]) isFn[i][8] = 1; }
    for (let i = N - 8; i < N; i++) { isFn[8][i] = 1; isFn[i][8] = 1; }
    if (spec.v >= 7) {
        let rem = spec.v << 12;
        for (let i = 17; i >= 12; i--) if ((rem >> i) & 1) rem ^= (0x1F25 << (i - 12));
        const vBits = (spec.v << 12) | rem;
        for (let i = 0; i < 18; i++) {
            const bit = (vBits >> i) & 1;
            const a = Math.floor(i / 3), b = i % 3;
            setFn(N - 11 + b, a, bit); setFn(a, N - 11 + b, bit);
        }
    }

    // Place data bits in zigzag
    let bitIdx = 0;
    const totalBits = stream.length * 8;
    for (let col = N - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        const up = ((N - 1 - col) >> 1) % 2 === 0;
        for (let step = 0; step < N; step++) {
            const r = up ? (N - 1 - step) : step;
            for (const c of [col, col - 1]) {
                if (!isFn[r][c]) {
                    const bit = bitIdx < totalBits ? ((stream[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) : 0;
                    mod[r][c] = bit;
                    bitIdx++;
                }
            }
        }
    }

    const maskFns = [
        (r, c) => (r + c) % 2 === 0,
        (r) => r % 2 === 0,
        (_r, c) => c % 3 === 0,
        (r, c) => (r + c) % 3 === 0,
        (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
        (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
        (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
        (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    let bestPenalty = Infinity, bestGrid = null;
    const colBuf = new Int8Array(N);
    for (let m = 0; m < 8; m++) {
        const g = mod.map((row, r) => row.map((v, c) => isFn[r][c] ? v : (v ^ (maskFns[m](r, c) ? 1 : 0))));
        // Apply Format Info (EC Level M = 00) per ISO 18004 MSB-first (bit 14 -> 0)
        const d = (0b00 << 3) | m;
        let rem = d << 10;
        for (let i = 14; i >= 10; i--) if ((rem >> i) & 1) rem ^= (0x537 << (i - 10));
        const fmt = ((d << 10) | rem) ^ 0x5412;

        for (let i = 0; i <= 5; i++) g[8][i] = (fmt >> (14 - i)) & 1;
        g[8][7] = (fmt >> 8) & 1;
        g[8][8] = (fmt >> 7) & 1;
        g[7][8] = (fmt >> 6) & 1;
        for (let i = 0; i <= 5; i++) g[i][8] = (fmt >> i) & 1;

        for (let i = 0; i < 7; i++) g[N - 1 - i][8] = (fmt >> (14 - i)) & 1;
        g[N - 8][8] = 1; // Mandatory dark module
        for (let i = 0; i < 8; i++) g[8][N - 8 + i] = (fmt >> (7 - i)) & 1;

        let pen = 0, darkCount = 0;
        for (let r = 0; r < N; r++) {
            let runR = 1, runC = 1;
            for (let c = 0; c < N; c++) {
                if (g[r][c]) darkCount++;
                colBuf[c] = g[c][r];
                if (c > 0) {
                    runR = g[r][c] === g[r][c - 1] ? runR + 1 : 1; if (runR === 5) pen += 3; else if (runR > 5) pen += 1;
                    runC = g[c][r] === g[c - 1][r] ? runC + 1 : 1; if (runC === 5) pen += 3; else if (runC > 5) pen += 1;
                }
            }
            pen += (_qrCountPattern11(g[r], r, N) + _qrCountPattern11(colBuf, r, N)) * 40;
        }
        for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {
            const s = g[r][c] + g[r + 1][c] + g[r][c + 1] + g[r + 1][c + 1];
            if (s === 0 || s === 4) pen += 3;
        }
        const pct = (darkCount * 100) / (N * N);
        pen += Math.floor(Math.abs(pct - 50) / 5) * 10;
        if (pen < bestPenalty) { bestPenalty = pen; bestGrid = g; }
    }

    const rects = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (bestGrid[r][c]) rects.push(`<rect x="${c + 4}" y="${r + 4}" width="1" height="1"/>`);
    }
    const vb = N + 8;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="Clinic QR Code"><rect width="${vb}" height="${vb}" fill="#ffffff"/><g fill="#0f172a">${rects.join("")}</g></svg>`;
}

// =========================================================
// 6. COMPLETE PRINT ENGINE (A4 RX, MULTI-ITEM RECEIPT, LAB, MCI CERT, THERMAL, QR, SHIFT EOD)
// =========================================================
function _buildPrintDocumentHtml(title, bodyHtml, pageCss) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHTML(title)}</title><style>
      ${pageCss}
      * { box-sizing:border-box; }
      body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif; color:#0f172a; margin:0; padding:0; font-size:13px; line-height:1.45; }
      .no-print { display:flex; align-items:center; justify-content:space-between; gap:10px; background:#0f172a; color:#fff; padding:9px 14px; font-size:12.5px; margin-bottom:14px; }
      .no-print button { background:#fff; color:#0f172a; border:none; border-radius:6px; padding:5px 12px; font-size:12px; font-weight:700; cursor:pointer; }
      .header-full { border-bottom:2px solid #0f172a; padding-bottom:10px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:flex-start; gap:14px; }
      .brand-row { display:flex; align-items:flex-start; gap:10px; }
      .emblem { width:34px; height:34px; border-radius:8px; background:#0f4c81; color:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:2px; }
      .clinic-title { font-size:21px; font-weight:800; letter-spacing:-0.01em; color:#0f172a; margin:0; }
      .clinic-sub { font-size:11.5px; color:#334155; margin-top:2px; }
      .doc-box { text-align:right; min-width:205px; }
      .doc-name { font-size:14.5px; font-weight:800; color:#0f4c81; }
      .doc-meta { font-size:11px; color:#334155; margin-top:1px; }
      .pt-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:6px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:8px 10px; margin-bottom:10px; font-size:12px; }
      .allergy-box { display:flex; align-items:center; gap:7px; background:#fef2f2; border:1.5px solid #dc2626; color:#991b1b; padding:6px 10px; border-radius:6px; font-weight:700; margin-bottom:10px; font-size:12px; }
      .sec-title { font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:#0f4c81; border-bottom:1px solid #e2e8f0; padding-bottom:3px; margin:11px 0 6px; }
      .doc-stamp { display:inline-block; padding:2px 8px; border-radius:4px; font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; }
      .doc-stamp.paid { background:#ecfdf5; border-color:#86efac; color:#065f46; }
      .doc-stamp.due { background:#fef2f2; border-color:#fca5a5; color:#991b1b; }
      table { width:100%; border-collapse:collapse; margin-top:6px; }
      th, td { border:1px solid #cbd5e1; padding:6px 8px; text-align:left; font-size:12px; }
      th { background:#f1f5f9; font-weight:700; }
      .rx-symbol { font-size:21px; font-weight:900; font-family:Georgia,serif; color:#0f172a; margin:8px 0 4px; }
      .footer-sign { margin-top:32px; display:flex; justify-content:space-between; align-items:flex-end; border-top:1px dashed #94a3b8; padding-top:10px; font-size:12px; }
      .sign-line { border-top:1px solid #0f172a; padding-top:4px; min-width:190px; text-align:center; font-weight:700; }
      @media print { .no-print { display:none !important; } }
    </style></head><body>
    <div class="no-print"><span>${escapeHTML(title)}</span><div><button type="button" onclick="window.print()">Print Document</button> <button type="button" onclick="window.close()">Close</button></div></div>
    ${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
}

function openPrintWindow(title, bodyHtml, pageCss = "@page { size: A4; margin: 12mm; }") {
    const html = _buildPrintDocumentHtml(title, bodyHtml, pageCss);
    const w = window.open("", "_blank", "width=880,height=960");
    if (w) {
        w.document.open();
        w.document.write(html);
        w.document.close();
        return;
    }
    // Hidden iframe fallback if browser pop-up blocker prevents new window (script in document handles window.print())
    try {
        const old = document.getElementById("clinicosPrintFrame");
        if (old) old.remove();
        const iframe = document.createElement("iframe");
        iframe.id = "clinicosPrintFrame";
        iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => { try { iframe.contentWindow.focus(); } catch (_) {} }, 250);
        setTimeout(() => iframe.remove(), 60000);
    } catch (_) {
        showToast("Pop-up blocked! Allow pop-ups to print.", "warn");
    }
}

function buildLetterheadHtml(clinic, doctor, dept, opts = {}) {
    if (opts.allowPreprinted && clinic && clinic.rx_header_mode === "preprinted") {
        return `<div style="height:${Number(clinic.rx_header_mm || 42)}mm;"></div>`;
    }
    const docName = (doctor && doctor.name) || (clinic && clinic.doctor_name) || "";
    const docDeg = (doctor && doctor.degree) || (clinic && clinic.degree) || "";
    const docReg = (doctor && doctor.reg_no) || (clinic && clinic.reg_no) || "";
    const docSpec = (doctor && doctor.specialty) || (dept && dept.name) || (clinic && clinic.specialty) || "";
    const t = THEME_PRESETS[(clinic && clinic.theme) || "ocean"] || THEME_PRESETS.ocean;
    const crossSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>`;
    return `<div class="header-full"><div class="brand-row"><div class="emblem" style="background:${t.primary};">${crossSvg}</div><div><h1 class="clinic-title">${escapeHTML((clinic && clinic.name) || "ClinicOS Facility")}</h1>${clinic && clinic.tagline ? `<div class="clinic-sub" style="font-weight:600;">${escapeHTML(clinic.tagline)}</div>` : ""}<div class="clinic-sub">${escapeHTML((clinic && clinic.address) || "")}${clinic && clinic.city ? ", " + escapeHTML(clinic.city) : ""}</div><div class="clinic-sub">Phone: ${escapeHTML((clinic && clinic.phone) || "-")}${clinic && clinic.gst_number ? " | GSTIN: " + escapeHTML(clinic.gst_number) : ""}</div>${clinic && clinic.timings ? `<div class="clinic-sub">Timings: ${escapeHTML(clinic.timings)}</div>` : ""}</div></div><div class="doc-box"><div class="doc-name" style="color:${t.primary};">${escapeHTML(docName)}</div>${docDeg ? `<div class="doc-meta">${escapeHTML(docDeg)}</div>` : ""}${docSpec ? `<div class="doc-meta">${escapeHTML(docSpec)}</div>` : ""}${docReg ? `<div class="doc-meta"><strong>Reg. No:</strong> ${escapeHTML(docReg)}</div>` : ""}</div></div>`;
}

function printPrescriptionLetterhead(visit, clinic, doctor, dept) {
    const vAnalysis = analyzeVitals(visit && visit.vitals_json);
    const meds = Array.isArray(visit.rx_medicines) ? visit.rx_medicines : [];
    const medsHtml = meds.length > 0
        ? `<table><thead><tr><th>#</th><th>Medicine Name</th><th>Dosage / Timing</th><th>Duration</th></tr></thead><tbody>` + meds.map((m, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHTML(m.name || "")}</strong></td><td>${escapeHTML([m.dosage, m.timing].filter(Boolean).join(" — "))}</td><td>${escapeHTML(m.duration || "")}</td></tr>`).join("") + `</tbody></table>`
        : `<div style="height:80mm;"></div>`;
    const warnSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    const docReg = (doctor && doctor.reg_no) || (clinic && clinic.reg_no) || "";
    const ageLabel = visit.age ? `${visit.age}${visit.age_unit && !/[A-Za-z]/.test(String(visit.age)) ? " " + visit.age_unit : ""}` : "-";
    const vitalsStr = vAnalysis.items.map((it) => {
        const mark = it.flag === "high" ? " (HIGH)" : it.flag === "low" ? " (LOW)" : "";
        return `<span style="display:inline-block;margin-right:14px;${it.flag !== "ok" ? "color:#991b1b;font-weight:700;" : ""}"><strong>${escapeHTML(it.label)}:</strong> ${escapeHTML(it.value)}${mark}</span>`;
    }).join("");
    const html = `${buildLetterheadHtml(clinic, doctor, dept, { allowPreprinted: true })}
        ${Number(visit.rx_revision_count || 0) > 0 ? `<div style="text-align:right;margin-bottom:4px;"><span class="doc-stamp">Revised Rx #${Number(visit.rx_revision_count)}${visit.last_rx_edit_reason ? " — " + escapeHTML(visit.last_rx_edit_reason) : ""}</span></div>` : ""}
        <div class="pt-grid">
            <div><strong>Patient:</strong> ${escapeHTML(visit.name || "-")}</div><div><strong>Age / Sex:</strong> ${escapeHTML(ageLabel)} / ${escapeHTML(visit.gender || "-")}</div><div><strong>Date:</strong> ${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))}</div>
            <div><strong>S/o / D/o / W/o:</strong> ${escapeHTML(visit.father_name || "-")}</div><div><strong>Phone:</strong> ${escapeHTML(visit.phone || "-")}</div><div><strong>UHID / Token:</strong> ${escapeHTML(visit.uhid || "-")} | ${escapeHTML(visit.token_label || ("#" + visit.token_no))}</div>
            <div style="grid-column:span 3;"><strong>Address:</strong> ${escapeHTML(visit.address || "-")} ${visit.visit_purpose ? ` &nbsp;|&nbsp; <strong>Visit Type:</strong> ${escapeHTML(visit.visit_purpose)}` : ""}</div>
        </div>
        ${visit.drug_allergies && !/^nkda$/i.test(String(visit.drug_allergies).trim()) ? `<div class="allergy-box">${warnSvg} <span>KNOWN DRUG ALLERGIES: ${escapeHTML(visit.drug_allergies)}</span></div>` : ""}
        ${vitalsStr || visit.reception_remarks ? `<div class="sec-title">Pre-Examination Vitals & Intake</div><div style="font-size:12px;">${vitalsStr}${visit.reception_remarks ? `<div style="margin-top:4px;"><strong>Remarks:</strong> ${escapeHTML(visit.reception_remarks)}</div>` : ""}</div>` : ""}
        ${visit.chief_complaint ? `<div class="sec-title">Chief Complaints</div><div>${escapeHTML(visit.chief_complaint)}</div>` : ""}
        ${visit.exam_findings ? `<div class="sec-title">Clinical Examination Findings</div><div style="white-space:pre-wrap;">${escapeHTML(visit.exam_findings)}</div>` : ""}
        ${visit.diagnosis ? `<div class="sec-title">Diagnosis</div><div style="font-weight:700;">${escapeHTML(visit.diagnosis)}</div>` : ""}
        <div class="rx-symbol">℞</div>${medsHtml}
        ${visit.advised_procedures ? `<div class="sec-title">In-Clinic Procedures Advised</div><div style="white-space:pre-wrap;">${escapeHTML(visit.advised_procedures)}</div>` : ""}
        ${visit.lab_tests ? `<div class="sec-title">Investigations / Lab Tests Advised</div><div style="white-space:pre-wrap;">${escapeHTML(visit.lab_tests)}</div>` : ""}
        ${visit.advice ? `<div class="sec-title">Advice & Instructions</div><div style="white-space:pre-wrap;">${escapeHTML(visit.advice)}</div>` : ""}
        <div class="footer-sign"><div>${visit.recall_due_date ? `<strong>Next Follow-Up:</strong> ${escapeHTML(formatDateLabel(visit.recall_due_date))}` : "<em>Bring this prescription on your next visit.</em>"}${clinic && clinic.rx_footer_note ? `<div style="font-size:10.5px;color:#475569;margin-top:4px;">${escapeHTML(clinic.rx_footer_note)}</div>` : ""}</div><div class="sign-line">${escapeHTML((doctor && doctor.name) || visit.doctor_name || "Doctor Signature")}${docReg ? `<br><span style="font-weight:400;font-size:11px;">Reg. No: ${escapeHTML(docReg)}</span>` : ""}</div></div>`;
    openPrintWindow(`Rx_${visit.name || "Patient"}`, html);
}

function printFeeReceipt(visit, clinic, doctor, isDuplicate = false) {
    const items = Array.isArray(visit.billing_items) && visit.billing_items.length
        ? visit.billing_items
        : [{ name: `OPD Consultation (${visit.visit_purpose || "OPD"}) — ${visit.doctor_name || "Doctor"} (${visit.dept_code || "OPD"})`, price: Number(visit.fee || 0) }];
    const fee = Number(visit.fee || 0), disc = Number(visit.discount_amount || 0), paid = Number(visit.paid_amount || 0), bal = Number(visit.balance_due || 0), ref = Math.min(Math.max(Number(visit.refund_amount || 0), 0), paid);
    const netCollected = Math.max(paid - ref, 0);
    const isRefunded = visit.payment_status === "Refunded" || (ref > 0 && netCollected === 0);
    const stampCls = (bal > 0 || isRefunded) ? "due" : "paid";
    const stampTxt = isRefunded ? "REFUNDED" : (bal > 0 ? `BALANCE DUE ₹${bal.toFixed(0)}` : (visit.payment_status || "PAID"));
    const html = `${buildLetterheadHtml(clinic, doctor, null)}
        <div style="display:flex;justify-content:space-between;align-items:center;margin:6px 0 10px;">
            <h2 style="margin:0;font-size:15.5px;text-transform:uppercase;letter-spacing:0.6px;">OPD Billing & Fee Receipt</h2>
            <div>${isDuplicate ? `<span class="doc-stamp" style="margin-right:6px;">Duplicate Copy</span>` : ""}<span class="doc-stamp ${stampCls}">${escapeHTML(stampTxt)}</span></div>
        </div>
        <div class="pt-grid">
            <div><strong>Receipt No:</strong> ${escapeHTML(visit.receipt_no || "-")}</div><div><strong>Date:</strong> ${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))}</div><div><strong>Token:</strong> ${escapeHTML(visit.token_label || ("#" + visit.token_no))}</div>
            <div><strong>Patient:</strong> ${escapeHTML(visit.name || "-")}</div><div><strong>UHID:</strong> ${escapeHTML(visit.uhid || "-")}</div><div><strong>Phone:</strong> ${escapeHTML(visit.phone || "-")}</div>
        </div>
        <table><thead><tr><th>#</th><th>Particulars / Service</th><th style="text-align:right;">Amount (₹)</th></tr></thead><tbody>
            ${items.map((it, i) => `<tr><td>${i + 1}</td><td>${escapeHTML(it.name || "Service")}</td><td style="text-align:right;">₹${Number(it.price || 0).toFixed(2)}</td></tr>`).join("")}
            ${disc > 0 ? `<tr><td colspan="2">Discount${visit.discount_reason ? " (" + escapeHTML(visit.discount_reason) + ")" : ""}</td><td style="text-align:right;">- ₹${disc.toFixed(2)}</td></tr>` : ""}
            ${ref > 0 ? `<tr><td colspan="2">Amount Collected Before Refund</td><td style="text-align:right;">₹${paid.toFixed(2)}</td></tr><tr><td colspan="2">Refund (${escapeHTML(visit.refund_reason || "Issued")})</td><td style="text-align:right;">- ₹${ref.toFixed(2)}</td></tr>` : ""}
            <tr><td colspan="2"><strong>${ref > 0 ? "Net Amount Retained" : "Amount Paid"} (${escapeHTML(visit.payment_mode || "Cash")}${visit.payment_ref ? " • Ref: " + escapeHTML(visit.payment_ref) : ""} — ${escapeHTML(visit.payment_status || "Paid")})</strong></td><td style="text-align:right;"><strong>₹${netCollected.toFixed(2)}</strong></td></tr>
            ${bal > 0 ? `<tr style="background:#fef2f2;"><td colspan="2"><strong>Balance Due</strong></td><td style="text-align:right;color:#dc2626;"><strong>₹${bal.toFixed(2)}</strong></td></tr>` : ""}
        </tbody></table>
        <div class="footer-sign"><div>Issued by: ${escapeHTML(visit.created_by || "Reception")} | Gross: ₹${fee.toFixed(2)}</div><div class="sign-line">Authorized Signatory</div></div>`;
    openPrintWindow(`Receipt_${visit.receipt_no || visit.name}`, html);
}

function printLabRequisition(visit, clinic, doctor) {
    const html = `${buildLetterheadHtml(clinic, doctor, null)}
        <h2 style="text-align:center;margin:6px 0 10px;font-size:15.5px;text-transform:uppercase;letter-spacing:0.6px;">Laboratory / Diagnostic Requisition</h2>
        <div class="pt-grid">
            <div><strong>Patient:</strong> ${escapeHTML(visit.name || "-")}</div><div><strong>Age / Sex:</strong> ${escapeHTML(visit.age || "-")} / ${escapeHTML(visit.gender || "-")}</div><div><strong>Date:</strong> ${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))}</div>
            <div><strong>UHID:</strong> ${escapeHTML(visit.uhid || "-")}</div><div><strong>Phone:</strong> ${escapeHTML(visit.phone || "-")}</div><div><strong>Doctor:</strong> ${escapeHTML((doctor && doctor.name) || visit.doctor_name || "-")}</div>
        </div>
        <div class="sec-title">Tests / Investigations Requested</div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:14px;min-height:110px;white-space:pre-wrap;font-size:14px;font-weight:600;">${escapeHTML(visit.lab_tests || "Please specify required investigations.")}</div>
        <div class="footer-sign"><div>Please bring reports on your next OPD visit.</div><div class="sign-line">${escapeHTML((doctor && doctor.name) || visit.doctor_name || "Doctor Signature")}</div></div>`;
    openPrintWindow(`LabReq_${visit.name || "Patient"}`, html);
}

function printMedicalCertificate(visit, clinic, doctor, certData) {
    const isVoid = certData.status === "void";
    const typeTitle = certData.cert_type === "fitness" ? "MEDICAL FITNESS CERTIFICATE" : "MEDICAL LEAVE CERTIFICATE";
    const bodyText = certData.cert_type === "fitness"
        ? `This is to certify that <strong>${escapeHTML(visit.name || "")}</strong> (Age: ${escapeHTML(visit.age || "-")}, Gender: ${escapeHTML(visit.gender || "-")}, UHID: ${escapeHTML(visit.uhid || "-")}, Address: ${escapeHTML(visit.address || "-")}) was examined by me on <strong>${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))}</strong>. He/She has recovered from <strong>${escapeHTML(certData.condition || visit.diagnosis || "illness")}</strong> and is medically <strong>FIT</strong> to resume duties from <strong>${escapeHTML(formatDateLabel(certData.from_date || getTodayIST()))}</strong>.`
        : `This is to certify that <strong>${escapeHTML(visit.name || "")}</strong> (Age: ${escapeHTML(visit.age || "-")}, Gender: ${escapeHTML(visit.gender || "-")}, UHID: ${escapeHTML(visit.uhid || "-")}, Address: ${escapeHTML(visit.address || "-")}) is under my treatment for <strong>${escapeHTML(certData.condition || visit.diagnosis || "medical condition")}</strong>. In my opinion, a period of rest for <strong>${escapeHTML(certData.days || "3")} day(s)</strong> from <strong>${escapeHTML(formatDateLabel(certData.from_date || getTodayIST()))}</strong> to <strong>${escapeHTML(formatDateLabel(certData.to_date || getTodayIST()))}</strong> is essential for recovery.`;
    const docReg = (doctor && doctor.reg_no) || certData.doctor_reg_no || (clinic && clinic.reg_no) || "";
    const html = `${buildLetterheadHtml(clinic, doctor, null)}
        ${isVoid ? `<div style="border:2px solid #dc2626;background:#fef2f2;color:#991b1b;padding:8px 12px;font-weight:800;text-align:center;margin-bottom:10px;">CANCELLED / VOID CERTIFICATE${certData.void_reason ? " — " + escapeHTML(certData.void_reason) : ""}</div>` : ""}
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:8px;"><strong>Certificate Reg. No: ${escapeHTML(certData.cert_no || "-")}</strong><span>Date: ${escapeHTML(formatDateLabel(certData.issued_day || getTodayIST()))}</span></div>
        <h2 style="text-align:center;margin:10px 0 16px;font-size:16.5px;text-decoration:underline;letter-spacing:0.8px;">${typeTitle}</h2>
        <p style="font-size:14px;line-height:1.85;text-align:justify;">${bodyText}</p>
        <p style="font-size:13px;margin-top:12px;"><strong>Identification Mark (MCI Reg. 1.3.3):</strong> ${escapeHTML(certData.identification_mark || "Verified on file")}</p>
        ${certData.remarks ? `<p style="font-size:13px;"><strong>Remarks:</strong> ${escapeHTML(certData.remarks)}</p>` : ""}
        <div class="footer-sign" style="margin-top:56px;">
            <div class="sign-line">Patient Signature / Thumb Impression</div>
            <div class="sign-line">${escapeHTML((doctor && doctor.name) || certData.doctor_name || visit.doctor_name || "Doctor")}<br><span style="font-weight:400;font-size:11px;">${escapeHTML(docReg ? "Reg. No: " + docReg : "")}</span></div>
        </div>`;
    openPrintWindow(`Certificate_${certData.cert_no || visit.name}`, html);
}

function printThermalTokenSlip(visit, clinic, doctor, dept) {
    const html = `<div style="text-align:center;font-family:'Courier New',monospace;padding:4px;"><div style="font-size:15px;font-weight:900;">${escapeHTML((clinic && clinic.name) || "Clinic")}</div><div style="font-size:11px;">${escapeHTML((clinic && clinic.phone) || "")}</div><div style="border-top:1px dashed #000;margin:6px 0;"></div><div style="font-size:11px;">OPD TOKEN (${escapeHTML((dept && dept.name) || visit.dept_code || "OPD")})</div><div style="font-size:34px;font-weight:900;margin:4px 0;letter-spacing:-0.02em;">${escapeHTML(visit.token_label || ("#" + visit.token_no))}</div><div style="font-size:12px;font-weight:700;">${escapeHTML(visit.name || "")}</div><div style="font-size:11px;">UHID: ${escapeHTML(visit.uhid || "-")}</div><div style="font-size:11px;">Doctor: ${escapeHTML((doctor && doctor.name) || visit.doctor_name || "")}</div>${doctor && doctor.room_no ? `<div style="font-size:11px;font-weight:700;">Room: ${escapeHTML(doctor.room_no)}</div>` : ""}<div style="font-size:11px;">Date: ${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))} (${escapeHTML(visit.shift_key || "")})</div><div style="border-top:1px dashed #000;margin:6px 0;"></div><div style="font-size:10.5px;">Paid: ₹${Number(visit.paid_amount || 0)} (${escapeHTML(visit.payment_status || "Paid")})${Number(visit.balance_due || 0) > 0 ? " | Bal: ₹" + Number(visit.balance_due) : ""}</div></div>`;
    openPrintWindow(`Token_${visit.token_label || visit.token_no}`, html, "@page { size: 80mm auto; margin: 4mm; }");
}

function printCombinedTokenAndReceipt(visit, clinic, doctor, dept) {
    const items = Array.isArray(visit.billing_items) && visit.billing_items.length
        ? visit.billing_items
        : [{ name: visit.visit_purpose || "OPD Consultation", price: Number(visit.fee || 0) }];
    const itemsText = items.map((it) => `<div style="display:flex;justify-content:space-between;font-size:10.5px;"><span>${escapeHTML(it.name || "Item")}</span><span>₹${Number(it.price || 0).toFixed(0)}</span></div>`).join("");
    const html = `<div style="font-family:'Courier New',monospace;padding:4px;"><div style="text-align:center;"><div style="font-size:14.5px;font-weight:900;">${escapeHTML((clinic && clinic.name) || "Clinic")}</div><div style="font-size:10.5px;">${escapeHTML((clinic && clinic.phone) || "")}</div><div style="border-top:1px dashed #000;margin:6px 0;"></div><div style="font-size:11px;">OPD TOKEN (${escapeHTML((dept && dept.name) || visit.dept_code || "OPD")})</div><div style="font-size:32px;font-weight:900;margin:2px 0;">${escapeHTML(visit.token_label || ("#" + visit.token_no))}</div><div style="font-size:12px;font-weight:700;">${escapeHTML(visit.name || "")} (${escapeHTML(visit.age || "-")}/${escapeHTML(visit.gender || "-")})</div><div style="font-size:10.5px;">UHID: ${escapeHTML(visit.uhid || "-")} | Doc: ${escapeHTML((doctor && doctor.name) || visit.doctor_name || "")}</div>${doctor && doctor.room_no ? `<div style="font-size:10.5px;font-weight:700;">Room: ${escapeHTML(doctor.room_no)}</div>` : ""}<div style="font-size:10.5px;">${escapeHTML(formatDateLabel(visit.token_day || getTodayIST()))} (${escapeHTML(visit.shift_key || "")})</div></div><div style="border-top:1px dashed #000;margin:6px 0;"></div><div style="font-size:10.5px;font-weight:700;margin-bottom:3px;">Receipt: ${escapeHTML(visit.receipt_no || "-")}</div>${itemsText}<div style="border-top:1px dotted #000;margin:4px 0;"></div>${Number(visit.discount_amount || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:10.5px;"><span>Discount</span><span>-₹${Number(visit.discount_amount).toFixed(0)}</span></div>` : ""}<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;"><span>Paid (${escapeHTML(visit.payment_mode || "Cash")} - ${escapeHTML(visit.payment_status || "Paid")})</span><span>₹${Number(visit.paid_amount || 0).toFixed(0)}</span></div>${Number(visit.balance_due || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:10.5px;font-weight:700;"><span>Balance Due</span><span>₹${Number(visit.balance_due).toFixed(0)}</span></div>` : ""}</div>`;
    openPrintWindow(`SlipReceipt_${visit.token_label || visit.token_no}`, html, "@page { size: 80mm auto; margin: 4mm; }");
}

function printClinicQrPoster(clinic, portalUrl) {
    const qrSvg = buildQrSvg(portalUrl, 280);
    const t = THEME_PRESETS[(clinic && clinic.theme) || "ocean"] || THEME_PRESETS.ocean;
    const html = `<div style="text-align:center;padding:28px 20px;border:2.5px solid ${t.primary};border-radius:14px;max-width:600px;margin:14px auto;background:#ffffff;"><div style="font-size:12px;font-weight:800;color:${t.primary};letter-spacing:1.5px;text-transform:uppercase;">Live OPD Token & Self-Check-In</div><h1 style="font-size:28px;margin:8px 0 4px;color:#0f172a;">${escapeHTML((clinic && clinic.name) || "Clinic")}</h1><div style="font-size:13.5px;color:#475569;margin-bottom:22px;">${escapeHTML((clinic && clinic.address) || "")}</div><div style="display:inline-block;padding:14px;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:10px;">${qrSvg}</div><h2 style="font-size:19px;margin:20px 0 6px;color:#0f172a;">Scan with Phone Camera</h2><p style="font-size:13.5px;color:#334155;margin:0 0 14px;">1. Check Live Token Running Now &nbsp;•&nbsp; 2. Request Online Self-Check-In</p><div style="font-size:11.5px;color:#475569;word-break:break-all;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 12px;border-radius:6px;">${escapeHTML(portalUrl)}</div></div>`;
    openPrintWindow(`QR_Poster_${(clinic && clinic.slug) || "clinic"}`, html);
}

function printEodCashReport(eod, byDoctor, byStaffShift, clinic, fromDate, toDate) {
    const docRows = (byDoctor || []).map((d) => `<tr><td>${escapeHTML(d.doctor_name || d.doctor_id)}</td><td style="text-align:right;">${d.visits || 0}</td><td style="text-align:right;">₹${Number(d.net_collection || 0).toFixed(2)}</td></tr>`).join("") || `<tr><td colspan="3">No doctor data.</td></tr>`;
    const staffRows = (byStaffShift || []).map((s) => `<tr><td>${escapeHTML(s.staff)} (${escapeHTML(s.shift_key)})</td><td style="text-align:right;">${s.visits || 0}</td><td style="text-align:right;">₹${Number(s.cash || 0).toFixed(2)}</td><td style="text-align:right;">₹${Number(s.upi || 0).toFixed(2)}</td><td style="text-align:right;">₹${Number(s.card || 0).toFixed(2)}</td><td style="text-align:right;"><strong>₹${Number(s.net || 0).toFixed(2)}</strong></td></tr>`).join("") || `<tr><td colspan="6">No shift data.</td></tr>`;
    const html = `${buildLetterheadHtml(clinic, null, null)}
        <h2 style="text-align:center;margin:8px 0 12px;font-size:15.5px;text-transform:uppercase;letter-spacing:0.6px;">End-of-Day Shift Cash Handover Report</h2>
        <div style="margin-bottom:10px;font-size:12.5px;"><strong>Period:</strong> ${escapeHTML(formatDateLabel(fromDate))} to ${escapeHTML(formatDateLabel(toDate))} &nbsp;|&nbsp; <strong>Printed:</strong> ${escapeHTML(formatDateLabel(getTodayIST()))}</div>
        <table><thead><tr><th>Collection Head</th><th style="text-align:right;">Amount / Count</th></tr></thead><tbody>
            <tr><td>Total Active / Completed Visits</td><td style="text-align:right;">${eod.total_visits || 0} / ${eod.completed_visits || 0}</td></tr>
            <tr><td>Gross Billed / Discounts / Refunds</td><td style="text-align:right;">₹${Number(eod.gross_fee||0).toFixed(2)} / -₹${Number(eod.total_discount||0).toFixed(2)} / -₹${Number(eod.total_refund||0).toFixed(2)}</td></tr>
            <tr><td>Cash / UPI / Card</td><td style="text-align:right;">₹${Number(eod.cash_total||0).toFixed(2)} / ₹${Number(eod.upi_total||0).toFixed(2)} / ₹${Number(eod.card_total||0).toFixed(2)}</td></tr>
            <tr style="background:#f0fdf4;"><td><strong>TOTAL NET COLLECTION</strong></td><td style="text-align:right;"><strong>₹${Number(eod.net_collection || 0).toFixed(2)}</strong></td></tr>
            <tr><td>Balance Due / Pending</td><td style="text-align:right;">₹${Number(eod.pending_fee || 0).toFixed(2)}</td></tr>
        </tbody></table>
        <div class="sec-title">Per-Receptionist & Shift Cash Drawer Handover</div>
        <table><thead><tr><th>Staff & Shift</th><th style="text-align:right;">Visits</th><th style="text-align:right;">Cash</th><th style="text-align:right;">UPI</th><th style="text-align:right;">Card</th><th style="text-align:right;">Net</th></tr></thead><tbody>${staffRows}</tbody></table>
        <div class="sec-title">Doctor-Wise Breakdown</div>
        <table><thead><tr><th>Doctor</th><th style="text-align:right;">Visits</th><th style="text-align:right;">Net Collection</th></tr></thead><tbody>${docRows}</tbody></table>
        <div class="footer-sign"><div class="sign-line">Reception Shift Handover</div><div class="sign-line">Clinic Admin / Owner Verified</div></div>`;
    openPrintWindow(`EOD_Report_${fromDate}_to_${toDate}`, html);
}

function initInactivityAutoLock(onLock, timeoutMs = 30 * 60 * 1000) {
    let timer = null;
    const reset = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { if (typeof onLock === "function") onLock(); }, timeoutMs); };
    ["mousemove", "keydown", "click", "touchstart"].forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
}

function printSaasInvoice(payment, clinic) {
    const html = `
        <div class="header-full">
            <div><h1 class="clinic-title">ClinicOS Subscription Receipt</h1><div class="clinic-sub">Powered by DigiConvo • Multi-City Healthcare SaaS</div></div>
            <div class="doc-box"><div class="doc-name">${escapeHTML(payment.invoice_no || "-")}</div><div class="doc-meta">Date: ${escapeHTML(formatDateTimeIST(payment.paid_at))}</div></div>
        </div>
        <div class="pt-grid">
            <div><strong>Billed To:</strong> ${escapeHTML((clinic && clinic.name) || payment.clinic_name || payment.slug)}</div>
            <div><strong>Plan Tier:</strong> ${escapeHTML((payment.plan_tier || "starter").toUpperCase())}</div>
            <div><strong>Payment Mode:</strong> ${escapeHTML((payment.gateway || "upi").toUpperCase())}</div>
            <div><strong>City:</strong> ${escapeHTML((clinic && clinic.city) || payment.city || "-")}</div>
            <div><strong>GSTIN:</strong> ${escapeHTML((clinic && clinic.gst_number) || payment.gst_number || "Unregistered")}</div>
            <div><strong>Ref / Txn ID:</strong> ${escapeHTML(payment.gateway_payment_id || "-")}</div>
        </div>
        <table><thead><tr><th>Description</th><th style="text-align:right;">Validity Added</th><th style="text-align:right;">Amount Paid (₹)</th></tr></thead><tbody>
            <tr><td>ClinicOS Cloud OPD Subscription (${escapeHTML((payment.plan_tier || "starter").toUpperCase())})</td><td style="text-align:right;">+${Number(payment.days_added || 30)} Days</td><td style="text-align:right;"><strong>₹${Number(payment.amount || 0).toFixed(2)}</strong></td></tr>
        </tbody></table>
        ${payment.notes ? `<div style="margin-top:10px;font-size:12px;"><strong>Notes:</strong> ${escapeHTML(payment.notes)}</div>` : ""}
        <div class="footer-sign"><div>Computer-generated SaaS subscription receipt.</div><div class="sign-line">ClinicOS Billing Desk</div></div>`;
    openPrintWindow(`Invoice_${payment.invoice_no || "ClinicOS"}`, html);
}

function printPharmacyGstInvoice(bill, clinic) {
    const items = Array.isArray(bill.items) ? bill.items : [];
    const rows = items.map((it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHTML(it.medicine_name || "")}</strong>${it.generic_name ? `<br><span style="font-size:10.5px;color:#475569;">${escapeHTML(it.generic_name)}</span>` : ""}${it.substituted_from ? `<br><span style="font-size:10px;color:#b45309;">Sub for: ${escapeHTML(it.substituted_from)}</span>` : ""}</td>
        <td>${escapeHTML(it.batch_no || "-")}</td>
        <td>${escapeHTML(it.expiry_date ? formatDateLabel(it.expiry_date) : "-")}</td>
        <td style="text-align:right;">${Number(it.qty || 0)}</td>
        <td style="text-align:right;">₹${Number(it.unit_rate || it.unit_mrp || 0).toFixed(2)}</td>
        <td style="text-align:right;">${Number(it.discount_pct || 0)}%</td>
        <td style="text-align:right;">₹${Number(it.taxable || 0).toFixed(2)}</td>
        <td style="text-align:right;">${Number(it.gst_pct || 0)}%<br><span style="font-size:10px;">₹${Number(it.gst_amt || 0).toFixed(2)}</span></td>
        <td style="text-align:right;"><strong>₹${Number(it.line_total || 0).toFixed(2)}</strong></td>
    </tr>`).join("") || `<tr><td colspan="10">No items.</td></tr>`;

    const paid = Number(bill.paid_amount || 0);
    const ref = Number(bill.refund_amount || 0);
    const html = `${buildLetterheadHtml(clinic, null, null)}
        <h2 style="text-align:center;margin:8px 0 12px;font-size:15px;text-transform:uppercase;letter-spacing:0.6px;">Pharmacy Tax Invoice (GST Inclusive)</h2>
        <div class="pt-grid">
            <div><strong>Bill No:</strong> ${escapeHTML(bill.bill_no || "-")}</div>
            <div><strong>Date:</strong> ${escapeHTML(formatDateTimeIST(bill.created_at || new Date()))}</div>
            <div><strong>Patient:</strong> ${escapeHTML(bill.patient_name || "-")} ${bill.uhid ? `(${escapeHTML(bill.uhid)})` : ""}</div>
            <div><strong>Phone:</strong> ${escapeHTML(bill.phone || "-")}</div>
            <div><strong>Prescribed By:</strong> ${escapeHTML(bill.doctor_name || "Self / OTC")}</div>
            <div><strong>Payment:</strong> ${escapeHTML(bill.payment_mode || "Cash")} (${escapeHTML(bill.payment_status || "Paid")})</div>
        </div>
        <table>
            <thead><tr><th>#</th><th>Medicine & Generic</th><th>Batch</th><th>Exp</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Rate</th><th style="text-align:right;">Disc</th><th style="text-align:right;">Taxable</th><th style="text-align:right;">GST</th><th style="text-align:right;">Total</th></tr></thead>
            <tbody>${rows}</tbody>
        </table>
        <div style="display:flex;justify-content:flex-end;margin-top:12px;">
            <table style="width:320px;margin:0;">
                <tbody>
                    <tr><td>Gross Subtotal</td><td style="text-align:right;">₹${Number(bill.subtotal || 0).toFixed(2)}</td></tr>
                    ${Number(bill.discount_amount || 0) > 0 ? `<tr><td>Bill Discount ${bill.discount_reason ? `(${escapeHTML(bill.discount_reason)})` : ""}</td><td style="text-align:right;">-₹${Number(bill.discount_amount).toFixed(2)}</td></tr>` : ""}
                    <tr><td>Included GST (CGST+SGST)</td><td style="text-align:right;">₹${Number(bill.tax_total || 0).toFixed(2)}</td></tr>
                    <tr style="background:#f8fafc;"><td><strong>Net Payable</strong></td><td style="text-align:right;"><strong>₹${Number(bill.net_total || 0).toFixed(2)}</strong></td></tr>
                    <tr><td>Amount Paid</td><td style="text-align:right;">₹${paid.toFixed(2)}</td></tr>
                    ${Number(bill.balance_due || 0) > 0 ? `<tr style="color:#b91c1c;"><td><strong>Balance Due</strong></td><td style="text-align:right;"><strong>₹${Number(bill.balance_due).toFixed(2)}</strong></td></tr>` : ""}
                    ${ref > 0 ? `<tr style="color:#b45309;"><td>Refunded</td><td style="text-align:right;">-₹${ref.toFixed(2)}</td></tr>` : ""}
                </tbody>
            </table>
        </div>
        <div class="footer-sign"><div>Thank you • Get well soon. Goods once sold handled as per clinic policy.</div><div class="sign-line">Pharmacist / Authorized Signatory</div></div>`;
    openPrintWindow(`Pharmacy_Bill_${bill.bill_no || bill.patient_name}`, html);
}

function printPharmacyThermalBill(bill, clinic) {
    const items = Array.isArray(bill.items) ? bill.items : [];
    const lines = items.map((it) => `<div style="font-size:11px;margin-bottom:4px;"><div><strong>${escapeHTML(it.medicine_name || "")}</strong></div><div style="display:flex;justify-content:space-between;color:#333;"><span>B:${escapeHTML(it.batch_no || "-")} | ${Number(it.qty || 0)} x ₹${Number(it.unit_rate || 0).toFixed(2)}</span><span>₹${Number(it.line_total || 0).toFixed(2)}</span></div></div>`).join("");
    const html = `<div style="font-family:'Courier New',monospace;padding:4px;"><div style="text-align:center;"><div style="font-size:14px;font-weight:900;">${escapeHTML((clinic && clinic.name) || "Clinic")} PHARMACY</div><div style="font-size:10px;">${escapeHTML((clinic && clinic.address) || "")}</div>${clinic && clinic.gst_number ? `<div style="font-size:10px;">GSTIN: ${escapeHTML(clinic.gst_number)}</div>` : ""}<div style="border-top:1px dashed #000;margin:5px 0;"></div></div><div style="font-size:10.5px;">Bill: <strong>${escapeHTML(bill.bill_no || "-")}</strong> | ${escapeHTML(formatDateLabel(bill.bill_day || getTodayIST()))}</div><div style="font-size:10.5px;">Pt: ${escapeHTML(bill.patient_name || "")} ${bill.uhid ? `(${escapeHTML(bill.uhid)})` : ""}</div><div style="border-top:1px dashed #000;margin:5px 0;"></div>${lines}<div style="border-top:1px dashed #000;margin:5px 0;"></div>${Number(bill.discount_amount || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:10.5px;"><span>Discount</span><span>-₹${Number(bill.discount_amount).toFixed(2)}</span></div>` : ""}<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;"><span>NET TOTAL</span><span>₹${Number(bill.net_total || 0).toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;font-size:10.5px;"><span>Incl. GST: ₹${Number(bill.tax_total || 0).toFixed(2)}</span><span>Paid (${escapeHTML(bill.payment_mode || "Cash")}): ₹${Number(bill.paid_amount || 0).toFixed(2)}</span></div>${Number(bill.balance_due || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;"><span>BALANCE DUE</span><span>₹${Number(bill.balance_due).toFixed(2)}</span></div>` : ""}</div>`;
    openPrintWindow(`POS_${bill.bill_no || "bill"}`, html, "@page { size: 80mm auto; margin: 4mm; }");
}

function printPharmacyRxLabels(patientName, uhid, items, clinic) {
    const tags = (items || []).map((it) => `<div style="border:1px solid #000;border-radius:4px;padding:7px 9px;margin-bottom:8px;page-break-inside:avoid;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;border-bottom:1px dashed #475569;padding-bottom:2px;margin-bottom:4px;">${escapeHTML((clinic && clinic.name) || "Clinic Pharmacy")}</div>
        <div style="font-size:11px;"><strong>Pt:</strong> ${escapeHTML(patientName || "")} ${uhid ? `(${escapeHTML(uhid)})` : ""}</div>
        <div style="font-size:12.5px;font-weight:800;margin:3px 0;">${escapeHTML(it.medicine_name || it.name || "")}</div>
        <div style="font-size:11.5px;font-weight:700;background:#f1f5f9;padding:3px 6px;border-radius:3px;">${escapeHTML(it.instructions || [it.dosage, it.duration].filter(Boolean).join(" • ") || "As directed by doctor")}</div>
        ${it.qty ? `<div style="font-size:10px;margin-top:3px;">Qty: ${Number(it.qty)} ${it.batch_no ? `| Batch: ${escapeHTML(it.batch_no)}` : ""}</div>` : ""}
    </div>`).join("");
    openPrintWindow(`Dosage_Labels_${patientName || "Rx"}`, `<div style="max-width:300px;margin:0 auto;">${tags}</div>`, "@page { size: 80mm auto; margin: 4mm; }");
}

function printLabSampleLabels(order, clinic) {
    const tests = Array.isArray(order.tests_json) ? order.tests_json : [];
    const byTube = new Map();
    tests.forEach((t) => {
        const key = `${t.sample_type || "Sample"}||${t.container_color || "Red/Yellow"}`;
        if (!byTube.has(key)) byTube.set(key, { sample: t.sample_type || "Sample", color: t.container_color || "Red/Yellow", codes: [] });
        byTube.get(key).codes.push(t.test_code || t.name);
    });
    const stickers = Array.from(byTube.values()).map((g) => `<div style="border:1.5px solid #0f172a;border-radius:4px;padding:7px 9px;margin-bottom:8px;font-family:'Courier New',monospace;page-break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;font-weight:900;">
            <span>${escapeHTML((clinic && clinic.name) || "Clinic Lab")}</span>
            <span>${order.priority && order.priority !== "routine" ? `[${escapeHTML(order.priority.toUpperCase())}]` : ""}</span>
        </div>
        <div style="font-size:14px;font-weight:900;letter-spacing:1px;margin:3px 0;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:3px 0;text-align:center;">*${escapeHTML(order.sample_barcode || order.order_no)}*</div>
        <div style="font-size:11.5px;font-weight:700;">${escapeHTML(order.patient_name || "")} (${escapeHTML(order.age || "-")}/${escapeHTML(order.gender || "-")})</div>
        <div style="font-size:10.5px;">UHID: ${escapeHTML(order.uhid || "-")} | Order: ${escapeHTML(order.order_no || "")}</div>
        <div style="font-size:11px;font-weight:700;margin-top:3px;">Tube: ${escapeHTML(g.color)} — ${escapeHTML(g.sample)}</div>
        <div style="font-size:10.5px;">Tests: ${escapeHTML(g.codes.join(", "))}</div>
    </div>`).join("");
    openPrintWindow(`Lab_Barcodes_${order.order_no || "sample"}`, `<div style="max-width:300px;margin:0 auto;">${stickers}</div>`, "@page { size: 80mm auto; margin: 4mm; }");
}

function printLabDiagnosticReport(order, clinic) {
    const tests = Array.isArray(order.tests_json) ? order.tests_json : [];
    const grouped = new Map();
    tests.forEach((t) => {
        const cat = t.category || "Pathology";
        if (!grouped.has(cat)) grouped.set(cat, []);
        grouped.get(cat).push(t);
    });

    let sectionsHtml = "";
    grouped.forEach((catTests, catName) => {
        const testRows = catTests.map((t) => {
            const results = Array.isArray(t.results) ? t.results : [];
            const analyteRows = results.map((r) => {
                const fl = String(r.flag || "normal").toLowerCase();
                const isAbn = fl !== "normal";
                const flagColor = fl === "critical" ? "#b91c1c" : fl === "high" ? "#b45309" : fl === "low" ? "#1d4ed8" : "#047857";
                const flagTag = isAbn ? ` <span style="display:inline-block;padding:1px 5px;border-radius:3px;font-size:10px;font-weight:800;color:#fff;background:${flagColor};">${escapeHTML(fl.toUpperCase())}</span>` : "";
                const refDisplay = r.ref_text || ((r.ref_low !== undefined && r.ref_high !== undefined && r.ref_low !== "" && r.ref_high !== "") ? `${r.ref_low} - ${r.ref_high}` : "-");
                return `<tr>
                    <td style="padding-left:14px;">${escapeHTML(r.label || t.name)}</td>
                    <td style="font-weight:${isAbn ? "800" : "600"};color:${isAbn ? flagColor : "#0f172a"};">${escapeHTML(r.value || "Pending")}${flagTag}</td>
                    <td>${escapeHTML(r.unit || "")}</td>
                    <td>${escapeHTML(refDisplay)}</td>
                </tr>`;
            }).join("");
            return `<tr style="background:#f8fafc;"><td colspan="4"><strong>${escapeHTML(t.name)}</strong> <span style="font-size:11px;color:#475569;">(${escapeHTML(t.sample_type || "-")})</span>${t.comments ? ` — <em>${escapeHTML(t.comments)}</em>` : ""}</td></tr>${analyteRows}`;
        }).join("");
        sectionsHtml += `<div class="sec-title">${escapeHTML(catName)}</div><table><thead><tr><th style="width:36%;">Test / Analyte</th><th style="width:24%;">Result</th><th style="width:14%;">Unit</th><th style="width:26%;">Reference Interval</th></tr></thead><tbody>${testRows}</tbody></table>`;
    });

    const html = `${buildLetterheadHtml(clinic, null, null)}
        <h2 style="text-align:center;margin:8px 0 10px;font-size:15.5px;text-transform:uppercase;letter-spacing:0.6px;">Diagnostic Laboratory Report</h2>
        <div class="pt-grid">
            <div><strong>Patient Name:</strong> ${escapeHTML(order.patient_name || "-")}</div>
            <div><strong>Order / Sample ID:</strong> ${escapeHTML(order.order_no || "-")} (${escapeHTML(order.sample_barcode || "")})</div>
            <div><strong>Age / Gender:</strong> ${escapeHTML(order.age || "-")}${escapeHTML(order.age_unit || "Y")} / ${escapeHTML(order.gender || "-")}</div>
            <div><strong>UHID / Phone:</strong> ${escapeHTML(order.uhid || "-")} | ${escapeHTML(order.phone || "-")}</div>
            <div><strong>Ref. Doctor:</strong> ${escapeHTML(order.doctor_name || "Self")}</div>
            <div><strong>Collected / Verified:</strong> ${escapeHTML(order.collected_at ? formatDateTimeIST(order.collected_at) : "-")} / ${escapeHTML(order.verified_at ? formatDateTimeIST(order.verified_at) : "Pending Verification")}</div>
        </div>
        ${order.critical_flag ? `<div style="background:#fef2f2;border:1.5px solid #dc2626;color:#991b1b;padding:8px 12px;border-radius:6px;font-weight:700;margin-bottom:10px;font-size:12px;">CRITICAL ALERT: Panic / Critical value detected. Immediate clinician review advised.</div>` : ""}
        ${sectionsHtml}
        ${order.clinical_notes ? `<div style="margin-top:10px;padding:8px 10px;background:#f8fafc;border-left:3px solid #0284c7;font-size:12px;"><strong>Lab Remarks / Interpretation:</strong> ${escapeHTML(order.clinical_notes)}</div>` : ""}
        <div style="font-size:10.5px;color:#475569;margin-top:14px;">All abnormal results are flagged and verified before release. Test results should always be correlated clinically by the treating physician.</div>
        <div class="footer-sign"><div class="sign-line">Lab Technician (${escapeHTML(order.collected_by || "-")})</div><div class="sign-line">Verified By / Pathologist (${escapeHTML(order.verified_by || "Pending")})</div></div>`;
    openPrintWindow(`LabReport_${order.order_no || order.patient_name}`, html);
}

function sendWhatsAppPharmacyBill(bill, clinic) {
    if (!bill || !bill.phone) { showToast("Patient phone number required for WhatsApp.", "warn"); return; }
    const itemLines = (bill.items || []).slice(0, 12).map((it) => `• ${it.medicine_name} x${it.qty}: ₹${Number(it.line_total || 0).toFixed(2)}`).join("\n");
    const msg = `Namaste *${bill.patient_name || "Patient"}*,\nYour pharmacy bill from *${(clinic && clinic.name) || "Clinic"}* is ready:\n\n*Bill No:* ${bill.bill_no}\n${itemLines}\n\n*Net Total:* ₹${Number(bill.net_total || 0).toFixed(2)}\n*Paid (${bill.payment_mode}):* ₹${Number(bill.paid_amount || 0).toFixed(2)}${Number(bill.balance_due || 0) > 0 ? `\n*Balance Due:* ₹${Number(bill.balance_due).toFixed(2)}` : ""}\n\nGet well soon!`;
    openWhatsApp(bill.phone, msg);
}

function sendWhatsAppLabReport(order, clinic) {
    if (!order || !order.phone) { showToast("Patient phone number required for WhatsApp.", "warn"); return; }
    const testNames = (order.tests_json || []).map((t) => `${t.name}`).join(", ");
    const abn = [];
    (order.tests_json || []).forEach((t) => {
        (t.results || []).forEach((r) => {
            if (r.value && r.flag && r.flag !== "normal") abn.push(`• ${r.label}: ${r.value} ${r.unit || ""} [${String(r.flag).toUpperCase()}]`);
        });
    });
    const statusLabel = order.status === "verified" || order.status === "delivered" ? "VERIFIED & READY" : String(order.status || "in progress").toUpperCase();
    const msg = `Namaste *${order.patient_name || "Patient"}*,\nYour diagnostic report at *${(clinic && clinic.name) || "Clinic"}* is *${statusLabel}*.\n\n*Order No:* ${order.order_no}\n*Tests:* ${testNames}\n${abn.length ? `\n*Flagged Findings (consult your doctor):*\n${abn.slice(0, 6).join("\n")}\n` : ""}${order.critical_flag ? "\n*URGENT:* Please contact your doctor promptly regarding your report.\n" : ""}Collect your signed copy from our Laboratory desk or reply here.`;
    openWhatsApp(order.phone, msg);
}

// =========================================================
// 8. UNIVERSAL CSV / EXCEL BULK IMPORT ENGINE
// =========================================================
function parseDelimitedText(rawText) {
    const clean = String(rawText || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!clean) return [];
    const firstLine = clean.split("\n")[0] || "";
    const tabCount = (firstLine.match(/\t/g) || []).length;
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const delim = tabCount > commaCount ? "\t" : (semiCount > commaCount ? ";" : ",");

    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        if (inQuotes) {
            if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
            else if (ch === '"') inQuotes = false;
            else cell += ch;
        } else {
            if (ch === '"') inQuotes = true;
            else if (ch === delim) { row.push(cell.trim()); cell = ""; }
            else if (ch === "\n") {
                row.push(cell.trim());
                if (row.some((c) => c !== "")) rows.push(row);
                row = []; cell = "";
            } else cell += ch;
        }
    }
    row.push(cell.trim());
    if (row.some((c) => c !== "")) rows.push(row);
    return rows;
}

function normalizeSpreadsheetDate(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === "") return "";
    if (typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 20000 && rawVal < 80000) {
        const d = new Date(Date.UTC(1899, 11, 30) + Math.round(rawVal) * 86400000);
        return d.toISOString().slice(0, 10);
    }
    const s = String(rawVal).trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    m = s.match(/^(\d{4})[\/\-](\d{1,2})$/);
    if (m) {
        const y = Number(m[1]), mo = Number(m[2]);
        if (mo >= 1 && mo <= 12) return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
    }
    m = s.match(/^(\d{1,2})[\/\-](\d{2,4})$/);
    if (m) {
        const mo = Number(m[1]), yrRaw = Number(m[2]);
        const y = m[2].length === 2 ? 2000 + yrRaw : yrRaw;
        if (mo >= 1 && mo <= 12) return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
    }
    return "";
}

let _xlsxLoaderPromise = null;
function loadXlsxLibrary() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (_xlsxLoaderPromise) return _xlsxLoaderPromise;
    _xlsxLoaderPromise = new Promise((resolve, reject) => {
        const sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
        sc.async = true;
        sc.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error("Excel reader unavailable."));
        sc.onerror = () => {
            _xlsxLoaderPromise = null;
            reject(new Error("Could not load Excel (.xlsx) reader. Please save as CSV or paste directly from Excel."));
        };
        document.head.appendChild(sc);
    });
    return _xlsxLoaderPromise;
}

async function readSpreadsheetFile(file) {
    if (!file) return [];
    const name = String(file.name || "").toLowerCase();
    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        const XLSX = await loadXlsxLibrary();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array", cellDates: false });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) return [];
        const matrix = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1, defval: "", raw: true });
        return matrix.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim() !== ""));
    }
    const text = await file.text();
    return parseDelimitedText(text);
}

function downloadCsvTemplate(filename, headers, sampleRows) {
    const lines = [headers.map(csvEscape).join(",")];
    (sampleRows || []).forEach((r) => lines.push(r.map(csvEscape).join(",")));
    _triggerCsvBlobDownload(lines, filename || "ClinicOS_Template.csv");
}

function mapSpreadsheetRows(matrix, aliasMap) {
    if (!Array.isArray(matrix) || matrix.length < 2) return [];
    const rawHeaders = matrix[0].map((h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]+/g, ""));
    const colToField = rawHeaders.map((normH) => {
        for (const [field, aliases] of Object.entries(aliasMap || {})) {
            if (field === normH || (aliases || []).includes(normH)) return field;
        }
        return "";
    });
    const out = [];
    for (let i = 1; i < matrix.length; i++) {
        const row = matrix[i] || [];
        const obj = { _rowNum: i + 1 };
        let hasData = false;
        colToField.forEach((f, ci) => {
            if (!f) return;
            const val = row[ci] !== undefined && row[ci] !== null ? String(row[ci]).trim() : "";
            if (val !== "") hasData = true;
            if (obj[f] === undefined) obj[f] = row[ci];
        });
        if (hasData) out.push(obj);
    }
    return out;
}

function openBulkImportModal(cfg) {
    closeAllOpenModals();
    const bg = document.createElement("div");
    bg.id = "clinicosSysDialog";
    bg.className = "modal-bg";
    bg.setAttribute("role", "dialog");
    bg.setAttribute("aria-modal", "true");

    const modeHtml = Array.isArray(cfg.modes) && cfg.modes.length
        ? `<div class="section-panel mb-8">
            <label for="impModeSel" style="margin-top:0;">Import Strategy (Prevents Stock & Price Discrepancies)</label>
            <select id="impModeSel">${cfg.modes.map((m) => `<option value="${escapeHTML(m.value)}">${escapeHTML(m.label)}</option>`).join("")}</select>
            ${cfg.refField ? `<div id="impRefWrap" class="mt-6"><label for="impRefInput">${escapeHTML(cfg.refField.label)}</label><input id="impRefInput" placeholder="${escapeHTML(cfg.refField.placeholder || "")}"></div>` : ""}
           </div>`
        : "";

    bg.innerHTML = `<div class="modal modal-lg">
        <div class="modal-head">
            <div>
                <h3>${escapeHTML(cfg.title || "Bulk CSV / Excel Import")}</h3>
                <div class="muted">${escapeHTML(cfg.subtitle || "Upload .xlsx, .xls, or .csv — or paste rows directly from Excel")}</div>
            </div>
            <button type="button" class="btn btn-soft btn-xs" id="impCloseBtn" aria-label="Close modal">${icon("close")}</button>
        </div>

        <div class="flex-between section-panel mb-8" style="background:var(--info-bg);border-color:var(--info-border);">
            <div><strong>Step 1:</strong> Need exact columns? Download our ready-to-fill Excel/CSV template.</div>
            <button type="button" class="btn btn-soft btn-sm" id="impTplBtn">${icon("download")} Download Sample CSV Template</button>
        </div>

        ${modeHtml}

        <div class="grid2 mb-8">
            <div class="section-panel" style="margin-top:0;">
                <label for="impFileInput" style="margin-top:0;">Step 2A: Upload .xlsx / .xls / .csv File</label>
                <input type="file" id="impFileInput" accept=".csv,.tsv,.txt,.xlsx,.xls">
            </div>
            <div class="section-panel" style="margin-top:0;">
                <label for="impPasteArea" style="margin-top:0;">Step 2B: Or Paste Directly From Excel</label>
                <textarea id="impPasteArea" rows="2" placeholder="Copy table (including header row) in Excel/Sheets and paste here..."></textarea>
            </div>
        </div>

        <div id="impStatusBanner" class="ann-banner ann-info hidden"></div>
        <div id="impWarningsBox" class="ann-banner ann-warn hidden" style="max-height:110px;overflow-y:auto;"></div>
        <div id="impPreviewBox" style="max-height:240px;overflow:auto;border:1px solid var(--border);border-radius:var(--r-sm);display:none;margin-bottom:10px;"></div>
        <div id="impProgressWrap" class="hidden" style="margin:8px 0;font-size:12px;font-weight:700;color:var(--primary-dark);"></div>

        <div class="modal-foot">
            <button type="button" class="btn btn-soft" id="impCancelBtn">Cancel</button>
            <button type="button" class="btn btn-green" id="impCommitBtn" disabled>Confirm &amp; Import Rows</button>
        </div>
    </div>`;

    document.body.appendChild(bg);

    let lastMatrix = [];
    let currentResult = { validRows: [], warnings: [] };
    let importing = false;

    const cleanup = () => {
        document.removeEventListener("keydown", onEsc);
        bg.remove();
    };
    const onEsc = (e) => { if (e.key === "Escape" && !importing) cleanup(); };
    document.addEventListener("keydown", onEsc);
    bg.querySelector("#impCloseBtn").onclick = () => { if (!importing) cleanup(); };
    bg.querySelector("#impCancelBtn").onclick = () => { if (!importing) cleanup(); };
    bg.querySelector("#impTplBtn").onclick = () => downloadCsvTemplate(cfg.templateFilename, cfg.templateHeaders, cfg.templateRows);

    const refreshPreview = () => {
        const modeEl = bg.querySelector("#impModeSel");
        const mode = modeEl ? modeEl.value : "";
        const refWrap = bg.querySelector("#impRefWrap");
        if (refWrap) refWrap.classList.toggle("hidden", mode !== "add_grn");

        const stEl = bg.querySelector("#impStatusBanner");
        const warnEl = bg.querySelector("#impWarningsBox");
        const prevEl = bg.querySelector("#impPreviewBox");
        const commitBtn = bg.querySelector("#impCommitBtn");

        if (!lastMatrix.length) {
            stEl.classList.add("hidden"); warnEl.classList.add("hidden");
            prevEl.style.display = "none"; commitBtn.disabled = true;
            return;
        }
        const mapped = mapSpreadsheetRows(lastMatrix, cfg.aliasMap);
        if (!mapped.length) {
            stEl.textContent = "Could not detect valid column headers or data rows. Download the sample template to verify headers.";
            stEl.classList.remove("hidden"); warnEl.classList.add("hidden");
            prevEl.style.display = "none"; commitBtn.disabled = true;
            return;
        }
        currentResult = cfg.validateAndTransform(mapped, mode);
        const valid = currentResult.validRows || [];
        const warns = currentResult.warnings || [];
        stEl.innerHTML = `<strong>Ready to Import:</strong> ${valid.length} valid row(s) detected${warns.length ? ` &nbsp;|&nbsp; <span style="color:var(--red);">${warns.length} row issue(s) flagged below</span>` : ""}. ${escapeHTML(currentResult.summaryText || "")}`;
        stEl.classList.remove("hidden");

        if (warns.length) {
            warnEl.innerHTML = `<strong>Validation Checks:</strong><br>` + warns.slice(0, 15).map((w) => escapeHTML(w)).join("<br>") + (warns.length > 15 ? `<br>...and ${warns.length - 15} more.` : "");
            warnEl.classList.remove("hidden");
        } else {
            warnEl.classList.add("hidden");
        }

        const cols = cfg.previewColumns || [];
        if (valid.length && cols.length) {
            prevEl.innerHTML = `<table><thead><tr><th>#</th>${cols.map((c) => `<th>${escapeHTML(c.label)}</th>`).join("")}</tr></thead><tbody>` +
                valid.slice(0, 15).map((r, idx) => `<tr><td>${idx + 1}</td>${cols.map((c) => `<td>${escapeHTML(c.fmt ? c.fmt(r) : (r[c.key] ?? "-"))}</td>`).join("")}</tr>`).join("") +
                (valid.length > 15 ? `<tr><td colspan="${cols.length + 1}" class="muted" style="text-align:center;">Showing first 15 of ${valid.length} valid rows...</td></tr>` : "") +
                `</tbody></table>`;
            prevEl.style.display = "block";
        } else {
            prevEl.style.display = "none";
        }
        commitBtn.disabled = valid.length === 0 || importing;
    };

    const modeSel = bg.querySelector("#impModeSel");
    if (modeSel) modeSel.onchange = refreshPreview;

    bg.querySelector("#impFileInput").onchange = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const stEl = bg.querySelector("#impStatusBanner");
        stEl.textContent = "Reading spreadsheet...";
        stEl.classList.remove("hidden");
        try {
            lastMatrix = await readSpreadsheetFile(file);
            refreshPreview();
        } catch (err) {
            lastMatrix = [];
            refreshPreview();
            showToast(err && err.message ? err.message : "Failed reading file.", "error");
        }
    };

    bg.querySelector("#impPasteArea").oninput = (e) => {
        lastMatrix = parseDelimitedText(e.target.value || "");
        refreshPreview();
    };

    bg.querySelector("#impCommitBtn").onclick = async () => {
        const valid = currentResult.validRows || [];
        if (!valid.length || importing) return;
        const modeEl = bg.querySelector("#impModeSel");
        const mode = modeEl ? modeEl.value : "";
        const refInput = bg.querySelector("#impRefInput");
        const importRef = refInput ? refInput.value.trim() : "";

        importing = true;
        const commitBtn = bg.querySelector("#impCommitBtn");
        const cancelBtn = bg.querySelector("#impCancelBtn");
        const prog = bg.querySelector("#impProgressWrap");
        commitBtn.disabled = true; cancelBtn.disabled = true;
        prog.classList.remove("hidden");

        const chunkSize = Math.min(Math.max(Number(cfg.chunkSize || 200), 25), 500);
        const totalChunks = Math.ceil(valid.length / chunkSize);
        let serverErrors = [];
        let lastRes = null;

        try {
            for (let ci = 0; ci < totalChunks; ci++) {
                const slice = valid.slice(ci * chunkSize, (ci + 1) * chunkSize);
                prog.textContent = `Uploading chunk ${ci + 1} of ${totalChunks} (${Math.min((ci + 1) * chunkSize, valid.length)}/${valid.length} rows)...`;
                const res = await cfg.onCommitChunk(slice, { mode, importRef, chunkIndex: ci, totalChunks, totalCount: valid.length });
                lastRes = res;
                if (!res || !res.success) {
                    showToast((res && res.message) || "Import aborted on server.", "error");
                    prog.textContent = `Stopped: ${(res && res.message) || "Error"}`;
                    importing = false; commitBtn.disabled = false; cancelBtn.disabled = false;
                    return;
                }
                if (Array.isArray(res.errors) && res.errors.length) {
                    serverErrors = serverErrors.concat(res.errors);
                }
            }
            cleanup();
            const msg = serverErrors.length
                ? `${(lastRes && lastRes.message) || "Import complete"} (${serverErrors.length} server row warnings)`
                : ((lastRes && lastRes.message) || `Imported ${valid.length} rows cleanly!`);
            showToast(msg, serverErrors.length ? "warn" : "success");
            if (typeof cfg.onDone === "function") await cfg.onDone(lastRes);
        } catch (err) {
            showToast(err && err.message ? err.message : "Network error during import.", "error");
            importing = false; commitBtn.disabled = false; cancelBtn.disabled = false;
        }
    };
}

