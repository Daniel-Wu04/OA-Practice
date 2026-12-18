#!/usr/bin/env node
'use strict';

const readline = require('readline');
const { Dictionary } = require('./dictionary');
const { validateLadder } = require('./moves');
const { solveLadder } = require('./solver');
const { LadderGame } = require('./game');
const { formatLadder, describeMoveError, formatGameStatus } = require('./format');
const { resolveDictionaryPath, DEFAULT_DICTIONARY } = require('./config');

const USAGE = `Usage: node src/cli.js <command> [args] [--dict <small|large|path>]

Commands:
  solve <start> <target>   Print the shortest ladder between two words
  check <word> <word>...   Check that a ladder is valid
  play <start> <target>    Play a puzzle in the terminal
  info                     Show how many words the dictionary holds`;

/**
 * Splits argv into positional arguments and the --dict option.
 *
 * @param {string[]} argv
 * @returns {{ positional: string[], dict: string }}
 */
function parseArgs(argv) {
  const positional = [];
  let dict = DEFAULT_DICTIONARY;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dict') {
      dict = argv[i + 1];
      i += 1;
    } else {
      positional.push(argv[i]);
    }
  }
  return { positional, dict };
}

function loadDictionary(name) {
  return Dictionary.fromFile(resolveDictionaryPath(name));
}

function runSolve(dictionary, [start, target]) {
  if (!start || !target) {
    throw new Error('solve needs a start word and a target word');
  }
  const ladder = solveLadder(dictionary, start, target);
  if (!ladder) {
    console.log(`No ladder from "${start}" to "${target}".`);
    return 1;
  }
  console.log(formatLadder(ladder));
  console.log(`${ladder.length - 1} moves`);
  return 0;
}

function runCheck(dictionary, ladder) {
  const result = validateLadder(dictionary, ladder);
  if (result.valid) {
    console.log(`Valid ladder: ${formatLadder(ladder)}`);
    return 0;
  }
  const from = ladder[result.step - 1] || '';
  const to = ladder[result.step] || '';
  console.log(`Invalid at step ${result.step}: ${describeMoveError(result.reason, from, to)}`);
  return 1;
}

function runInfo(dictionary) {
  console.log(`${dictionary.source}: ${dictionary.size} words (${dictionary.skipped} entries skipped)`);
  for (const length of dictionary.lengths()) {
    console.log(`  ${length} letters: ${dictionary.wordsOfLength(length).length}`);
  }
  return 0;
}

function runPlay(dictionary, [start, target]) {
  const game = new LadderGame(dictionary, start, target);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(formatGameStatus(game));
  console.log('Type a word, "undo", "hint" or "quit".');
  rl.setPrompt(`${game.current}> `);
  rl.prompt();

  return new Promise((resolve) => {
    rl.on('line', (line) => {
      const input = line.trim();
      if (input === 'quit') {
        rl.close();
        return;
      }
      if (input === 'undo') {
        game.undo();
      } else if (input === 'hint') {
        console.log(`Try: ${game.hint() || '(no hint available)'}`);
      } else if (input !== '') {
        const result = game.play(input);
        if (!result.valid) {
          console.log(describeMoveError(result.reason, game.current, input));
        }
      }
      console.log(formatGameStatus(game));
      if (game.solved) {
        rl.close();
        return;
      }
      rl.setPrompt(`${game.current}> `);
      rl.prompt();
    });
    rl.on('close', () => resolve(game.solved ? 0 : 1));
  });
}

async function main(argv) {
  const [command, ...rest] = argv;
  const { positional, dict } = parseArgs(rest);
  if (!command || command === 'help' || command === '--help') {
    console.log(USAGE);
    return 0;
  }

  const dictionary = loadDictionary(dict);
  switch (command) {
    case 'solve':
      return runSolve(dictionary, positional);
    case 'check':
      return runCheck(dictionary, positional);
    case 'play':
      return runPlay(dictionary, positional);
    case 'info':
      return runInfo(dictionary);
    default:
      console.error(`Unknown command "${command}".\n\n${USAGE}`);
      return 2;
  }
}

if (require.main === module) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = { main, parseArgs };
