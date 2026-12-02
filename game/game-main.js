// Game entry point for WORDLOCK: reads the scene and seed parameters from the
// page address, builds the requested scene, and connects input, round logic
// and the screen painter. No parameter means the title screen with a fresh
// random round; the same seed always builds the same words and the same state.

import {
  createSeededRandom,
  createRound,
  advanceAfterWord,
  countCorrect,
  pointsForLock,
  isRoundOver,
} from "./round-logic.js";
import { paint } from "./screen-painter.js";
import { attachInput } from "./dial-input.js";
import { isKnownWord as knownWord } from "./word-bank.js";

const app = document.getElementById("app");

const params = new URLSearchParams(window.location.search);
const scene = params.get("scene") || params.get("shot") || "";
const seedParam = params.get("seed");
const seed = seedParam === null || seedParam === ""
  ? (Date.now() % 2147483647) + 1
  : Number(seedParam) || 1;

const game = {
  screen: "title",
  state: null,
  random: createSeededRandom(seed),
  repaint() {
    paint(app, game);
  },
  startNewRound() {
    game.random = createSeededRandom(seedForNewRound());
    game.state = createRound(game.random);
    game.screen = "play";
    game.repaint();
  },
  showTitle() {
    game.screen = "title";
    game.repaint();
  },
  onWordSettled() {
    const state = game.state;
    if (!state) return;
    if (state.phase === "word-locked" || state.phase === "word-failed") {
      window.setTimeout(() => {
        if (game.state !== state) return;
        advanceAfterWord(state, game.random);
        if (isRoundOver(state)) {
          game.screen = "end";
        }
        game.repaint();
      }, 1100);
    }
  },
};

// A new round after Play Again uses a fresh seed derived from the old one,
// so consecutive rounds differ while a scene seed still reproduces its scene.
let roundCounter = 0;
function seedForNewRound() {
  roundCounter++;
  return seed + roundCounter * 7919;
}

// Build the mid-round play scene: the third word of five, a four-letter word,
// two dots already gold, two words already locked, a score above zero, all
// three keys intact, 14 turns left, and a feedback message. Everything comes
// from the seeded generator, so the same seed builds the same scene.
function buildPlayScene() {
  const random = createSeededRandom(seed);
  const state = createRound(random);
  // Finish the first two words as locked, with plausible locked scores.
  for (let i = 0; i < 2; i++) {
    const entry = state.words[i];
    const turnsLeftAtLock = 3 + Math.floor(random() * 8);
    state.score += pointsForLock(entry.word.length, turnsLeftAtLock);
    state.lockedWords.push(entry.word);
  }
  state.wordIndex = 2;
  const entry = state.words[2];
  // The third word is four letters. Set exactly two dials correct and the
  // other two one step away, so two dots are gold and the row is not a word.
  const correctSpots = [0, 2];
  state.letters = entry.word.split("").map((letter, i) => {
    if (correctSpots.includes(i)) return letter;
    const code = letter.charCodeAt(0) - 65;
    return String.fromCharCode(65 + ((code + 1) % 26));
  });
  if (knownWord(state.letters.join(""))) {
    state.letters[1] = String.fromCharCode(65 + ((state.letters[1].charCodeAt(0) - 65 + 2) % 26));
  }
  state.hintLocked = entry.word.split("").map(() => false);
  state.turnsLeft = 14;
  state.selectedDial = 1;
  state.correctCount = countCorrect(state.letters, entry.word);
  state.phase = "playing";
  state.message = "A letter clicks into place.";
  return state;
}

// Build the end scene: a finished round whose score, locked words, keys left,
// hints used and rank all come from the seeded generator.
function buildEndScene() {
  const random = createSeededRandom(seed);
  const state = createRound(random);
  let keysLeft = 3;
  let hintsUsed = 0;
  for (let i = 0; i < state.words.length; i++) {
    const entry = state.words[i];
    const locked = random() < 0.75;
    if (locked) {
      const turnsLeftAtLock = 2 + Math.floor(random() * 9);
      state.score += pointsForLock(entry.word.length, turnsLeftAtLock);
      state.lockedWords.push(entry.word);
      if (random() < 0.3) hintsUsed++;
    } else {
      keysLeft--;
      state.failedWords.push(entry.word);
    }
  }
  state.wordIndex = state.words.length - 1;
  state.keys = Math.max(0, keysLeft);
  state.hintsUsed = hintsUsed;
  state.score = Math.max(0, state.score - hintsUsed * 10);
  state.phase = keysLeft <= 0 ? "out-of-keys" : "complete";
  state.endTitle = keysLeft <= 0 ? "Out of Keys" : "Round Complete";
  state.turnsLeft = 0;
  return state;
}

if (scene === "play" || scene === "main") {
  game.state = buildPlayScene();
  game.screen = "play";
} else if (scene === "end" || scene === "akhir") {
  game.state = buildEndScene();
  game.screen = "end";
} else {
  // "start", "awal", and any other value show the title screen.
  game.screen = "title";
  game.state = createRound(createSeededRandom(seed));
}

attachInput(app, game);
game.repaint();
