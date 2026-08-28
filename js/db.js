window.AlShamilDB = (() => {
  const DB_NAME = "al-shamil-site";
  const STORE = "site";
  const KEY = "live";

  const CONTACT = {
    phone: "054 435 4111",
    phoneHref: "tel:+971544354111",
    whatsapp: "971544354111",
    gmPhone: "050 415 6904",
    gmPhoneHref: "tel:+971504156904",
    gmWhatsapp: "971504156904",
    address: "Al Qusais Industrial Area 2\nDubai, UAE",
    mapsHref: "https://maps.app.goo.gl/zdtQQFthMNp62nmDA",
    hours: "Sat-Thu 9:00am to 9:00pm\nFriday closed",
    lead: "Al Shamil sells inspected cars and keeps them running. This is the Dubai branch, in Al Qusais.",
  };

  const PIN_DIGEST = "d5e06c5287d01b4a04518db6b1c5e9bdd7d4392207074423c2d938b441649ffa";
  const FLOOR_REV = 4;
  const DIGEST_RE = /^[0-9a-f]{64}$/i;

  const digest = async (value) => {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value ?? "")));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  };

  const isDigest = (value) => DIGEST_RE.test(String(value || ""));

  const noDash = (value) =>
    String(value ?? "")
      .replace(/\s*\u2014\s*/g, ", ")
      .replace(/[\u2012\u2013\u2015\u2212]/g, "-")
      .replace(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g, "$1 to $2")
      .replace(/Warehouse 14, 18th Street\s*/gi, "")
      .replace(/Al Quoz Industrial Area 1/gi, "Al Qusais Industrial Area 2")
      .replace(/Al Quoz/gi, "Al Qusais");

  const cleanSettings = (settings) => {
    const next = { ...(settings || {}) };
    ["lead", "hours", "tagline", "address"].forEach((key) => {
      if (typeof next[key] === "string") next[key] = noDash(next[key]);
    });
    return next;
  };

  const defaultSettings = () => ({
    businessName: "AL SHAMIL",
    arabicName: "الشامل",
    tagline: "Cars to drive. Service to trust.",
    ...CONTACT,
    pin: PIN_DIGEST,
    floorRev: FLOOR_REV,
  });

  const openDb = () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          req.result.createObjectStore(STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  const get = async () => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  };

  const save = async (data) => {
    const payload = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readwrite").objectStore(STORE).put(payload, KEY);
      req.onsuccess = () => resolve(payload);
      req.onerror = () => reject(req.error);
    });
  };

  const cloneCars = (list) =>
    (list || []).map((car) => {
      const fromPhotos = Array.isArray(car.photos) ? car.photos : null;
      const source = fromPhotos || car.images || [];
      const images = Array(10).fill(null);
      source.slice(0, 10).forEach((src, i) => {
        if (!src) return;
        if (typeof src === "string") images[i] = src;
        else if (src.image) images[i] = { image: src.image, caption: src.caption || "" };
      });
      if (!images[0] && car.image) images[0] = car.image;
      const cover = images.find(Boolean);
      const coverSrc = !cover ? car.image || "" : typeof cover === "string" ? cover : cover.image || "";
      return {
        ...car,
        images,
        image: coverSrc,
        note: noDash(car.note),
        accident: noDash(car.accident),
      };
    });

  const isPhoenixCar = (car) =>
    !!(car && (car.luxury || String(car.id || "").startsWith("phoenix")));

  const isFloorPlaceholder = (car) => {
    if (!car || isPhoenixCar(car)) return false;
    if (Number(car.price) > 0) return false;
    return !String(car.make || "").trim() || !String(car.model || "").trim();
  };

  const dropFloorPlaceholders = (list) => (list || []).filter((car) => !isFloorPlaceholder(car));

  const seedIfEmpty = async () => {
    const existing = await get();
    const published = window.STORE && Array.isArray(window.STORE.cars) ? window.STORE : null;
    const withContact = async (payload) => {
      const settings = cleanSettings({ ...(payload.settings || defaultSettings()), ...CONTACT });
      if (!settings.pin && existing?.settings?.pin) settings.pin = existing.settings.pin;
      const rawPin = settings.pin;
      if (isDigest(rawPin)) {
        settings.pin = String(rawPin).toLowerCase();
      } else if (rawPin) {
        settings.pin = await digest(rawPin);
      } else {
        settings.pin = PIN_DIGEST;
      }
      const pinMigrated = settings.pin !== rawPin;
      const floorStale = payload.settings?.floorRev !== FLOOR_REV;
      const cleanedCars = dropFloorPlaceholders(
        cloneCars(floorStale ? window.CARS || [] : payload.cars)
      );
      settings.floorRev = FLOOR_REV;
      const droppedPlaceholders = !floorStale && cleanedCars.length !== (payload.cars || []).length;
      const next = {
        ...payload,
        settings,
        cars: cleanedCars,
        phoenix: cloneCars(payload.phoenix),
      };
      const hadDash = /[\u2012\u2013\u2014\u2015\u2212]/.test(JSON.stringify(payload.settings || {}) + JSON.stringify(payload.cars || []) + JSON.stringify(payload.phoenix || []));
      if (
        floorStale ||
        droppedPlaceholders ||
        hadDash ||
        pinMigrated ||
        payload.settings?.phone !== CONTACT.phone ||
        payload.settings?.whatsapp !== CONTACT.whatsapp ||
        payload.settings?.gmPhone !== CONTACT.gmPhone ||
        payload.settings?.gmWhatsapp !== CONTACT.gmWhatsapp ||
        payload.settings?.address !== CONTACT.address ||
        payload.settings?.hours !== CONTACT.hours ||
        payload.settings?.lead !== CONTACT.lead ||
        payload.settings?.mapsHref !== CONTACT.mapsHref
      ) {
        return save(next);
      }
      return next;
    };
    if (existing && Array.isArray(existing.cars)) {
      if (published?.updatedAt && (!existing.updatedAt || published.updatedAt > existing.updatedAt)) {
        return withContact(published);
      }
      return withContact(existing);
    }
    if (published) {
      return withContact({
        settings: { ...defaultSettings(), ...(published.settings || {}) },
        cars: cloneCars(published.cars),
        phoenix: cloneCars(published.phoenix || []),
        updatedAt: published.updatedAt,
      });
    }
    return save({
      settings: defaultSettings(),
      cars: dropFloorPlaceholders(cloneCars(window.CARS || [])),
      phoenix: cloneCars(window.PHOENIX || []),
    });
  };

  return { defaultSettings, get, save, seedIfEmpty, cloneCars, digest, isDigest, PIN_DIGEST };
})();
