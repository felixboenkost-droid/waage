import { Messung, preisCent, euro, kilo, leseEuro, hindernis, MIN_GRAMM } from "./logik.js";
import { zeichneEtikett } from "./etikett.js";
import { Waage } from "./waage.js";
import { Drucker } from "./drucker.js";

const $ = (id) => document.getElementById(id);
const demo = new URLSearchParams(location.search).has("demo");
const { DemoWaage, demoDruckerClient } = demo ? await import("./demo.js") : {};

// --- Sorten ---------------------------------------------------------------
const SPEICHER = demo ? "waage.sorten.demo" : "waage.sorten";
const START_SORTEN = [{ name: "Rehkeule", cent: 2500 }];
let sorten = ladeSorten();
let gewaehlt = 0;

function ladeSorten() {
  try {
    const liste = JSON.parse(localStorage.getItem(SPEICHER));
    if (Array.isArray(liste) && liste.every((s) => typeof s.name === "string" && Number.isInteger(s.cent) && s.cent > 0)) return liste;
  } catch {
    // unlesbarer Speicher: mit den Startsorten weitermachen
  }
  return START_SORTEN;
}

function setzeSorten(neu, name = sorten[gewaehlt]?.name) {
  sorten = neu;
  gewaehlt = Math.max(0, sorten.findIndex((s) => s.name === name));
  localStorage.setItem(SPEICHER, JSON.stringify(sorten));
  zeigeSorten();
  zeige();
}

function pruefeSorte(name, preis, ausser = -1) {
  const n = name.trim();
  const cent = leseEuro(preis);
  if (!n) return { fehler: "Bitte einen Namen eingeben." };
  if (cent === null) return { fehler: "Bitte einen Preis wie 25 oder 25,50 eingeben." };
  if (sorten.some((s, i) => i !== ausser && s.name.toLowerCase() === n.toLowerCase())) return { fehler: `„${n}“ gibt es schon.` };
  return { sorte: { name: n, cent } };
}

function zeigeSorten() {
  $("sorten").replaceChildren(...sorten.map((s, i) => {
    const knopf = Object.assign(document.createElement("button"), { type: "button" });
    const preis = document.createElement("small");
    preis.textContent = `${euro(s.cent)}/kg`;
    knopf.append(s.name, preis);
    knopf.addEventListener("click", () => { gewaehlt = i; zeige(); });
    return knopf;
  }));
  $("sorten-liste").replaceChildren(...sorten.map((s, i) => {
    const zeile = document.createElement("li");
    const name = Object.assign(document.createElement("input"), { value: s.name, maxLength: 24, ariaLabel: `Name von ${s.name}` });
    const preis = Object.assign(document.createElement("input"), { value: euro(s.cent).replace(" €", ""), inputMode: "decimal", ariaLabel: `Preis je kg von ${s.name}` });
    const weg = Object.assign(document.createElement("button"), { type: "button", textContent: "Löschen", ariaLabel: `${s.name} löschen` });
    const geaendert = () => {
      const { sorte, fehler = "" } = pruefeSorte(name.value, preis.value, i);
      $("sorten-fehler").textContent = fehler && `${fehler} Gedruckt wird weiter mit ${s.name}, ${euro(s.cent)}/kg.`;
      if (sorte) setzeSorten(sorten.with(i, sorte), gewaehlt === i ? sorte.name : undefined);
    };
    name.addEventListener("change", geaendert);
    preis.addEventListener("change", geaendert);
    weg.addEventListener("click", () => setzeSorten(sorten.toSpliced(i, 1)));
    zeile.append(name, preis, weg);
    return zeile;
  }));
}

$("sorte-neu").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const { sorte, fehler = "" } = pruefeSorte(form.elements.name.value, form.elements.preis.value);
  $("sorten-fehler").textContent = fehler;
  if (!sorte) return;
  form.reset();
  setzeSorten([...sorten, sorte]);
});

// --- Geräte ---------------------------------------------------------------
const messung = new Messung();
const waage = new (demo ? DemoWaage : Waage)({
  beiPaket: (paket) => { messung.neu(paket, performance.now()); zeige(); },
  beiTrennung: () => { messung.verwerfen(); zeige(); },
});
const drucker = new Drucker({ beiAenderung: () => zeige() });
let waageHinweis = "";
let druckerHinweis = "";
let druckt = false;
let verbindet = false;

function fehlertext(fehler, geraet) {
  if (fehler.name === "NotFoundError") return `Kein Gerät ausgewählt`;
  console.error(fehler);
  if (fehler.name === "NetworkError" || fehler.name === "InvalidStateError") return `Verbindung fehlgeschlagen. Ist ${geraet} an und nirgends sonst verbunden?`;
  return fehler.message;
}

$("waage-verbinden").addEventListener("click", async () => {
  verbindet = true;
  waageHinweis = "verbinde …";
  zeige();
  try {
    await waage.verbinden();
    waageHinweis = "";
  } catch (fehler) {
    waageHinweis = fehlertext(fehler, "die Waage");
  }
  verbindet = false;
  zeige();
});

for (const art of ["usb", "bt"]) {
  $(`drucker-${art}`).addEventListener("click", async () => {
    verbindet = true;
    druckerHinweis = "verbinde …";
    zeige();
    try {
      await drucker.verbinden(art, demo ? demoDruckerClient() : undefined);
      druckerHinweis = "";
    } catch (fehler) {
      druckerHinweis = fehlertext(fehler, "der Drucker");
    }
    verbindet = false;
    zeige();
  });
}

// --- Anzeige und Druck ----------------------------------------------------
function etikettDaten() {
  const sorte = sorten[gewaehlt];
  const stand = waage.verbunden ? messung.stand(performance.now()) : null;
  const gramm = stand && stand.gramm >= MIN_GRAMM ? Math.round(stand.gramm) : null;
  return {
    sorte,
    stand,
    gramm,
    cent: sorte && gramm !== null ? preisCent(gramm, sorte.cent) : null,
  };
}

function zeichne({ sorte, gramm, cent }) {
  const datum = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  return zeichneEtikett({ name: sorte.name, gramm, centProKg: sorte.cent, cent, datum });
}

function grund(daten) {
  return hindernis({
    waageVerbunden: waage.verbunden,
    stand: daten.stand,
    sorte: daten.sorte,
    druckerVerbunden: drucker.verbunden,
    deckelZu: drucker.deckelZu,
    papierDrin: drucker.papierDrin,
    druckt,
  });
}

let vorschauStand = "";
function zeige() {
  const daten = etikettDaten();
  const { sorte, stand, gramm, cent } = daten;

  $("waage-status").textContent = waageHinweis || (waage.verbunden ? "verbunden" : "nicht verbunden");
  $("waage-verbinden").disabled = verbindet || waage.verbunden || !(demo || Waage.verfuegbar());
  $("drucker-status").textContent = druckerHinweis || (drucker.verbunden ? "NIIMBOT B1 verbunden" : "nicht verbunden");
  $("drucker-usb").disabled = verbindet || drucker.verbunden;
  $("drucker-bt").disabled = verbindet || drucker.verbunden || !(demo || Drucker.bluetoothVerfuegbar());

  $("gewicht").textContent = !stand ? "–" : stand.gramm < 0 ? `−${kilo(-stand.gramm)}` : kilo(stand.gramm);
  $("gewicht-info").textContent = !stand ? "Keine Messwerte" : `${stand.ruhig ? "Ruhig" : "Unruhig"}${stand.tara ? ", Tara gesetzt" : ""}`;
  $("preis").textContent = cent === null ? "–" : euro(cent);
  [...$("sorten").children].forEach((k, i) => k.setAttribute("aria-pressed", String(i === gewaehlt)));

  const warum = grund(daten);
  $("drucken").disabled = warum !== null;
  if (warum !== null || $("meldung").dataset.art === "warten") {
    if (!$("meldung").dataset.fest) setzeMeldung(warum ?? "", "warten");
  }

  const neu = JSON.stringify([sorte, gramm, cent]);
  if (neu !== vorschauStand) {
    vorschauStand = neu;
    const c = $("vorschau").getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 400, 640); // 50 × 80 mm, der Druckbereich liegt mittig darin
    if (sorte) c.drawImage(zeichne(daten), 8, 0);
  }
}

let meldungEnde;
function setzeMeldung(text, art) {
  const m = $("meldung");
  clearTimeout(meldungEnde);
  m.textContent = text;
  m.dataset.art = art;
  m.classList.toggle("schlecht", art === "fehler");
  delete m.dataset.fest;
  if (art === "warten") return;
  // Ergebnis eines Drucks kurz stehen lassen, Fehler länger
  m.dataset.fest = "1";
  meldungEnde = setTimeout(() => { setzeMeldung("", "warten"); zeige(); }, art === "fehler" ? 15000 : 5000);
}

$("drucken").addEventListener("click", async () => {
  const daten = etikettDaten();
  if (grund(daten) !== null) return zeige();
  const bild = zeichne(daten); // Gewicht und Preis sind ab hier festgehalten
  druckt = true;
  setzeMeldung("", "warten");
  zeige();
  try {
    await drucker.drucke(bild);
    druckt = false;
    setzeMeldung(`Gedruckt: ${daten.sorte.name}, ${kilo(daten.gramm)}, ${euro(daten.cent)}`, "gut");
  } catch (fehler) {
    console.error(fehler);
    druckt = false;
    setzeMeldung(`Druck fehlgeschlagen: ${fehler.message}. Bitte das Etikett prüfen, bevor du neu druckst.`, "fehler");
  }
  zeige();
});

$("demo-hinweis").hidden = !demo;
$("drucker-usb").hidden = !(demo || Drucker.usbVerfuegbar());
if (!demo && !Waage.verfuegbar()) waageHinweis = "Dieser Browser kann kein Web-Bluetooth. Am iPhone bitte Bluefy nehmen, sonst Chrome oder Edge.";
zeigeSorten();
zeige();
navigator.serviceWorker?.register("sw.js").catch(console.error); // App startet damit auch ohne Notebook
setInterval(zeige, 500); // erkennt auch, wenn die Waage verstummt
