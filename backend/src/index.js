import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import express from "express";
import {
  getJuzNumber,
  JUZ_STARTS,
  PAGE_STARTS,
  RECITERS,
  RUB_EL_HIZB_STARTS,
  SURA_METADATA,
  TRANSLATIONS,
} from "./data.js";

const backendDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const projectDirectory = path.resolve(backendDirectory, "..");
const databasePath = path.join(projectDirectory, "data", "quran.sqlite");
const audioDirectory = path.join(
  projectDirectory,
  "data",
  "audio",
  "recitations",
);
const translationAudioDirectory = path.join(
  projectDirectory,
  "data",
  "audio",
  "translations",
);
const port = Number(process.env.PORT || 3001);

if (!fs.existsSync(databasePath)) {
  throw new Error(`Quran database not found: ${databasePath}`);
}

const db = new Database(databasePath);
const translationsById = new Map(
  TRANSLATIONS.map((translation) => [translation.id, translation]),
);
const translationTables = new Set(
  db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map(({ name }) => name),
);
const editions = new Set([
  "quran_text_simple",
  "quran_text_simple_clean",
  "quran_text_simple_min",
  "quran_text_simple_plain",
  "quran_text_uthmani",
  "quran_text_uthmani_min",
]);

function seedPageBounds() {
  if (PAGE_STARTS.length !== 604) {
    throw new Error(
      `Expected 604 Madinah page starts, got ${PAGE_STARTS.length}`,
    );
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS quran_pages (
      page INTEGER PRIMARY KEY,
      start_sura INTEGER NOT NULL,
      start_aya INTEGER NOT NULL,
      end_sura INTEGER NOT NULL,
      end_aya INTEGER NOT NULL,
      start_index INTEGER NOT NULL,
      end_index INTEGER NOT NULL
    )
  `);

  const existing = db
    .prepare("SELECT COUNT(*) AS count FROM quran_pages")
    .get().count;
  if (existing === 604) {
    return;
  }
  if (existing !== 0) {
    throw new Error(`quran_pages contains ${existing} rows; expected 0 or 604`);
  }

  const verseAt = db.prepare(
    'SELECT "index" AS verseIndex, sura, aya FROM quran_text_uthmani WHERE sura = ? AND aya = ?',
  );
  const finalVerse = db
    .prepare(
      'SELECT "index" AS verseIndex, sura, aya FROM quran_text_uthmani ORDER BY "index" DESC LIMIT 1',
    )
    .get();
  const pageRows = [];

  for (let index = 0; index < PAGE_STARTS.length; index += 1) {
    const start = PAGE_STARTS[index];
    const nextStart = PAGE_STARTS[index + 1];
    const startVerse = verseAt.get(start.sura, start.aya);
    if (!startVerse) {
      throw new Error(`Missing page start verse ${start.sura}:${start.aya}`);
    }

    let endVerse = finalVerse;
    if (nextStart) {
      const nextVerse = verseAt.get(nextStart.sura, nextStart.aya);
      if (!nextVerse) {
        throw new Error(
          `Missing page start verse ${nextStart.sura}:${nextStart.aya}`,
        );
      }
      endVerse = db
        .prepare(
          'SELECT "index" AS verseIndex, sura, aya FROM quran_text_uthmani WHERE "index" = ?',
        )
        .get(nextVerse.verseIndex - 1);
      if (!endVerse) {
        throw new Error(`Cannot determine the end of page ${index + 1}`);
      }
    }

    pageRows.push({
      page: index + 1,
      startSura: startVerse.sura,
      startAya: startVerse.aya,
      endSura: endVerse.sura,
      endAya: endVerse.aya,
      startIndex: startVerse.verseIndex,
      endIndex: endVerse.verseIndex,
    });
  }

  const insertPage = db.prepare(`
    INSERT INTO quran_pages
      (page, start_sura, start_aya, end_sura, end_aya, start_index, end_index)
    VALUES
      (@page, @startSura, @startAya, @endSura, @endAya, @startIndex, @endIndex)
  `);
  db.transaction((rows) => {
    for (const row of rows) {
      insertPage.run(row);
    }
  })(pageRows);
}

seedPageBounds();

const reciters = fs.existsSync(audioDirectory)
  ? fs
      .readdirSync(audioDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const reciterId = entry.name.replace(/_\d+kbps$/i, "");
        return {
          id: entry.name,
          name: RECITERS[reciterId] || { ltr: reciterId, rtl: reciterId },
        };
      })
  : [];

const app = express();
app.disable("x-powered-by");

function positiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return null;
  }
  return parsed;
}

function nonNegativeInteger(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function selectedEdition(value) {
  return editions.has(value) ? value : null;
}

function selectedTranslation(value) {
  const translation = translationsById.get(value || "fa.fooladvand");
  return translation && translationTables.has(translation.tableName)
    ? translation
    : null;
}

function normalizeArabic(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/ٱ/g, "ا");
}

function normalizeSearchText(text) {
  return normalizeArabic(text).toLowerCase();
}

db.function(
  "normalize_search_text",
  { deterministic: true },
  normalizeSearchText,
);

function hasBasmalaAya(sura) {
  return sura !== 1 && sura !== 9;
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/suras", (_request, response) => {
  const chapters = db
    .prepare(
      `
    SELECT sura AS number, MIN("index") AS startVerseIndex, COUNT(*) AS ayaCount
    FROM quran_text_uthmani
    GROUP BY sura
    ORDER BY sura
  `,
    )
    .all();

  response.json(
    chapters.map((chapter) => {
      const metadata = SURA_METADATA[chapter.number - 1];
      if (
        !metadata ||
        metadata.number !== chapter.number ||
        metadata.startVerseIndex !== chapter.startVerseIndex ||
        metadata.ayaCount !== chapter.ayaCount
      ) {
        throw new Error(`Sura metadata mismatch for sura ${chapter.number}.`);
      }
      return metadata;
    }),
  );
});

app.get("/api/juz", (_request, response) => {
  response.json(
    JUZ_STARTS.map(({ sura, aya }, index) => ({
      number: index + 1,
      startSura: sura,
      startAya: aya,
    })),
  );
});

app.get("/api/hezb", (_request, response) => {
  response.json(
    RUB_EL_HIZB_STARTS.map(({ sura, aya }, index) => ({
      number: index + 1,
      hizb: Math.floor(index / 4) + 1,
      quarter: index % 4,
      startSura: sura,
      startAya: aya,
    })),
  );
});

app.get("/api/translations", (_request, response) => {
  response.json(
    TRANSLATIONS.map(({ tableName, ...translation }) => ({
      ...translation,
      available: translationTables.has(tableName),
    })),
  );
});

app.get("/api/search", (request, response) => {
  const query =
    typeof request.query.q === "string" ? request.query.q.trim() : "";
  const page =
    request.query.page === undefined
      ? 1
      : positiveInteger(request.query.page, "page");
  const pageSize =
    request.query.pageSize === undefined
      ? request.query.page === undefined
        ? 50
        : 20
      : positiveInteger(request.query.pageSize, "pageSize");
  const offset =
    page && pageSize ? (page - 1) * pageSize : Number.POSITIVE_INFINITY;
  const edition = selectedEdition(
    request.query.edition || "quran_text_uthmani",
  );
  const translation = selectedTranslation(request.query.translation);
  const normalizedQuery = normalizeSearchText(query);

  if (
    !normalizedQuery ||
    normalizedQuery.length > 120 ||
    !edition ||
    !translation ||
    !page ||
    !pageSize ||
    pageSize > 50 ||
    !Number.isSafeInteger(offset)
  ) {
    response.status(400).json({
      error:
        "Provide a search term of at most 120 characters, valid editions, and a valid page.",
    });
    return;
  }

  const searchFrom = `
    FROM quran_text_uthmani AS base
    JOIN ${edition} AS edition ON edition."index" = base."index"
    LEFT JOIN ${translation.tableName} AS translation
      ON translation.sura = base.sura AND translation.aya = base.aya
    JOIN quran_pages AS page
      ON base."index" BETWEEN page.start_index AND page.end_index
    WHERE instr(normalize_search_text(edition.text), ?) > 0
      OR instr(normalize_search_text(COALESCE(translation.text, '')), ?) > 0
  `;
  const totals = db
    .prepare(
      `
    SELECT COUNT(*) AS totalResults,
      COUNT(DISTINCT base.sura || ':' || base.aya) AS totalAyas
    ${searchFrom}
  `,
    )
    .get(normalizedQuery, normalizedQuery);
  const results = db
    .prepare(
      `
    SELECT base.sura, base.aya, page.page,
      edition.text AS text, translation.text AS translation
    ${searchFrom}
    ORDER BY base."index"
    LIMIT ? OFFSET ?
  `,
    )
    .all(normalizedQuery, normalizedQuery, pageSize, offset);

  response.json({
    results,
    totalResults: totals.totalResults,
    totalAyas: totals.totalAyas,
    page,
    pageSize,
  });
});

app.get("/api/pages/:page", (request, response) => {
  const page = positiveInteger(request.params.page, "page");
  if (!page || page > 604) {
    response.status(400).json({ error: "Page must be between 1 and 604." });
    return;
  }

  const bounds = db
    .prepare(
      `
    SELECT page, start_sura AS startSura,
      start_aya AS startAya,
      end_sura AS endSura, end_aya AS endAya
    FROM quran_pages
    WHERE page = ?
  `,
    )
    .get(page);

  response.json(bounds);
});

app.get("/api/reader", (request, response) => {
  const sura = positiveInteger(request.query.sura, "sura");
  const aya = nonNegativeInteger(request.query.aya);
  const edition = selectedEdition(
    request.query.edition || "quran_text_uthmani",
  );
  const translation = selectedTranslation(request.query.translation);

  if (
    !sura ||
    sura > 114 ||
    aya === null ||
    !edition ||
    !translation ||
    (aya === 0 && !hasBasmalaAya(sura))
  ) {
    response
      .status(400)
      .json({
        error: "Provide a valid sura, aya, text edition, and available translation.",
      });
    return;
  }

  const verseAya = aya === 0 ? 1 : aya;
  const currentVerse = db
    .prepare(
      'SELECT "index" AS verseIndex FROM quran_text_uthmani WHERE sura = ? AND aya = ?',
    )
    .get(sura, verseAya);
  if (!currentVerse) {
    response.status(404).json({ error: "Verse not found." });
    return;
  }

  const page = db
    .prepare(
      `
    SELECT page, start_sura AS startSura, start_aya AS startAya,
      end_sura AS endSura, end_aya AS endAya, start_index AS startIndex, end_index AS endIndex
    FROM quran_pages
    WHERE start_index <= ? AND end_index >= ?
  `,
    )
    .get(currentVerse.verseIndex, currentVerse.verseIndex);

  const basmala = db
    .prepare(`SELECT text FROM ${edition} WHERE sura = 1 AND aya = 1`)
    .get().text;
  const basmalaTranslation = db
    .prepare(
      `SELECT text FROM ${translation.tableName} WHERE sura = 1 AND aya = 1`,
    )
    .get().text;
  const verses = db
    .prepare(
      `
    SELECT base.sura, base.aya, edition.text AS text, translation.text AS translation
    FROM quran_text_uthmani AS base
    JOIN ${edition} AS edition ON edition."index" = base."index"
    LEFT JOIN ${translation.tableName} AS translation
      ON translation.sura = base.sura AND translation.aya = base.aya
    WHERE base."index" BETWEEN ? AND ?
    ORDER BY base."index"
  `,
    )
    .all(page.startIndex, page.endIndex);
  const displayVerses = [];
  for (const verse of verses) {
    if (verse.aya !== 1 || verse.sura === 1 || verse.sura === 9) {
      displayVerses.push(verse);
      continue;
    }

    const words = verse.text.trim().split(/\s+/);
    const sourceBasmala = words.slice(0, 4).join(" ");
    if (normalizeArabic(sourceBasmala) !== normalizeArabic(basmala)) {
      throw new Error(
        `Unexpected basmala text in ${edition} at ${verse.sura}:1`,
      );
    }

    displayVerses.push({
      sura: verse.sura,
      aya: 0,
      text: basmala,
      translation: basmalaTranslation,
    });
    displayVerses.push({
      ...verse,
      text: words.slice(4).join(" "),
    });
  }

  response.json({
    page: {
      number: page.page,
      start: { sura: page.startSura, aya: page.startAya },
      end: { sura: page.endSura, aya: page.endAya },
    },
    translationId: translation.id,
    current: { sura, aya: verseAya, juz: getJuzNumber(sura, verseAya) },
    verses: displayVerses,
  });
});

app.get("/api/reciters", (_request, response) => {
  response.json(reciters);
});

app.get("/api/audio/:sura/:aya", (request, response) => {
  const sura = positiveInteger(request.params.sura, "sura");
  const aya = nonNegativeInteger(request.params.aya);
  const reciter =
    reciters.find((item) => item.id === request.query.reciter) || reciters[0];

  if (
    !sura ||
    sura > 114 ||
    aya === null ||
    !reciter ||
    (aya === 0 && !hasBasmalaAya(sura))
  ) {
    response.status(400).json({ error: "Invalid audio request." });
    return;
  }

  const audioSura = aya === 0 ? 1 : sura;
  const audioAya = aya === 0 ? 1 : aya;
  const audioPath = path.join(
    audioDirectory,
    reciter.id,
    `${String(audioSura).padStart(3, "0")}${String(audioAya).padStart(3, "0")}.mp3`,
  );
  if (!fs.existsSync(audioPath)) {
    response
      .status(404)
      .json({ error: "Audio file not found for this verse." });
    return;
  }

  response.sendFile(audioPath);
});

app.get("/api/translation-audio/:sura/:aya", (request, response) => {
  const sura = positiveInteger(request.params.sura, "sura");
  const aya = nonNegativeInteger(request.params.aya);
  const translation = translationsById.get(
    request.query.translation || "fa.fooladvand",
  );

  if (
    !sura ||
    sura > 114 ||
    aya === null ||
    !translation ||
    !translation.hasAudio ||
    (aya === 0 && !hasBasmalaAya(sura))
  ) {
    response.status(400).json({ error: "Invalid translation audio request." });
    return;
  }

  const audioSura = aya === 0 ? 1 : sura;
  const audioAya = aya === 0 ? 1 : aya;
  const audioPath = path.join(
    translationAudioDirectory,
    translation.id,
    `${String(audioSura).padStart(3, "0")}${String(audioAya).padStart(3, "0")}.mp3`,
  );
  if (!fs.existsSync(audioPath)) {
    response
      .status(404)
      .json({ error: "Translation audio file not found for this verse." });
    return;
  }

  response.sendFile(audioPath);
});

const clientBuild = path.join(projectDirectory, "dist");
if (fs.existsSync(clientBuild)) {
  app.use(express.static(clientBuild));
  app.get("*", (_request, response) => {
    response.sendFile(path.join(clientBuild, "index.html"));
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`Quran API listening at http://127.0.0.1:${port}`);
});
