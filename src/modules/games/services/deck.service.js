import { CARD_SUITS, CARD_VALUES } from "../constants/game.constants.js";

import { shuffleDeck } from "../utils/shuffle.util.js";

export const generateDeck = () => {
  const deck = [];

  for (const suit of Object.values(CARD_SUITS)) {
    for (const value of CARD_VALUES) {
      deck.push({
        id: `${suit.name}_${value}`,
        suit: suit.name,
        symbol: suit.symbol,
        value,
        color: suit.color,
      });
    }
  }

  return deck;
};

export const generateShuffledDeck = () => {
  const deck = generateDeck();

  return shuffleDeck(deck);
};
