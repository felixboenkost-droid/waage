import { test } from "node:test";
import assert from "node:assert/strict";
import { lesePaket, Messung, preisCent, euro, kilo, leseEuro, leseKilo, hindernis } from "../logik.js";

const hex = (s) => Uint8Array.from(s.split(" "), (x) => parseInt(x, 16));

test("echte Pakete der Waage", () => {
  assert.deepEqual(lesePaket(hex("10 12 00 78 01 02 05 01 f2 00 28 7e 1f 02 58 02 01 b7")), { gramm: -4, ruhig: false, tara: true });
  assert.deepEqual(lesePaket(hex("10 12 00 78 01 02 05 01 fa 00 23 7e 1f 02 58 02 01 ba")), { gramm: -3.5, ruhig: true, tara: true });
});
test("dokumentiertes Paket mit 652,5 g", () => {
  assert.equal(lesePaket(hex("10 12 00 4c 01 02 05 01 b9 19 7d 7e 1f 02 58 02 01 c0")).gramm, 652.5);
});
test("ab 1 kg zählt die Waage in ganzen Gramm", () => {
  const b = hex("10 12 00 78 01 02 05 01 a8 06 41 3e 1f 02 58 02 00 00");
  b[17] = b.slice(0, 17).reduce((a, x) => a + x, 0) & 255;
  assert.deepEqual(lesePaket(b), { gramm: 1601, ruhig: true, tara: false });
});
test("kaputte Pakete werden verworfen", () => {
  assert.equal(lesePaket(hex("10 12 00 78 01 02 05 01 f2 00 28 7e 1f 02 58 02 01 b8")), null);
  assert.equal(lesePaket(hex("15 04 01 1a")), null);
});
test("Gewicht gilt erst nach drei ruhigen Paketen und veraltet", () => {
  const m = new Messung(), p = (gramm, ruhig = true) => ({ gramm, ruhig, tara: false });
  assert.equal(m.stand(0), null);
  m.neu(p(1240), 0); m.neu(p(1240), 200);
  assert.equal(m.stand(200).ruhig, false);
  m.neu(p(1240), 400);
  assert.equal(m.stand(400).ruhig, true);
  m.neu(p(1300), 600);
  assert.equal(m.stand(600).ruhig, false, "Gewichtssprung setzt zurück");
  m.neu(p(1300, false), 800);
  assert.equal(m.stand(800).ruhig, false);
  assert.equal(m.stand(2801), null, "ohne neue Pakete kein Gewicht");
  m.neu(p(1300), 3000); m.verwerfen();
  assert.equal(m.stand(3000), null);
});
test("Preis", () => {
  assert.equal(preisCent(1240, 2500), 3100);
  assert.equal(preisCent(652.5, 2500), 1633, "rechnet mit 653 g wie auf dem Etikett");
  assert.equal(preisCent(1, 2500), 3, "2,5 Cent werden aufgerundet");
  assert.equal(preisCent(333, 1999), 666);
});
test("Anzeige", () => {
  assert.equal(euro(3100), "31,00 €");
  assert.equal(euro(123456), "1.234,56 €");
  assert.equal(euro(5), "0,05 €");
  assert.equal(kilo(1240), "1,240 kg");
  assert.equal(kilo(85.4), "0,085 kg");
});
test("Preiseingabe", () => {
  for (const [t, c] of [["25", 2500], ["25,5", 2550], ["25,00 €", 2500], ["1.234,50", 123450], [" 9,99 ", 999]]) assert.equal(leseEuro(t), c, t);
  for (const t of ["", "0", "-5", "25.50", "abc", "25,999", "1e3"]) assert.equal(leseEuro(t), null, t);
});
test("Gewicht von Hand", () => {
  for (const [t, g] of [["14", 14000], ["14,5", 14500], ["14.250 kg", 14250], [" 0,8 ", 800]]) assert.equal(leseKilo(t), g, t);
  for (const t of ["", "0", "-3", "1400", "501", "14,5,1", "abc", "14,2505"]) assert.equal(leseKilo(t), null, t);
});
test("Druck nur, wenn alles bereit ist", () => {
  const ok = { quelle: "waage", waageVerbunden: true, stand: { gramm: 1240, ruhig: true }, handGramm: null, druckerVerbunden: true, deckelZu: true, papierDrin: true, druckt: false };
  assert.equal(hindernis(ok), null);
  for (const x of [{ druckt: true }, { quelle: null }, { waageVerbunden: false }, { stand: null }, { stand: { gramm: 4, ruhig: true } }, { stand: { gramm: -4, ruhig: true } },
    { stand: { gramm: 1240, ruhig: false } }, { druckerVerbunden: false }, { deckelZu: false }, { papierDrin: false }]) assert.ok(hindernis({ ...ok, ...x }), JSON.stringify(x));
  const ohneWaage = { ...ok, waageVerbunden: false, stand: null };
  assert.equal(hindernis({ ...ohneWaage, quelle: "anzahl" }), null, "Stückware braucht keine Waage");
  assert.ok(hindernis({ ...ohneWaage, quelle: "hand" }), "ohne eingetipptes Gewicht kein Druck");
  assert.equal(hindernis({ ...ohneWaage, quelle: "hand", handGramm: 14500 }), null);
});
