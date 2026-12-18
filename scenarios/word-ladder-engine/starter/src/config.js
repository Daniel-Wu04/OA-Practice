'use strict';

const path = require('path');

/** Folder that holds the dictionary files. */
const DATA_DIR = path.join(__dirname, '..', 'data');

/** Dictionaries that ship with the project, by short name. */
const DICTIONARIES = Object.freeze({
  small: 'small.txt',
  large: 'large.txt',
});

const DEFAULT_DICTIONARY = 'small';

/**
 * Turns a dictionary name ("small", "large") or a file path into a path.
 *
 * @param {string} [nameOrPath]
 * @returns {string}
 */
function resolveDictionaryPath(nameOrPath = DEFAULT_DICTIONARY) {
  if (Object.prototype.hasOwnProperty.call(DICTIONARIES, nameOrPath)) {
    return path.join(DATA_DIR, DICTIONARIES[nameOrPath]);
  }
  return path.resolve(nameOrPath);
}

module.exports = { DATA_DIR, DICTIONARIES, DEFAULT_DICTIONARY, resolveDictionaryPath };
