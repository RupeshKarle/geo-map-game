import { GAME_RULES, GAME_STATUS_KEYS } from "../constants/game.constants.js";

import { validateCardsPerPlayer } from "../utils/game-validation.util.js";

export const validateGameStart = async (
  client,
  { gameId, userId, cardsPerPlayer },
) => {
  // 1. Lock the game record.
  const gameResult = await client.query(
    `
      SELECT *
      FROM games
      WHERE id = $1
      FOR UPDATE
    `,
    [gameId],
  );

  if (gameResult.rowCount === 0) {
    throw new Error("Game not found");
  }

  const game = gameResult.rows[0];

  // 2. Validate admin.
  if (String(game.created_by) !== String(userId)) {
    throw new Error("Only the game admin can start this game");
  }

  // 3. Validate game status.
  if (game.status !== GAME_STATUS_KEYS.WAITING) {
    throw new Error("This game is not waiting to start");
  }

  // 4. Lock and retrieve joined players.
  const playersResult = await client.query(
    `
      SELECT u.name, gp.user_id, gp.is_ready, gp.joined_at
      FROM game_players gp
      JOIN users u ON 
      WHERE gp.game_id = $1
      AND gp.is_ready = true
      ORDER BY gp.joined_at ASC
      FOR UPDATE
    `,
    [gameId],
  );

  const players = playersResult.rows;

  const totalPlayers = players.length;

  // 5. Validate minimum and maximum players.
  if (totalPlayers < GAME_RULES.MIN_PLAYERS) {
    throw new Error(`At least ${GAME_RULES.MIN_PLAYERS} players are required`);
  }

  if (totalPlayers > GAME_RULES.MAX_PLAYERS) {
    throw new Error(`Maximum ${GAME_RULES.MAX_PLAYERS} players are allowed`);
  }

  // 6. Validate player readiness.
  /*
  const notReadyPlayers = players.filter((player) => !player.is_ready);

  if (notReadyPlayers.length > 0) {
    throw new Error("All players must be ready before starting the game");
  }*/

  // 7. Validate card distribution.
  validateCardsPerPlayer(cardsPerPlayer, totalPlayers);

  // 8. Return validated information.
  return {
    gameId: game.id,
    createdBy: game.created_by,
    totalPlayers,
    cardsPerPlayer,
    players: players.map((player) => ({
      userId: player.user_id,
      joinedAt: player.joined_at,
    })),
  };
};
