export const GAME_STATUS = {
  0: "waiting",
  1: "started",
  2: "completed",
};

export const GAME_STATUS_KEYS = {
  WAITING: 0,
  STARTED: 1,
  COMPLETED: 2,
};

export const GAME_EVENTS = {
  CREATE: "GAME_CREATE",
  JOIN: "GAME_JOIN",
  LEAVE: "GAME_LEAVE",

  GAME_UPDATED: "GAME_UPDATED",

  START: "GAME_START",
};

export const CARD_SUITS = {
  HEARTS: {
    name: "HEARTS",
    symbol: "♥",
    color: "RED",
  },

  DIAMONDS: {
    name: "DIAMONDS",
    symbol: "♦",
    color: "RED",
  },

  CLUBS: {
    name: "CLUBS",
    symbol: "♣",
    color: "BLACK",
  },

  SPADES: {
    name: "SPADES",
    symbol: "♠",
    color: "BLACK",
  },
};

export const CARD_VALUES = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

export const GAME_RULES = {
  TOTAL_CARDS: 52,
  MIN_CARDS_PER_PLAYER: 2,
  MAX_CARDS_PER_PLAYER: 5,
  MIN_AVAILABLE_CARDS: 10,
  MAX_PLAYERS: 10,
  MIN_PLAYERS: 2,
};
