import { test } from "node:test";
import assert from "node:assert/strict";
import { Dauerverbindung, findeGekoppelt, merktDauerhaft } from "../verbindung.js";

const warte = (ms) => new Promise((w) => setTimeout(w, ms));
const aufbau = (mehr = {}) => {
  const z = { steht: false, versuche: 0, klappt: true };
  const d = new Dauerverbindung({ verbinde: async () => { z.versuche++; await warte(2); if (!z.klappt) throw new Error("aus"); z.steht = true; }, steht: () => z.steht, pausen: [5, 5], ...mehr });
  return [d, z];
};
test("verbindet und nach einem Abriss von selbst erneut", async () => {
  const [d, z] = aufbau();
  d.an(); await warte(40);
  assert.equal(z.steht, true); assert.equal(z.versuche, 1, "kein Versuch, solange die Verbindung steht");
  z.steht = false; await warte(60);
  assert.equal(z.steht, true); assert.equal(z.versuche, 2);
  d.aus();
});
test("gibt nicht auf, bis das Gerät an ist, und zählt Fehlversuche", async () => {
  const fehler = [], [d, z] = aufbau({ beiFehler: (f) => fehler.push(f.message) });
  z.klappt = false; d.an(); await warte(80);
  assert.ok(d.fehlversuche >= 2); assert.equal(fehler.length, d.fehlversuche);
  z.klappt = true; await warte(60);
  assert.equal(z.steht, true); assert.equal(d.fehlversuche, 0);
  d.aus();
});
test("nach aus() und im Hintergrund kein Versuch, nie zwei gleichzeitig", async () => {
  let sichtbar = false, gleichzeitig = 0, hoechstens = 0;
  const [d, z] = aufbau({ darf: () => sichtbar, verbinde: async () => { z.versuche++; hoechstens = Math.max(hoechstens, ++gleichzeitig); await warte(10); gleichzeitig--; throw new Error("aus"); } });
  d.an(); await warte(30); assert.equal(z.versuche, 0);
  sichtbar = true; d.an(); d.an(); await warte(1); d.an(); await warte(60);
  assert.ok(z.versuche > 0); assert.equal(hoechstens, 1);
  d.aus(); await warte(20); const n = z.versuche; await warte(40); assert.equal(z.versuche, n);
});
test("gemerktes Gerät finden, sonst null", async () => {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { bluetooth: {} } });
  assert.equal(merktDauerhaft(), false); assert.equal(await findeGekoppelt({ id: "a" }), null);
  navigator.bluetooth.getDevices = async () => [{ id: "x", name: "B1-1" }, { id: "a", name: "QN-KS" }];
  assert.equal((await findeGekoppelt({ id: "a", name: "B1-1" })).id, "a");
  assert.equal((await findeGekoppelt({ id: "neu", name: "B1-1" })).id, "x");
  assert.equal(await findeGekoppelt({ id: "neu", name: "fremd" }), null);
});
