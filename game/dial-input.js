// Dial input for WORDLOCK: mouse clicks on dial arrows and dial faces, plus
// keyboard arrows and letter keys. Every turn spends one turn from the budget;
// checking happens automatically right after the turn, with no separate button.

import { ALPHABET, spinDial, jumpDialToLetter, useHint } from "./round-logic.js";

// Wire one click listener (delegated on the app root) and one key listener.
// `game` is the shared object owned by game-main: { screen, state, random,
// repaint(), onWordSettled(), startNewRound(), showTitle() }.
export function attachInput(app, game) {
  app.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const dialIndex = Number(target.dataset.dial);

    if (action === "start" || action === "play-again") {
      game.startNewRound();
      return;
    }
    if (action === "how-to-play") {
      game.showTitle();
      return;
    }
    if (action === "restart") {
      game.startNewRound();
      return;
    }
    if (game.screen !== "play" || !game.state) return;

    if (action === "hint") {
      useHint(game.state);
      game.repaint();
      return;
    }
    if (action === "select-dial") {
      // Clicking a dial body (not its buttons) just selects it for the keyboard.
      game.state.selectedDial = dialIndex;
      game.repaint();
      return;
    }
    if (action === "spin-up" || action === "spin-down") {
      const direction = action === "spin-up" ? 1 : -1;
      const changed = spinDial(game.state, dialIndex, direction, game.random);
      game.repaint();
      if (changed) game.onWordSettled();
      return;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const state = game.state;

    if (event.key === "Enter") {
      if (game.screen === "title" || game.screen === "end") {
        event.preventDefault();
        game.startNewRound();
      }
      return;
    }
    if (game.screen !== "play" || !state) return;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const length = state.letters.length;
      state.selectedDial = (state.selectedDial + step + length) % length;
      game.repaint();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const direction = event.key === "ArrowUp" ? 1 : -1;
      const changed = spinDial(state, state.selectedDial, direction, game.random);
      game.repaint();
      if (changed) game.onWordSettled();
      return;
    }
    const letter = event.key.toUpperCase();
    if (letter.length === 1 && ALPHABET.includes(letter)) {
      const changed = jumpDialToLetter(state, state.selectedDial, letter, game.random);
      game.repaint();
      if (changed) game.onWordSettled();
    }
  });
}
