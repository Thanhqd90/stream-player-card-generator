// Plays a tournament stream operator on event day: a spreadsheet of 100 players,
// a folder of photos, and design assets that are not quite right.
// Drives the production build in a headless, throwaway browser profile.
// Usage: npm run build && npm run sim
// Failing goals are the product backlog, so a failing goal does not exit 1.
// Exit code 1 means the simulation itself broke.
import { spawn } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { chromium } from "playwright-core";
import sharp from "sharp";

const PORT = 3987;
const URL = `http://localhost:${PORT}`;
const DIR = path.resolve(".sim");
const KEY = "player-card-generator:saved-event";
const COUNT = 100;
const ZIP_COUNT = 10;

const results = [];
const goal = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

// ---------- fixtures ----------
const special = ["Acid/Burn", 'The "Ace"', "Zoë★", "  Padded  ", "O'Neil, Sam",
  "AVeryLongGamerTagThatWillNotFitOnTheCard2026"];
const handles = Array.from({ length: COUNT }, (_, i) => special[i] ?? `Player${i + 1}`);
const quote = (v) => `"${String(v).replace(/"/g, '""')}"`;
const toCsv = (rows) => rows.map((r) => r.map(quote).join(",")).join("\r\n");
const row = (h, i) => [h, i % 3 ? "they/them" : "", i + 1, i % 5 ? "Seattle, WA" : "",
  "Top 8 Regionals", "", "", "Likes rhythm games\nand coffee"];
const labels = ["Handle", "Pronouns", "Seed", "Location", "Achievement 1",
  "Achievement 2", "Achievement 3", "Fun Fact"];
const ids = ["handle", "pronouns", "seed", "location", "achievement1",
  "achievement2", "achievement3", "funFact"];
const messy = ["Gamer Tag", "Pronouns", "Seed #", "City", "Achievement 1",
  "Achievement 2", "Achievement 3", "Fun Fact"];

async function makePhoto(file, seed) {
  const raw = Buffer.alloc(160 * 160 * 3);
  let x = seed * 7919 + 1;
  for (let i = 0; i < raw.length; i++) {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    raw[i] = x >> 16;
  }
  await sharp(raw, { raw: { width: 160, height: 160, channels: 3 } })
    .resize(1600, 1200, { fit: "fill" }).jpeg({ quality: 88 }).toFile(file);
}

async function makeFixtures() {
  await rm(DIR, { recursive: true, force: true });
  await mkdir(path.join(DIR, "photos"), { recursive: true });
  const rows = handles.map(row);
  const file = (n) => path.join(DIR, n);
  await writeFile(file("labels.csv"), toCsv([labels, ...rows]));
  await writeFile(file("ids.csv"), toCsv([ids, ...rows]));
  await writeFile(file("messy.csv"), "\ufeff" + toCsv([messy, ...rows, messy.map(() => "")]));
  const photos = handles.map((h) =>
    path.join(DIR, "photos", `${h.trim().replace(/[\\/:*?"<>|]/g, "-")}.jpg`));
  await Promise.all(photos.map(makePhoto));
  // Designer art: not the default 500x700 ratio, larger than the 5MB limit.
  const noise = Buffer.alloc(1600 * 2000 * 3);
  for (let i = 0, x = 1; i < noise.length; i++) {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    noise[i] = x >> 16;
  }
  await sharp(noise, { raw: { width: 1600, height: 2000, channels: 3 } })
    .png({ compressionLevel: 1 }).toFile(file("background.png"));
  if ((await stat(file("background.png"))).size <= 5 * 1024 * 1024)
    throw new Error("background fixture must be larger than 5MB");
  await sharp({ create: { width: 600, height: 600, channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(file("Player7.png"));
  return { file, photos };
}

// ---------- helpers ----------
// The saved event, once two reads in a row agree that autosave has settled.
async function stored(page) {
  const read = () => page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("player-card-generator", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction("events").objectStore("events").get("saved-event");
      get.onerror = () => reject(get.error);
      get.onsuccess = () => {
        open.result.close();
        resolve(JSON.stringify(get.result ?? null));
      };
    };
  }));
  let last = await read();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    const next = await read();
    if (next === last) return JSON.parse(next);
    last = next;
  }
  throw new Error("autosave did not settle");
}

async function open(browser, init, arg) {
  const context = await browser.newContext({ acceptDownloads: true });
  if (init) await context.addInitScript(init, arg);
  const page = await context.newPage();
  page.dialogs = [];
  page.on("dialog", (d) => {
    page.dialogs.push(d.type() === "beforeunload" ? "beforeunload" : d.message());
    d.accept().catch(() => {});
  });
  await page.goto(URL);
  await page.getByRole("button", { name: /Players & Export/ }).click();
  return page;
}

async function importCsv(page, csv) {
  await page.setInputFiles("#csv-file", csv);
  await page.getByText(/imported \d+ player|failed|No valid players/i).first()
    .waitFor({ timeout: 15000 });
  return (await stored(page)).players;
}

const startedAt = Date.now();
const stamp = (label) =>
  console.log(`[${((Date.now() - startedAt) / 1000).toFixed(1)}s] ${label}`);

const mustRun = async (name, fn) => {
  try {
    await fn();
  } catch (error) {
    goal(name, false, `scenario stopped: ${String(error.message).split("\n")[0]}`);
  }
  stamp(name);
};

// ---------- scenarios ----------
async function spreadsheets(browser, fx) {
  // Every cell the operator typed must arrive, not only the handle.
  const lostCells = (players) => {
    const lost = {};
    handles.forEach((h, i) => row(h, i).forEach((cell, c) => {
      const expected = String(cell).trim();
      if (expected && players[i]?.values[ids[c]] !== expected) lost[ids[c]] = (lost[ids[c]] ?? 0) + 1;
    }));
    return Object.entries(lost).map(([id, n]) => `${id} (${n})`).join(", ");
  };
  for (const [id, csv] of [["csv-label-headers", "labels.csv"],
    ["csv-readme-headers", "ids.csv"], ["csv-unfamiliar-headers", "messy.csv"]]) {
    await mustRun(id, async () => {
      const page = await open(browser);
      const players = await importCsv(page, fx.file(csv));
      const lost = lostCells(players);
      goal(id, players.length === COUNT && !lost,
        `${players.length}/${COUNT} players imported${lost ? `, lost: ${lost}` : ""}`);
      await page.context().close();
    });
  }
}

async function photosSurviveReload(browser, fx) {
  await mustRun("photos-survive-reload", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    const started = Date.now();
    await page.setInputFiles("#bulk-photo-files", fx.photos);
    await page.getByText(/Matched and updated/).waitFor({ timeout: 90000 });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const shown = await page.getByText("✓ Photo added").count();
    goal("photos-match-filenames", shown === COUNT, `${shown}/${COUNT} matched in ${seconds}s`);
    await stored(page);
    await page.reload();
    await page.getByRole("button", { name: /Players & Export/ }).click();
    await page.getByText(/Players \(\d+\)/).first().waitFor();
    const kept = await page.getByText("✓ Photo added").count();
    goal("photos-survive-reload", shown > 0 && kept === shown, `${kept}/${shown} photos left after reload`);
    await page.context().close();
  });
}

// The disk or browser storage is full: the operator must be told.
async function storageFull(browser, fx) {
  await mustRun("save-failure-is-visible", async () => {
    const page = await open(browser, () => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException("Storage is full", "QuotaExceededError");
      };
    });
    await page.setInputFiles("#csv-file", fx.file("labels.csv"));
    const warned = await page.getByText(/changes are not saved/i).waitFor({ timeout: 5000 })
      .then(() => true, () => false);
    goal("save-failure-is-visible", warned, warned ? "operator was warned" : "work lost with no warning");
    await page.reload();
    const asksUnsaved = page.dialogs.includes("beforeunload");
    await page.context().close();
    // It must not nag when everything is saved.
    const saved = await open(browser);
    await importCsv(saved, fx.file("labels.csv"));
    await saved.reload();
    const asksSaved = saved.dialogs.includes("beforeunload");
    goal("unsaved-close-asks", asksUnsaved && !asksSaved,
      `asks when unsaved: ${asksUnsaved}, asks when saved: ${asksSaved}`);
    await saved.context().close();
  });
}

async function designAssets(browser, fx) {
  await mustRun("large-background-accepted", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.locator('input[type=file][accept="image/*"]').first()
      .setInputFiles(fx.file("background.png"));
    // Either the background appears or the app objects; stop at whichever is first.
    for (let i = 0; i < 80 && !page.dialogs.length; i++) {
      if (await page.getByRole("button", { name: "Change Background" }).count()) break;
      await page.waitForTimeout(100);
    }
    const ok = await page.getByRole("button", { name: "Change Background" }).count();
    goal("large-background-accepted", ok, page.dialogs[0] ?? "accepted");
    await page.context().close();
  });
  await mustRun("transparent-photo-kept", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    await page.setInputFiles("#bulk-photo-files", fx.file("Player7.png"));
    await page.getByText(/Matched and updated/).waitFor({ timeout: 15000 });
    const src = (await stored(page)).players[6].values.playerPhoto;
    const mime = src.slice(0, 20);
    goal("transparent-photo-kept", !mime.startsWith("data:image/jpeg"), `stored as ${mime.split(";")[0]}`);
    await page.context().close();
  });
}

async function zipMatchesPreview(browser, fx) {
  await mustRun("zip-matches-single-export", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    // Start from an event saved by an older version, in localStorage.
    // A realistic card: photo, background art, a logo and overlapping layers.
    const dataUrl = async (width, height) => `data:image/jpeg;base64,${(await sharp(fx.photos[0])
      .resize(width, height).jpeg().toBuffer()).toString("base64")}`;
    const photo = await dataUrl(400, 300);
    event.template.backgroundImage = await dataUrl(500, 700);
    event.players = Array.from({ length: ZIP_COUNT }, (_, i) => ({
        id: `p${i}`, values: { handle: `Player${i + 1}`, seed: String(i + 1), location: "Seattle", playerPhoto: photo },
      }));
    event.players.push({ id: "broken", values: { handle: "Broken Photo", playerPhoto: "data:image/png;base64,AAAA" } });
      event.selectedPlayerId = "p0";
      Object.assign(event.template.elements[0], {
        textTransform: "uppercase", fontStyle: "italic", letterSpacing: 4, opacity: 0.6,
      });
    const box = { type: "shape", fieldId: "", visible: true, width: 120, height: 60 };
    event.template.elements.unshift(
      { ...box, id: "front", x: 300, y: 500, zIndex: 5, backgroundColor: "#ff0000", borderWidth: 4, borderStyle: "dashed", borderColor: "#ffffff" });
    event.template.elements.push(
      { ...box, id: "behind", x: 330, y: 520, zIndex: 1, backgroundColor: "#00ff00" },
      { ...box, id: "logo", type: "image", x: 40, y: 600, zIndex: 2, staticImageSrc: photo, objectFit: "contain" });
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v),
      [KEY, JSON.stringify(event)]);
    const migrated = (await stored(page)).players.length;
    goal("old-save-still-opens", migrated === event.players.length, `${migrated}/${event.players.length} players from an older version`);
    const download = async (name) => {
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 60000 }),
        page.getByRole("button", { name }).click(),
      ]);
      return readFile(await d.path());
    };
    const single = await download(/Export Current Card/);
    const started = Date.now();
    const zip = await JSZip.loadAsync(await download(/Export All Cards/));
    const perCard = (Date.now() - started) / ZIP_COUNT;
    const names = Object.keys(zip.files);
    goal("zip-has-every-card", names.length === ZIP_COUNT,
      `${names.length}/${ZIP_COUNT} files, about ${Math.round((perCard * COUNT) / 1000)}s for ${COUNT} cards`);
    for (let i = 0; i < 20 && !page.dialogs.length; i++) await page.waitForTimeout(100);
    goal("zip-names-failed-cards", page.dialogs.some((d) => d.includes("Broken Photo")),
      page.dialogs[0]?.replace(/\s+/g, " ") ?? "a card is missing from the ZIP with no message");
    const zipped = await zip.file("Player1.png").async("nodebuffer");
    await writeFile(path.join(DIR, "single.png"), single);
    await writeFile(path.join(DIR, "zipped.png"), zipped);
    const px = (b) => sharp(b).removeAlpha().raw().toBuffer();
    const [a, b] = await Promise.all([px(single), px(zipped)]);
    let different = 0;
    for (let i = 0; i < a.length; i += 3)
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) different++;
    const percent = (different / (a.length / 3)) * 100;
    goal("zip-matches-single-export", a.length === b.length && percent < 0.1,
      `${percent.toFixed(2)}% of pixels differ`);
    await page.context().close();
  });
}

// ---------- run ----------
let server;
let browser;
let broke = false;
try {
  const fx = await makeFixtures();
  stamp("fixtures ready");
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { stdio: "ignore" });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    if (server.exitCode !== null) throw new Error("server exited: run npm run build, and check the port is free");
    up = await fetch(URL).then((r) => r.ok, () => false);
    if (!up) await new Promise((r) => setTimeout(r, 250));
  }
  if (!up) throw new Error("server did not start");
  stamp("server ready");
  browser = await chromium.launch({ channel: "msedge" }).catch(() => chromium.launch({ channel: "chrome" }));
  await Promise.all([spreadsheets(browser, fx), photosSurviveReload(browser, fx),
    storageFull(browser, fx),
    designAssets(browser, fx), zipMatchesPreview(browser, fx)]);
} catch (error) {
  broke = true;
  console.error("SIMULATION BROKE:", error);
} finally {
  await browser?.close();
  server?.kill();
}

results.sort((a, b) => a.id.localeCompare(b.id));
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(28)} ${r.detail}`);
console.log(`SCORE ${results.filter((r) => r.pass).length}/${results.length}`);
await writeFile(path.join(DIR, "result.json"), JSON.stringify(results, null, 2)).catch(() => {});
process.exit(broke ? 1 : 0);
