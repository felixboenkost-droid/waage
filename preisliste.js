// Preisliste ab Werk. Änderungen aus den Einstellungen liegen auf dem jeweiligen Gerät.
import { leseEuro } from "./logik.js";

export const GRUPPEN = ["Rehwild", "Schwarzwild", "Damwild", "Unzerwirkt", "Sonstiges"];

const TEILE = ["Keule mit Knochen", "Keule ohne Knochen", "Rücken mit Knochen", "Rücken ohne Knochen", "Schulter & Haxen", "Nacken & Rippen", "Gulasch"];
const zerlegt = (gruppe, preise) => TEILE.map((name, i) => ({ gruppe, name, cent: preise[i] * 100, einheit: "kg" }));

export const PREISLISTE = [
  ...zerlegt("Rehwild", [25, 30, 30, 35, 20, 15, 20]),
  ...zerlegt("Schwarzwild", [22, 25, 25, 30, 15, 12, 15]),
  { gruppe: "Schwarzwild", name: "Bratwurst", cent: 120, einheit: "Stück" },
  ...zerlegt("Damwild", [25, 30, 30, 35, 20, 15, 20]),
  { gruppe: "Damwild", name: "Salami", cent: 850, einheit: "Stück" },
  { gruppe: "Unzerwirkt", name: "Rehwild in Decke", cent: 500, einheit: "kg" },
  { gruppe: "Unzerwirkt", name: "Damwild in Decke", cent: 400, einheit: "kg" },
  { gruppe: "Unzerwirkt", name: "Schwarzwild in Schwarte", cent: 350, einheit: "kg" },
];

/** Woher die Menge kommt. Ganze Stücke passen nicht auf die Küchenwaage, ihr Gewicht wird eingetippt. */
export function quelle(posten) {
  if (posten.einheit === "Stück") return "anzahl";
  return posten.gruppe === "Unzerwirkt" ? "hand" : "waage";
}

/** Tierart über dem Namen, nur wo der Name sie nicht schon enthält. */
export function titel(posten) {
  return ["Unzerwirkt", "Sonstiges"].includes(posten.gruppe) ? "" : posten.gruppe;
}

/** Die zwei Kopfzeilen des Etiketts. „Rehwild in Decke“ wird geteilt, damit es groß genug bleibt. */
export function etikettkopf(posten) {
  const teile = /^(\S+) (in .+)$/.exec(posten.name);
  return !titel(posten) && teile ? [teile[1], teile[2]] : [titel(posten), posten.name];
}

export const bezeichnung = (posten) => `${titel(posten)} ${posten.name}`.trim();

export function istListe(liste) {
  return Array.isArray(liste) && liste.every((p) => p && GRUPPEN.includes(p.gruppe) && typeof p.name === "string" && p.name
    && Number.isInteger(p.cent) && p.cent > 0 && ["kg", "Stück"].includes(p.einheit));
}

/** Übernimmt selbst angelegte Sorten aus der ersten App-Fassung. */
export function mitAltenSorten(alt) {
  if (!Array.isArray(alt)) return PREISLISTE;
  const eigene = alt.filter((s) => s && typeof s.name === "string" && Number.isInteger(s.cent) && s.cent > 0 && !(s.name === "Rehkeule" && s.cent === 2500));
  return eigene.length ? [...PREISLISTE, ...eigene.map(({ name, cent }) => ({ gruppe: "Sonstiges", name, cent, einheit: "kg" }))] : PREISLISTE;
}

/** Prüft eine Eingabe aus den Einstellungen gegen die übrigen Posten. */
export function pruefePosten({ gruppe, name, preis, einheit }, andere) {
  const n = name.trim();
  const cent = leseEuro(preis);
  if (!n) return { fehler: "Bitte einen Namen eingeben." };
  if (cent === null) return { fehler: "Bitte einen Preis wie 25 oder 25,50 eingeben." };
  if (andere.some((p) => p.gruppe === gruppe && p.name.toLowerCase() === n.toLowerCase())) return { fehler: `„${n}“ gibt es bei ${gruppe} schon.` };
  return { posten: { gruppe, name: n, cent, einheit } };
}
