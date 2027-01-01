// Verbindung zur Arboleaf-Waage (Bluetooth-Name QN-KS) über Web Bluetooth.
import { lesePaket } from "./logik.js";

// Ausgeschrieben, weil nicht sicher ist, dass Bluefy (iPhone) die Kurzform 0xfff0 annimmt
const DIENST = "0000fff0-0000-1000-8000-00805f9b34fb";
const GEWICHT = "0000fff1-0000-1000-8000-00805f9b34fb";

export class Waage {
  #geraet = null;
  #beiPaket;
  #beiTrennung;

  constructor({ beiPaket, beiTrennung }) {
    this.#beiPaket = beiPaket;
    this.#beiTrennung = beiTrennung;
  }

  static verfuegbar() {
    return "bluetooth" in navigator;
  }

  get verbunden() {
    return this.#geraet?.gatt.connected ?? false;
  }

  /** Öffnet beim ersten Mal die Geräteauswahl, danach wird dieselbe Waage wieder verbunden. */
  async verbinden() {
    if (!this.#geraet) {
      const geraet = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "QN-KS" }],
        optionalServices: [DIENST],
      });
      geraet.addEventListener("gattserverdisconnected", () => this.#beiTrennung());
      this.#geraet = geraet;
    }
    const gatt = this.#geraet.gatt;
    for (let versuch = 1; ; versuch++) {
      try {
        const server = await gatt.connect();
        const dienst = await server.getPrimaryService(DIENST);
        const merkmal = await dienst.getCharacteristic(GEWICHT);
        merkmal.addEventListener("characteristicvaluechanged", (e) => {
          const v = e.target.value;
          const paket = lesePaket(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
          if (paket) this.#beiPaket(paket);
        });
        await merkmal.startNotifications();
        return;
      } catch (fehler) {
        gatt.disconnect();
        if (versuch >= 3) throw fehler;
        await new Promise((weiter) => setTimeout(weiter, 500));
      }
    }
  }
}
