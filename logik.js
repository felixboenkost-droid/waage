// Reine Rechen- und Waagenlogik, ohne Browser- oder Gerätezugriff.
// Waagenprotokoll: https://github.com/jaxer/ha-qn-kitchen-scale/blob/HEAD/docs/protocol.md

/** Unter diesem Gewicht wird nicht gedruckt (leere Waage, Rauschen). */
export const MIN_GRAMM = 20;
/** Nach dieser Zeit ohne neues Paket gilt das Gewicht als veraltet. */
export const VERALTET_MS = 2000;
/** So viele ruhige Pakete in Folge (ca. 5 pro Sekunde) braucht es für ein gültiges Gewicht. */
const RUHIGE_PAKETE = 3;

/** Dekodiert ein Waagenpaket (Uint8Array). Ungültige Pakete ergeben null. */
export function lesePaket(b) {
  if (b.length !== 18 || b[0] !== 0x10 || b[1] !== 0x12) return null;
  let summe = 0;
  for (let i = 0; i < 17; i++) summe += b[i];
  if ((summe & 0xff) !== b[17]) return null;
  const flags = b[8];
  let gramm = b[9] * 256 + b[10];
  if (flags & 0x10) gramm /= 10;
  if ((flags & 0x03) === 0x02) gramm = -gramm;
  return { gramm, ruhig: (flags & 0x08) !== 0, tara: (flags & 0x03) !== 0 };
}

/** Sammelt Pakete und entscheidet, ob ein Gewicht aktuell und ruhig ist. */
export class Messung {
  #letztes = null;
  #zeit = 0;
  #folge = 0;

  neu(paket, jetzt) {
    const gleich = this.#letztes && Math.abs(paket.gramm - this.#letztes.gramm) <= 1;
    this.#folge = paket.ruhig ? (gleich && this.#letztes.ruhig ? this.#folge + 1 : 1) : 0;
    this.#letztes = paket;
    this.#zeit = jetzt;
  }

  verwerfen() {
    this.#letztes = null;
    this.#folge = 0;
  }

  /** null, wenn es kein aktuelles Gewicht gibt. */
  stand(jetzt) {
    if (!this.#letztes || jetzt - this.#zeit > VERALTET_MS) return null;
    return { ...this.#letztes, ruhig: this.#folge >= RUHIGE_PAKETE };
  }
}

/** Preis in Cent, kaufmännisch gerundet. Rechnet mit ganzen Gramm, wie sie auf dem Etikett stehen. */
export function preisCent(gramm, centProKg) {
  return Math.floor((Math.round(gramm) * centProKg + 500) / 1000);
}

export function euro(cent) {
  const ganz = String(Math.floor(cent / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  return `${ganz},${String(cent % 100).padStart(2, "0")} €`;
}

export function kilo(gramm) {
  const g = Math.round(gramm);
  return `${Math.floor(g / 1000)},${String(g % 1000).padStart(3, "0")} kg`;
}

/** Liest "25", "25,5" oder "1.234,50" als Cent. Ungültiges oder 0 ergibt null. */
export function leseEuro(text) {
  const t = text.trim().replace(/\s*€$/, "");
  if (!/^(\d{1,3}(\.\d{3})+|\d{1,6})(,\d{1,2})?$/.test(t)) return null;
  const [ganz, rest = ""] = t.replaceAll(".", "").split(",");
  const cent = Number(ganz) * 100 + Number(rest.padEnd(2, "0"));
  return cent > 0 ? cent : null;
}

/** Liest ein eingetipptes Gewicht wie "14", "14,5" oder "14.250" in Kilo als Gramm. Ungültiges, 0 oder über 500 kg ergibt null. */
export function leseKilo(text) {
  const t = text.trim().replace(/\s*kg$/i, "");
  if (!/^\d{1,3}([.,]\d{1,3})?$/.test(t)) return null;
  const gramm = Math.round(Number(t.replace(",", ".")) * 1000);
  return gramm > 0 && gramm <= 500000 ? gramm : null;
}

/** Grund, warum gerade nicht gedruckt werden kann, oder null. quelle: "waage", "hand", "anzahl" oder null ohne Auswahl. */
export function hindernis({ quelle, waageVerbunden, stand, handGramm, druckerVerbunden, deckelZu, papierDrin, druckt }) {
  if (druckt) return "Etikett wird gedruckt …";
  if (!quelle) return "Bitte auswählen, was aufs Etikett soll";
  if (quelle === "waage") {
    if (!waageVerbunden) return "Zuerst die Waage verbinden";
    if (!stand) return "Kein aktuelles Gewicht von der Waage";
    if (stand.gramm < MIN_GRAMM) return "Fleisch auf die Waage legen";
    if (!stand.ruhig) return "Gewicht ist noch unruhig";
  }
  if (quelle === "hand" && !handGramm) return "Gewicht in Kilo eintippen";
  if (!druckerVerbunden) return "Zuerst den Drucker verbinden";
  if (deckelZu === false) return "Der Deckel am Drucker ist offen";
  if (papierDrin === false) return "Im Drucker fehlt das Papier";
  return null;
}
