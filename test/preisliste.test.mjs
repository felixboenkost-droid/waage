import { test } from "node:test";
import assert from "node:assert/strict";
import { PREISLISTE, quelle, titel, etikettkopf, bezeichnung, istListe, mitAltenSorten, pruefePosten } from "../preisliste.js";

test("Preisliste entspricht der Vorlage", () => {
  const erwartet = {
    Rehwild: "Keule mit Knochen 2500 kg|Keule ohne Knochen 3000 kg|Rücken mit Knochen 3000 kg|Rücken ohne Knochen 3500 kg|Schulter & Haxen 2000 kg|Nacken & Rippen 1500 kg|Gulasch 2000 kg",
    Schwarzwild: "Keule mit Knochen 2200 kg|Keule ohne Knochen 2500 kg|Rücken mit Knochen 2500 kg|Rücken ohne Knochen 3000 kg|Schulter & Haxen 1500 kg|Nacken & Rippen 1200 kg|Gulasch 1500 kg|Bratwurst 120 Stück",
    Damwild: "Keule mit Knochen 2500 kg|Keule ohne Knochen 3000 kg|Rücken mit Knochen 3000 kg|Rücken ohne Knochen 3500 kg|Schulter & Haxen 2000 kg|Nacken & Rippen 1500 kg|Gulasch 2000 kg|Salami 850 Stück",
    Unzerwirkt: "Rehwild in Decke 500 kg|Damwild in Decke 400 kg|Schwarzwild in Schwarte 350 kg",
  };
  for (const [g, text] of Object.entries(erwartet)) assert.equal(PREISLISTE.filter((p) => p.gruppe === g).map((p) => `${p.name} ${p.cent} ${p.einheit}`).join("|"), text, g);
  assert.equal(PREISLISTE.length, 26);
  assert.ok(istListe(PREISLISTE));
});
test("Menge und Bezeichnung je Posten", () => {
  const p = (gruppe, name) => PREISLISTE.find((x) => x.gruppe === gruppe && x.name === name);
  assert.equal(quelle(p("Rehwild", "Gulasch")), "waage");
  assert.equal(quelle(p("Schwarzwild", "Bratwurst")), "anzahl");
  assert.equal(quelle(p("Unzerwirkt", "Rehwild in Decke")), "hand");
  assert.equal(bezeichnung(p("Damwild", "Salami")), "Damwild Salami");
  assert.equal(titel(p("Unzerwirkt", "Rehwild in Decke")), "");
  assert.equal(bezeichnung(p("Unzerwirkt", "Rehwild in Decke")), "Rehwild in Decke");
  assert.deepEqual(etikettkopf(p("Unzerwirkt", "Schwarzwild in Schwarte")), ["Schwarzwild", "in Schwarte"]);
  assert.deepEqual(etikettkopf(p("Rehwild", "Gulasch")), ["Rehwild", "Gulasch"]);
  assert.deepEqual(etikettkopf({ gruppe: "Sonstiges", name: "Hasenkeule" }), ["", "Hasenkeule"]);
});
test("eigene Sorten der ersten Fassung bleiben erhalten", () => {
  assert.equal(mitAltenSorten(null), PREISLISTE);
  assert.equal(mitAltenSorten([{ name: "Rehkeule", cent: 2500 }]), PREISLISTE, "die alte Startsorte entfällt");
  const neu = mitAltenSorten([{ name: "Rehkeule", cent: 2500 }, { name: "Hasenkeule", cent: 1800 }]);
  assert.deepEqual(neu.at(-1), { gruppe: "Sonstiges", name: "Hasenkeule", cent: 1800, einheit: "kg" });
  assert.ok(istListe(neu));
});
test("unlesbare Listen werden abgelehnt", () => {
  for (const l of [null, {}, [null], [{ gruppe: "X", name: "a", cent: 1, einheit: "kg" }], [{ gruppe: "Rehwild", name: "a", cent: 1.5, einheit: "kg" }]]) assert.equal(istListe(l), false);
});
test("Eingaben prüfen", () => {
  const e = { gruppe: "Rehwild", name: " Leber ", preis: "12,5", einheit: "kg" };
  assert.deepEqual(pruefePosten(e, PREISLISTE).posten, { gruppe: "Rehwild", name: "Leber", cent: 1250, einheit: "kg" });
  assert.ok(pruefePosten({ ...e, name: " " }, []).fehler);
  assert.ok(pruefePosten({ ...e, preis: "0" }, []).fehler);
  assert.ok(pruefePosten({ ...e, name: "gulasch" }, PREISLISTE).fehler, "doppelt in derselben Gruppe");
  assert.ok(pruefePosten({ ...e, gruppe: "Sonstiges", name: "Gulasch" }, PREISLISTE).posten, "in anderer Gruppe erlaubt");
});
