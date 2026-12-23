import {
  generateDeck,
  generateShuffledDeck,
} from "./modules/games/services/deck.service.js";

const originalDeck = generateDeck();

const shuffledDeck = generateShuffledDeck();

console.log("Original cards:", originalDeck.length);

console.log("Shuffled cards:", shuffledDeck.length);

console.log(
  "Unique shuffled cards:",
  new Set(shuffledDeck.map((card) => card.id)).size,
);

console.log(
  "Same cards:",
  originalDeck.every((card) =>
    shuffledDeck.some((shuffledCard) => shuffledCard.id === card.id),
  ),
);

console.log(
  "Original first 5:",
  originalDeck.slice(0, 5).map((card) => card.id),
);

console.log(
  "Shuffled first 5:",
  shuffledDeck.slice(0, 5).map((card) => card.id),
);
