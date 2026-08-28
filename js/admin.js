const $ = (id) => document.getElementById(id);
const t = (key, vars) => (window.I18N && window.I18N.t ? window.I18N.t(key, vars) : key);
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
const locale = () => ({ en: "en-AE", ar: "ar-AE", fr: "fr-FR" }[window.I18N?.lang?.()] || "en-AE");
const toast = (msg) => {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  setTimeout(() => {
    el.style.display = "none";
  }, 1600);
};

const aed = (n) =>
  n == null || n === ""
    ? "-"
    : new Intl.NumberFormat(locale(), { style: "currency", currency: "AED", maximumFractionDigits: 0 }).format(Number(n));

const BODY_KEYS = {
  SUV: "staff.body.suv",
  Sedan: "staff.body.sedan",
  Hatchback: "staff.body.hatch",
  Coupe: "staff.body.coupe",
  Pickup: "staff.body.pickup",
  Luxury: "staff.body.luxury",
};

let data = null;
let view = "dash";
let editingId = null;
let editingList = "cars";

const blankCar = (phoenix = false) => ({
  id: `${phoenix ? "phoenix" : "car"}-${Date.now()}`,
  make: "",
  model: "",
  year: new Date().getFullYear(),
  trim: "",
  color: "",
  price: phoenix ? null : 0,
  mileage: phoenix ? null : 0,
  body: phoenix ? "Luxury" : "SUV",
  fuel: "Petrol",
  transmission: "Automatic",
  drivetrain: "AWD",
  specs: "GCC",
  seats: phoenix ? "-" : 5,
  engine: "",
  badge: phoenix ? "Luxury" : "",
  note: "",
  featured: false,
  featuredRank: 99,
  luxury: phoenix,
  lead: false,
  accident: phoenix ? "Accident history disclosed · repaired on site" : "",
  awaitingPhoto: phoenix,
  images: Array(10).fill(null),
  image: "",
});

function compress(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 2400;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const keepOriginal =
        scale === 1 && file.size <= 2_000_000 && (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp");
      if (keepOriginal) {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const png = file.type === "image/png";
      resolve(png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = reject;
    img.src = url;
  });
}

async function persist() {
  data = await window.AlShamilDB.save(data);
  toast(t("staff.toast.saved"));
}

function cover(car) {
  const slot = (car.images || []).find((item) => (typeof item === "string" ? item : item && item.image));
  if (typeof slot === "string") return slot;
  if (slot && slot.image) return slot.image;
  return car.image || "";
}

function renderDash() {
  $("main").innerHTML = `
    <div class="top">
      <div>
        <h2>${t("staff.dash.title")}</h2>
        <p class="muted">${t("staff.dash.lead")}</p>
      </div>
      <button class="btn btn-gold" type="button" data-go="cars">${t("staff.dash.add")}</button>
    </div>
    <div class="stats">
      <div class="stat"><b>${data.cars.length}</b><span>${t("staff.dash.floor")}</span></div>
      <div class="stat"><b>${data.phoenix.length}</b><span>${t("staff.dash.phoenix")}</span></div>
      <div class="stat"><b>${data.cars.filter((c) => c.featured).length}</b><span>${t("staff.dash.showpieces")}</span></div>
      <div class="stat"><b>${new Date(data.updatedAt || Date.now()).toLocaleDateString(locale())}</b><span>${t("staff.dash.saved")}</span></div>
    </div>
    <div class="card">
      <p class="muted">${t("staff.dash.how")}</p>
      <div class="toolbar" style="margin-top:16px">
          <button class="btn btn-ghost" type="button" id="exportBtn">${t("staff.dash.export")}</button>
          <label class="btn btn-ghost">${t("staff.dash.import")}<input type="file" id="importBtn" accept="application/json" hidden /></label>
          <button class="btn btn-gold" type="button" id="publishBtn">${t("staff.dash.publish")}</button>
      </div>
    </div>
  `;
  $("main").querySelector("[data-go]").onclick = () => show("cars");
  $("exportBtn").onclick = exportData;
  $("importBtn").onchange = importData;
  $("publishBtn").onclick = publishStore;
}

function listView(kind) {
  editingList = kind;
  const list = data[kind];
  const title = kind === "phoenix" ? t("staff.list.phoenixTitle") : t("staff.list.carsTitle");
  $("main").innerHTML = `
    <div class="top">
      <div>
        <h2>${title}</h2>
        <p class="muted">${kind === "phoenix" ? t("staff.list.phoenixLead") : t("staff.list.carsLead")}</p>
      </div>
      <button class="btn btn-gold" type="button" id="addCar">${t("staff.list.add")}</button>
    </div>
    <div class="toolbar">
      <input class="search" id="q" placeholder="${esc(t("staff.list.search"))}" />
    </div>
    <div class="list" id="list"></div>
  `;
  const draw = () => {
    const q = ($("q").value || "").toLowerCase();
    $("list").innerHTML = list
      .filter((c) => `${c.make} ${c.model} ${c.year}`.toLowerCase().includes(q))
      .map(
        (c) => `
        <article class="row-card">
          ${cover(c) ? `<img src="${cover(c)}" alt="" />` : `<div class="ph"></div>`}
          <div>
            <h3>${c.year || ""} ${c.make || t("staff.list.untitled")} ${c.model || ""}</h3>
            <div class="muted">${c.price ? aed(c.price) : t("staff.list.por")} · ${t("staff.list.photos", { n: (c.images || []).filter(Boolean).length })}</div>
          </div>
          <div class="actions">
            <button class="btn btn-ghost" data-edit="${c.id}">${t("staff.list.edit")}</button>
            <button class="btn btn-danger" data-del="${c.id}">${t("staff.list.remove")}</button>
          </div>
        </article>`
      )
      .join("");
    $("list").querySelectorAll("[data-edit]").forEach((b) => {
      b.onclick = () => openEditor(kind, b.dataset.edit);
    });
    $("list").querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(t("staff.list.removeConfirm"))) return;
        data[kind] = data[kind].filter((c) => c.id !== b.dataset.del);
        await persist();
        listView(kind);
      };
    });
  };
  $("q").oninput = draw;
  $("addCar").onclick = () => {
    const car = blankCar(kind === "phoenix");
    data[kind].unshift(car);
    openEditor(kind, car.id);
  };
  draw();
}

function openEditor(kind, id) {
  editingList = kind;
  editingId = id;
  const car = data[kind].find((c) => c.id === id);
  if (!car) return;
  if (!Array.isArray(car.images) || car.images.length !== 10) {
    car.images = window.AlShamilDB.cloneCars([car])[0].images;
  }
  $("main").innerHTML = `
    <div class="top">
      <div>
        <h2>${t("staff.edit.title")}</h2>
        <p class="muted">${t("staff.edit.lead")}</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost" type="button" id="backList">${t("staff.edit.back")}</button>
        <button class="btn btn-gold" type="button" id="saveCar">${t("staff.edit.save")}</button>
      </div>
    </div>
    <div class="editor">
      <div class="card">
        <div class="grid2">
          <label class="block">${t("staff.edit.make")}<input name="make" value="${car.make || ""}" /></label>
          <label class="block">${t("staff.edit.model")}<input name="model" value="${car.model || ""}" /></label>
          <label class="block">${t("staff.edit.year")}<input name="year" type="number" value="${car.year || ""}" /></label>
          <label class="block">${t("staff.edit.trim")}<input name="trim" value="${car.trim || ""}" /></label>
          <label class="block">${t("staff.edit.color")}<input name="color" value="${car.color || ""}" /></label>
          <label class="block">${t("staff.edit.price")}<input name="price" type="number" value="${car.price || ""}" /></label>
          <label class="block">${t("staff.edit.mileage")}<input name="mileage" type="number" value="${car.mileage || ""}" /></label>
          <label class="block">${t("staff.edit.body")}
            <select name="body">
              ${Object.keys(BODY_KEYS)
                .map((b) => `<option value="${b}" ${car.body === b ? "selected" : ""}>${t(BODY_KEYS[b])}</option>`)
                .join("")}
            </select>
          </label>
          <label class="block">${t("staff.edit.fuel")}<input name="fuel" value="${car.fuel || ""}" /></label>
          <label class="block">${t("staff.edit.gear")}<input name="transmission" value="${car.transmission || ""}" /></label>
          <label class="block">${t("staff.edit.drive")}<input name="drivetrain" value="${car.drivetrain || ""}" /></label>
          <label class="block">${t("staff.edit.spec")}<input name="specs" value="${car.specs || "GCC"}" /></label>
          <label class="block">${t("staff.edit.seats")}<input name="seats" value="${car.seats || ""}" /></label>
          <label class="block">${t("staff.edit.engine")}<input name="engine" value="${car.engine || ""}" /></label>
          <label class="block">${t("staff.edit.badge")}<input name="badge" value="${car.badge || ""}" /></label>
          <label class="block full">${t("staff.edit.note")}<textarea name="note">${car.note || ""}</textarea></label>
        </div>
        <label class="check"><input type="checkbox" name="featured" ${car.featured ? "checked" : ""} /> ${t("staff.edit.featured")}</label>
        ${
          kind === "phoenix"
            ? `<label class="check"><input type="checkbox" name="lead" ${car.lead ? "checked" : ""} /> ${t("staff.edit.leadCard")}</label>
               <label class="block full">${t("staff.edit.accident")}<input name="accident" value="${car.accident || ""}" /></label>`
            : ""
        }
      </div>
      <div class="card">
        <h3 style="margin-bottom:12px">${t("staff.edit.photosTitle")}</h3>
        <p class="muted" style="margin-bottom:12px">${t("staff.edit.photosLead")}</p>
        <label class="btn btn-ghost" style="margin-bottom:12px;cursor:pointer">${t("staff.edit.addFiles")}
          <input id="bulkPhotos" type="file" accept="image/*" multiple hidden />
        </label>
        <div class="slots" id="slots"></div>
        <label class="block full" style="margin-top:14px">${t("staff.edit.urls")}
          <textarea id="urlList" rows="6" placeholder="images/car-front.jpg"></textarea>
        </label>
        <button class="btn btn-ghost" type="button" id="applyUrls" style="margin-top:8px">${t("staff.edit.applyUrls")}</button>
      </div>
    </div>
  `;
  const slots = $("slots");
  const drawSlots = () => {
    slots.innerHTML = car.images
      .map(
        (src, i) => `
        <label class="slot">
          ${src ? `<img src="${src}" alt="" /><button type="button" class="kill" data-kill="${i}">×</button>` : `<span>${t("staff.edit.photoSlot", { n: i + 1 })}<br />${t("staff.edit.insert")}</span>`}
          <input type="file" accept="image/*" multiple data-slot="${i}" />
        </label>`
      )
      .join("");
    slots.querySelectorAll("input[type=file]").forEach((input) => {
      input.onchange = async (e) => {
        const files = [...e.target.files];
        let i = Number(input.dataset.slot);
        for (const file of files) {
          if (i > 9) break;
          car.images[i] = await compress(file);
          i += 1;
        }
        car.image = cover(car);
        drawSlots();
      };
    });
    slots.querySelectorAll("[data-kill]").forEach((b) => {
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        car.images[Number(b.dataset.kill)] = null;
        car.image = cover(car);
        drawSlots();
      };
    });
  };
  drawSlots();
  const urlList = $("urlList");
  if (urlList) {
    urlList.value = (car.images || [])
      .filter((src) => src && !String(src).startsWith("data:"))
      .join("\n");
  }
  $("applyUrls").onclick = () => {
    const lines = $("urlList")
      .value.split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 10);
    const slots = Array(10).fill(null);
    lines.forEach((src, i) => {
      slots[i] = src;
    });
    car.images = slots;
    car.image = cover(car);
    drawSlots();
  };
  $("bulkPhotos").onchange = async (e) => {
    const files = [...e.target.files].slice(0, 10);
    const next = Array(10).fill(null);
    for (let i = 0; i < files.length; i += 1) {
      next[i] = await compress(files[i]);
    }
    car.images = next;
    car.image = cover(car);
    drawSlots();
    e.target.value = "";
  };
  $("backList").onclick = () => listView(kind);
  $("saveCar").onclick = async () => {
    const root = $("main");
    const val = (name) => root.querySelector(`[name="${name}"]`)?.value ?? "";
    car.make = val("make");
    car.model = val("model");
    car.year = val("year") ? Number(val("year")) : null;
    car.trim = val("trim");
    car.color = val("color");
    car.price = val("price") === "" ? null : Number(val("price"));
    car.mileage = val("mileage") === "" ? null : Number(val("mileage"));
    car.body = val("body");
    car.fuel = val("fuel");
    car.transmission = val("transmission");
    car.drivetrain = val("drivetrain");
    car.specs = val("specs");
    car.seats = val("seats");
    car.engine = val("engine");
    car.badge = val("badge");
    car.note = val("note");
    car.featured = !!root.querySelector('[name="featured"]')?.checked;
    if (kind === "phoenix") {
      car.lead = !!root.querySelector('[name="lead"]')?.checked;
      car.accident = val("accident");
      car.luxury = true;
    }
    car.image = cover(car);
    await persist();
    listView(kind);
  };
}

function renderSettings() {
  const s = data.settings;
  $("main").innerHTML = `
    <div class="top">
      <div>
        <h2>${t("staff.set.title")}</h2>
        <p class="muted">${t("staff.set.lead")}</p>
      </div>
      <button class="btn btn-gold" type="button" id="saveSet">${t("staff.set.save")}</button>
    </div>
    <div class="card" style="max-width:720px">
      <div class="grid2">
        <label class="block">${t("staff.set.business")}<input name="businessName" value="${s.businessName || ""}" /></label>
        <label class="block">${t("staff.set.arabic")}<input name="arabicName" value="${s.arabicName || ""}" /></label>
        <label class="block full">${t("staff.set.tagline")}<input name="tagline" value="${s.tagline || ""}" /></label>
        <label class="block full">${t("staff.set.homeText")}<textarea name="lead">${s.lead || ""}</textarea></label>
        <label class="block">${t("staff.set.phone")}<input name="phone" value="${s.phone || ""}" /></label>
        <label class="block">${t("staff.set.whatsapp")}<input name="whatsapp" value="${s.whatsapp || ""}" /></label>
        <label class="block full">${t("staff.set.address")}<textarea name="address">${s.address || ""}</textarea></label>
        <label class="block full">${t("staff.set.hours")}<textarea name="hours">${s.hours || ""}</textarea></label>
        <label class="block">${t("staff.set.pin")}<input name="pin" type="password" value="" autocomplete="new-password" placeholder="${esc(t("staff.set.pinPh"))}" /></label>
      </div>
    </div>
  `;
  $("saveSet").onclick = async () => {
    const val = (n) => $("main").querySelector(`[name="${n}"]`).value;
    const typedPin = val("pin").trim();
    let pin = s.pin;
    if (typedPin) {
      pin = await window.AlShamilDB.digest(typedPin);
    } else if (!window.AlShamilDB.isDigest(pin)) {
      pin = window.AlShamilDB.PIN_DIGEST;
    }
    data.settings = {
      ...s,
      businessName: val("businessName"),
      arabicName: val("arabicName"),
      tagline: val("tagline"),
      lead: val("lead"),
      phone: val("phone"),
      phoneHref: (() => {
        let d = val("phone").replace(/\D/g, "");
        if (d.startsWith("0")) d = "971" + d.slice(1);
        if (!d.startsWith("971")) d = "971" + d;
        return "tel:+" + d;
      })(),
      whatsapp: (() => {
        let d = val("whatsapp").replace(/\D/g, "") || val("phone").replace(/\D/g, "");
        if (d.startsWith("0")) d = "971" + d.slice(1);
        if (!d.startsWith("971")) d = "971" + d;
        return d;
      })(),
      address: val("address"),
      hours: val("hours"),
      pin,
    };
    await persist();
  };
}

function publishStore() {
  const publicSettings = { ...data.settings };
  delete publicSettings.pin;
  const payload = {
    settings: publicSettings,
    cars: data.cars,
    phoenix: data.phoenix,
    updatedAt: new Date().toISOString(),
  };
  const blob = new Blob([`window.STORE = ${JSON.stringify(payload)};\n`], { type: "text/javascript" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "store.js";
  a.click();
  toast(t("staff.toast.publish"));
}

function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "al-shamil-inventory.json";
  a.click();
}

async function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const parsed = JSON.parse(await file.text());
  if (!parsed.cars) return alert(t("staff.import.bad"));
  parsed.settings = parsed.settings || {};
  if (!window.AlShamilDB.isDigest(parsed.settings.pin)) {
    parsed.settings.pin = parsed.settings.pin
      ? await window.AlShamilDB.digest(parsed.settings.pin)
      : window.AlShamilDB.PIN_DIGEST;
  } else {
    parsed.settings.pin = String(parsed.settings.pin).toLowerCase();
  }
  data = await window.AlShamilDB.save(parsed);
  toast(t("staff.toast.imported"));
  show(view);
}

function show(name) {
  view = name;
  document.querySelectorAll(".side nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === name);
  });
  if (name === "dash") renderDash();
  if (name === "cars") listView("cars");
  if (name === "phoenix") listView("phoenix");
  if (name === "settings") renderSettings();
}

function unlock() {
  $("loginScreen").classList.add("hidden");
  $("app").classList.remove("hidden");
  show("dash");
}

const AUTH_KEY = "v-ok";
const FAIL_KEY = "v-n";
const UNTIL_KEY = "v-u";
const ROUND_KEY = "v-r";
const BACKOFF_MS = [5000, 15000, 60000];
let lockTimer = null;

function failCount() {
  return Number(sessionStorage.getItem(FAIL_KEY) || 0);
}

function lockUntil() {
  return Number(sessionStorage.getItem(UNTIL_KEY) || 0);
}

function isLocked() {
  return Date.now() < lockUntil();
}

function showLoginMsg(text) {
  const el = $("loginMsg");
  if (!el) return;
  el.textContent = text || "";
  el.hidden = !text;
}

function setSubmitEnabled(on) {
  const btn = $("loginForm")?.querySelector('button[type="submit"]');
  const input = $("pin");
  if (btn) btn.disabled = !on;
  if (input) input.disabled = !on;
}

function applyLockUi() {
  const remaining = lockUntil() - Date.now();
  if (remaining <= 0) {
    setSubmitEnabled(true);
    if ($("loginMsg")?.textContent === t("staff.login.lock")) showLoginMsg("");
    return;
  }
  setSubmitEnabled(false);
  showLoginMsg(t("staff.login.lock"));
  clearTimeout(lockTimer);
  lockTimer = setTimeout(applyLockUi, Math.min(remaining, 250));
}

function registerFail() {
  const n = failCount() + 1;
  sessionStorage.setItem(FAIL_KEY, String(n));
  if (n < 5) return;
  const round = Number(sessionStorage.getItem(ROUND_KEY) || 0);
  const ms = BACKOFF_MS[Math.min(round, BACKOFF_MS.length - 1)];
  sessionStorage.setItem(UNTIL_KEY, String(Date.now() + ms));
  sessionStorage.setItem(ROUND_KEY, String(round + 1));
  applyLockUi();
}

function clearGate() {
  sessionStorage.removeItem(FAIL_KEY);
  sessionStorage.removeItem(UNTIL_KEY);
  sessionStorage.removeItem(ROUND_KEY);
}

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  if (isLocked()) {
    applyLockUi();
    return;
  }
  data = await window.AlShamilDB.seedIfEmpty();
  const typed = await window.AlShamilDB.digest($("pin").value.trim());
  const stored = String(data.settings.pin || window.AlShamilDB.PIN_DIGEST).toLowerCase();
  if (typed !== stored) {
    showLoginMsg(t("staff.login.fail"));
    registerFail();
    return;
  }
  clearGate();
  sessionStorage.setItem(AUTH_KEY, "1");
  unlock();
};

$("logoutBtn").onclick = () => {
  sessionStorage.removeItem(AUTH_KEY);
  location.reload();
};

document.querySelectorAll(".side nav button").forEach((b) => {
  b.onclick = () => show(b.dataset.view);
});

(() => {
  const L = window.I18N?.lang?.() || "en";
  const site = $("siteLink");
  if (site) site.href = `${L === "ar" || L === "fr" ? L : "en"}.html`;
})();

(async () => {
  data = await window.AlShamilDB.seedIfEmpty();
  if (isLocked()) applyLockUi();
  if (sessionStorage.getItem(AUTH_KEY) === "1") unlock();
})();
