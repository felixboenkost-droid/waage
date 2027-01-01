// Kleiner lokaler Webserver. Nur von diesem Rechner aus erreichbar.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const wurzel = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT) || 8377;
const typen = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".png": "image/png" };

const antworte = async (req, res) => {
  try {
    const pfad = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const datei = normalize(join(wurzel, pfad === "/" ? "index.html" : pfad));
    const typ = typen[extname(datei)];
    if (!datei.startsWith(wurzel.endsWith(sep) ? wurzel : wurzel + sep) || !typ) throw new Error("nicht erlaubt");
    const inhalt = await readFile(datei);
    res.writeHead(200, { "Content-Type": typ.startsWith("image/") ? typ : `${typ}; charset=utf-8`, "Cache-Control": "no-store" }).end(inhalt);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Nicht gefunden");
  }
};

// Beide lokalen Adressen: Browser am Notebook nehmen ::1 oder 127.0.0.1, die Weiterleitung vom Handy (adb) nur 127.0.0.1.
for (const adresse of ["127.0.0.1", "::1"]) {
  createServer(antworte)
    .on("error", (fehler) => {
      if (adresse === "::1" && fehler.code !== "EADDRINUSE") return; // Rechner ohne IPv6
      console.error(fehler.code === "EADDRINUSE" ? `Port ${port} ist belegt. Vermutlich läuft die App schon: http://localhost:${port}` : fehler);
      process.exit(1);
    })
    .listen(port, adresse, () => {
      if (adresse === "127.0.0.1") console.log(`Waage & Etiketten: http://localhost:${port}`);
    });
}
