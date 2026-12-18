'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeWord, isValidWord } = require('./words');

const COMMENT_MARKER = '#';

/**
 * Splits dictionary text into entries: one per line, with surrounding
 * whitespace removed. Blank lines and comment lines (starting with '#')
 * are dropped. Entries are returned as written; the Dictionary decides
 * which of them are words.
 *
 * @param {string} text
 * @returns {string[]}
 */
function parseDictionaryText(text) {
  const entries = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith(COMMENT_MARKER)) {
      continue;
    }
    entries.push(line);
  }
  return entries;
}

/**
 * A set of words for the ladder game. Words are stored in lower case;
 * lookups ignore case and surrounding whitespace.
 */
class Dictionary {
  /**
   * @param {Iterable<string>} entries  Words in any case. Entries that are not
   *   made only of letters are skipped and counted in `skipped`. Duplicates
   *   are kept once.
   * @param {{ source?: string }} [options]
   */
  constructor(entries = [], { source = null } = {}) {
    this.source = source;
    this.skipped = 0;
    this._words = new Set();
    this._byLength = new Map();

    for (const entry of entries) {
      this._add(entry);
    }
    for (const list of this._byLength.values()) {
      list.sort();
    }
  }

  /**
   * Builds a dictionary from text in the dictionary file format.
   *
   * @param {string} text
   * @param {{ source?: string }} [options]
   * @returns {Dictionary}
   */
  static fromText(text, options) {
    return new Dictionary(parseDictionaryText(text), options);
  }

  /**
   * Reads a dictionary file (UTF-8, one word per line).
   *
   * @param {string} filePath
   * @returns {Dictionary}
   */
  static fromFile(filePath) {
    const text = fs.readFileSync(filePath, 'utf8');
    return Dictionary.fromText(text, { source: path.basename(filePath) });
  }

  /** Number of distinct words. */
  get size() {
    return this._words.size;
  }

  /**
   * True when the word is in the dictionary. Case and surrounding whitespace
   * are ignored.
   *
   * @param {string} word
   * @returns {boolean}
   */
  has(word) {
    if (typeof word !== 'string') {
      return false;
    }
    return this._words.has(normalizeWord(word));
  }

  /**
   * The words with the given number of letters, in alphabetical order.
   * Returns a new array; changing it does not change the dictionary.
   *
   * @param {number} length
   * @returns {string[]}
   */
  wordsOfLength(length) {
    const list = this._byLength.get(length);
    return list ? list.slice() : [];
  }

  /**
   * The word lengths present in the dictionary, shortest first.
   *
   * @returns {number[]}
   */
  lengths() {
    return [...this._byLength.keys()].sort((a, b) => a - b);
  }

  /** Iterates over the words in the order they were added. */
  [Symbol.iterator]() {
    return this._words.values();
  }

  _add(entry) {
    const word = normalizeWord(entry);
    if (!isValidWord(word)) {
      this.skipped += 1;
      return;
    }
    if (this._words.has(word)) {
      return;
    }
    this._words.add(word);
    if (!this._byLength.has(word.length)) {
      this._byLength.set(word.length, []);
    }
    this._byLength.get(word.length).push(word);
  }
}

module.exports = { Dictionary, parseDictionaryText };
