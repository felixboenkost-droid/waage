// Druck auf dem NIIMBOT B1 über niimbluelib, per USB oder Bluetooth.
const N = globalThis.niimbluelib;
const MODELL_B1 = 4096;
const BT_DIENST = "e7810a71-73ae-499d-8c15-faa9aef0c3f2";
const SCHWAERZUNG = 3; // 1 bis 5, wie beim Testetikett

export class Drucker {
  #client = null;
  #beiAenderung;
  deckelZu;
  papierDrin;

  constructor({ beiAenderung }) {
    this.#beiAenderung = beiAenderung;
  }

  static usbVerfuegbar() {
    return "serial" in navigator;
  }

  static bluetoothVerfuegbar() {
    return "bluetooth" in navigator;
  }

  get verbunden() {
    return this.#client?.isConnected() ?? false;
  }

  async verbinden(art, client = art === "usb" ? new N.NiimbotSerialClient() : new N.NiimbotBluetoothClient()) {
    // Eigene Geräteauswahl, damit nur der B1 in der Liste steht
    const optionen = client instanceof N.NiimbotBluetoothClient
      ? { authorizedDevice: await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: "B1" }], optionalServices: [BT_DIENST] }) }
      : undefined;
    await this.#client?.disconnect();
    this.#client = null;
    this.deckelZu = this.papierDrin = undefined;
    client.on("disconnect", () => this.#beiAenderung());
    client.on("heartbeat", ({ data }) => {
      this.deckelZu = data.lidClosed;
      this.papierDrin = data.paperInserted;
      this.#beiAenderung();
    });
    await client.connect(optionen);
    const modell = client.getPrinterInfo().modelId;
    if (modell !== MODELL_B1) {
      await client.disconnect();
      throw new Error(`Das ist kein NIIMBOT B1 (Modellnummer ${modell ?? "unbekannt"}).`);
    }
    this.#client = client;
    await client.fetchHeartbeatData();
    client.startHeartbeat();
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
