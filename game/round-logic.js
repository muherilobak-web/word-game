// Round logic for WORDLOCK: the seeded random generator, round word selection,
// score / key / turn tracking, dial checks, locking, failing, points and rank.
// All randomness in the game flows through createSeededRandom, so the same seed
// always builds the same round and the same scenes.

import { WORD_BANK, isKnownWord } from "./word-bank.js";

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const ROUND_LENGTHS = [3, 4, 4, 5, 5];
export const TURNS_PER_LETTER = 6;
export const POINTS_PER_LETTER = 50;
export const POINTS_PER_TURN_LEFT = 5;
export const HINT_COST = 10;
export const MAX_HINTS_PER_WORD = 2;
export const STARTING_KEYS = 3;
export const LOW_TURNS_WARNING = 5;

// Small deterministic generator: one number is the whole state. Each step
// multiplies the state by a large odd constant, adds another constant, keeps
// only the lowest 32 bits, and returns a fraction taken from the top bits.
export function createSeededRandom(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 16) / 65536;
  };
}

// Fisher-Yates shuffle from the end of the list towards the start, swapping
// each item with an earlier one chosen by the seeded generator.
export function seededShuffle(list, random) {
  const items = list.slice();
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const held = items[i];
    items[i] = items[j];
    items[j] = held;
  }
  return items;
}

// Pick the five round words: one of each length in ROUND_LENGTHS, no repeats
// inside a round, drawn from a seeded shuffle of each length group.
export function pickRoundWords(random) {
  return ROUND_LENGTHS.map((length) => {
    const shuffled = seededShuffle(WORD_BANK[length], random);
    return shuffled[0];
  });
}

function shiftLetter(letter, steps) {
  const index = ALPHABET.indexOf(letter);
  const next = (index + steps + ALPHABET.length * 4) % ALPHABET.length;
  return ALPHABET[next];
}

// Scramble a target word: every letter moves 1 to 4 steps in a random
// direction, so no letter starts correct. Re-roll while the scrambled row
// happens to spell a known word.
export function scrambleWord(target, random) {
  let letters;
  do {
    letters = target.split("").map((letter) => {
      const steps = 1 + Math.floor(random() * 4);
      const direction = random() < 0.5 ? -1 : 1;
      return shiftLetter(letter, steps * direction);
    });
  } while (isKnownWord(letters.join("")));
  return letters;
}

export function turnsForWord(length) {
  return TURNS_PER_LETTER * length;
}

export function pointsForLock(length, turnsLeft) {
  return POINTS_PER_LETTER * length + POINTS_PER_TURN_LEFT * turnsLeft;
}

export function rankForScore(score) {
  if (score >= 1000) return "Master Locksmith";
  if (score >= 600) return "Skilled Locksmith";
  return "Apprentice Locksmith";
}

export function countCorrect(letters, target) {
  let count = 0;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i] === target[i]) count++;
  }
  return count;
}

// A fresh round state. `random` must be a seeded generator from this module.
export function createRound(random) {
  const words = pickRoundWords(random);
  const state = {
    words,
    wordIndex: 0,
    score: 0,
    keys: STARTING_KEYS,
    hintsUsed: 0,
    lockedWords: [],
    failedWords: [],
    phase: "playing", // "playing" | "word-locked" | "word-failed" | "complete" | "out-of-keys"
    endTitle: "",
    message: "Turn the dials to match the clue.",
    turnsLeft: 0,
    letters: [],
    hintLocked: [],
    selectedDial: 0,
    correctCount: 0,
    lastPoints: 0,
  };
  startWord(state, random);
  return state;
}

// Set up the current word: fresh scramble, full turn budget, no hints used.
export function startWord(state, random) {
  const entry = state.words[state.wordIndex];
  state.letters = scrambleWord(entry.word, random);
  state.hintLocked = entry.word.split("").map(() => false);
  state.turnsLeft = turnsForWord(entry.word.length);
  state.selectedDial = 0;
  state.correctCount = countCorrect(state.letters, entry.word);
  state.message = "Turn the dials to match the clue.";
  state.phase = "playing";
}

export function currentEntry(state) {
  return state.words[state.wordIndex];
}

export function currentSpelling(state) {
  return state.letters.join("");
}

function finishWord(state, random) {
  if (state.keys <= 0) {
    state.phase = "out-of-keys";
    state.endTitle = "Out of Keys";
    return;
  }
  if (state.wordIndex >= state.words.length - 1) {
    state.phase = "complete";
    state.endTitle = "Round Complete";
    return;
  }
  state.wordIndex++;
  startWord(state, random);
}

// Advance after a lock or a failure. Kept separate from the spin itself so
// the screen can show the lock glow / the revealed answer for a beat first.
export function advanceAfterWord(state, random) {
  finishWord(state, random);
}

// Spin one dial one step. Returns true when a turn was spent. A hint-locked
// dial cannot turn, and nothing turns once the round is over.
export function spinDial(state, dialIndex, direction, random) {
  if (state.phase !== "playing") return false;
  if (state.hintLocked[dialIndex]) return false;
  const entry = currentEntry(state);
  const before = state.correctCount;
  state.letters[dialIndex] = shiftLetter(state.letters[dialIndex], direction);
  state.turnsLeft--;
  state.selectedDial = dialIndex;
  state.correctCount = countCorrect(state.letters, entry.word);
  const spelling = currentSpelling(state);

  if (spelling === entry.word) {
    state.lastPoints = pointsForLock(entry.word.length, state.turnsLeft);
    state.score += state.lastPoints;
    state.lockedWords.push(entry.word);
    state.message = `Locked! Plus ${state.lastPoints} points.`;
    state.phase = "word-locked";
    return true;
  }
  if (state.turnsLeft <= 0) {
    state.failedWords.push(entry.word);
    state.keys--;
    state.message = `Out of turns. The word was ${entry.word}.`;
    state.phase = "word-failed";
    return true;
  }
  if (state.turnsLeft <= LOW_TURNS_WARNING) {
    state.message = "Only a few turns left. Choose carefully.";
  } else if (isKnownWord(spelling)) {
    state.message = "That is a real word, but not the one the clue asks for. Keep turning.";
  } else if (state.correctCount > before) {
    state.message = "A letter clicks into place.";
  }
  return true;
}

// Jump the selected dial straight to a letter. Costs one turn, like a spin.
// Jumping to the letter already shown spends nothing.
export function jumpDialToLetter(state, dialIndex, letter, random) {
  if (state.phase !== "playing") return false;
  if (state.hintLocked[dialIndex]) return false;
  const target = letter.toUpperCase();
  if (!ALPHABET.includes(target)) return false;
  if (state.letters[dialIndex] === target) return false;
  const before = state.correctCount;
  const entry = currentEntry(state);
  state.letters[dialIndex] = target;
  state.turnsLeft--;
  state.selectedDial = dialIndex;
  state.correctCount = countCorrect(state.letters, entry.word);
  const spelling = currentSpelling(state);

  if (spelling === entry.word) {
    state.lastPoints = pointsForLock(entry.word.length, state.turnsLeft);
    state.score += state.lastPoints;
    state.lockedWords.push(entry.word);
    state.message = `Locked! Plus ${state.lastPoints} points.`;
    state.phase = "word-locked";
    return true;
  }
  if (state.turnsLeft <= 0) {
    state.failedWords.push(entry.word);
    state.keys--;
    state.message = `Out of turns. The word was ${entry.word}.`;
    state.phase = "word-failed";
    return true;
  }
  if (state.turnsLeft <= LOW_TURNS_WARNING) {
    state.message = "Only a few turns left. Choose carefully.";
  } else if (isKnownWord(spelling)) {
    state.message = "That is a real word, but not the one the clue asks for. Keep turning.";
  } else if (state.correctCount > before) {
    state.message = "A letter clicks into place.";
  }
  return true;
}

// Use a hint: lock the leftmost not-yet-correct dial to its true letter.
// Costs 10 points, at most twice per word. Returns false when refused.
export function useHint(state) {
  if (state.phase !== "playing") return false;
  const entry = currentEntry(state);
  const usedThisWord = state.hintLocked.filter(Boolean).length;
  if (usedThisWord >= MAX_HINTS_PER_WORD) {
    state.message = "No hints left for this word.";
    return false;
  }
  for (let i = 0; i < entry.word.length; i++) {
    if (!state.hintLocked[i] && state.letters[i] !== entry.word[i]) {
      state.letters[i] = entry.word[i];
      state.hintLocked[i] = true;
      state.hintsUsed++;
      state.score = Math.max(0, state.score - HINT_COST);
      state.correctCount = countCorrect(state.letters, entry.word);
      if (currentSpelling(state) === entry.word) {
        state.lastPoints = pointsForLock(entry.word.length, state.turnsLeft);
        state.score += state.lastPoints;
        state.lockedWords.push(entry.word);
        state.message = `Locked! Plus ${state.lastPoints} points.`;
        state.phase = "word-locked";
      } else {
        state.message = "Hint used. One dial locks into place.";
      }
      return true;
    }
  }
  return false;
}

export function hintsUsedThisWord(state) {
  return state.hintLocked.filter(Boolean).length;
}

export function isRoundOver(state) {
  return state.phase === "complete" || state.phase === "out-of-keys";
}
