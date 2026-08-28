const t = (key, vars) => (window.I18N ? window.I18N.t(key, vars) : key);
if (window.I18N) window.I18N.apply();

const aed = (n) => {
  const L = document.documentElement.getAttribute("data-lang") || "en";
  if (L === "ar") return `${Number(n).toLocaleString("ar-AE")} درهم`;
  if (L === "fr") return `${Number(n).toLocaleString("fr-FR")} dirhams`;
  return new Intl.NumberFormat("en-AE", {
    style: "currency",
    currency: "AED",
    maximumFractionDigits: 0,
  }).format(n);
};

const km = (n) => {
  const L = document.documentElement.getAttribute("data-lang") || "en";
  const loc = L === "ar" ? "ar-AE" : L === "fr" ? "fr-FR" : "en-AE";
  return `${Number(n).toLocaleString(loc)} ${t("js.km")}`;
};

function seatsLabel(n) {
  if (n == null || n === "" || n === "-") return "-";
  const key = `seats.${n}`;
  const labeled = t(key);
  return labeled === key ? t("js.seatsN", { n }) : labeled;
}

const cars = window.CARS;
const phoenixCars = window.PHOENIX || [];
hydrateStock(cars);
let featured = [];
let lineFilter = "all";

const featuredGrid = document.getElementById("featuredGrid");
const carGrid = document.getElementById("carGrid");
const resultCount = document.getElementById("resultCount");
const search = document.getElementById("search");
const bodyFilter = document.getElementById("bodyFilter");
const priceFilter = document.getElementById("priceFilter");
const fuelFilter = document.getElementById("fuelFilter");
const seatsFilter = document.getElementById("seatsFilter");
const modal = document.getElementById("modal");
const modalCard = document.getElementById("modalCard");
const chips = [...document.querySelectorAll("button.filter-chip")];
const lineTabs = [...document.querySelectorAll("button.line-tab")];
const phoenixLuxury = document.getElementById("phoenixLuxury");
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxCount = document.getElementById("lightboxCount");

let makeFilter = "all";
let galleryIndex = 0;
let activeCar = null;

function photoSrc(slot) {
  if (!slot) return "";
  if (typeof slot === "string") return slot;
  return slot.image || slot.src || "";
}

function photoCaption(slot) {
  if (!slot || typeof slot === "string") return "";
  return String(slot.caption || "").trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugId(car) {
  const bits = [car.make, car.model, car.year, Date.now()]
    .map((v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))
    .filter(Boolean);
  return bits.join("-") || `car-${Date.now()}`;
}

function normalizeCmsCar(car) {
  if (!car) return car;
  const next = { ...car };
  if (!next.id) next.id = slugId(next);
  if (Array.isArray(next.photos) && next.photos.length) {
    next.images = next.photos.slice(0, 10).map((p) => {
      const image = photoSrc(p);
      if (!image) return null;
      return { image, caption: photoCaption(p) };
    });
    if (next.images.some(Boolean)) next.awaitingPhoto = false;
  }
  return next;
}

async function loadPublishedInventory() {
  const grab = async (path) => {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) return null;
    return res.json();
  };
  try {
    const [floor, phoenix] = await Promise.all([grab("data/cars.json"), grab("data/phoenix.json")]);
    if (floor && Array.isArray(floor.cars) && floor.cars.length) {
      window.CMS_FLOOR = true;
      cars.splice(0, cars.length, ...floor.cars.map(normalizeCmsCar));
    }
    if (phoenix && Array.isArray(phoenix.cars) && phoenix.cars.length) {
      window.CMS_PHOENIX = true;
      phoenixCars.splice(0, phoenixCars.length, ...phoenix.cars.map(normalizeCmsCar));
    }
  } catch (err) {
    console.warn("CMS inventory unavailable", err);
  }
}

function ensureGallery(car) {
  const slots = Array(10).fill(null);
  if (Array.isArray(car.photos) && car.photos.length) {
    car.photos.slice(0, 10).forEach((item, i) => {
      const image = photoSrc(item);
      slots[i] = image ? { image, caption: photoCaption(item) } : null;
    });
  } else if (Array.isArray(car.images)) {
    car.images.slice(0, 10).forEach((item, i) => {
      const image = photoSrc(item);
      slots[i] = image ? { image, caption: photoCaption(item) } : null;
    });
  }
  if (!slots[0] && car.image) slots[0] = { image: photoSrc(car.image), caption: "" };
  car.images = slots;
  car.image = photoSrc(slots.find(Boolean)) || car.image || "";
}

function photoCount(car) {
  return (car.images || []).filter((slot) => photoSrc(slot)).length;
}

function coverOf(car) {
  return photoSrc((car.images || []).find((slot) => photoSrc(slot))) || photoSrc(car.image) || "";
}

function viewCar(car) {
  return window.I18N && window.I18N.localizeCar ? window.I18N.localizeCar(car) : car;
}

function tx(value) {
  return window.I18N && window.I18N.term ? window.I18N.term(value) : value;
}

function filledIndexes(car) {
  ensureGallery(car);
  return car.images.map((src, i) => (photoSrc(src) ? i : -1)).filter((i) => i >= 0);
}

function galleryState(car, index) {
  const ids = filledIndexes(car);
  let pos = ids.indexOf(index);
  if (pos < 0) pos = 0;
  return { ids, pos, total: ids.length, index: ids[pos] ?? 0 };
}

[...cars, ...phoenixCars].forEach(ensureGallery);

function bindSwipe(el, onPrev, onNext) {
  if (!el) return;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  el.addEventListener(
    "touchstart",
    (e) => {
      const t = e.changedTouches[0];
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
    },
    { passive: true }
  );
  el.addEventListener(
    "touchend",
    (e) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) onNext();
      else onPrev();
    },
    { passive: true }
  );
}

function stepGallery(delta) {
  if (!activeCar) return;
  const { ids, pos, total } = galleryState(activeCar, galleryIndex);
  if (total < 2) return;
  const next = ids[(pos + delta + total) % total];
  showGallery(next);
}

function updateCounter(car, index) {
  const { pos, total } = galleryState(car, index);
  const label = total ? `${pos + 1} / ${total}` : "0 / 0";
  modalCard.querySelectorAll(".gallery-count").forEach((el) => {
    el.textContent = label;
  });
  if (lightboxCount) lightboxCount.textContent = label;
}

function showGallery(index) {
  if (!activeCar) return;
  const car = viewCar(activeCar);
  const { ids, index: safe } = galleryState(activeCar, index);
  galleryIndex = safe;
  const src = photoSrc(car.images[galleryIndex]);
  const caption = photoCaption(car.images[galleryIndex]);
  const main = modalCard.querySelector("#galleryMain");
  if (main) {
    if (src) {
      main.innerHTML = `<img src="${src}" alt="${escapeHtml(caption || `Photo ${galleryIndex + 1} of ${car.make} ${car.model}`)}" />${
        caption ? `<p class="gallery-caption">${escapeHtml(caption)}</p>` : ""
      }`;
      main.querySelector("img")?.addEventListener("click", openLightbox);
    } else {
      main.innerHTML = `<div class="gallery-empty">${t("js.noPhoto")}</div>`;
    }
  }
  modalCard.querySelectorAll(".thumb").forEach((t) => {
    t.classList.toggle("active", Number(t.dataset.index) === galleryIndex);
  });
  const many = ids.length > 1;
  modalCard.querySelectorAll(".gallery-nav").forEach((btn) => {
    btn.hidden = !many;
  });
  lightbox?.querySelectorAll(".lightbox-nav").forEach((btn) => {
    btn.hidden = !many;
  });
  if (lightbox?.classList.contains("open") && lightboxImg && src) {
    lightboxImg.src = src;
    lightboxImg.alt = `${car.year || ""} ${car.make} ${car.model}`.trim();
  }
  updateCounter(car, galleryIndex);
}

function openLightbox() {
  if (!activeCar) return;
  const src = photoSrc(activeCar.images[galleryIndex]);
  if (!src || !lightbox) return;
  if (lightboxImg) {
    lightboxImg.src = src;
    lightboxImg.alt = `${activeCar.year || ""} ${activeCar.make} ${activeCar.model}`.trim();
  }
  updateCounter(activeCar, galleryIndex);
  lightbox.classList.add("open");
}

function closeLightbox() {
  lightbox?.classList.remove("open");
}

function bindGallery(car) {
  modalCard.querySelector(".gallery-nav.prev")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepGallery(-1);
  });
  modalCard.querySelector(".gallery-nav.next")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepGallery(1);
  });
  modalCard.querySelectorAll(".thumb").forEach((thumb) => {
    thumb.addEventListener("click", () => showGallery(Number(thumb.dataset.index)));
  });
  bindSwipe(modalCard.querySelector("#galleryMain"), () => stepGallery(-1), () => stepGallery(1));
  showGallery(galleryIndex);
}

function openCar(car, startIndex = 0) {
  if (!car) return;
  ensureGallery(car);
  activeCar = car;
  const ids = filledIndexes(car);
  galleryIndex = ids.includes(startIndex) ? startIndex : ids[0] || 0;
  const thumbs = ids
    .map(
      (i) =>
        `<button type="button" class="thumb" data-index="${i}" aria-label="Photo ${i + 1}"><img src="${photoSrc(car.images[i])}" alt="${escapeHtml(photoCaption(car.images[i]) || `Photo ${i + 1}`)}" loading="lazy" decoding="async" /></button>`
    )
    .join("");
  const first = photoSrc(car.images[galleryIndex]) || coverOf(car);
  const many = ids.length > 1;
  const shown = viewCar(car);
  modalCard.innerHTML = `
    <div class="gallery">
      <div class="gallery-stage">
        <div class="gallery-main" id="galleryMain">
          ${first ? `<img src="${first}" alt="${shown.year || ""} ${shown.make} ${shown.model}" />` : `<div class="gallery-empty">${t("js.noPhoto")}</div>`}
        </div>
        <button type="button" class="gallery-nav prev" aria-label="${t("js.prev")}" ${many ? "" : "hidden"}>‹</button>
        <button type="button" class="gallery-nav next" aria-label="${t("js.next")}" ${many ? "" : "hidden"}>›</button>
        <div class="gallery-count">1 / ${ids.length || 0}</div>
      </div>
      ${ids.length > 1 ? `<div class="thumbs">${thumbs}</div>` : ""}
    </div>
    <div class="modal-body">
      <span class="pill">${shown.badge || shown.specs + " " + t("js.specWord")}</span>
      ${shown.accident ? `<p class="phoenix-luxe-tag" style="margin-top:10px">${t("js.phoenix")}</p>` : ""}
      <h3>${shown.year ? shown.year + " " : ""}${shown.make} ${shown.model}</h3>
      <p class="muted">${shown.trim} · ${shown.color}</p>
      <p class="price" style="color:var(--gold);font-size:22px;margin-top:8px">${shown.price ? aed(shown.price) : t("js.por")}</p>
      ${shown.accident ? `<p style="margin-top:10px;color:#e8d7a3">${shown.accident}</p>` : ""}
      ${shown.note ? `<p style="margin-top:12px;color:#c9c3b6">${shown.note}</p>` : ""}
      <div class="spec-table">
        <div><small>${t("js.mileage")}</small><strong>${shown.mileage ? km(shown.mileage) : "-"}</strong></div>
        <div><small>${t("js.body")}</small><strong>${shown.body}</strong></div>
        <div><small>${t("js.engine")}</small><strong>${shown.engine}</strong></div>
        <div><small>${t("js.gear")}</small><strong>${shown.transmission}</strong></div>
        <div><small>${t("js.drive")}</small><strong>${shown.drivetrain}</strong></div>
        <div><small>${t("js.fuel")}</small><strong>${shown.fuel}</strong></div>
        <div><small>${t("js.seats")}</small><strong>${seatsLabel(shown.seats)}</strong></div>
        <div><small>${t("js.spec")}</small><strong>${shown.specs}</strong></div>
      </div>
      <a class="btn btn-gold" href="#contact" id="enquireCar">${t("js.enquire")}</a>
    </div>
  `;
  modal.classList.add("open");
  bindGallery(car);
  document.getElementById("enquireCar")?.addEventListener("click", () => {
    fillVisitFromCar(car);
    closeModal();
  });
}

function closeModal() {
  closeLightbox();
  modal.classList.remove("open");
  activeCar = null;
}

function selectVal(el) {
  if (!el) return "all";
  const opt = el.options[el.selectedIndex];
  const raw = opt ? opt.getAttribute("value") : el.value;
  return raw == null || raw === "" ? "all" : raw;
}

function fuelKey(value) {
  const v = String(value || "").trim().toLowerCase();
  if (!v || v === "all" || v === "any") return "all";
  if (["petrol", "gasoline", "بنزين", "essence"].includes(v)) return "Petrol";
  if (["diesel", "ديزل"].includes(v)) return "Diesel";
  if (["plug-in hybrid", "plugin hybrid", "plug in hybrid", "phev", "هجين قابل للشحن", "hybride rechargeable"].includes(v)) {
    return "Plug-in Hybrid";
  }
  if (["hybrid", "هجين", "hybride"].includes(v)) return "Hybrid";
  return String(value).trim();
}

function seatsKey(value) {
  if (value == null || value === "" || value === "all" || value === "-") return null;
  const n = parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

function hasFloorPrice(car) {
  return Number(car && car.price) > 0;
}

function hydrateCar(car) {
  const seed = (window.CARS || []).find((c) => c.id === car.id) || {};
  const merged = { ...seed, ...car };
  const fuel = merged.fuel && merged.fuel !== "-" ? merged.fuel : seed.fuel || "Petrol";
  let seats = merged.seats;
  if (seats == null || seats === "" || seats === "-") seats = seed.seats;
  seats = Number(seats);
  if (!Number.isFinite(seats)) seats = Number(seed.seats);
  if (!Number.isFinite(seats)) seats = 5;
  let price = merged.price;
  if (!(Number(price) > 0) && Number(seed.price) > 0) price = seed.price;
  return { ...merged, fuel, seats, price };
}

function hydrateStock(list) {
  if (!list) return;
  list.forEach((car, i) => {
    list[i] = hydrateCar(car);
  });
}

function matchesPrice(car, value) {
  if (!value || value === "all") return true;
  if (value === "max" || value === "500plus") return car.price >= 500000;
  const cap = Number(value);
  if (Number.isNaN(cap)) return car.price >= 500000;
  return car.price < cap * 1000;
}

function parseQuery(raw) {
  let q = String(raw || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[،,._/+\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const parsed = { seats: null, fuel: null, body: null, tokens: [] };
  if (!q) return parsed;

  const seatRe =
    /(?:^|\s)(?:(\d{1,2}|two|twin|four|five|seven|eight|huit|deux|quatre|cinq|sept)\s*(?:seats?|seaters?|sièges?|sieges?|مقاعد)|(?:seats?|seaters?|sièges?|sieges?|مقاعد)\s*(\d{1,2})|مقعدان)(?:\s|$)/;
  const seatHit = q.match(seatRe);
  if (seatHit) {
    const words = {
      two: 2,
      twin: 2,
      deux: 2,
      four: 4,
      quatre: 4,
      five: 5,
      cinq: 5,
      seven: 7,
      sept: 7,
      eight: 8,
      huit: 8,
    };
    if (/مقعدان/.test(seatHit[0])) parsed.seats = 2;
    else {
      const rawN = (seatHit[1] || seatHit[2] || "").trim();
      parsed.seats = words[rawN] || Number(rawN);
    }
    q = q.replace(seatHit[0], " ").replace(/\s+/g, " ").trim();
  }

  const fuels = [
    ["plug in hybrid", "Plug-in Hybrid"],
    ["plugin hybrid", "Plug-in Hybrid"],
    ["hybride rechargeable", "Plug-in Hybrid"],
    ["هجين قابل للشحن", "Plug-in Hybrid"],
    ["phev", "Plug-in Hybrid"],
    ["hybrid", "Hybrid"],
    ["hybride", "Hybrid"],
    ["هجين", "Hybrid"],
    ["petrol", "Petrol"],
    ["gasoline", "Petrol"],
    ["essence", "Petrol"],
    ["بنزين", "Petrol"],
    ["diesel", "Diesel"],
    ["ديزل", "Diesel"],
  ];
  for (const [phrase, val] of fuels) {
    if (q.includes(phrase)) {
      parsed.fuel = val;
      q = q.split(phrase).join(" ").replace(/\s+/g, " ").trim();
      break;
    }
  }

  const bodies = [
    ["دفع رباعي", "SUV"],
    ["hatchback", "Hatchback"],
    ["هاتشباك", "Hatchback"],
    ["compacte", "Hatchback"],
    ["pick up", "Pickup"],
    ["pickup", "Pickup"],
    ["بيك أب", "Pickup"],
    ["berline", "Sedan"],
    ["sedan", "Sedan"],
    ["سيدان", "Sedan"],
    ["coupe", "Coupe"],
    ["coupé", "Coupe"],
    ["كوبيه", "Coupe"],
    ["suv", "SUV"],
  ];
  for (const [phrase, val] of bodies) {
    if (q.includes(phrase)) {
      parsed.body = val;
      q = q.split(phrase).join(" ").replace(/\s+/g, " ").trim();
      break;
    }
  }

  parsed.tokens = q.split(" ").filter(Boolean);
  return parsed;
}

function matchesFuelWanted(carFuel, wanted) {
  if (!wanted) return true;
  if (wanted === "Hybrid") return carFuel === "Hybrid" || carFuel === "Plug-in Hybrid";
  return carFuel === wanted;
}

function matchesTokens(car, tokens) {
  if (!tokens.length) return true;
  const shown = viewCar(car);
  const hay = [
    car.make,
    car.model,
    car.trim,
    car.color,
    car.body,
    car.fuel,
    car.engine,
    car.specs,
    car.badge,
    car.transmission,
    car.drivetrain,
    shown.make,
    shown.model,
    shown.trim,
    shown.color,
    shown.body,
    shown.fuel,
    shown.engine,
    shown.badge,
    shown.transmission,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return tokens.every((tok) => {
    if (/^\d{4}$/.test(tok)) return String(car.year) === tok;
    if (/^\d{1,2}$/.test(tok)) return Number(car.seats) === Number(tok);
    return hay.includes(tok);
  });
}

function isPhoenixCar(car) {
  return !!(car && (car.luxury || String(car.id || "").startsWith("phoenix")));
}

function catalogCars() {
  if (lineFilter === "phoenix") return phoenixCars.slice();
  if (lineFilter === "showroom") return cars.filter(hasFloorPrice);
  return [...cars.filter(hasFloorPrice), ...phoenixCars];
}

function filteredCars() {
  const parsed = parseQuery(search ? search.value : "");
  const bodyVal = selectVal(bodyFilter);
  const priceVal = selectVal(priceFilter);
  const fuelVal = fuelKey(selectVal(fuelFilter));
  const seatVal = seatsKey(selectVal(seatsFilter));
  return catalogCars().filter((car) => {
    if (!isPhoenixCar(car) && !hasFloorPrice(car)) return false;
    const makeOk =
      makeFilter === "all" ||
      (makeFilter === "school"
        ? String(car.model).toUpperCase() === "ATS" || car.body === "SUV"
        : car.make === makeFilter);
    const bodyOk =
      (bodyVal === "all" || car.body === bodyVal) &&
      (parsed.body == null || car.body === parsed.body);
    const priceOk = matchesPrice(car, priceVal);
    const fuelOk =
      (fuelVal === "all" || car.fuel === fuelVal) &&
      matchesFuelWanted(car.fuel, parsed.fuel);
    const seatCount = seatsKey(car.seats);
    const seatsOk =
      (seatVal == null || seatCount === seatVal) &&
      (parsed.seats == null || seatCount === parsed.seats);
    const searchOk = matchesTokens(car, parsed.tokens);
    return makeOk && bodyOk && priceOk && fuelOk && seatsOk && searchOk;
  });
}

const REVEAL_SELECTORS = [
  "section h1",
  "section h2",
  "section h3",
  "section p",
  "section .eyebrow",
  "section li",
  "section cite",
  "section .lead",
  ".line-card h3",
  ".line-card p",
  ".school-banner-inner > span",
  ".school-banner-inner > a",
  ".school-pick strong",
  ".hero-stats b",
  ".hero-stats span",
  "body > footer strong",
  "body > footer span",
  ".car-card h3",
  ".car-card .sub",
  ".car-card .aed",
  ".car-card .body > .row .muted",
  ".car-card .specs-mini",
  ".feature-meta h3",
  ".feature-meta .price",
  ".feature-meta > div:not(.paint-bar)",
  ".phoenix-card h3",
  ".phoenix-card .muted",
  ".phoenix-card .phoenix-luxe-tag",
  ".phoenix-promise strong",
  ".phoenix-promise span",
  ".service-card h3",
  ".service-card p",
  ".service-card li",
  ".contact-card small",
  ".contact-card strong",
  ".contact-card p",
  ".about-panel span",
  ".review-card p",
  ".review-card cite",
  ".about-point strong",
  ".sell-step strong",
].join(",");

const REVEAL_SKIP = "header, .nav-links, .hero-actions, .btn, button, .wa, .form-msg, .empty, .paint-bar";

let revealObserver = null;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function settleReveal(el) {
  el.classList.add("is-settled");
}

function observeRevealTargets() {
  if (!revealObserver) return;
  document.querySelectorAll(REVEAL_SELECTORS).forEach((el) => {
    if (el.dataset.revealBound === "1") return;
    if (el.closest(REVEAL_SKIP)) return;
    if (el.matches(REVEAL_SKIP)) return;
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return;
    el.dataset.animate = "";
    el.dataset.revealBound = "1";
    revealObserver.observe(el);
  });
}

function initScrollReveal() {
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("js-reveal");
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        revealObserver.unobserve(el);
        const runIn = () => {
          if (el.classList.contains("is-in")) return;
          void el.offsetWidth;
          el.classList.add("is-in");
          const onEnd = (e) => {
            if (e && e.target !== el) return;
            if (e && e.propertyName !== "opacity" && e.propertyName !== "transform") return;
            el.removeEventListener("transitionend", onEnd);
            settleReveal(el);
          };
          el.addEventListener("transitionend", onEnd);
          setTimeout(onEnd, 850);
        };
        requestAnimationFrame(runIn);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );
  observeRevealTargets();
}

function renderFeatured() {
  const section = document.getElementById("featured");
  if (section) section.classList.toggle("is-empty", !featured.length);
  if (!featuredGrid) return;
  featuredGrid.innerHTML = featured
    .map((car, i) => {
      const shown = viewCar(car);
      return `
      <article class="feature-card ${car.paintClass || ""}" data-id="${car.id}">
        <img src="${coverOf(car)}" alt="${shown.year} ${shown.make} ${shown.model} in ${shown.color}" loading="${i < 2 ? "eager" : "lazy"}" decoding="async"${i < 2 ? ' fetchpriority="high"' : ""} />
        <div class="shade"></div>
        <div class="feature-meta">
          <span class="pill">${shown.badge}</span>
          <h3>${shown.year} ${shown.make} ${shown.model}</h3>
          ${car.paintClass ? `<div class="paint-bar" aria-hidden="true"><span></span><span></span><span></span></div>` : ""}
          <div>${shown.color} · ${km(shown.mileage)} · ${shown.specs}</div>
          <div class="price">${aed(shown.price)}</div>
        </div>
      </article>
    `;
    })
    .join("");
  observeRevealTargets();
}

function carCardHtml(car) {
  const shown = viewCar(car);
  const cover = coverOf(car);
  const phoenix = isPhoenixCar(car);
  const media = cover
    ? `<img src="${cover}" alt="${shown.year} ${shown.make} ${shown.model}" loading="lazy" decoding="async" />`
    : `<div class="await"><div><p>${t("js.await")}</p></div></div>`;
  const line = phoenix
    ? `<div class="line-tag">${t("filter.phoenix")}</div>`
    : `<div class="line-tag">${t("filter.showroom")}</div>`;
  return `
      <article class="car-card ${car.paintClass || ""}" data-id="${car.id}">
        <div class="media">
          ${media}
          <span class="tag">${shown.year} · ${shown.specs}</span>
          <span class="photos-tag">${photoCount(car)} / 10</span>
        </div>
        <div class="body">
          ${line}
          <h3>${shown.make} ${shown.model}</h3>
          <div class="sub">${shown.trim} · ${shown.color}</div>
          <div class="row">
            <span class="aed">${aed(shown.price)}</span>
            <span class="muted">${km(shown.mileage)}</span>
          </div>
          <div class="specs-mini">
            <span>${shown.body}</span>
            <span>·</span>
            <span>${shown.fuel}</span>
            <span>·</span>
            <span>${seatsLabel(shown.seats)}</span>
          </div>
        </div>
      </article>
    `;
}

function schoolCars() {
  const ats = cars.filter((c) => String(c.model).toUpperCase() === "ATS");
  const suvs = cars.filter(
    (c) => c.body === "SUV" && String(c.model).toUpperCase() !== "PATROL"
  );
  const family = suvs.filter((c) => Number(c.seats) >= 7);
  const compact = suvs.filter((c) => Number(c.seats) < 7);
  const seen = new Set();
  const unique = [];
  for (const car of [...family, ...compact]) {
    const key = `${car.make} ${car.model}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(car);
    if (unique.length >= 5) break;
  }
  return [...ats, ...unique];
}

function renderSchool() {
  const grid = document.getElementById("schoolGrid");
  if (!grid) return;
  grid.innerHTML = schoolCars().map(carCardHtml).join("");
  observeRevealTargets();
}

function renderGrid() {
  const list = filteredCars();
  resultCount.textContent = t("js.matching", { n: list.length });
  if (!list.length) {
    carGrid.innerHTML = `<p class="empty">${t("js.empty")} <button type="button" class="btn btn-ghost" id="resetFilters">${t("js.reset")}</button></p>`;
    document.getElementById("resetFilters")?.addEventListener("click", resetFilters);
    observeRevealTargets();
    return;
  }
  carGrid.innerHTML = list.map(carCardHtml).join("");
  observeRevealTargets();
}

function findCar(id) {
  return cars.find((c) => c.id === id) || phoenixCars.find((c) => c.id === id);
}

function renderPhoenix() {
  if (!phoenixLuxury) return;
  phoenixLuxury.innerHTML = phoenixCars
    .map((car, i) => {
      const shown = viewCar(car);
      const cover = coverOf(car);
      const media = cover
        ? `<img src="${cover}" alt="${shown.make} ${shown.model}" loading="lazy" decoding="async" /><div class="shade"></div>`
        : `<div class="await"><div><div class="await-mark">${i + 1}</div><div class="eyebrow" style="justify-content:center">${t("js.photos10")}</div><p>${t("js.await")}</p></div></div>`;
      return `
      <article class="phoenix-card ${car.lead ? "lead" : ""}" data-id="${car.id}">
        ${media}
        <div class="meta">
          <span class="phoenix-luxe-tag">${shown.badge} · ${t("js.photosN", { n: 10 })}</span>
          <h3>${shown.make}<br>${shown.model}</h3>
          <div class="muted">${shown.accident}</div>
        </div>
      </article>`;
    })
    .join("");
  observeRevealTargets();
}

featuredGrid.addEventListener("click", (e) => {
  const card = e.target.closest("[data-id]");
  if (card) openCar(findCar(card.dataset.id));
});

carGrid?.addEventListener("click", (e) => {
  const card = e.target.closest("[data-id]");
  if (card) openCar(findCar(card.dataset.id));
});

document.getElementById("schoolGrid")?.addEventListener("click", (e) => {
  const card = e.target.closest("[data-id]");
  if (card) openCar(findCar(card.dataset.id));
});

phoenixLuxury?.addEventListener("click", (e) => {
  const card = e.target.closest("[data-id]");
  if (card) openCar(findCar(card.dataset.id));
});

document.getElementById("closeModal").addEventListener("click", closeModal);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});
document.getElementById("lightboxClose")?.addEventListener("click", (e) => {
  e.stopPropagation();
  closeLightbox();
});
document.getElementById("lightboxPrev")?.addEventListener("click", (e) => {
  e.stopPropagation();
  stepGallery(-1);
});
document.getElementById("lightboxNext")?.addEventListener("click", (e) => {
  e.stopPropagation();
  stepGallery(1);
});
lightbox?.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});
bindSwipe(lightbox, () => stepGallery(-1), () => stepGallery(1));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (lightbox?.classList.contains("open")) {
      closeLightbox();
      return;
    }
    closeModal();
    return;
  }
  if (!modal.classList.contains("open") || !activeCar) return;
  if (e.key === "ArrowRight") {
    e.preventDefault();
    stepGallery(1);
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    stepGallery(-1);
  }
});

chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    chips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    makeFilter = chip.dataset.filter;
    renderGrid();
  });
});

lineTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    lineTabs.forEach((c) => c.classList.remove("active"));
    tab.classList.add("active");
    lineFilter = tab.dataset.line || "all";
    renderGrid();
  });
});

function resetFilters() {
  makeFilter = "all";
  lineFilter = "all";
  chips.forEach((c) => c.classList.toggle("active", c.dataset.filter === "all"));
  lineTabs.forEach((c) => c.classList.toggle("active", c.dataset.line === "all"));
  if (search) search.value = "";
  if (bodyFilter) bodyFilter.value = "all";
  if (priceFilter) priceFilter.value = "all";
  if (fuelFilter) fuelFilter.value = "all";
  if (seatsFilter) seatsFilter.value = "all";
  renderGrid();
}

document.querySelector(".filters")?.addEventListener("change", renderGrid);
document.querySelector(".filters")?.addEventListener("input", renderGrid);

priceFilter.addEventListener("change", () => {
  if (priceFilter.value === "500plus" || priceFilter.value === "max") {
    makeFilter = "all";
    chips.forEach((c) => c.classList.toggle("active", c.dataset.filter === "all"));
    bodyFilter.value = "all";
  }
  renderGrid();
});
priceFilter.addEventListener("input", renderGrid);

document.getElementById("menuBtn").addEventListener("click", () => {
  document.getElementById("navLinks").classList.toggle("open");
});

document.getElementById("navLinks").addEventListener("click", () => {
  document.getElementById("navLinks").classList.remove("open");
});

function openWhatsApp(text) {
  const wa = document.querySelector("[data-whatsapp]")?.href || "https://wa.me/971544354111";
  const base = wa.split("?")[0];
  window.open(`${base}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

function fillVisitFromCar(car) {
  const form = document.getElementById("visitForm");
  if (!form || !car) return;
  const shown = viewCar(car);
  if (form.elements.intent) form.elements.intent.value = "testdrive";
  if (form.elements.message) {
    const price = shown.price ? aed(shown.price) : t("js.por");
    form.elements.message.value = [shown.year, shown.make, shown.model, shown.trim, price]
      .filter(Boolean)
      .join(" · ");
  }
}

document.getElementById("visitForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!e.target.checkValidity()) {
    e.target.reportValidity();
    return;
  }
  const fd = new FormData(e.target);
  const required = ["name", "phone", "intent", "message"];
  for (const key of required) {
    if (!String(fd.get(key) || "").trim()) {
      const field = e.target.elements[key];
      if (field && typeof field.reportValidity === "function") field.reportValidity();
      else field?.focus();
      return;
    }
  }
  const intentMap = {
    testdrive: t("form.opt1"),
    price: t("form.opt2"),
    oil: t("form.opt3"),
    repair: t("form.opt4"),
    service: t("form.opt5"),
  };
  const line = (key, value) => {
    const label = t(key);
    const val = String(value || "").trim();
    return val ? `${label}: ${val}` : "";
  };
  const msg = [
    t("form.waHead"),
    line("form.name", fd.get("name")),
    line("form.phone", fd.get("phone")),
    line("form.want", intentMap[fd.get("intent")] || fd.get("intent")),
    line("form.msg", fd.get("message")),
  ]
    .filter(Boolean)
    .join("\n");
  openWhatsApp(msg);
  const note = document.getElementById("formMsg");
  if (note) note.style.display = "block";
});

document.getElementById("sellForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!e.target.checkValidity()) {
    e.target.reportValidity();
    return;
  }
  const fd = new FormData(e.target);
  const required = [
    "name",
    "phone",
    "make",
    "model",
    "year",
    "mileage",
    "price",
    "trim",
    "color",
    "body",
    "fuel",
    "seats",
    "spec",
    "accident",
    "notes",
  ];
  for (const key of required) {
    if (!String(fd.get(key) || "").trim()) {
      const field = e.target.elements[key];
      if (field && typeof field.reportValidity === "function") field.reportValidity();
      else field?.focus();
      return;
    }
  }
  const line = (key, value) => {
    const label = t(key);
    const val = String(value || "").trim();
    return val ? `${label}: ${val}` : "";
  };
  const specLabel = { GCC: t("sell.specGcc"), Imported: t("sell.specImport"), "Not sure": t("sell.specUnsure") };
  const accLabel = {
    "No accidents": t("sell.accNo"),
    "Accident, repaired": t("sell.accYes"),
    "Not sure": t("sell.accUnsure"),
  };
  const bodyLabel = window.I18N && window.I18N.term ? window.I18N.term(fd.get("body")) : fd.get("body");
  const fuelLabel = window.I18N && window.I18N.term ? window.I18N.term(fd.get("fuel")) : fd.get("fuel");
  const msg = [
    t("sell.waHead"),
    line("form.name", fd.get("name")),
    line("form.phone", fd.get("phone")),
    line("sell.make", fd.get("make")),
    line("sell.model", fd.get("model")),
    line("sell.year", fd.get("year")),
    line("sell.mileage", fd.get("mileage")),
    line("sell.trim", fd.get("trim")),
    line("sell.color", fd.get("color")),
    line("sell.body", bodyLabel),
    line("sell.fuel", fuelLabel),
    line("sell.seats", fd.get("seats")),
    line("sell.spec", specLabel[fd.get("spec")] || fd.get("spec")),
    line("sell.accident", accLabel[fd.get("accident")] || fd.get("accident")),
    line("sell.price", fd.get("price")),
    line("sell.notes", fd.get("notes")),
  ]
    .filter(Boolean)
    .join("\n");
  openWhatsApp(msg);
  const note = document.getElementById("sellFormMsg");
  if (note) note.style.display = "block";
});

function applySettings(s) {
  if (!s) return;
  const setText = (sel, val) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.innerHTML = val;
    });
  };
  const siteLang = document.documentElement.getAttribute("data-lang") || "en";
  if (siteLang === "en") {
    document.querySelectorAll(".logo strong").forEach((el) => {
      el.textContent = s.businessName || "AL SHAMIL";
    });
  }
  const campaign = document.documentElement.getAttribute("data-campaign");
  const heroTitle = document.querySelector(".hero h1");
  if (siteLang === "en" && heroTitle && s.tagline && campaign !== "school") {
    heroTitle.innerHTML = s.tagline.replace(". ", ".<br />");
  }
  const lead = document.querySelector(".hero .lead");
  if (siteLang === "en" && lead && s.lead && campaign !== "school") lead.textContent = s.lead;
  document.querySelectorAll("[data-phone]").forEach((el) => {
    el.textContent = s.phone;
    el.setAttribute("dir", "ltr");
    if (el.tagName === "A") el.href = s.phoneHref || "tel:+" + String(s.phone).replace(/\D/g, "");
  });
  document.querySelectorAll("[data-whatsapp]").forEach((el) => {
    if (el.hasAttribute("data-gm-whatsapp")) return;
    el.href = "https://wa.me/" + s.whatsapp;
    if (el.dataset.whatsapp === "text") {
      el.textContent = s.phone || s.whatsapp;
      el.setAttribute("dir", "ltr");
    }
  });
  document.querySelectorAll("[data-gm-phone]").forEach((el) => {
    el.textContent = s.gmPhone || "050 415 6904";
    el.setAttribute("dir", "ltr");
    if (el.tagName === "A") el.href = s.gmPhoneHref || "tel:+971504156904";
  });
  document.querySelectorAll("[data-gm-whatsapp]").forEach((el) => {
    el.href = "https://wa.me/" + (s.gmWhatsapp || "971504156904");
    if (el.dataset.gmWhatsapp === "text") {
      el.textContent = s.gmPhone || "050 415 6904";
      el.setAttribute("dir", "ltr");
    }
  });
  const addr = document.querySelector("[data-address]");
  if (siteLang === "en" && addr && s.address) addr.innerHTML = s.address.replace(/\n/g, "<br />");
  document.querySelectorAll("[data-maps]").forEach((el) => {
    if (s.mapsHref) el.href = s.mapsHref;
  });
  const hours = document.querySelector("[data-hours]");
  if (siteLang === "en" && hours && s.hours) hours.innerHTML = s.hours.replace(/\n/g, "<br />");
}

function refreshFeatured() {
  featured = [...cars]
    .filter((c) => c.featured)
    .sort((a, b) => (a.featuredRank || 99) - (b.featuredRank || 99));
}

function ensureCampaignCars() {
  const seed = (window.CARS || []).find((c) => c.id === "cadillac-ats");
  if (seed && !cars.some((c) => c.id === "cadillac-ats")) {
    cars.unshift(hydrateCar({ ...seed }));
  }
}

async function boot() {
  await loadPublishedInventory();
  hydrateStock(cars);
  try {
    if (window.AlShamilDB) {
      const live = await window.AlShamilDB.seedIfEmpty();
      if (!window.CMS_FLOOR) {
        cars.splice(0, cars.length, ...live.cars.map(hydrateCar));
      }
      if (!window.CMS_PHOENIX) {
        phoenixCars.splice(0, phoenixCars.length, ...live.phoenix);
      }
      applySettings(live.settings);
      if (window.I18N) window.I18N.apply();
    }
  } catch (err) {
    console.warn("Using on-page stock", err);
  }
  ensureCampaignCars();
  [...cars, ...phoenixCars].forEach(ensureGallery);
  refreshFeatured();
  renderFeatured();
  renderPhoenix();
  renderSchool();
  renderGrid();
  observeRevealTargets();
}

initScrollReveal();
renderFeatured();
renderPhoenix();
renderSchool();
renderGrid();
boot();
