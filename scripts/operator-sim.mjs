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
  await writeFile(file("extra.csv"), toCsv([[...labels, "Team", "E-mail"],
    ...rows.map((r, i) => [...r, `Team ${i % 8}`, `player${i}@example.com`])]));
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
  // A white panel, 800x200 at (400, 1000), where the designer left room for a name.
  for (let y = 1000; y < 1200; y++) noise.fill(255, (y * 1600 + 400) * 3, (y * 1600 + 1200) * 3);
  await sharp(noise, { raw: { width: 1600, height: 2000, channels: 3 } })
    .png({ compressionLevel: 1 }).toFile(file("background.png"));
  if ((await stat(file("background.png"))).size <= 5 * 1024 * 1024)
    throw new Error("background fixture must be larger than 5MB");
  // A cut-out: a detailed round subject on a transparent background.
  const mask = Buffer.from('<svg width="1500" height="1500"><circle cx="750" cy="750" r="600"/></svg>');
  await sharp(photos[6]).resize(1500, 1500).ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }]).png({ compressionLevel: 1 }).toFile(file("Player7.png"));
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
  page.setDefaultTimeout(8000); // A missing element should fail fast, not after 30s.
  page.dialogs = [];
  page.on("dialog", (d) => {
    page.dialogs.push(d.type() === "beforeunload" ? "beforeunload" : d.message());
    d.accept().catch(() => {});
  });
  await page.goto(URL);
  await page.getByRole("button", { name: /Players & Export/ }).click();
  return page;
}

// `choices` says what the operator picks for columns the app does not recognise.
async function importCsv(page, csv, choices) {
  await page.setInputFiles("#csv-file", csv);
  if (choices) {
    for (const [column, label] of Object.entries(choices))
      await page.getByLabel(`Column "${column}"`).selectOption({ label }, { timeout: 3000 });
    await page.getByRole("button", { name: /^Import \d+ player/ }).click();
  }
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
  for (const [id, csv, choices] of [["csv-label-headers", "labels.csv"],
    ["csv-readme-headers", "ids.csv"],
    ["csv-unfamiliar-headers", "messy.csv", { "Gamer Tag": "Handle", City: "Location" }]]) {
    await mustRun(id, async () => {
      const page = await open(browser);
      const players = await importCsv(page, fx.file(csv), choices);
      const lost = lostCells(players);
      goal(id, players.length === COUNT && !lost,
        `${players.length}/${COUNT} players imported${lost ? `, lost: ${lost}` : ""}`);
      await page.context().close();
    });
  }
  await mustRun("csv-creates-fields", async () => {
    const page = await open(browser);
    const before = await stored(page);
    const players = await importCsv(page, fx.file("extra.csv"),
      { Team: 'New field "Team"', "E-mail": "Do not import" });
    const { fields } = await stored(page);
    const team = fields.find((f) => f.label === "Team");
    const filled = team && players.every((p, i) => p.values[team.id] === `Team ${i % 8}`);
    const leaked = JSON.stringify(players).includes("@example.com");
    await page.getByRole("button", { name: /Undo/ }).click();
    const undone = await stored(page);
    const restored = !undone.players.length && undone.fields.length === before.fields.length;
    goal("csv-creates-fields", players.length === COUNT && !lostCells(players) && filled && !leaked &&
      fields.length === before.fields.length + 1 && restored,
      `new field filled: ${!!filled}, skipped column left out: ${!leaked}, one undo restores: ${restored}`);
    await page.context().close();
  });
}

// An hour later the organiser sends a corrected spreadsheet.
async function correctedSpreadsheet(browser, fx) {
  await mustRun("csv-updates-players", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    await page.setInputFiles("#bulk-photo-files", fx.photos.slice(6, 8));
    await page.getByText(/Matched and updated/).waitFor({ timeout: 30000 });
    const before = (await stored(page)).players;
    // One location corrected, one handle in capitals with a cell emptied, the
    // last player gone and a new one added.
    const rows = handles.map(row).slice(0, -1);
    rows[6][3] = "Portland, OR";
    rows[7][0] = "PLAYER8";
    rows[7][4] = "";
    rows.push(row("Newcomer", COUNT));
    await writeFile(fx.file("corrected.csv"), toCsv([labels, ...rows]));
    const importAgain = async (choose) => {
      await page.setInputFiles("#csv-file", fx.file("corrected.csv"));
      await choose();
      return (await stored(page)).players;
    };
    const after = await importAgain(async () => {
      await page.getByRole("button", { name: /^Update 99 players and add 1/ }).click({ timeout: 3000 });
      await page.getByText(/Updated 99 players and added 1/).waitFor({ timeout: 5000 });
    });
    const updated = after.length === COUNT + 1 && after[6].values.location === "Portland, OR" && after[100].values.handle === "Newcomer";
    const kept = [6, 7].every((i) => after[i].id === before[i].id && before[i].values.playerPhoto &&
      after[i].values.playerPhoto === before[i].values.playerPhoto) && after[7].values.achievement1 === "Top 8 Regionals";
    const told = await page.getByText(/not in the file.*Player100/).count();
    await page.getByRole("button", { name: /Undo/ }).click();
    const undone = JSON.stringify((await stored(page)).players) === JSON.stringify(before);
    const all = await importAgain(async () => {
      await page.getByLabel(/Add all 100 as new players/).click();
      await page.getByRole("button", { name: /^Import 100 players/ }).click();
    });
    goal("csv-updates-players", updated && kept && told && undone && all.length === COUNT * 2,
      `corrected file: ${after.length} players, corrections arrived: ${updated}, photos and emptied cell kept: ${kept}, missing player named: ${!!told}, one undo restores: ${undone}, add all instead: ${all.length}`);
    await page.context().close();
  });
}

// A typo in a handle is corrected in the spreadsheet: still the same player.
async function correctedHandle(browser, fx) {
  await mustRun("csv-links-corrected-handle", async () => {
    const page = await open(browser);
    const send = (...rows) => page.setInputFiles("#csv-file", { name: "players.csv", mimeType: "text/csv",
      buffer: Buffer.from(toCsv([["Handle", "Location"], ...rows])) });
    await send(["Ace", "Boston"], ["Player7", "Austin"], ["Gone", "Paris"]);
    await page.getByText(/imported 3 players/).waitFor();
    await page.setInputFiles("#bulk-photo-files", [fx.photos[6]]);
    await page.getByText(/Matched and updated/).waitFor({ timeout: 30000 });
    const before = (await stored(page)).players;
    await send(["Ace", "Boston"], ["PlayerSeven", "Dallas"], ["Dee", "Rome"]);
    // Before anything changes: who is new, and who is missing.
    const link = page.getByLabel("PlayerSeven", { exact: false });
    await link.waitFor({ timeout: 3000 });
    const missing = await page.getByText(/^Not in the file.*Player7, Gone/).count();
    await link.selectOption({ label: "Player7, corrected" });
    await page.getByRole("button", { name: /^Update 2 players and add 1/ }).click();
    const after = (await stored(page)).players;
    const seven = after.find((p) => p.id === before[1].id);
    const linked = after.length === 4 && seven?.values.handle === "PlayerSeven" &&
      seven.values.location === "Dallas" && !!seven.values.playerPhoto;
    // Nothing can be updated when all handles are shared: say so, change nothing.
    await send(["Ace", "Oslo"], ["Ace", "Bergen"]);
    const button = page.getByRole("button", { name: /^Update 0 players/ });
    await button.waitFor({ timeout: 3000 });
    const blocked = await button.isDisabled();
    const told = await page.getByText(/2 rows will be left out.*Ace/).count();
    goal("csv-links-corrected-handle", missing && linked && blocked && told,
      `missing players named first: ${!!missing}, corrected handle keeps the player and photo: ${linked}, shared handles explained: ${!!told}, empty update blocked: ${blocked}`);
    await page.context().close();
  });
}

// "Which one is Player57, and who still has no photo?"
async function findPlayers(page) {
  const rows = page.locator("div.cursor-pointer");
  const search = page.getByLabel("Search players");
  if (!(await search.count())) return goal("player-search", false, "no search, only scrolling through 100 players");
  await search.fill("player57");
  const byHandle = await rows.allInnerTexts();
  await search.fill("seattle");
  const byLocation = await rows.count();
  await search.fill("nobody has this");
  const none = await page.getByText(/No players match/).count();
  await search.fill("");
  // Take one photo away: that player is the only one missing it.
  await rows.filter({ hasText: "Player42" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Update Player" }).click();
  await page.getByLabel(/Without a photo/).check();
  const missing = await rows.allInnerTexts();
  await page.getByLabel(/Without a photo/).uncheck();
  const all = await rows.count();
  // The undo is needed by the photo check that follows.
  await page.getByRole("button", { name: /Undo/ }).click();
  const numbered = byHandle[0]?.startsWith("57.") && missing[0]?.startsWith("42.");
  goal("player-search", byHandle.length === 1 && byLocation === 80 && none && missing.length === 1 &&
    missing[0].includes("Player42") && numbered && all === COUNT,
    `"player57": ${byHandle.length}, "seattle": ${byLocation}/80, without a photo: ${missing.length}, rows numbered: ${!!numbered}, all back: ${all}`);
}

// A 1366x768 laptop, less the browser's own bars.
async function smallLaptop(browser, fx) {
  await mustRun("player-list-fits-laptop", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    const check = async (width, height, scroll) => {
      await page.setViewportSize({ width, height });
      await page.evaluate((y) => window.scrollTo(0, y), scroll);
      await page.waitForTimeout(100);
      return page.evaluate(() => {
        const inView = (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
        const add = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Add New Player"));
        const list = document.querySelector("div.cursor-pointer").parentElement.getBoundingClientRect();
        const rows = [...document.querySelectorAll("div.cursor-pointer")].filter((el) => {
          const r = el.getBoundingClientRect(); return inView(el) && r.top >= list.top - 1 && r.bottom <= list.bottom + 1; }).length;
        return { add: inView(add), search: inView(document.querySelector('[aria-label="Search players"]')), rows };
      });
    };
    const views = { laptop: await check(1366, 650, 0), "laptop scrolled": await check(1366, 650, 300), desktop: await check(1920, 950, 0) };
    const good = Object.values(views).every((v) => v.add && v.search && v.rows >= 2) && views.desktop.rows > views.laptop.rows;
    goal("player-list-fits-laptop", good, Object.entries(views).map(([name, v]) =>
      `${name}: search ${v.search}, add button ${v.add}, ${v.rows} whole rows`).join("; "));
    await page.context().close();
  });
}

// Padding that leaves no room for the line must not push the text down.
async function textInMiddle(browser) {
  await mustRun("low-box-text-centered", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const long = "Won the regional championship twice and finished in the top eight of the world finals";
    event.players = [{ id: "one", values: { handle: "Ace", pronouns: "they/them", seed: "12", achievement1: "Top 8 Regionals", achievement2: long, funFact: "Coffee" } }];
    event.selectedPlayerId = "one";
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    await page.getByTestId("card-preview").waitFor();
    // How far the middle of each text is below the middle of its box, in card pixels.
    const measure = (texts) => page.getByTestId("card-preview").evaluate((preview, texts) => {
      const card = preview.getBoundingClientRect().width / 500;
      return texts.map((wanted) => {
        const text = [...preview.querySelectorAll("div")].find((el) => !el.children.length && el.textContent === wanted);
        const range = document.createRange();
        range.selectNodeContents(text);
        const line = range.getBoundingClientRect(), box = text.parentElement.getBoundingClientRect();
        return ((line.top + line.bottom) / 2 - (box.top + box.bottom) / 2) / card;
      });
    }, texts);
    const offsets = await measure(["they/them", "12", "Top 8 Regionals", long]);
    // A text box with room to spare keeps its text at the top.
    const [story] = await measure(["Coffee"]);
    goal("low-box-text-centered", offsets.every((v) => Math.abs(v) <= 1.5) && story < -10,
      `pixels below the middle: ${offsets.map((v) => v.toFixed(1)).join(", ")}; story box ${story.toFixed(1)}`);
    await page.context().close();
  });
}

// A saved event that cannot be opened must not vanish without a word.
async function damagedEvent(browser) {
  await mustRun("damaged-event-is-offered", async () => {
    const page = await open(browser);
    await stored(page);
    const damage = { version: 3, name: "Finals", players: [null, { id: "1", values: { handle: "Ace" } }] };
    await page.evaluate((event) => new Promise((resolve, reject) => {
      const open = indexedDB.open("player-card-generator", 1);
      open.onsuccess = () => {
        const change = open.result.transaction("events", "readwrite");
        change.objectStore("events").put(event, "saved-event");
        change.oncomplete = () => { open.result.close(); resolve(); };
        change.onabort = reject;
      };
    }), damage);
    await page.reload();
    const notice = page.getByText(/could not be opened/);
    const told = await notice.waitFor({ timeout: 4000 }).then(() => true, () => false);
    let copied = false, stays = false, gone = false;
    if (told) {
      // The new event works and is saved, and the notice survives a reload.
      await stored(page);
      await page.reload();
      stays = await notice.waitFor({ timeout: 4000 }).then(() => true, () => false);
      const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the copy" }).click()]);
      copied = (await readFile(await d.path(), "utf8")).includes('"Ace"');
      await page.getByRole("button", { name: "Delete the copy" }).click();
      await notice.waitFor({ state: "detached", timeout: 4000 });
      await page.reload();
      await page.getByText("Players & Export").waitFor();
      await stored(page);
      gone = (await notice.count()) === 0;
    }
    goal("damaged-event-is-offered", told && stays && copied && gone,
      `told: ${told}, still there after a reload: ${stays}, copy has the players: ${copied}, gone after deleting it: ${gone}`);
    await page.context().close();
  });
}

// "Last saved" must follow every save, and must not claim one that failed.
async function lastSaved(browser) {
  await mustRun("last-saved-is-true", async () => {
    const page = await open(browser);
    await stored(page);
    const label = page.locator("header").getByText(/Last saved|Not saved/);
    const before = await label.innerText();
    await page.waitForTimeout(1100); // The time is shown in whole seconds.
    await page.getByRole("button", { name: /Setup/ }).click();
    const name = page.getByLabel("Event Name");
    await name.fill("Finals");
    await stored(page);
    const after = await label.innerText();
    await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException("full", "QuotaExceededError"); }; });
    await name.fill("Grand Finals");
    await page.getByText(/changes are not saved/i).waitFor();
    const failed = await label.innerText();
    goal("last-saved-is-true", before !== after && /^Last saved/.test(after) && failed === "Not saved",
      `at first: "${before}", after a change: "${after}", when saving fails: "${failed}"`);
    await page.context().close();
  });
}

// Handles come from sign-up forms, so they may contain anything, even code.
async function previewTab(browser) {
  await mustRun("preview-tab-is-safe", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const handle = '"></title><script>window.opener.document.title = "taken over"</script><b>Ace';
    event.players = [{ id: "one", values: { handle } }];
    event.selectedPlayerId = "one";
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: /Preview/ }).click()]);
    const image = tab.locator("img");
    await image.waitFor();
    const alt = await image.getAttribute("alt");
    const width = await image.evaluate((img) => img.decode().then(() => img.naturalWidth));
    const safe = (await page.title()) !== "taken over";
    const title = await tab.title();
    goal("preview-tab-is-safe", safe && title.includes(handle) && alt.includes(handle) && width === 1000,
      `code in a handle ran: ${!safe}, full handle in the title: ${title.includes(handle)}, card shown at ${width}px`);
    await page.context().close();
  });
}

// An event file from an older version, or one put together by hand.
async function oddEventFiles(browser) {
  await mustRun("event-files-are-checked", async () => {
    const page = await open(browser);
    const setup = () => page.getByRole("button", { name: /Setup/ }).click();
    const upload = async (content) => {
      await setup();
      await page.setInputFiles("#import-json", { name: "event.json", mimeType: "application/json", buffer: Buffer.from(content) });
      await page.getByText(/imported successfully|Import failed/).waitFor();
      return page.getByText(/imported successfully|Import failed/).innerText();
    };
    // Broken files must be refused, and the event kept.
    const before = await stored(page);
    const refused = await upload(JSON.stringify({ ...before, players: [null] }));
    const alive = (await page.getByRole("button", { name: /Players & Export/ }).count()) === 1 && (await stored(page)).id === before.id;
    let opened = "not tried", names = [], left = [];
    if (alive) {
      opened = await upload(JSON.stringify({ version: 1, name: "Old", players: [{ handle: "Ace" }, { handle: "Bee" }] }));
      names = (await stored(page)).players.map((p) => p.values?.handle);
      if (names[0]) {
        await page.getByRole("button", { name: /Players & Export/ }).click();
        await page.getByTitle("Delete player").first().click();
        left = (await stored(page)).players.map((p) => p.values.handle);
      }
    }
    goal("event-files-are-checked", /failed/.test(refused) && alive && names.join() === "Ace,Bee" && left.join() === "Bee",
      `broken file: "${refused}", event kept: ${alive}; old file: "${opened}", players ${names.join(", ")}, after deleting the first: ${left.join(", ")}`);
    await page.context().close();
  });
}

// Two fields with the same name, for example two "Team" fields, stay separate.
async function sameFieldNames(browser) {
  await mustRun("same-name-fields-separate", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Setup/ }).click();
    const fields = async () => (await stored(page)).fields;
    const count = (await fields()).length;
    for (let i = 0; i < 2; i++) {
      await page.getByPlaceholder("Field Label").fill("Team");
      await page.getByRole("button", { name: "Add Field" }).click();
    }
    const added = (await fields()).slice(count);
    await page.getByRole("button", { name: /Players & Export/ }).click();
    const inputs = page.getByPlaceholder("Enter team");
    await inputs.nth(0).fill("Red");
    await inputs.nth(1).fill("Blue");
    const values = [await inputs.nth(0).inputValue(), await inputs.nth(1).inputValue()];
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).last().click();
    const left = (await fields()).length - count;
    goal("same-name-fields-separate", new Set(added.map((f) => f.id)).size === 2 && values.join() === "Red,Blue" && left === 1,
      `ids: ${added.map((f) => f.id).join(", ")}; typed Red and Blue, shown: ${values.join(" and ")}; left after deleting one: ${left}`);
    await page.context().close();
  });
}

// Before there are players, the editor has to show which box is which.
async function boxNames(browser) {
  await mustRun("editor-names-boxes", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Template Editor/ }).click();
    const texts = (await page.locator("div.absolute").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    const { fields } = await stored(page);
    const wanted = [...fields.map((f) => f.label), "Location", "Achievements", "Fun Fact"];
    const missing = wanted.filter((label) => !texts.some((t) => t === label));
    goal("editor-names-boxes", missing.length === 0 && texts.filter((t) => t === "Location").length === 2,
      `shown: ${texts.join(" | ")}; missing: ${missing.join(", ") || "none"}`);
    await page.context().close();
  });
}

// A box moved on a landscape card, and a look at another tab, must not make the
// text smaller once the card is portrait again.
async function cardSizeAndBack(browser) {
  await mustRun("card-size-and-back", async () => {
    const page = await open(browser);
    const editor = () => page.getByRole("button", { name: /Template Editor/ }).click();
    await editor();
    const template = async () => (await stored(page)).template;
    const preset = (label) => page.locator("select").filter({ hasText: "Choose a size" }).selectOption({ label });
    const fonts = (t) => t.elements.filter((e) => e.fontSize).map((e) => e.fontSize);
    const before = fonts(await template());
    await preset("Landscape (1920 × 1080)");
    await page.locator("div.absolute").first().click();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("button", { name: /Setup/ }).click();
    await editor();
    await preset("Portrait (500 × 700)");
    const after = fonts(await template());
    const kept = after.every((size, i) => Math.abs(size - before[i]) <= 0.3);
    const width = page.getByLabel("Card width");
    await width.fill("10800");
    await width.press("Enter");
    const largest = (await template()).width;
    goal("card-size-and-back", kept && largest === 2400,
      `text sizes ${before.slice(0, 3)} became ${after.slice(0, 3)}; width 10800 typed by mistake became ${largest}`);
    await page.context().close();
  });
}

// Locking a box protects it from the keyboard as well as from the mouse.
async function lockedBox(browser) {
  await mustRun("locked-box-is-safe", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Template Editor/ }).click();
    const boxes = async () => (await stored(page)).template.elements;
    await page.getByRole("button", { name: "Rectangle" }).click();
    const count = (await boxes()).length;
    const start = (await boxes()).at(-1);
    // Keys only reach the box once the checkbox has lost the focus.
    const press = async (...keys) => { await page.locator("#locked").blur({ timeout: 2000 }); for (const key of keys) await page.keyboard.press(key); };
    await page.locator("#locked").check();
    await press("ArrowRight", "Shift+ArrowDown", "Delete", "Backspace");
    const kept = (await boxes()).at(-1);
    const safe = (await boxes()).length === count && kept.id === start.id && kept.x === start.x && kept.y === start.y;
    let unlocked = false;
    if (safe) {
      await page.locator("#locked").uncheck();
      await press("ArrowRight");
      const moved = (await boxes()).at(-1).x === start.x + 1;
      await press("Delete");
      unlocked = moved && (await boxes()).length === count - 1;
    }
    goal("locked-box-is-safe", safe && unlocked, `locked box stays: ${safe}, unlocked box moves and can be deleted: ${unlocked}`);
    await page.context().close();
  });
}

// Choosing another card size must take the boxes along.
async function cardSize(browser) {
  await mustRun("card-size-scales-boxes", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Template Editor/ }).click();
    const template = async () => (await stored(page)).template;
    const preset = (label) => page.locator("select").filter({ hasText: "Choose a size" }).selectOption({ label });
    const before = await template();
    const reach = (t) => [Math.max(...t.elements.map((e) => e.x + e.width)) / t.width,
      Math.max(...t.elements.map((e) => e.y + e.height)) / t.height];
    const find = (t, id) => t.elements.find((e) => e.id === id);
    await preset("Square (1080 × 1080)");
    const square = await template();
    const photo = square.elements.find((e) => e.fieldId === "playerPhoto");
    const [right, bottom] = reach(square);
    const [oldRight, oldBottom] = reach(before);
    const filled = right > oldRight - 0.1 && bottom > oldBottom - 0.1;
    const font = find(square, "location-element").fontSize / find(before, "location-element").fontSize;
    // Trying other sizes must not wear the layout down.
    await preset("Landscape (1920 × 1080)");
    await preset("Portrait (500 × 700)");
    const same = JSON.stringify((await template()).elements) === JSON.stringify(before.elements);
    const width = page.locator("label").filter({ hasText: /^Width$/ }).first().locator("xpath=following-sibling::input");
    await width.click();
    await width.press("Control+a");
    await width.pressSequentially("1000");
    await width.press("Enter");
    const typed = await template();
    const typedWell = typed.width === 1000 && find(typed, "location-element").width === 920;
    await page.getByRole("button", { name: /Undo/ }).click();
    const undone = (await template()).width === 500;
    goal("card-size-scales-boxes", filled && font > 1.4 && Math.abs(photo.width - photo.height) <= 1 && same && typedWell && undone,
      `square card: boxes reach ${Math.round(right * 100)}% x ${Math.round(bottom * 100)}%, text x${font.toFixed(2)}, photo ${photo.width}x${photo.height}; back to the first size: ${same}; typed width: ${typed.width}, undone: ${undone}`);
    await page.context().close();
  });
}

// A team logo listed before the photo must not receive the players' photos.
async function logoBeforePhoto(browser, fx) {
  await mustRun("photos-skip-logo-field", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    event.fields.unshift({ id: "team_logo", label: "Team Logo", type: "image" });
    event.players = handles.slice(-2).map((handle, i) => ({ id: `p${i}`, values: { handle } }));
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    await page.setInputFiles("#bulk-photo-files", fx.photos.slice(-2));
    await page.getByText(/Matched and updated 2 photos/).waitFor({ timeout: 15000 });
    const { players } = await stored(page);
    const count = (id) => players.filter((p) => p.values[id]).length;
    goal("photos-skip-logo-field", count("playerPhoto") === 2 && count("team_logo") === 0,
      `${count("playerPhoto")}/2 in Player Photo, ${count("team_logo")} in Team Logo`);
    await page.context().close();
  });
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
    await mustRun("player-search", () => findPlayers(page));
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
    // Accepted is not enough: the art must keep its size, or the card is blurry.
    const art = ok && (await stored(page)).template.backgroundImage;
    const meta = art ? await sharp(Buffer.from(art.split(",")[1], "base64")).metadata() : null;
    goal("large-background-accepted", meta?.width === 1600 && meta?.height === 2000,
      page.dialogs[0] ?? `1600x2000 art stored as ${meta?.width}x${meta?.height}, ${Math.round((art.length * 0.75) / 1024)}KB`);
    await page.context().close();
  });
  await mustRun("transparent-photo-kept", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    // An iPhone original that the browser cannot open comes before the usable copy.
    await writeFile(fx.file("Player7.heic"), "not a readable image");
    await page.setInputFiles("#bulk-photo-files", [fx.file("Player7.heic"), fx.file("Player7.png")]);
    await page.getByText(/Matched and updated/).waitFor({ timeout: 15000 });
    const missing = await page.getByText(/\d+ of \d+ players still have no photo/).textContent({ timeout: 1000 }).catch(() => "not listed");
    const named = await page.getByText("Player8", { exact: true }).count();
    goal("missing-photos-listed", missing.startsWith("99 of 100") && named >= 2, missing);
    const src = (await stored(page)).players[6].values.playerPhoto;
    // The corner must stay see-through and the subject solid.
    const describe = async (dataUrl) => {
      const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
      const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alpha = (x, y) => data[(Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 4 + 3];
      return { ok: alpha(0.01, 0.01) === 0 && alpha(0.5, 0.5) === 255,
        text: `${dataUrl.split(";")[0].slice(5)}, corner alpha ${alpha(0.01, 0.01)}, ${Math.round(bytes.length / 1024)}KB` };
    };
    const bulk = await describe(src);
    // The player form sends the photo through the crop dialog as well.
    await page.setInputFiles("#playerPhoto", fx.file("Player7.png"));
    await page.getByRole("button", { name: "Apply Crop" }).click();
    await page.getByRole("button", { name: "Edit Crop" }).waitFor();
    await page.locator("#handle").fill("Cut Out");
    await page.getByRole("button", { name: "Add Player" }).click();
    const cropped = await describe((await stored(page)).players.at(-1).values.playerPhoto);
    goal("transparent-photo-kept", bulk.ok && cropped.ok, `bulk upload: ${bulk.text}; crop dialog: ${cropped.text}`);
    await page.context().close();
  });
}

// Upload a design of unknown size and draw boxes where the information goes.
async function fieldsFromDesign(browser, fx) {
  await mustRun("fields-from-design", async () => {
    const page = await open(browser);
    await importCsv(page, fx.file("labels.csv"));
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.setInputFiles("#design-file", fx.file("background.png"), { timeout: 3000 });
    const canvas = page.getByTestId("design-canvas");
    await canvas.waitFor({ timeout: 10000 });
    // Fractions of the design, dragged on the scaled-down image.
    const draw = async (x1, y1, x2, y2) => {
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 4 });
      await page.mouse.up();
      return box.width;
    };
    // Ctrl+Z while drawing takes back the box, not the player import behind it.
    await draw(0.3, 0.1, 0.6, 0.2);
    await page.keyboard.press("Control+z");
    const boxesLeft = await page.getByRole("button", { name: /Delete box/ }).count();
    const playersLeft = (await stored(page)).players.length;
    goal("design-undo-is-safe", boxesLeft === 0 && playersLeft === COUNT,
      `${boxesLeft} boxes and ${playersLeft}/${COUNT} players left after Ctrl+Z`);
    const shownWidth = await draw(0.25, 0.5, 0.75, 0.6);
    await draw(0.1, 0.8, 0.5, 0.85);
    await page.getByLabel("Name of box 2").fill("Team Name");
    await page.getByRole("button", { name: "Create template" }).click();
    await canvas.waitFor({ state: "detached" });
    const { template, fields } = await stored(page);
    const handle = template.elements.find((e) => e.fieldId === "handle");
    const team = fields.find((f) => f.label === "Team Name");
    const near = (value, expected) => Math.abs(value - expected) <= 1600 / shownWidth + 1;
    const placed = handle && near(handle.x, 400) && near(handle.y, 1000) &&
      near(handle.width, 800) && near(handle.height, 200);
    const sized = template.width === 1600 && template.height === 2000;
    const sharpArt = template.backgroundImage?.startsWith("data:image/png");
    const linked = team && template.elements.some((e) => e.fieldId === team.id);
    goal("fields-from-design", placed && sized && sharpArt && linked && template.elements.length === 2 &&
      handle.color === "#000000" && !page.dialogs.length,
      `card ${template.width}x${template.height}, box placed: ${!!placed}, new field: ${!!linked}, sharp art: ${!!sharpArt}, text colour: ${handle?.color}`);
    // The preview shows the whole card, not a cropped part.
    await page.getByRole("button", { name: /Players & Export/ }).click();
    const preview = page.getByTestId("card-preview");
    await preview.waitFor({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(200);
    const shown = (await preview.count()) ? await preview.boundingBox() : null;
    const name = shown && (await preview.getByText(handles[0]).boundingBox());
    goal("preview-shows-whole-card", shown && Math.abs(shown.width / shown.height - 0.8) < 0.01 &&
      Math.abs((name.x - shown.x) / shown.width - 0.25) < 0.02,
      shown ? `preview is ${Math.round(shown.width)}x${Math.round(shown.height)}` : "no scaled preview");
    await page.getByRole("button", { name: /Setup/ }).click();
    // A template with real work in it must not be replaced without asking.
    await page.setInputFiles("#design-file", fx.file("background.png"));
    await canvas.waitFor({ timeout: 10000 });
    await draw(0.1, 0.1, 0.5, 0.2);
    await page.getByRole("button", { name: "Create template" }).click();
    await canvas.waitFor({ state: "detached" });
    const replaced = (await stored(page)).template.elements.length;
    await page.getByRole("button", { name: /Undo/ }).click();
    const undone = (await stored(page)).template.elements.length;
    goal("design-replace-asks", page.dialogs.length === 1 && replaced === 1 && undone === 2,
      `asked: ${page.dialogs.length === 1}, one undo restores the old template: ${undone === 2}`);
    await page.context().close();
  });
}

// The only design available still has sample text and a sample photo in it.
async function sampleTextCovered(browser) {
  await mustRun("design-covers-sample-text", async () => {
    const file = path.join(DIR, "filled-design.png");
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2048">
      <rect width="1080" height="2048" fill="#e6ecff"/>
      <rect x="180" y="266" width="720" height="720" rx="60" fill="#a01010" stroke="#000" stroke-width="4"/>
      <path d="M140 1030h40v40h-40zM200 1030h40v40h-40zM260 1030h40v40h-40z" fill="#000"/>
      <rect x="125" y="1180" width="820" height="4" fill="#333"/>
      <rect x="700" y="1300" width="100" height="40" fill="#0a0"/>
      <rect x="140" y="1500" width="300" height="40" fill="#00f"/></svg>`)).png().toFile(file);
    const page = await open(browser);
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.setInputFiles("#design-file", file);
    const canvas = page.getByTestId("design-canvas");
    await canvas.waitFor();
    const draw = async (x1, y1, x2, y2) => {
      const box = await canvas.boundingBox();
      const at = (x, y) => [box.x + (box.width * x) / 1080, box.y + (box.height * y) / 2048];
      await page.mouse.move(...at(x1, y1));
      await page.mouse.down();
      await page.mouse.move(...at(x2, y2), { steps: 4 });
      await page.mouse.up();
    };
    await draw(125, 1010, 700, 1090);
    await draw(180, 266, 900, 986);
    await page.getByLabel("Field for box 2").selectOption({ label: "Player Photo" });
    await draw(680, 1280, 820, 1360);
    await page.getByLabel("Field for box 3").selectOption({ label: "No field, only cover" });
    await draw(125, 1480, 460, 1560);
    await page.getByLabel("Name of box 4").fill("Keep");
    await page.getByLabel("Cover what is under box 4").uncheck();
    await page.getByRole("button", { name: "Create template" }).click();
    await canvas.waitFor({ state: "detached" });
    const { template } = await stored(page);
    const art = Buffer.from(template.backgroundImage.split(",")[1], "base64");
    const { data, info } = await sharp(art).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const visible = (x1, y1, x2, y2) => {
      for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
        const i = (y * info.width + x) * 3;
        if (Math.abs(data[i] - 230) + Math.abs(data[i + 1] - 236) + Math.abs(data[i + 2] - 255) > 12) return true;
      }
      return false;
    };
    const left = [["name", 130, 1020, 690, 1085], ["photo", 170, 256, 910, 996], ["extra mark", 690, 1290, 810, 1350]]
      .filter(([, ...area]) => visible(...area)).map(([name]) => name);
    const kept = visible(125, 1178, 945, 1186) && visible(140, 1500, 440, 1540);
    goal("design-covers-sample-text", !left.length && kept && template.elements.length === 3,
      `still visible: ${left.join(", ") || "nothing"}, rest of the design kept: ${kept}`);
    await page.context().close();
  });
}

// Text in a design is rarely exactly as tall as the box drawn around it.
async function textSizes(browser, fx) {
  await mustRun("design-text-size", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.setInputFiles("#design-file", fx.file("background.png"));
    const canvas = page.getByTestId("design-canvas");
    await canvas.waitFor();
    const draw = async (y1, y2) => {
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * y1);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * y2, { steps: 4 });
      await page.mouse.up();
    };
    await draw(0.5, 0.55);
    const size = page.getByLabel("Text size of box 1");
    const automatic = await size.inputValue({ timeout: 2000 });
    // Larger than the box: it has to stay in place without being cut off.
    await size.fill("130");
    const shown = await canvas.getByText("Handle", { exact: true })
      .evaluate((el) => getComputedStyle(el).fontSize);
    await draw(0.7, 0.75);
    await page.getByLabel("Field for box 2").selectOption({ label: "Location" });
    const second = page.getByLabel("Text size of box 2");
    await second.fill("20");
    // Emptying the size goes back to the automatic one.
    await second.fill("");
    await second.blur();
    const reset = await second.inputValue();
    // Long text also needs the line spacing of the design, shown on several lines.
    await draw(0.8, 0.95);
    await page.getByLabel("Field for box 3").selectOption({ label: "Fun Fact" });
    let spacing = "no setting";
    const spacingInput = page.getByLabel("Line spacing of box 3");
    if (await spacingInput.count()) {
      const lineHeight = () => canvas.getByText("Fun Fact").evaluate((el) =>
        (parseFloat(getComputedStyle(el).lineHeight) / parseFloat(getComputedStyle(el).fontSize)).toFixed(2));
      const usual = await lineHeight();
      await page.getByLabel("Text size of box 3").fill("40");
      await spacingInput.fill("1.5");
      const lines = (await canvas.getByText("Fun Fact").innerText()).split("\n").length;
      const onlyLongText = !(await page.getByLabel("Line spacing of box 1").count());
      spacing = `${usual} to ${await lineHeight()}, ${lines} lines shown, only for long text: ${onlyLongText}`;
    }
    await page.getByRole("button", { name: "Create template" }).click();
    await canvas.waitFor({ state: "detached" });
    const story = (await stored(page)).template.elements[2];
    goal("design-line-spacing", spacing === "1.30 to 1.50, 3 lines shown, only for long text: true" &&
      story?.lineHeight === 1.5 && story.fontSize === 40, `${spacing}, saved ${story?.lineHeight}`);
    const [handle, location] = (await stored(page)).template.elements;
    // The design is 2000px tall, so the middle of the first box is at 1050.
    const centered = Math.abs(handle.y + handle.height / 2 - 1050) <= 4;
    goal("design-text-size", shown === "130px" && handle.fontSize === 130 && handle.height >= 150 &&
      centered && Math.abs(Number(automatic) - 60) <= 3 && Math.abs(Number(reset) - 60) <= 3 &&
      location.fontSize === Number(reset),
      `automatic ${automatic}, shown ${shown}, saved ${handle.fontSize} in ${handle.height}px, centered: ${centered}, emptied: ${reset}`);
    await page.context().close();
  });
}

// The operator copies the look of the design while drawing, and sees it at once.
async function boxStyles(browser, fx) {
  await mustRun("design-box-style", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.setInputFiles("#design-file", fx.file("background.png"));
    const canvas = page.getByTestId("design-canvas");
    await canvas.waitFor();
    const draw = async (x1, y1, x2, y2) => {
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 4 });
      await page.mouse.up();
    };
    await draw(0.25, 0.5, 0.75, 0.6);
    await page.getByLabel("Font of box 1").selectOption("Georgia", { timeout: 2000 });
    await page.getByRole("button", { name: "Bold in box 1" }).click();
    await page.getByRole("button", { name: "Italic in box 1" }).click();
    await page.getByLabel("Alignment of box 1").selectOption("center");
    await draw(0.1, 0.1, 0.5, 0.4);
    await page.getByLabel("Field for box 2").selectOption({ label: "Player Photo" });
    await page.getByLabel("Rounded corners of box 2").fill("10");
    // Ctrl+Z while typing a number undoes the typing, not a box.
    await page.getByLabel("Border of box 2").fill("40");
    await page.keyboard.press("Control+z");
    const boxesAfterTyping = await page.getByRole("button", { name: /Delete box/ }).count();
    await page.getByLabel("Border of box 2").fill("4", { timeout: 2000 });
    // Two text boxes with different fonts: the next one takes the font chosen last.
    await draw(0.6, 0.8, 0.9, 0.85);
    await page.getByLabel("Font of box 3").selectOption("Verdana");
    await page.getByLabel("Font of box 1").selectOption("Tahoma");
    await page.getByLabel("Font of box 1").selectOption("Georgia");
    await page.getByRole("button", { name: "Delete box 3" }).click();
    await draw(0.6, 0.8, 0.9, 0.85);
    const lastChosen = await page.getByLabel("Font of box 3").inputValue();
    await page.getByRole("button", { name: "Delete box 3" }).click();
    // A box drawn later starts with the same font.
    await draw(0.25, 0.7, 0.75, 0.75);
    await page.getByLabel("Field for box 3").selectOption({ label: "Location" });
    const sample = await canvas.getByText("Handle", { exact: true }).evaluate((el) => {
      const style = getComputedStyle(el);
      return `${style.fontFamily} ${style.fontStyle} ${style.fontWeight} ${style.textAlign}`;
    });
    // Ctrl+Z right after a style control still takes back the last box only.
    await draw(0.6, 0.1, 0.9, 0.2);
    await page.getByLabel("Cover what is under box 4").click();
    await page.keyboard.press("Control+z");
    const boxes = await page.getByRole("button", { name: /Delete box/ }).count();
    await page.getByRole("button", { name: "Create template" }).click();
    await canvas.waitFor({ state: "detached" });
    const [handle, photo, location] = (await stored(page)).template.elements;
    const font = (e) => `${e.fontFamily} ${e.fontStyle} ${e.fontWeight} ${e.textAlign}`;
    // The photo box is 640x600, so 10% is about 60.
    const rounded = Math.abs(photo.borderRadius - 60) <= 3 && photo.borderWidth === 4;
    goal("design-box-style", sample === "Georgia italic 400 center" && font(handle) === sample &&
      font(location) === "Georgia italic 700 left" && rounded && boxes === 3 &&
      boxesAfterTyping === 2 && lastChosen === "Georgia",
      `shown: ${sample}, saved: ${font(handle)}, next box: ${font(location)}, photo corners ${photo.borderRadius} border ${photo.borderWidth}, boxes after Ctrl+Z: ${boxesAfterTyping}/2 and ${boxes}/3`);
    await page.context().close();
  });
}

// A box drawn lower than its text must not cut off the bottom of the letters.
async function lowBoxes(browser) {
  await mustRun("low-box-shows-letters", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const field = (id) => event.template.elements.find((e) => e.fieldId === id);
    const values = { handle: "Egypt", pronouns: "gypsy", location: "Egypt", achievement1: "Top 8 Regionals", funFact: "Egypt" };
    event.players = [{ id: "one", values }];
    event.selectedPlayerId = "one";
    const black = { color: "#000000", backgroundColor: "#ffffff", backgroundOpacity: 1 };
    Object.assign(field("handle"), black, { height: 30, fontSize: 36 });
    Object.assign(field("funFact"), black, { height: 24, fontSize: 30, padding: 0, borderWidth: 0, borderRadius: 0 });
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    await page.getByTestId("card-preview").waitFor();
    const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }),
      page.getByRole("button", { name: /Export Current Card/ }).click()]);
    const card = await readFile(await d.path());
    await writeFile(path.join(DIR, "low.png"), card);
    // Letters that are cut off still have ink in the last rows of the box.
    const inkAtEdge = async ({ x, y, width, height }) => {
      const px = await sharp(card).extract({ left: x * 2, top: (y + height) * 2 - 2, width: width * 2, height: 2 })
        .greyscale().raw().toBuffer();
      return px.filter((v) => v < 128).length;
    };
    const [handle, story] = [await inkAtEdge(field("handle")), await inkAtEdge(field("funFact"))];
    const sizes = await page.getByTestId("card-preview").evaluate((preview) =>
      [...preview.querySelectorAll("div")].filter((el) => !el.children.length && el.textContent)
        .map((el) => [el.textContent, parseFloat(getComputedStyle(el).fontSize), getComputedStyle(el).lineHeight]));
    // The boxes of the default template are fine and keep their look.
    const same = sizes.some(([t, s, l]) => t === "gypsy" && s === 14 && l === "21px") &&
      sizes.some(([t, s, l]) => t === "Top 8 Regionals" && s === 16 && l === "24px");
    const large = sizes[0][1] >= 25;
    goal("low-box-shows-letters", handle === 0 && story === 0 && same && large,
      `ink at the bottom edge: handle ${handle}, story ${story}, handle at ${sizes[0][1].toFixed(1)} of 36px, default boxes unchanged: ${same}`);
    await page.context().close();
  });
}

// One player in a hundred has a very long name or story. It must not be cut off.
async function longTextFits(browser) {
  await mustRun("long-text-fits", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const story = Array.from({ length: 9 }, (_, i) => `Line ${i + 1} of a long story`).join("\n");
    event.players = [
      { id: "short", values: { handle: "Ace", location: "Seattle", achievement1: "Top 8", funFact: "Coffee" } },
      { id: "long", values: { handle: "AVeryLongGamerTagThatWillNotFitOnTheCard2026",
        location: "A small town with a remarkably long name, somewhere in the north of Washington State",
        achievement1: "Won the regional championship twice and finished in the top eight of the world finals",
        funFact: story } },
    ];
    event.selectedPlayerId = "short";
    // Room for two lines: text that wraps and fits has to keep its size.
    Object.assign(event.template.elements.find((e) => e.fieldId === "achievement1"), { height: 84, zIndex: 3 });
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    // The size of each text, and whether any of it is outside its box.
    const measure = () => page.getByTestId("card-preview").evaluate((preview) => {
      const texts = {};
      const walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      while (walker.nextNode()) {
        const text = walker.currentNode;
        const box = text.parentElement.parentElement.getBoundingClientRect();
        range.selectNodeContents(text);
        const rects = [...range.getClientRects()];
        const key = text.data.slice(0, 5);
        texts[key] = {
          size: parseFloat(getComputedStyle(text.parentElement).fontSize),
          cut: Math.max(...rects.map((r) => r.right)) > box.right + 1 ||
            Math.max(...rects.map((r) => (r.top + r.bottom) / 2)) > box.bottom,
        };
      }
      return texts;
    });
    const short = await measure();
    // Which players to shorten, known before exporting. The location also
    // shrinks, but stays readable, so it is not listed.
    const list = page.getByTestId("tiny-text-list");
    await list.waitFor({ timeout: 3000 }).catch(() => {});
    const listed = (await list.count()) ? await list.locator("li").allInnerTexts() : [];
    await page.getByText("AVeryLong", { exact: false }).first().click();
    await page.getByTestId("card-preview").getByText("AVeryLong", { exact: false }).waitFor({ timeout: 5000 });
    const long = await measure();
    const cut = Object.keys(long).filter((key) => long[key].cut);
    const kept = short["Ace"].size === 36 && short["Seatt"].size === 18 && short["Coffe"].size === 16 &&
      long["Won t"].size === 16;
    // The ZIP is rendered separately, so it has to shrink the text in the same way.
    const download = async (name) => {
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }),
        page.getByRole("button", { name }).click()]);
      return readFile(await d.path());
    };
    const single = await download(/Export Current Card/);
    const zip = await JSZip.loadAsync(await download(/Export All Cards/));
    const zipped = await zip.file(/AVeryLong/)[0].async("nodebuffer");
    const [a, b] = await Promise.all([single, zipped].map((f) => sharp(f).removeAlpha().raw().toBuffer()));
    await writeFile(path.join(DIR, "long.png"), zipped);
    goal("long-text-fits", !cut.length && kept && a.equals(b),
      `cut off: ${cut.join(", ") || "nothing"}, text that fits keeps its size: ${kept}, handle at ${long["AVery"].size}px, ZIP same as single: ${a.equals(b)}`);
    // Shortening the text takes the player off the list.
    await page.locator("#funFact").fill("Short story");
    await page.getByRole("button", { name: "Update Player" }).click();
    const gone = await list.waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
    goal("tiny-text-listed", listed.length === 1 && listed[0].includes("AVeryLong") &&
      listed[0].includes("Fun Fact") && !listed[0].includes("Location") && gone,
      `listed: ${listed.join(" | ") || "nothing"}, gone after shortening: ${gone}`);
    await page.context().close();
  });
}

// From the list of unreadable text straight to the text to shorten, also when
// several players have the same handle or none.
async function openTinyText(browser) {
  await mustRun("tiny-text-opens-player", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const story = (name) => [name, ...Array(9).fill("a line of a long story")].join("\n");
    event.players = [
      { id: "ok", values: { handle: "Ace", funFact: "Coffee" } },
      { id: "twin1", values: { handle: "Twin", funFact: story("First") } },
      { id: "twin2", values: { handle: "Twin", funFact: story("Second") } },
      { id: "nameless", values: { handle: "", funFact: story("Third") } },
      { id: "unique", values: { handle: "Solo", funFact: story("Fourth") } },
    ];
    event.selectedPlayerId = "ok";
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    const items = page.getByTestId("tiny-text-list").locator("li");
    await items.first().waitFor({ timeout: 5000 });
    const texts = await items.allInnerTexts();
    await items.nth(1).getByRole("button").click({ timeout: 2000 });
    const story2 = page.locator("#funFact");
    await page.waitForTimeout(200);
    const opened = (await story2.inputValue()).startsWith("Second");
    const focused = await story2.evaluate((el) => el === document.activeElement);
    const shown = (await page.getByTestId("card-preview").innerText()).includes("Second");
    const distinct = new Set(texts).size === 4 && texts[0].includes("2") && texts[1].includes("3") &&
      texts[2].includes("4") && texts[3] === "Solo: Fun Fact";
    goal("tiny-text-opens-player", opened && focused && shown && distinct,
      `form opened: ${opened}, cursor in the text: ${focused}, preview shown: ${shown}, list: ${texts.join(" | ")}`);
    await page.context().close();
  });
}

// Fine-tuning in the Template Editor: typing a number must only change that
// number, and quick clicks are undone one by one.
async function fineTuning(browser) {
  await mustRun("editor-typing-is-safe", async () => {
    const page = await open(browser);
    await page.getByRole("button", { name: /Template Editor/ }).click();
    const elements = async () => (await stored(page)).template.elements;
    const count = (await elements()).length;
    await page.getByRole("button", { name: "Rectangle" }).click();
    const input = page.locator("label").filter({ hasText: /^X$/ }).locator("xpath=following-sibling::input");
    await input.fill("205");
    await input.press("End");
    await input.press("Backspace");
    const typed = (await elements()).at(-1);
    const kept = (await elements()).length === count + 1 && typed.x === 20;
    // Arrow keys belong to the field too: up adds one to the number.
    const y = typed.y;
    if (kept) await input.press("ArrowUp");
    const arrow = (await elements()).at(-1);
    const arrows = arrow.x === 21 && arrow.y === y;
    // Outside a field, Delete still removes the selected box.
    if (kept) await input.blur();
    await page.keyboard.press("Delete");
    const deleted = (await elements()).length === count;
    goal("editor-typing-is-safe", kept && arrows && deleted,
      `Backspace in a field keeps the box: ${kept}, arrow keys change the number only: ${arrows}, Delete outside a field removes the box: ${deleted}`);
    // Clicks as fast as they can follow each other.
    const clickTwice = (first, second) => page.evaluate(async (names) => {
      for (const name of names) {
        [...document.querySelectorAll("button")].filter((b) => b.textContent.includes(name) && !b.disabled).at(0).click();
        await new Promise((r) => setTimeout(r, 30));
      }
    }, [first, second]);
    const undo = page.getByRole("button", { name: /Undo/ });
    await clickTwice("Rectangle", "Ellipse");
    await undo.click();
    const shapes = (await elements()).length - count;
    await page.getByRole("button", { name: /Setup/ }).click();
    const fields = (await stored(page)).fields.length;
    await clickTwice("Delete", "Delete");
    await undo.click();
    const removed = fields - (await stored(page)).fields.length;
    goal("editor-undoes-one-click", shapes === 1 && removed === 1,
      `after 2 quick clicks and one undo: ${shapes} of 2 shapes left, ${removed} of 2 fields still deleted`);
    await page.context().close();
  });
}

// Two quick actions are two steps, or one undo takes back too much. A logo is
// not a photo, so a player who only has a logo still counts as missing one.
async function quickImports(browser) {
  await mustRun("imports-undo-separately", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    const logo = `data:image/png;base64,${(await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } }).png().toBuffer()).toString("base64")}`;
    event.fields.push({ id: "team_logo", label: "Team Logo", type: "image" });
    event.players = [
      { id: "1", values: { handle: "Ace", team_logo: logo } }, { id: "2", values: { handle: "Bee", playerPhoto: logo } }];
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    const missing = await page.getByLabel(/Without a photo/).locator("xpath=..").innerText();
    goal("photo-filter-ignores-logos", missing.includes("(1)"), `one of two players has a photo, the other a logo: "${missing.trim()}"`);
    // Both files in one go, as fast as the app can take them.
    await page.evaluate(async () => {
      const send = (text) => {
        const input = document.querySelector("#csv-file");
        const files = new DataTransfer();
        files.items.add(new File([text], "players.csv", { type: "text/csv" }));
        input.files = files.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const until = async (n) => { while (!document.body.innerText.includes(`Players (${n})`)) await new Promise((r) => setTimeout(r, 5)); };
      send("Handle\nCat"); await until(3);
      send("Handle\nDee"); await until(4);
    });
    await page.getByRole("button", { name: /Undo/ }).click();
    const left = (await stored(page)).players.length;
    goal("imports-undo-separately", left === 3, `2 players, then 2 quick imports of 1, then one undo: ${left} players, expected 3`);
    await page.context().close();
  });
}

// The operator is interrupted while typing and clicks something else.
async function typedTextIsKept(browser) {
  await mustRun("typed-text-is-kept", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    event.players = ["Ace", "Bee"].map((handle) => ({ id: handle, values: { handle, location: "Seattle" } }));
    event.selectedPlayerId = "Ace";
    delete event.id; // An event file written or edited by hand may not have one.
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    page.removeAllListeners("dialog");
    let answer = false;
    const asked = [];
    page.on("dialog", (d) => { asked.push(d.type()); return answer ? d.accept() : d.dismiss(); });
    const row = (handle) => page.locator("div.cursor-pointer").filter({ hasText: handle });
    const value = (id) => page.locator(`#${id}`).inputValue();
    const steps = {};
    await row("Ace").click();
    await row("Bee").click();
    steps["no question without changes"] = asked.length === 0 && (await value("handle")) === "Bee";
    await page.locator("#location").fill("Portland");
    await row("Ace").click();
    steps["asks before another player"] = asked.length === 1 && (await value("location")) === "Portland" && (await value("handle")) === "Bee";
    await page.getByRole("button", { name: /Setup/ }).click();
    await page.getByRole("button", { name: /Players & Export/ }).click();
    steps["other tab and back"] = (await value("location")) === "Portland" && (await value("handle")) === "Bee";
    await stored(page);
    await page.close({ runBeforeUnload: true });
    for (let i = 0; i < 20 && !asked.includes("beforeunload"); i++) await new Promise((r) => setTimeout(r, 100));
    steps["asks before closing"] = asked.includes("beforeunload");
    await page.getByRole("button", { name: "Update Player" }).click();
    asked.length = 0;
    answer = true;
    await page.locator("#handle").fill("Newcomer");
    await row("Ace").click();
    steps["discards when told to"] = asked.length === 1 && (await value("handle")) === "Ace";
    // Deleting the player in the form must not swallow the next one typed.
    await page.locator("#location").fill("Nowhere");
    await row("Ace").getByTitle("Delete player").click();
    steps["empty form after deleting"] = (await value("location")) === "";
    await page.locator("#handle").fill("Cat");
    await page.getByRole("button", { name: "Add Player" }).click();
    const players = (await stored(page)).players.map((p) => `${p.values.handle} ${p.values.location}`).join(", ");
    steps["saved"] = players === "Bee Portland, Cat ";
    const failed = Object.keys(steps).filter((k) => !steps[k]);
    goal("typed-text-is-kept", !failed.length, `failed: ${failed.join(", ") || "nothing"}, players: ${players}`);
    await page.context().close();
  });
}

// Half a minute is long: the operator changes tabs, nearly closes the page, or
// sees a mistake and wants to stop.
async function zipInterrupted(browser) {
  await mustRun("zip-can-be-cancelled", async () => {
    const first = await open(browser);
    const event = await stored(first);
    await first.context().close();
    event.exportScale = 1;
    event.players = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, values: { handle: `Player${i + 1}` } }));
    const page = await open(browser, ([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(event)]);
    await stored(page);
    page.removeAllListeners("dialog");
    const asked = [];
    page.on("dialog", (d) => { asked.push(d.type()); d.dismiss().catch(() => {}); });
    let downloads = 0;
    page.on("download", () => downloads++);
    const exportAll = page.getByRole("button", { name: /Export All Cards/ });
    await exportAll.click();
    await page.getByRole("button", { name: /Setup/ }).click();
    const progress = page.getByText(/Exporting \d+ of 40/);
    const visible = await progress.waitFor({ timeout: 2000 }).then(() => true, () => false);
    await page.close({ runBeforeUnload: true });
    for (let i = 0; i < 20 && !asked.length && !page.isClosed(); i++) await new Promise((r) => setTimeout(r, 50));
    goal("zip-close-asks", asked.includes("beforeunload"), `asked before closing during an export: ${asked.includes("beforeunload")}`);
    await page.getByRole("button", { name: "Cancel export" }).click();
    await progress.waitFor({ state: "detached", timeout: 5000 });
    await page.getByRole("button", { name: /Players & Export/ }).click();
    const again = await exportAll.isEnabled();
    await page.waitForTimeout(1000);
    const stopped = downloads === 0;
    // A cancelled export must not get in the way of the next one.
    const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), exportAll.click()]);
    const files = Object.keys((await JSZip.loadAsync(await readFile(await d.path()))).files).length;
    asked.length = 0;
    await exportAll.waitFor();
    await page.close({ runBeforeUnload: true });
    for (let i = 0; i < 40 && !page.isClosed(); i++) await new Promise((r) => setTimeout(r, 50));
    goal("zip-can-be-cancelled", visible && again && stopped && files === 40 && page.isClosed(),
      `progress seen on another tab: ${visible}, no file after cancelling: ${stopped}, next export: ${files}/40 cards, closes freely afterwards: ${page.isClosed()}`);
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
    // While the ZIP is made, note what the button says, then leave the tab and come back.
    await page.evaluate(() => {
      window.progressTexts = new Set();
      setInterval(() => document.querySelectorAll("button").forEach((b) => {
        if (/^Exporting \d+ of \d+/.test(b.textContent)) window.progressTexts.add(b.textContent);
      }), 20);
    });
    const started = Date.now();
    const zipping = download(/Export All Cards/);
    zipping.catch(() => {}); // Reported where it is awaited below.
    await page.getByRole("button", { name: /^Exporting/ }).waitFor();
    // Inside the page, because the small export here can end before two real clicks do.
    const afterSwitch = await page.evaluate(async () => {
      const find = (text) => [...document.querySelectorAll("button")].find((b) => text.test(b.textContent));
      const tick = () => new Promise((r) => setTimeout(r, 0));
      find(/Setup/).click();
      await tick();
      const left = !find(/Export Current Card/);
      find(/Players & Export/).click();
      await tick();
      const button = find(/Export All Cards|^Exporting|^Creating/);
      return { left, text: button.textContent, enabled: !button.disabled };
    });
    const zip = await JSZip.loadAsync(await zipping);
    const steps = await page.evaluate(() => [...window.progressTexts]);
    goal("zip-shows-progress", steps.length >= 3 && afterSwitch.left && !afterSwitch.enabled,
      `${steps.length} progress steps seen (${steps.at(-1) ?? "none"}), after leaving the tab and coming back: "${afterSwitch.text}", second export possible: ${afterSwitch.enabled}`);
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
    // The card is 500x700. The choice of size must also survive a reload.
    const size = async (b) => { const m = await sharp(b).metadata(); return `${m.width}x${m.height}`; };
    const before = await size(zipped);
    const choice = page.getByLabel("PNG size");
    if (!(await choice.count())) goal("export-size-choice", false, `always ${before}, no choice offered`);
    else {
      await choice.selectOption({ label: "500 × 700 (same as the design)" });
      await stored(page);
      await page.reload();
      await page.getByRole("button", { name: /Players & Export/ }).click();
      const one = await size(await download(/Export Current Card/));
      const small = await JSZip.loadAsync(await download(/Export All Cards/));
      const all = await size(await small.file("Player1.png").async("nodebuffer"));
      goal("export-size-choice", before === "1000x1400" && one === "500x700" && all === "500x700",
        `default ${before}, after choosing the design's size: single ${one}, ZIP ${all}`);
    }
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
  await Promise.all([spreadsheets(browser, fx), correctedSpreadsheet(browser, fx), correctedHandle(browser, fx), smallLaptop(browser, fx), logoBeforePhoto(browser, fx), cardSize(browser), lockedBox(browser), cardSizeAndBack(browser), boxNames(browser), sameFieldNames(browser), oddEventFiles(browser), previewTab(browser), lastSaved(browser), damagedEvent(browser), textInMiddle(browser), photosSurviveReload(browser, fx),
    storageFull(browser, fx),
    designAssets(browser, fx), fieldsFromDesign(browser, fx), sampleTextCovered(browser), boxStyles(browser, fx), textSizes(browser, fx), longTextFits(browser), lowBoxes(browser), openTinyText(browser), typedTextIsKept(browser), quickImports(browser), fineTuning(browser), zipInterrupted(browser), zipMatchesPreview(browser, fx)]);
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
