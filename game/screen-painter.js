// Screen painter for WORDLOCK: draws the title screen, the playing screen and
// the end screen into #app, and refreshes every part of the display after an
// action. All visible text lives here, in English, exactly as the brief words it.

import {
  ALPHABET,
  currentEntry,
  currentSpelling,
  hintsUsedThisWord,
  rankForScore,
  MAX_HINTS_PER_WORD,
  LOW_TURNS_WARNING,
} from "./round-logic.js";

function letterBefore(letter) {
  const index = ALPHABET.indexOf(letter);
  return ALPHABET[(index + ALPHABET.length - 1) % ALPHABET.length];
}

function letterAfter(letter) {
  const index = ALPHABET.indexOf(letter);
  return ALPHABET[(index + 1) % ALPHABET.length];
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function dialHtml(state, index) {
  const letter = state.letters[index];
  const locked = state.hintLocked[index] || state.phase === "word-locked";
  const selected = state.selectedDial === index && state.phase === "playing";
  const failed = state.phase === "word-failed";
  const classes = ["dial"];
  if (locked) classes.push("dial-locked");
  if (selected) classes.push("dial-selected");
  if (failed) classes.push("dial-failed");
  return `
    <div class="${classes.join(" ")}" data-action="select-dial" data-dial="${index}">
      <button type="button" class="dial-arrow" data-action="spin-up" data-dial="${index}" aria-label="Turn dial ${index + 1} up">&#9650;</button>
      <button type="button" class="dial-top" data-action="spin-up" data-dial="${index}" aria-label="Turn dial ${index + 1} forward">${letterBefore(letter)}</button>
      <div class="dial-face">${letter}</div>
      <button type="button" class="dial-bottom" data-action="spin-down" data-dial="${index}" aria-label="Turn dial ${index + 1} backward">${letterAfter(letter)}</button>
      <button type="button" class="dial-arrow" data-action="spin-down" data-dial="${index}" aria-label="Turn dial ${index + 1} down">&#9660;</button>
    </div>`;
}

function dotsHtml(state) {
  const entry = currentEntry(state);
  let dots = "";
  for (let i = 0; i < entry.word.length; i++) {
    const filled = i < state.correctCount;
    dots += `<span class="dot${filled ? " dot-filled" : ""}"></span>`;
  }
  return `<div class="dots" aria-label="${state.correctCount} of ${entry.word.length} letters correct">${dots}</div>`;
}

function keysHtml(state) {
  let keys = "";
  for (let i = 0; i < 3; i++) {
    keys += `<span class="key${i < state.keys ? " key-lit" : " key-spent"}" aria-hidden="true">&#128273;</span>`;
  }
  return `<span class="keys-label">Keys</span> ${keys}`;
}

export function paintTitleScreen() {
  return `
  <section class="screen screen-title">
    <h1 class="title">WORDLOCK</h1>
    <p class="tagline">Turn every dial until a real word clicks into place.</p>
    <div class="decor-dials" aria-hidden="true">
      <div class="dial dial-decor"><div class="dial-face">L</div></div>
      <div class="dial dial-decor dial-locked"><div class="dial-face">O</div></div>
      <div class="dial dial-decor"><div class="dial-face">C</div></div>
      <div class="dial dial-decor"><div class="dial-face">K</div></div>
    </div>
    <ol class="rules">
      <li>1. Read the clue.</li>
      <li>2. Turn the dials to spell the answer.</li>
      <li>3. Lock all five words before your keys run out.</li>
    </ol>
    <p class="controls">Mouse: click the arrows above and below a dial to turn it.</p>
    <p class="controls">Keyboard: left and right to choose a dial, up and down to turn it. Press a letter to jump a dial to that letter.</p>
    <p class="closing">Five words. Three keys. One lock at a time.</p>
    <button type="button" class="btn btn-primary btn-start" data-action="start">Start</button>
  </section>`;
}

export function paintPlayScreen(state) {
  const entry = currentEntry(state);
  const spelling = currentSpelling(state);
  const hintsLeft = MAX_HINTS_PER_WORD - hintsUsedThisWord(state);
  const lowTurns = state.turnsLeft <= LOW_TURNS_WARNING && state.phase === "playing";
  const lockedList = state.lockedWords.length > 0
    ? `Locked: ${state.lockedWords.join(", ")}`
    : "Locked: —";
  const failed = state.phase === "word-failed";
  const shownLetters = failed ? entry.word.split("") : state.letters;
  const dials = shownLetters
    .map((letter, index) => dialHtml({ ...state, letters: shownLetters }, index))
    .join("");
  return `
  <section class="screen screen-play">
    <header class="status-bar">
      <div class="status-item"><span class="status-label">Score</span><span class="status-value">${state.score}</span></div>
      <div class="status-item status-middle"><span class="status-value">Word ${state.wordIndex + 1} of 5</span></div>
      <div class="status-item status-keys">${keysHtml(state)}</div>
    </header>
    <div class="clue-card">
      <div class="clue-label">Clue</div>
      <p class="clue-text">${escapeHtml(entry.clue)}</p>
      <div class="clue-length">${entry.word.length} letters</div>
    </div>
    <div class="dials" aria-label="Current spelling ${escapeHtml(spelling)}">${dials}</div>
    ${dotsHtml(state)}
    <div class="turns-row">
      <span class="turns-left${lowTurns ? " turns-low" : ""}">Turns left: ${state.turnsLeft}</span>
      <button type="button" class="btn btn-secondary btn-hint" data-action="hint" ${state.phase !== "playing" || hintsLeft <= 0 ? "disabled" : ""}>Hint</button>
    </div>
    <p class="message">${escapeHtml(state.message)}</p>
    <p class="locked-row">${escapeHtml(lockedList)}</p>
    <div class="small-buttons">
      <button type="button" class="btn btn-ghost" data-action="how-to-play">How to Play</button>
      <button type="button" class="btn btn-ghost" data-action="restart">Restart</button>
    </div>
  </section>`;
}

export function paintEndScreen(state) {
  const rank = rankForScore(state.score);
  return `
  <section class="screen screen-end">
    <h1 class="title title-end">${escapeHtml(state.endTitle)}</h1>
    <div class="final-score">
      <div class="status-label">Score</div>
      <div class="score-big">${state.score}</div>
    </div>
    <ul class="stats">
      <li>Words locked: ${state.lockedWords.length} of 5</li>
      <li>Keys left: ${state.keys}</li>
      <li>Hints used: ${state.hintsUsed}</li>
    </ul>
    <p class="rank">Rank: ${rank}</p>
    <div class="end-buttons">
      <button type="button" class="btn btn-primary" data-action="play-again">Play Again</button>
      <button type="button" class="btn btn-ghost" data-action="how-to-play">How to Play</button>
    </div>
  </section>`;
}

// Paint the right screen for the current game state into #app.
export function paint(app, game) {
  if (game.screen === "title") {
    app.innerHTML = paintTitleScreen();
  } else if (game.screen === "end") {
    app.innerHTML = paintEndScreen(game.state);
  } else {
    app.innerHTML = paintPlayScreen(game.state);
  }
}
