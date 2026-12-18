// Text helpers shared by catalogue search, catalogue writes and the watchlist.

// "  The   MATRIX " -> "the matrix", so a search ignores letter case and stray spaces.
function normaliseForSearch(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

// " sci-FI" -> "Sci-fi". Genres are stored with one leading capital letter.
function normaliseGenre(name) {
  const lower = name.trim().toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

// Alphabetical order by title, ignoring letter case and accents.
function compareTitles(a, b) {
  return a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
}

// Optional free text (notes, reviews): trimmed, and stored as null when empty.
function cleanText(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

module.exports = { normaliseForSearch, normaliseGenre, compareTitles, cleanText };
