import { Messung, preisCent, euro, kilo, leseKilo, hindernis, MIN_GRAMM } from "./logik.js";
import { GRUPPEN, PREISLISTE, quelle, etikettkopf, bezeichnung, istListe, mitAltenSorten, pruefePosten } from "./preisliste.js";
import { zeichneEtikett } from "./etikett.js";
import { Dauerverbindung, merktDauerhaft } from "./verbindung.js";
import { Waage } from "./waage.js";
import { Drucker } from "./drucker.js";

const $ = (id) => document.getElementById(id);
const neu = (art, eigenschaften = {}, ...kinder) => {
  const e = Object.assign(document.createElement(art), eigenschaften);
  e.append(...kinder);
  return e;
};
const demo = new URLSearchParams(location.search).has("demo");
const { DemoWaage, demoDruckerClient } = demo ? await import("./demo.js") : {};

const speicher = {
  lies(name) {
    try {
      return JSON.parse(localStorage.getItem(`waage.${name}${demo ? ".demo" : ""}`));
    } catch {
      return null; // unlesbar: wie leer behandeln
    }
  },
  schreibe: (name, wert) => localStorage.setItem(`waage.${name}${demo ? ".demo" : ""}`, JSON.stringify(wert)),
  loesche: (name) => localStorage.removeItem(`waage.${name}${demo ? ".demo" : ""}`),
};

// --- Auswahl ----------------------------------------------------------------
const gespeichert = speicher.lies("preise");
let preise = istListe(gespeichert) ? gespeichert : mitAltenSorten(speicher.lies("sorten"));
let gruppe = GRUPPEN[0];
let posten = null;
let anzahl = 1;

const kurzpreis = (p) => `${euro(p.cent).replace(",00", "").replace(" ", "\u00a0")}/${p.einheit}`;
const inGruppe = (g) => preise.filter((p) => p.gruppe === g);

function waehlePosten(p) {
  posten = p;
  anzahl = 1;
  $("hand").value = "";
  zeige();
}

function zeigeAuswahl() {
  const belegt = GRUPPEN.filter((g) => inGruppe(g).length);
  if (!belegt.includes(gruppe)) gruppe = belegt[0] ?? GRUPPEN[0];
  $("gruppen").replaceChildren(...belegt.map((g) => {
    const knopf = neu("button", { type: "button", ariaPressed: String(g === gruppe) }, g);
    // Beim Wechsel der Wildart nichts vorwählen, damit kein falsches Etikett entsteht
    knopf.addEventListener("click", () => { gruppe = g; waehlePosten(null); zeigeAuswahl(); });
    return knopf;
  }));
  $("posten").replaceChildren(...inGruppe(gruppe).map((p) => {
    const knopf = neu("button", { type: "button" }, p.name, neu("small", {}, kurzpreis(p)));
    knopf.addEventListener("click", () => waehlePosten(p));
    return knopf;
  }));
}

$("weniger").addEventListener("click", () => { anzahl = Math.max(1, anzahl - 1); zeige(); });
$("mehr").addEventListener("click", () => { anzahl = Math.min(99, anzahl + 1); zeige(); });
$("hand").addEventListener("input", () => zeige());

// --- Preise in den Einstellungen --------------------------------------------
function setzePreise(liste) {
  const alt = posten;
  preise = liste;
  speicher.schreibe("preise", preise);
  // Auswahl behalten, aber mit dem neuen Preis
  posten = alt && (preise.find((p) => p.gruppe === alt.gruppe && p.name === alt.name) ?? null);
  zeigeAuswahl();
  zeige();
}

function zeigePreise() {
  const offen = new Set([...$("preisgruppen").children].filter((d) => d.open).map((d) => d.dataset.gruppe));
  $("preisgruppen").replaceChildren(...GRUPPEN.filter((g) => inGruppe(g).length).map((g) => {
    const feld = neu("details", { open: offen.has(g) }, neu("summary", {}, g), neu("ul", {}, ...inGruppe(g).map(preiszeile)));
    feld.dataset.gruppe = g;
    return feld;
  }));
}

function preiszeile(p) {
  const name = neu("input", { value: p.name, maxLength: 32, ariaLabel: `Name von ${p.name}` });
  const preis = neu("input", { value: euro(p.cent).replace(" €", ""), inputMode: "decimal", ariaLabel: `Preis von ${p.name}` });
  const weg = neu("button", { type: "button", className: "leise", ariaLabel: `${p.name} löschen` }, "Löschen");
  const geaendert = () => {
    const ergebnis = pruefePosten({ ...p, name: name.value, preis: preis.value }, preise.filter((x) => x !== p));
    $("preis-fehler").textContent = ergebnis.fehler ? `${ergebnis.fehler} Es gilt weiter: ${bezeichnung(p)}, ${euro(p.cent)}/${p.einheit}.` : "";
    if (!ergebnis.posten) return;
    setzePreise(preise.map((x) => (x === p ? ergebnis.posten : x)));
    p = ergebnis.posten; // Zeile nicht neu aufbauen, sonst geht der Fokus verloren
  };
  name.addEventListener("change", geaendert);
  preis.addEventListener("change", geaendert);
  weg.addEventListener("click", () => {
    if (!confirm(`„${bezeichnung(p)}“ löschen?`)) return;
    setzePreise(preise.filter((x) => x !== p));
    zeigePreise();
  });
  return neu("li", {}, name, neu("span", { className: "preisfeld" }, preis, `€/${p.einheit}`), weg);
}

$("posten-neu").elements.gruppe.append(...GRUPPEN.map((g) => neu("option", {}, g)));
$("posten-neu").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const ergebnis = pruefePosten(Object.fromEntries(new FormData(form)), preise);
  $("preis-fehler").textContent = ergebnis.fehler ?? "";
  if (!ergebnis.posten) return $("preis-fehler").scrollIntoView({ block: "center" });
  form.elements.name.value = form.elements.preis.value = "";
  setzePreise([...preise, ergebnis.posten]);
  zeigePreise();
  [...$("preisgruppen").children].find((d) => d.dataset.gruppe === ergebnis.posten.gruppe).open = true;
});
$("preise-zurueck").addEventListener("click", () => {
  if (!confirm("Alle eigenen Änderungen verwerfen und die ursprüngliche Preisliste laden?")) return;
  setzePreise(PREISLISTE);
  speicher.loesche("preise"); // so kommen künftige Preislisten wieder an
  $("preis-fehler").textContent = "";
  zeigePreise();
});

// --- Geräte -----------------------------------------------------------------
const messung = new Messung();
const waage = new (demo ? DemoWaage : Waage)({
  beiPaket: (paket) => { messung.neu(paket, performance.now()); zeige(); },
  beiTrennung: () => { messung.verwerfen(); zeige(); },
});
const drucker = new Drucker({ beiAenderung: () => zeige(), demoClient: demoDruckerClient });
const kannBluetooth = demo || Waage.verfuegbar();
const kannUsb = demo || Drucker.usbVerfuegbar();
let druckt = false;

/** Merkt sich ein gekoppeltes Gerät und hält die Verbindung. */
class Kopplung {
  waehlt = false;
  hinweis = "";

  constructor(name, wort, geraet) {
    Object.assign(this, { name, wort, geraet });
    this.dauer = new Dauerverbindung({
      verbinde: async () => { await geraet.verbinden(); this.hinweis = ""; zeige(); },
      steht: () => geraet.verbunden,
      darf: () => document.visibilityState === "visible" && !this.waehlt,
      beiFehler: (fehler) => {
        console.warn(fehler);
        if (fehler.endgueltig) { this.vergessen(); this.hinweis = fehler.message; }
        zeige();
      },
    });
  }

  get gemerkt() {
    return speicher.lies(this.name);
  }

  get zustand() {
    if (this.geraet.verbunden) return "verbunden";
    return this.geraet.bekannt ? "sucht" : "offen";
  }

  async starten() {
    try {
      if (this.gemerkt && await this.geraet.finden(this.gemerkt)) this.dauer.an();
    } catch (fehler) {
      console.warn(fehler);
    }
    zeige();
  }

  /** Öffnet die Geräteauswahl. nurGemerktes zeigt darin nur das zuletzt gekoppelte Gerät. */
  async koppeln({ art, nurGemerktes = false } = {}) {
    this.waehlt = true;
    this.hinweis = "";
    zeige();
    try {
      speicher.schreibe(this.name, await this.geraet.waehlen({ art, name: nurGemerktes ? this.gemerkt?.name : undefined }));
    } catch (fehler) {
      if (fehler.name !== "NotFoundError") console.error(fehler);
      this.hinweis = fehler.name === "NotFoundError" ? "Kein Gerät ausgewählt" : fehler.message;
    }
    this.waehlt = false;
    if (this.geraet.bekannt) this.dauer.an();
    zeige();
  }

  async vergessen() {
    this.dauer.aus();
    this.hinweis = "";
    speicher.loesche(this.name);
    await this.geraet.vergessen();
    zeige();
  }

  get kurz() {
    return this.waehlt ? "Auswahl …" : { verbunden: "verbunden", sucht: "wird gesucht …", offen: "verbinden" }[this.zustand];
  }

  get lang() {
    if (this.hinweis) return this.hinweis;
    if (this.zustand === "verbunden") return "verbunden";
    if (this.zustand === "sucht") return this.dauer.fehlversuche < 2 ? "wird gesucht …" : `wird gesucht … Ist ${this.wort} an und nirgends sonst verbunden?`;
    return this.gemerkt ? "gemerkt, aber nicht verbunden" : "nicht gekoppelt";
  }
}
const kWaage = new Kopplung("waage", "die Waage", waage);
const kDrucker = new Kopplung("drucker", "der Drucker", drucker);

// Auf der Startseite genügt ein Tipp. Ist alles gekoppelt oder der Anschluss unklar, geht es in die Einstellungen.
$("chip-waage").addEventListener("click", () => (waage.bekannt || !kannBluetooth ? oeffneEinstellungen() : kWaage.koppeln({ nurGemerktes: true })));
$("chip-drucker").addEventListener("click", () => {
  const art = kDrucker.gemerkt?.art ?? (kannUsb ? null : "bt");
  if (drucker.bekannt || !art || !kannBluetooth) oeffneEinstellungen();
  else kDrucker.koppeln({ art, nurGemerktes: true });
});
$("waage-koppeln").addEventListener("click", () => kWaage.koppeln());
$("waage-vergessen").addEventListener("click", () => kWaage.vergessen());
$("drucker-bt").addEventListener("click", () => kDrucker.koppeln({ art: "bt" }));
$("drucker-usb").addEventListener("click", () => kDrucker.koppeln({ art: "usb" }));
$("drucker-vergessen").addEventListener("click", () => kDrucker.vergessen());

// --- Seitenwechsel ----------------------------------------------------------
// Über die Adresse, damit auch die Zurück-Taste des Handys funktioniert
let vonHier = false;
function oeffneEinstellungen() {
  vonHier = true;
  location.hash = "einstellungen";
}
function zeigeSeite() {
  const einstellungen = location.hash === "#einstellungen";
  $("seite-einstellungen").hidden = !einstellungen;
  $("seite-wiegen").hidden = einstellungen;
  if (einstellungen) zeigePreise();
  scrollTo(0, 0);
  zeige();
}
$("einstellungen-auf").addEventListener("click", oeffneEinstellungen);
$("einstellungen-zu").addEventListener("click", () => {
  if (vonHier) return history.back();
  history.replaceState(null, "", location.pathname + location.search);
  zeigeSeite();
});
addEventListener("hashchange", zeigeSeite);

// --- Anzeige und Druck ------------------------------------------------------
function stand() {
  const q = posten && quelle(posten);
  const messwert = waage.verbunden ? messung.stand(performance.now()) : null;
  const handGramm = leseKilo($("hand").value);
  let gramm = null;
  if (q === "waage" && messwert && messwert.gramm >= MIN_GRAMM) gramm = Math.round(messwert.gramm);
  if (q === "hand") gramm = handGramm;
  let cent = null;
  if (q === "anzahl") cent = anzahl * posten.cent;
  else if (gramm !== null) cent = preisCent(gramm, posten.cent);
  return {
    posten, quelle: q, messwert, gramm, anzahl, cent,
    warum: hindernis({
      quelle: q, waageVerbunden: waage.verbunden, stand: messwert, handGramm,
      druckerVerbunden: drucker.verbunden, deckelZu: drucker.deckelZu, papierDrin: drucker.papierDrin, druckt,
    }),
  };
}

const mengentext = (s) => (s.quelle === "anzahl" ? `${s.anzahl} Stück` : s.gramm === null ? "–" : kilo(s.gramm));

function zeichne(s) {
  const datum = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const [titel, name] = etikettkopf(s.posten);
  return zeichneEtikett({
    titel,
    name,
    zeilen: [[s.quelle === "anzahl" ? "Anzahl" : "Gewicht", mengentext(s)], [`Preis/${s.posten.einheit}`, euro(s.posten.cent)]],
    preis: s.cent === null ? "–" : euro(s.cent),
    fuss: `${s.quelle === "waage" ? "Gewogen am" : "Datum:"} ${datum}`,
  });
}

let vorschauStand;
function zeige() {
  const s = stand();
  const { messwert: m } = s;

  for (const k of [kWaage, kDrucker]) {
    const chip = $(`chip-${k.name}`);
    chip.dataset.zustand = k.zustand;
    chip.querySelector("span").textContent = k.kurz;
    chip.disabled = k.waehlt;
    $(`${k.name}-status`).textContent = k.lang;
    $(`${k.name}-vergessen`).hidden = !k.geraet.bekannt && !k.gemerkt;
  }
  $("waage-koppeln").textContent = waage.bekannt ? "Neu koppeln" : "Koppeln";
  $("waage-koppeln").disabled = kWaage.waehlt || !kannBluetooth;
  $("drucker-bt").disabled = kDrucker.waehlt || druckt || !kannBluetooth;
  $("drucker-usb").disabled = $("drucker-vergessen").disabled = kDrucker.waehlt || druckt;

  $("auswahl").textContent = posten ? `${bezeichnung(posten)}, ${kurzpreis(posten)}` : "Noch nichts ausgewählt";
  $("menge-waage").hidden = s.quelle === "hand" || s.quelle === "anzahl";
  $("menge-hand").hidden = s.quelle !== "hand";
  $("menge-anzahl").hidden = s.quelle !== "anzahl";
  $("gewicht").textContent = !m ? "–" : m.gramm < 0 ? `−${kilo(-m.gramm)}` : kilo(m.gramm);
  $("gewicht-info").textContent = !m ? "Keine Messwerte" : `${m.ruhig ? "Ruhig" : "Unruhig"}${m.tara ? ", Tara gesetzt" : ""}`;
  $("anzahl").textContent = anzahl;
  $("preis").textContent = s.cent === null ? "–" : euro(s.cent);
  inGruppe(gruppe).forEach((p, i) => $("posten").children[i]?.setAttribute("aria-pressed", String(p === posten)));

  $("drucken").disabled = s.warum !== null;
  if (!$("meldung").dataset.fest) setzeMeldung(s.warum ?? "Bereit", "warten");

  const jetzt = JSON.stringify([posten, s.gramm, anzahl]);
  if (jetzt !== vorschauStand) {
    vorschauStand = jetzt;
    const c = $("vorschau").getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 400, 640); // 50 × 80 mm, der Druckbereich liegt mittig darin
    if (posten) c.drawImage(zeichne(s), 8, 0);
  }
}

let meldungEnde;
function setzeMeldung(text, art) {
  const m = $("meldung");
  clearTimeout(meldungEnde);
  if (m.textContent !== text) m.textContent = text;
  m.dataset.art = art;
  delete m.dataset.fest;
  if (art === "warten") return;
  // Ergebnis eines Drucks kurz stehen lassen, Fehler länger
  m.dataset.fest = "1";
  meldungEnde = setTimeout(() => { delete m.dataset.fest; zeige(); }, art === "fehler" ? 15000 : 5000);
}

$("drucken").addEventListener("click", async () => {
  const s = stand();
  if (s.warum !== null) return zeige();
  const bild = zeichne(s); // Menge und Preis sind ab hier festgehalten
  druckt = true;
  setzeMeldung("", "warten");
  zeige();
  try {
    await drucker.drucke(bild);
    druckt = false;
    setzeMeldung(`Gedruckt: ${bezeichnung(s.posten)}, ${mengentext(s)}, ${euro(s.cent)}`, "gut");
    if (s.quelle === "hand") $("hand").value = ""; // das nächste Stück wiegt etwas anderes
  } catch (fehler) {
    console.error(fehler);
    druckt = false;
    setzeMeldung(`Druck fehlgeschlagen: ${fehler.message}. Bitte das Etikett prüfen, bevor du neu druckst.`, "fehler");
  }
  zeige();
});

// --- Start ------------------------------------------------------------------
$("demo-hinweis").hidden = !demo;
$("drucker-usb").hidden = !kannUsb;
$("merken-ja").hidden = !(demo || merktDauerhaft());
$("merken-nein").hidden = !$("merken-ja").hidden || !kannBluetooth;
$("merken-chrome").hidden = !/Chrome\//.test(navigator.userAgent);
$("vorschau-feld").open = matchMedia("(min-width: 760px)").matches;
if (!kannBluetooth) kWaage.hinweis = "Dieser Browser kann kein Web-Bluetooth. Am iPhone bitte Bluefy nehmen, sonst Chrome oder Edge.";
zeigeAuswahl();
zeigeSeite();
kWaage.starten();
kDrucker.starten();
document.addEventListener("visibilitychange", () => {
  // Beim Zurückkehren in die App sofort wieder verbinden
  if (document.visibilityState === "visible") for (const k of [kWaage, kDrucker]) if (k.geraet.bekannt) k.dauer.an();
});
navigator.serviceWorker?.register("sw.js").catch(console.error); // App startet damit auch ohne Internet
setInterval(zeige, 500); // erkennt auch, wenn die Waage verstummt
