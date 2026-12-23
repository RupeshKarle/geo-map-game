import { randomInt } from "crypto";

export const shuffleDeck = (deck) => {
  // Create a copy so the original deck remains unchanged.
  const shuffledDeck = [...deck];

  for (let i = shuffledDeck.length - 1; i > 0; i--) {
    // Select a random index between 0 and i (inclusive).
    const j = randomInt(i + 1);

    // Swap cards.
    [shuffledDeck[i], shuffledDeck[j]] = [shuffledDeck[j], shuffledDeck[i]];
  }

  return shuffledDeck;
};
