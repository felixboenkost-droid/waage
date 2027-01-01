// Verbindung zur Arboleaf-Waage (Bluetooth-Name QN-KS) über Web Bluetooth.
import { lesePaket } from "./logik.js";
import { findeGekoppelt, warteAufSignal } from "./verbindung.js";

// Ausgeschrieben, weil nicht sicher ist, dass Bluefy (iPhone) die Kurzform 0xfff0 annimmt
const DIENST = "0000fff0-0000-1000-8000-00805f9b34fb";
const GEWICHT = "0000fff1-0000-1000-8000-00805f9b34fb";

export class Waage {
  #geraet = null;
  #gesehen = false; // Browser hat das Gerät in dieser Sitzung schon empfangen
  #beiPaket;
  #beiTrennung;

  constructor({ beiPaket, beiTrennung }) {
    this.#beiPaket = beiPaket;
    this.#beiTrennung = beiTrennung;
  }

  static verfuegbar() {
    return "bluetooth" in navigator;
  }

  get bekannt() {
    return this.#geraet !== null;
  }

  get verbunden() {
    return this.#geraet?.gatt.connected ?? false;
  }

  /** Öffnet die Geräteauswahl. Mit Namen steht nur die gemerkte Waage darin. */
  async waehlen({ name } = {}) {
    const geraet = await navigator.bluetooth.requestDevice({
      filters: [name ? { name } : { namePrefix: "QN-KS" }],
      optionalServices: [DIENST],
    });
    this.#setze(geraet, true);
    return { id: geraet.id, name: geraet.name };
  }

  /** Holt die gemerkte Waage ohne Auswahl zurück, falls der Browser das kann. */
  async finden(gemerkt) {
    const geraet = await findeGekoppelt(gemerkt);
    if (geraet) this.#setze(geraet, false);
    return geraet !== null;
  }

  #setze(geraet, gesehen) {
    if (this.#geraet !== geraet) this.trennen();
    geraet.addEventListener("gattserverdisconnected", this.#getrennt);
    this.#geraet = geraet;
    this.#gesehen = gesehen;
  }

  async verbinden() {
    const geraet = this.#geraet;
    if (!this.#gesehen) await warteAufSignal(geraet);
    try {
      const server = await geraet.gatt.connect();
      const dienst = await server.getPrimaryService(DIENST);
      const merkmal = await dienst.getCharacteristic(GEWICHT);
      merkmal.addEventListener("characteristicvaluechanged", this.#empfangen);
      await merkmal.startNotifications();
      this.#gesehen = true;
    } catch (fehler) {
      geraet.gatt.disconnect();
      throw fehler;
    }
  }

  trennen() {
    this.#geraet?.removeEventListener("gattserverdisconnected", this.#getrennt);
    this.#geraet?.gatt.disconnect();
    this.#geraet = null;
    this.#beiTrennung();
  }

  async vergessen() {
    const geraet = this.#geraet;
    this.trennen();
    await geraet?.forget?.();
  }

  #getrennt = () => this.#beiTrennung();

  #empfangen = ({ target: { value: v } }) => {
    const paket = lesePaket(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (paket) this.#beiPaket(paket);
  };
}
