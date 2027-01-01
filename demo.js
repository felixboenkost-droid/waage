// Demo-Modus (?demo): simulierte Waage und simulierter Drucker, zum Ausprobieren ohne Geräte.
import { lesePaket } from "./logik.js";

export class DemoWaage {
  verbunden = false;
  bekannt = false;
  #takt;
  #gramm = 1240;
  #geaendert = 0;
  #beiPaket;

  constructor({ beiPaket }) {
    this.#beiPaket = beiPaket;
    const feld = document.createElement("label");
    feld.className = "demo-regler";
    feld.textContent = "Demo-Gewicht in Gramm";
    const regler = Object.assign(document.createElement("input"), { type: "range", min: -10, max: 5000, value: this.#gramm });
    regler.addEventListener("input", () => {
      this.#gramm = Number(regler.value);
      this.#geaendert = Date.now();
    });
    feld.append(regler);
    document.getElementById("demo-hinweis").append(feld);
  }

  async waehlen() {
    this.bekannt = true;
    return { name: "QN-KS (Demo)" };
  }

  async finden() {
    return (this.bekannt = true);
  }

  async verbinden() {
    this.verbunden = true;
    this.#takt = setInterval(() => this.#beiPaket(lesePaket(this.#paket())), 200);
  }

  async vergessen() {
    clearInterval(this.#takt);
    this.verbunden = this.bekannt = false;
  }

  #paket() {
    const betrag = Math.abs(this.#gramm);
    const zehntel = betrag < 1000;
    const wert = zehntel ? betrag * 10 : betrag;
    const ruhig = Date.now() - this.#geaendert > 600;
    const flags = 0xa0 | (zehntel ? 0x10 : 0) | (ruhig ? 0x08 : 0) | (this.#gramm < 0 ? 0x02 : 0);
    const b = [0x10, 0x12, 0, 0x78, 1, 2, 5, 1, flags, wert >> 8, wert & 255, zehntel ? 0x7e : 0x3e, 0x1f, 2, 0x58, 2, 1];
    return Uint8Array.from([...b, b.reduce((a, x) => a + x, 0) & 255]);
  }
}

export function demoDruckerClient() {
  const hex = (bytes) => bytes.map((x) => x.toString(16).padStart(2, "0")).join("");
  const paket = (cmd, daten) => hex([0x55, 0x55, cmd, daten.length, ...daten, daten.reduce((a, x) => a ^ x, cmd ^ daten.length), 0xaa, 0xaa]);
  const antworten = [
    [`03${paket(0xc1, [1])}`, paket(0xc2, [2])],
    [paket(0x40, [8]), paket(0x48, [0x10, 0])],
    [paket(0xdc, [1]), paket(0xdd, [0x20, 2, 0, 0x5e, 0, 0x5e, 0, 0, 0x49, 0, 4, 0, 1])],
    ["555521*", paket(0x31, [1])],
    ["555523*", paket(0x33, [1])],
    ["555501*", paket(0x02, [1])],
    ["555503*", paket(0x04, [1])],
    ["555513*", paket(0x14, [1, 0])],
    ["555583*", "NA"],
    ["555584*", "NA"],
    ["555585*", "NA"],
    ["5555e3*", paket(0xe4, [1])],
    ["5555a3*", paket(0xb3, [0, 1, 100, 100])],
    ["5555f3*", paket(0xf4, [1])],
  ];
  const client = new globalThis.niimbluelib.NiimbotVirtualClient();
  client.loadHexDump(antworten.map(([frage, antwort]) => `>> ${frage}\n<< ${antwort}`).join("\n"));
  return client;
}
