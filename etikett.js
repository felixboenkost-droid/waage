// Zeichnet das Etikett für Rollen mit 50 × 80 mm. 384 px ist die volle Druckbreite des NIIMBOT B1
// (48 mm bei 203 dpi), 640 px sind 80 mm. Der Inhalt ist 44 mm breit und mittig.
export const BREITE = 384;
export const HOEHE = 640;
const MITTE = BREITE / 2;
const LINKS = MITTE - 176;
const RECHTS = MITTE + 176;
const SCHRIFT = "Arial, Helvetica, sans-serif";

/** titel steht klein über dem Namen und darf leer sein, zeilen sind zwei Paare aus Beschriftung und Wert. */
export function zeichneEtikett({ titel, name, zeilen, preis, fuss }) {
  const canvas = document.createElement("canvas");
  canvas.width = BREITE;
  canvas.height = HOEHE;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "#fff";
  c.fillRect(0, 0, BREITE, HOEHE);
  c.fillStyle = "#000";

  const mittig = (text, y, groesse, stil = "") => {
    c.textAlign = "center";
    do c.font = `${stil} ${groesse}px ${SCHRIFT}`;
    while (c.measureText(text).width > RECHTS - LINKS && --groesse > 12);
    c.fillText(text, MITTE, y);
  };
  const zeile = (links, rechts, y) => {
    c.textAlign = "left";
    c.font = `30px ${SCHRIFT}`;
    c.fillText(links, LINKS, y);
    c.textAlign = "right";
    c.font = `bold 40px ${SCHRIFT}`;
    c.fillText(rechts, RECHTS, y);
  };
  const linie = (y) => c.fillRect(LINKS, y, RECHTS - LINKS, 3);

  if (titel) {
    mittig(titel, 92, 62, "bold");
    mittig(name, 150, 50, "bold");
  } else {
    mittig(name, 130, 88, "bold");
  }
  linie(178);
  zeile(...zeilen[0], 238);
  zeile(...zeilen[1], 298);
  linie(328);
  mittig("Preis", 382, 30);
  mittig(preis, 482, 112, "bold");
  linie(522);
  mittig(fuss, 568, 27);

  // Der Drucker kennt nur Schwarz und Weiß, Graustufen der Kantenglättung deshalb entfernen.
  const bild = c.getImageData(0, 0, BREITE, HOEHE);
  for (let i = 0; i < bild.data.length; i += 4) {
    const wert = bild.data[i] < 128 ? 0 : 255;
    bild.data[i] = bild.data[i + 1] = bild.data[i + 2] = wert;
  }
  c.putImageData(bild, 0, 0);
  return canvas;
}
