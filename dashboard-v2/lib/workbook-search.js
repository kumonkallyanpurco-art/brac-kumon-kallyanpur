const HEADER_TERMS = [
  "student", "employee", "name", "id", "date", "month", "year", "amount",
  "salary", "fee", "status", "subject", "level", "attendance", "leave",
  "payment", "class", "time", "remarks", "category", "type", "due", "paid",
  "balance", "royalty", "income", "expense", "present", "absent", "voucher",
  "নাম", "আইডি", "তারিখ", "মাস", "বছর", "পরিমাণ", "বেতন", "ফি", "অবস্থা",
  "বিষয়", "বিষয়", "লেভেল", "উপস্থিতি", "ছুটি", "পেমেন্ট", "সময়", "সময়",
  "বকেয়া", "বকেয়া", "জমা", "খরচ"
];

const STOPWORDS = new Set([
  "a", "an", "the", "of", "for", "to", "in", "on", "at", "and", "or", "is",
  "are", "was", "were", "what", "which", "who", "whom", "where", "when",
  "how", "please", "show", "list", "tell", "give", "me", "my", "all", "every",
  "details", "detail", "data", "record", "records", "information", "info",
  "today", "tomorrow", "yesterday", "this", "that", "these", "those", "now",
  "current", "currently", "total", "sum", "koto", "koyta", "koyjon", "kotojon",
  "ache", "ase", "aseche", "dekhao", "dekhaw", "bolo", "bolen", "dao", "den",
  "amar", "amr", "ami", "apni", "tumi", "tar", "or", "er", "r", "ta", "ke",
  "kar", "kara", "kader", "ki", "shob", "sob", "aj", "ajke", "kal", "kalke",
  "মোট", "সব", "কত", "কয়", "কয়", "কতজন", "কয়জন", "দেখাও", "দেখান", "দাও",
  "দিন", "বলো", "বলেন", "আমার", "আমরা", "আমি", "আপনি", "তুমি", "তার", "এর",
  "কে", "কার", "কারা", "কাদের", "কি", "কী", "আজ", "এখন", "এই", "আগামীকাল",
  "গতকাল", "দয়া", "দয়া", "করে", "তথ্য", "বিস্তারিত"
]);

const clean = (value) => String(value ?? "").trim();

function queryTokens(message, normalize) {
  const raw = String(message ?? "").toLowerCase().normalize("NFKC")
    .match(/[a-z0-9\u0980-\u09ff]+/g) || [];
  return [...new Set(raw.map(normalize).filter((token) =>
    token && token.length > 1 && !STOPWORDS.has(token)
  ))];
}

export function rangeStartRow(range) {
  const match = String(range || "").match(/^[A-Z]+\$?(\d+):/i);
  return match ? Math.max(0, Number(match[1]) - 1) : 0;
}

export function findWorkbookHeaderRow(rows, normalize) {
  let bestIndex = -1;
  let bestScore = 1;
  const limit = Math.min(Array.isArray(rows) ? rows.length : 0, 60);
  for (let i = 0; i < limit; i++) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    if (row.filter((value) => clean(value)).length < 3) continue;
    const score = row.reduce((total, value) => {
      const cell = normalize(value);
      return total + (cell && HEADER_TERMS.some((term) => cell.includes(normalize(term))) ? 1 : 0);
    }, 0);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Search matching rows across every supplied workbook/sheet.
 * Workbook cell values stay in the server process; callers decide what to return
 * to the authenticated user. This function never calls an external AI service.
 */
export function searchWorkbookRows(books, message, normalize, limit = 8) {
  const normalizeText = typeof normalize === "function"
    ? (value) => normalize(value)
    : (value) => clean(value).toLowerCase().normalize("NFKC").replace(/[^a-z0-9\u0980-\u09ff]/g, "");
  const tokens = queryTokens(message, normalizeText);
  if (!tokens.length || !Array.isArray(books)) return [];

  const matches = [];
  for (const book of books) {
    for (const sheet of (book?.sheets || [])) {
      const rows = Array.isArray(sheet?.rows) ? sheet.rows : [];
      const headerAt = findWorkbookHeaderRow(rows, normalizeText);
      if (headerAt < 0) continue;

      const rawHeaders = rows[headerAt] || [];
      const headers = rawHeaders.map((value, index) => clean(value) || ("Column " + (index + 1)));
      const headerText = normalizeText(headers.join(" "));
      const sheetText = normalizeText(sheet.name || "");
      const bookText = normalizeText(book.title || book.key || "");
      const headerHits = tokens.filter((token) => headerText.includes(token));
      const sheetHits = tokens.filter((token) => sheetText.includes(token));
      const bookHits = tokens.filter((token) => bookText.includes(token));

      for (let index = headerAt + 1; index < rows.length; index++) {
        const row = Array.isArray(rows[index]) ? rows[index] : [];
        if (!row.some((value) => clean(value))) continue;
        const rowText = normalizeText(row.map(clean).join(" "));
        const rowHits = tokens.filter((token) => rowText.includes(token));

        const relevant = rowHits.length > 0 ||
          headerHits.length >= 2 ||
          (headerHits.length >= 1 && (sheetHits.length >= 1 || bookHits.length >= 1)) ||
          (tokens.length === 1 && (sheetHits.length >= 1 || headerHits.length >= 1));
        if (!relevant) continue;

        const record = {};
        headers.forEach((header, column) => {
          const value = clean(row[column]);
          if (value) record[header] = value;
        });
        if (!Object.keys(record).length) continue;

        matches.push({
          book: book.key || "",
          title: book.title || book.key || "Excel",
          sheet: sheet.name || "Sheet",
          rowNumber: rangeStartRow(sheet.range) + index + 1,
          record,
          score: rowHits.length * 3 + headerHits.length * 1.25 + sheetHits.length * 0.75,
          rowHitCount: rowHits.length
        });
      }
    }
  }

  matches.sort((a, b) =>
    b.score - a.score ||
    b.rowHitCount - a.rowHitCount ||
    a.title.localeCompare(b.title) ||
    a.sheet.localeCompare(b.sheet) ||
    a.rowNumber - b.rowNumber
  );
  return matches.slice(0, Math.max(1, Math.min(Number(limit) || 8, 20)));
}
