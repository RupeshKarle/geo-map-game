import { GAME_RULES } from "../constants/game.constants.js";

export const getCardDistributionLimit = (totalPlayers) => {
  const { TOTAL_CARDS, MIN_AVAILABLE_CARDS, MAX_CARDS_PER_PLAYER } = GAME_RULES;

  if (!Number.isInteger(totalPlayers) || totalPlayers < 1) {
    return 0;
  }

  return Math.min(
    MAX_CARDS_PER_PLAYER,
    Math.floor((TOTAL_CARDS - MIN_AVAILABLE_CARDS) / totalPlayers),
  );
};

export const validateCardsPerPlayer = (cardsPerPlayer, totalPlayers) => {
  const maxAllowed = getCardDistributionLimit(totalPlayers);

  if (!Number.isInteger(cardsPerPlayer)) {
    throw new Error("Invalid cards per player");
  }

  if (cardsPerPlayer < GAME_RULES.MIN_CARDS_PER_PLAYER) {
    throw new Error("Minimum 2 cards must be distributed");
  }

  if (cardsPerPlayer > maxAllowed) {
    throw new Error(
      `Maximum ${maxAllowed} cards allowed for ${totalPlayers} players`,
    );
  }

  return true;
};
