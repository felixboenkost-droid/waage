// Gekoppelte Geräte merken und die Verbindung ohne weiteres Zutun halten.

const warte = (ms) => new Promise((weiter) => setTimeout(weiter, ms));

/** Kann der Browser gekoppelte Bluetooth-Geräte auch nach einem Neustart wieder herausgeben? */
export function merktDauerhaft() {
  return typeof navigator.bluetooth?.getDevices === "function";
}

/** Sucht ein früher gekoppeltes Bluetooth-Gerät, ohne Geräteauswahl. Sonst null. */
export async function findeGekoppelt({ id, name }) {
  if (!merktDauerhaft()) return null;
  const liste = await navigator.bluetooth.getDevices();
  return liste.find((g) => g.id === id) ?? liste.find((g) => g.name === name) ?? null;
}

/** Nach einem Neustart kennt der Browser das Gerät erst, wenn er ein Signal von ihm empfangen hat. */
export async function warteAufSignal(geraet, ms = 20000) {
  if (typeof geraet.watchAdvertisements !== "function") return;
  const ende = new AbortController();
  try {
    const signal = new Promise((weiter) => geraet.addEventListener("advertisementreceived", weiter, { once: true, signal: ende.signal }));
    await geraet.watchAdvertisements({ signal: ende.signal });
    await Promise.race([signal, warte(ms)]);
  } catch {
    // dann ohne Signal verbinden
  } finally {
    ende.abort();
  }
}

/** Verbindet ein Gerät immer wieder, bis es steht, und nach jedem Abriss erneut. */
export class Dauerverbindung {
  #an = false;
  #laeuft = false;
  #wecker;
  fehlversuche = 0;

  constructor({ verbinde, steht, darf = () => true, beiFehler = () => {}, pausen = [700, 4000] }) {
    Object.assign(this, { verbinde, steht, darf, beiFehler, pausen });
  }

  an() {
    this.#an = true;
    this.fehlversuche = 0;
    this.#runde();
  }

  aus() {
    this.#an = false;
    clearTimeout(this.#wecker);
  }

  async #runde() {
    clearTimeout(this.#wecker);
    if (!this.#an || this.#laeuft) return; // ein laufender Versuch plant die nächste Runde selbst
    if (!this.steht() && this.darf()) {
      this.#laeuft = true;
      try {
        await this.verbinde();
        this.fehlversuche = 0;
      } catch (fehler) {
        this.fehlversuche++;
        this.beiFehler(fehler);
      }
      this.#laeuft = false;
    }
    if (this.#an) this.#wecker = setTimeout(() => this.#runde(), this.pausen[this.fehlversuche < 3 ? 0 : 1]);
  }
}
