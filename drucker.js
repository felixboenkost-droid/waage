// Druck auf dem NIIMBOT B1 über niimbluelib, per USB oder Bluetooth.
import { findeGekoppelt, warteAufSignal } from "./verbindung.js";

const N = globalThis.niimbluelib;
const MODELL_B1 = 4096;
const BT_DIENST = "e7810a71-73ae-499d-8c15-faa9aef0c3f2";
const USB_HERSTELLER = 0x3513;
const SCHWAERZUNG = 3; // 1 bis 5, wie beim Testetikett

export class Drucker {
  #ziel = null; // { art: "bt" | "usb" | "demo", geraet, gesehen }
  #client = null;
  #beiAenderung;
  #demoClient;
  deckelZu;
  papierDrin;

  constructor({ beiAenderung, demoClient }) {
    this.#beiAenderung = beiAenderung;
    this.#demoClient = demoClient;
  }

  static usbVerfuegbar() {
    return "serial" in navigator;
  }

  static bluetoothVerfuegbar() {
    return "bluetooth" in navigator;
  }

  get bekannt() {
    return this.#ziel !== null;
  }

  get verbunden() {
    return this.#client?.isConnected() ?? false;
  }

  /** Öffnet die Geräteauswahl, in der nur passende Drucker stehen. Mit Namen nur der gemerkte. */
  async waehlen({ art, name } = {}) {
    let geraet;
    if (this.#demoClient) name = "B1 (Demo)";
    else if (art === "usb") geraet = await navigator.serial.requestPort({ filters: [{ usbVendorId: USB_HERSTELLER }] });
    else geraet = await navigator.bluetooth.requestDevice({ filters: [name ? { name } : { namePrefix: "B1" }], optionalServices: [BT_DIENST] });
    await this.trennen();
    this.#ziel = { art: this.#demoClient ? "demo" : art, geraet, gesehen: true };
    return { art, id: geraet?.id, name: geraet?.name ?? name };
  }

  /** Holt den gemerkten Drucker ohne Auswahl zurück, falls der Browser das kann. */
  async finden(gemerkt) {
    if (this.#demoClient) {
      this.#ziel = { art: "demo", gesehen: true };
    } else if (gemerkt.art === "usb") {
      const port = (await navigator.serial?.getPorts())?.find((p) => p.getInfo().usbVendorId === USB_HERSTELLER);
      if (port) this.#ziel = { art: "usb", geraet: port, gesehen: true };
    } else {
      const geraet = await findeGekoppelt(gemerkt);
      if (geraet) this.#ziel = { art: "bt", geraet, gesehen: false };
    }
    return this.bekannt;
  }

  async verbinden() {
    const ziel = this.#ziel;
    const { art, geraet } = ziel;
    if (!ziel.gesehen) await warteAufSignal(geraet);
    const client = art === "demo" ? this.#demoClient() : art === "usb" ? new N.NiimbotSerialClient() : new N.NiimbotBluetoothClient();
    this.deckelZu = this.papierDrin = undefined;
    client.on("disconnect", () => this.#beiAenderung());
    client.on("heartbeat", ({ data }) => {
      this.deckelZu = data.lidClosed;
      this.papierDrin = data.paperInserted;
      this.#beiAenderung();
    });
    try {
      await client.connect(art === "usb" ? { authorizedPort: geraet } : { authorizedDevice: geraet });
      const modell = client.getPrinterInfo().modelId;
      if (modell === undefined) throw new Error("Der Drucker antwortet nicht.");
      if (modell !== MODELL_B1) throw Object.assign(new Error(`Das ist kein NIIMBOT B1 (Modellnummer ${modell}).`), { endgueltig: true });
      await client.fetchHeartbeatData();
    } catch (fehler) {
      await client.disconnect();
      geraet?.gatt?.disconnect();
      throw fehler;
    }
    if (this.#ziel !== ziel) return client.disconnect(); // inzwischen vergessen oder neu gewählt
    ziel.gesehen = true;
    this.#client = client;
    client.startHeartbeat();
  }

  async trennen() {
    const client = this.#client;
    this.#client = this.#ziel = null;
    await client?.disconnect();
    this.#beiAenderung();
  }

  async vergessen() {
    const geraet = this.#ziel?.geraet;
    await this.trennen();
    await geraet?.forget?.();
  }

  /** Druckt genau ein Etikett und wartet, bis der Drucker es als fertig meldet. */
  async drucke(canvas) {
    const client = this.#client;
    const bild = N.ImageEncoder.encodeCanvas(canvas, N.PageColorType.SingleColor, "top");
    const auftrag = client.protocol.newPrintTask("B1", {
      totalPages: 1,
      density: SCHWAERZUNG,
      labelType: N.LabelType.WithGaps,
    });
    client.stopHeartbeat();
    try {
      await auftrag.printInit();
      await auftrag.printPage(bild, 1);
      await auftrag.waitForFinished();
    } finally {
      try {
        await client.protocol.printEnd();
      } finally {
        if (client.isConnected()) client.startHeartbeat();
      }
    }
  }
}
