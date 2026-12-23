import { io, userSockets } from "../../server.js";
import pool from "../../config/db.js";
import {
  generateAccessToken,
  verifyAccessToken,
} from "../../services/token.service.js";
import { validateGameStart } from "./services/game-start.service.js";
import { randomInt } from "crypto";

export const startGameValidation = async (req, res) => {
  const client = await pool.connect();

  try {
    const { gameId } = req.params;
    const { cardsPerPlayer } = req.body;

    await client.query("BEGIN");

    const result = await validateGameStart(client, {
      gameId,
      userId: req.user.user_id,
      cardsPerPlayer,
    });

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Game validation successful",
      data: result,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  } finally {
    client.release();
  }
};

export const joinGame = async (req, res) => {
  const { gameId, groupId } = req.params;

  const client = await pool.connect();
  await client.query("BEGIN");
  try {
    if (!gameId || !groupId)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed." });

    const userId = req.user.user_id ?? null;
    if (!userId)
      return res.status(400).json({ message: "Unauthorized access" });

    const result = await client.query(
      `SELECT EXISTS (
        SELECT 1
        FROM games
        WHERE id = $1 AND status = $2
      ) AS valid_game, 
      NOT EXISTS (
        SELECT 1 FROM game_players
        WHERE user_id = $3 AND game_id = $1
      ) AS is_eligible,
      EXISTS(
        SELECT 1 FROM groups where id = $4 AND $3::INTEGER = ANY(members)
      ) AS is_member`,
      [gameId, 0, userId, groupId],
    );

    const { valid_game, is_eligible, is_member } = result?.rows?.[0] || {};

    if (!valid_game || !is_eligible || !is_member)
      return res.status(400).json({ message: "Invalid activity" });

    const socketId = userSockets.get(userId);
    if (socketId) {
      const activeSocket = io.sockets.sockets.get(socketId);
      if (activeSocket) {
        activeSocket.join(`game_${gameId}`);
      }
    }

    await client.query(
      `INSERT INTO game_players (
        game_id, user_id, is_ready
      ) VALUES ( $1, $2, $3 ) RETURNING *;`,
      [gameId, userId, true],
    );

    const lobby = await client.query(
      `
      SELECT 
        gp.is_ready,
        u.name,
        u.id,
        gp.joined_at,
        (
          SELECT COUNT(*)
          FROM game_cards gc
          WHERE gc.game_id = gp.game_id
            AND gc.owner_user_id = gp.user_id
            AND gc.status = 'hand'
        ) AS card_count
       FROM game_players gp
       JOIN users u ON u.id = gp.user_id
       WHERE gp.game_id = $1
       AND gp.is_ready = $2 
       ORDER BY gp.joined_at ASC
      `,
      [gameId, true],
    );
    await client.query("COMMIT");

    const lobbyUser = lobby?.rows;
    io.to(`game_${gameId}`).emit("ul", {
      players: lobbyUser,
    });

    return res.json({ status: true });
  } catch (err) {
    await client.query("ROLLBACK");
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  } finally {
    client.release();
  }
};

export const getGameSettings = async (req, res) => {
  const { gameId, groupId } = req.params;
  const userId = req.user?.user_id;

  if (!gameId || !groupId) {
    return res.status(400).json({
      status: false,
      message: "Required parameters are missing.",
    });
  }

  if (!userId) {
    return res.status(401).json({
      status: false,
      message: "Unauthorized access.",
    });
  }

  try {
    const result = await pool.query(
      `
      SELECT
        g.id,
        g.group_id,
        g.title,
        (g.status IN (0, 1)) AS status,
        g.created_by,
        g.cards_per_player,
        g.current_turn_user_id,
        g.round_no,
        g.deck_remaining,

        (g.created_by = $2) AS game_admin,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', u.id,
                'name', u.name,
                'is_ready', gp.is_ready,
                'joined_at', gp.joined_at,
                'card_count', (
                  SELECT COUNT(*)
                  FROM game_cards gc
                  WHERE gc.game_id = gp.game_id
                    AND gc.owner_user_id = gp.user_id
                    AND gc.status = 'hand'
                )
              )
              ORDER BY gp.joined_at ASC
            )
            FROM game_players gp
            JOIN users u ON u.id = gp.user_id
            WHERE gp.game_id = g.id
              AND gp.is_ready = true
          ),
          '[]'::json
        ) AS players,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', gc.id,
                'suit', gc.suit,
                'value', gc.value,
                'status', gc.status
              )
              ORDER BY gc.id ASC
            )
            FROM game_cards gc
            WHERE gc.game_id = g.id
              AND gc.owner_user_id = $2
              AND gc.status = 'hand'
          ),
          '[]'::json
        ) AS cards

      FROM games g

      WHERE g.id = $1
        AND g.group_id = $3
        AND g.status IN (0, 1)

        -- Verify user belongs to this game.
        AND EXISTS (
          SELECT 1
          FROM game_players gp
          WHERE gp.game_id = g.id
            AND gp.user_id = $2
        )

        -- Verify user belongs to the group.
        AND EXISTS (
          SELECT 1
          FROM groups gr
          WHERE gr.id = g.group_id
            AND $2::INTEGER = ANY(gr.members)
        )
      `,
      [gameId, userId, groupId],
    );

    if (result.rowCount === 0) {
      return res.status(403).json({
        status: false,
        message: "Invalid game or you are not authorized to access it.",
      });
    }

    const game = result.rows[0];

    return res.status(200).json({
      status: true,

      game: {
        id: game.id,
        group_id: game.group_id,
        title: game.title,
        game_status: game.status,

        gameAdmin: game.game_admin,

        cards_per_player: game.cards_per_player,
        current_turn_user_id: game.current_turn_user_id,
        round_no: game.round_no,
        deck_remaining: game.deck_remaining,
      },

      players: game.players,
      cards: game.cards,
    });
  } catch (err) {
    console.error("Get game settings error:", err);

    return res.status(500).json({
      status: false,
      message: "Something went wrong.",
      error: err.message,
    });
  }
};

export const leaveGame = async (req, res) => {
  const { gameId, groupId } = req.params;
  const client = await pool.connect();
  await client.query("BEGIN");
  try {
    if (!gameId || !groupId)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed." });

    const userId = req.user.user_id ?? null;
    if (!userId)
      return res.status(400).json({ message: "Unauthorized access" });

    const result = await client.query(
      `SELECT EXISTS (
        SELECT 1
        FROM games
        WHERE id = $1 AND status < $2
      ) AS valid_game, 
      EXISTS (
        SELECT 1 FROM game_players
        WHERE user_id = $3 AND game_id = $1
      ) AS is_eligible,
      EXISTS(
        SELECT 1 FROM groups where id = $4 AND $3::INTEGER = ANY(members)
      ) AS is_member`,
      [gameId, 2, userId, groupId],
    );

    const { valid_game, is_eligible, is_member } = result?.rows?.[0] || {};

    if (!valid_game || !is_eligible || !is_member)
      return res.status(400).json({ message: "Invalid activity" });

    // const isGa = await

    const socketId = userSockets.get(userId);
    if (socketId) {
      const activeSocket = io.sockets.sockets.get(socketId);
      if (activeSocket) {
        activeSocket.leave(`game_${gameId}`);
      }
    }

    await client.query(
      `DELETE FROM game_players 
        WHERE game_id = $1 AND user_id = $2;`,
      [gameId, userId],
    );

    const lobby = await client.query(
      `
      SELECT 
        gp.is_ready,
        u.name,
        u.id,
        gp.joined_at,
        (
          SELECT COUNT(*)
          FROM game_cards gc
          WHERE gc.game_id = gp.game_id
            AND gc.owner_user_id = gp.user_id
            AND gc.status = 'hand'
        ) AS card_count
       FROM game_players gp
       JOIN users u ON u.id = gp.user_id
       WHERE gp.game_id = $1
       AND gp.is_ready = $2 
       ORDER BY gp.joined_at ASC
      `,
      [gameId, true],
    );

    await client.query("COMMIT");

    const lobbyUser = lobby?.rows;
    io.to(`game_${gameId}`).emit("ul", {
      players: lobbyUser,
    });

    return res.json({ status: true });
  } catch (err) {
    await client.query("ROLLBACK");
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  } finally {
    client.release();
  }
};

export const create = async (req, res) => {
  const { groupId, token, gameTitle } = req.body || {};
  try {
    if (!groupId || !token)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed." });

    if (!gameTitle || gameTitle.length > 150) {
      return res.status(400).json({
        message:
          "Please enter a valid game title(should not exceed the 150 characters).",
      });
    }

    if (!verifyAccessToken(token)) {
      return res.status(400).json({
        message: "Token has been expired. Reload page and try again.",
      });
    }

    const created_by = req.user.user_id ?? null;
    if (!created_by)
      return res.status(400).json({ message: "Unauthorized access" });

    const insertResult = await pool.query(
      `
      INSERT INTO games (group_id, created_by, title)
      SELECT $1, $2, $3
      WHERE NOT EXISTS (
        SELECT 1
        FROM games
        WHERE group_id = $1
          AND status IN (0, 1)
      )
      RETURNING *;`,
      [groupId, req.user.user_id, gameTitle],
    );

    if (insertResult.rowCount === 0) {
      return res.status(409).json({
        status: false,
        message: "An active game already exists for this group.",
      });
    }

    const games = insertResult?.rows[0] ?? {};
    const gameData = {
      id: games.id,
      group_id: games.group_id,
      user_id: created_by,
      title: games.title,
    };

    io.emit("game_launched", gameData);

    return res.status(201).json(insertResult.rows[0]);
  } catch (err) {
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const closeLobby = async (req, res) => {
  const { gameId, groupId } = req.params || {};
  try {
    if (!gameId || !groupId)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed." });

    const userId = req.user.user_id ?? null;
    if (!userId)
      return res.status(400).json({ message: "Unauthorized access" });

    const result = await pool.query(
      `
      SELECT EXISTS(
        SELECT 1 FROM games WHERE id = $1 AND group_id = $2 AND status = 0
      ) AS ge,
      EXISTS(
        SELECT 1 FROM groups WHERE user_id = $3
      ) AS ga
      `,
      [gameId, groupId, userId],
    );

    const { ge, ga } = result?.rows[0] ?? {};

    if (!ge || !ga) {
      return res
        .status(400)
        .json({ message: "You don't have permission to close the lobby" });
    }

    await pool.query(
      `
      UPDATE games SET status = 1 WHERE id = $1;
      `,
      [gameId],
    );

    return res.json({ success: true });
  } catch (err) {
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const openLobby = async (req, res) => {
  const { gameId, groupId } = req.params || {};
  try {
    if (!gameId || !groupId)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed." });

    const userId = req.user.user_id ?? null;
    if (!userId)
      return res.status(400).json({ message: "Unauthorized access" });

    const result = await pool.query(
      `
      SELECT EXISTS(
        SELECT 1 FROM games WHERE id = $1 AND group_id = $2 AND status < 2 AND started_at IS NULL
      ) AS ge,
      EXISTS(
        SELECT 1 FROM groups WHERE user_id = $3
      ) AS ga
      `,
      [gameId, groupId, userId],
    );

    const { ge, ga } = result?.rows[0] ?? {};

    if (!ge || !ga) {
      return res
        .status(400)
        .json({ message: "You don't have permission to close the lobby" });
    }

    await pool.query(
      `
      UPDATE games SET status = 0 WHERE id = $1;
      `,
      [gameId],
    );

    return res.json({ success: true });
  } catch (err) {
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const index = async (req, res) => {
  const { groups } = req.body || {};
  const userId = req.user.user_id ?? null;
  if (!userId) return res.status(400).json({ message: "User not found." });

  try {
    const result = await pool.query(
      `
      SELECT * FROM games
      WHERE group_id = ANY($1) AND status = 0`,
      [groups],
    );

    const games = result?.rows ?? {};

    return res.status(200).json(games);
  } catch (err) {
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const startGame = async (req, res) => {
  const { gameId } = req.params || {};
  // const minCards = 3;
  const userId = req.user.user_id ?? null;
  if (!userId || !gameId)
    return res.status(400).json({ message: "Game or user not found." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const vGResult = await client.query(
      `
      SELECT * from games
      WHERE id = $1 AND created_by = $2 AND status = $3
      FOR UPDATE
      `,
      [gameId, userId, 0],
    );

    if (vGResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        message: "Game has already started or the action not allowed.",
      });
    }

    const result = await client.query(
      `
  SELECT
    g.round_no,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', u.id
          )
          ORDER BY gp.joined_at ASC
        )
        FROM game_players gp
        JOIN users u ON u.id = gp.user_id
        WHERE gp.game_id = g.id
          AND gp.is_ready = $2
      ),
      '[]'::json
    ) AS players

  FROM games g
  WHERE g.id = $1
  `,
      [gameId, true],
    );

    const { round_no = 1, players = [] } = result?.rows?.[0] || {};
    const totalPlayers = players?.length;

    if (totalPlayers < 2) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Atleast 2 players required." });
    }

    var cardsPerPlayer = Math.min(Math.floor(32 / totalPlayers), 5);

    if (cardsPerPlayer < 3) cardsPerPlayer = 3;

    const deckRemaining = 52 - cardsPerPlayer * totalPlayers;

    const round = result?.rows?.[0]?.round_no ?? 1;

    const turnIndex = (round_no - 1) % totalPlayers;
    const turnUserId = players[turnIndex]?.id ?? null;

    const suits = ["Spades", "Hearts", "Diamonds", "Clubs"];
    const values = [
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
      "A",
    ];
    const deck = [];

    for (const suit of suits) {
      for (const value of values) {
        deck.push({ suit, value });
      }
    }

    // Fast random shuffle
    for (let i = deck.length - 1; i > 0; i--) {
      // const j = Math.floor(Math.random() * (i + 1));
      const j = randomInt(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    // 4. Construct parameters dynamically for a high-performance Single Bulk Insert
    const insertValues = [];
    const valuePlaceholders = [];
    let counter = 1;

    let deckIndex = 0;
    const playersCards = {};

    // Distribute cards to active player slots sequentially

    for (let c = 0; c < cardsPerPlayer; c++) {
      for (let p = 0; p < totalPlayers; p++) {
        const card = deck[deckIndex++];
        const playerId = players[p].id;

        if (!playersCards[playerId]) {
          playersCards[playerId] = [];
        }

        playersCards[playerId].push(card);

        insertValues.push(gameId, playerId, card.suit, card.value, "hand");
        valuePlaceholders.push(
          `($${counter}, $${counter + 1}, $${counter + 2}, $${counter + 3}, $${counter + 4})`,
        );
        counter += 5;
      }
    }

    // Keep the remaining unallocated cards in the deck ("deck" status, null owner)
    while (deckIndex < deck.length) {
      const card = deck[deckIndex++];
      insertValues.push(gameId, null, card.suit, card.value, "deck");
      valuePlaceholders.push(
        `($${counter}, $${counter + 1}, $${counter + 2}, $${counter + 3}, $${counter + 4})`,
      );
      counter += 5;
    }

    // 5. Execute the massive Bulk Insert straight into your game_cards table
    const bulkInsertQuery = `
      INSERT INTO game_cards (game_id, owner_user_id, suit, value, status)
      VALUES ${valuePlaceholders.join(", ")};
    `;
    await client.query(bulkInsertQuery, insertValues);
    await client.query(
      `
      UPDATE games SET
        cards_per_player = $2,
        current_turn_user_id = $3,
        round_no = $4,
        deck_remaining = $5
      WHERE id = $1
      `,
      [gameId, cardsPerPlayer, turnUserId, round_no, deckRemaining],
    );

    // Commit changes safely to the database disk
    await client.query("COMMIT");

    for (let p in playersCards) {
      const socketId = userSockets.get(Number(p));
      const playerCards = playersCards[p];
      if (socketId) {
        const activeSocket = io.sockets.sockets.get(socketId);
        if (activeSocket) {
          activeSocket.emit(`your_hand`, {
            game_id: gameId,
            cards: playerCards,
          });
          if (p == turnUserId) {
            activeSocket.emit("ut");
          }
        }
      }
    }

    // Fetch the UPDATED lobby after card distribution
    const lobbyResult = await client.query(
      `
  SELECT
    gp.user_id AS id,
    u.name,
    gp.is_ready,
    gp.joined_at,
    (
      SELECT COUNT(*)::INT
      FROM game_cards gc
      WHERE gc.game_id = gp.game_id
        AND gc.owner_user_id = gp.user_id
        AND gc.status = 'hand'
    ) AS card_count
  FROM game_players gp
  JOIN users u ON u.id = gp.user_id
  WHERE gp.game_id = $1
    AND gp.is_ready = $2
  ORDER BY gp.joined_at ASC
  `,
      [gameId, true],
    );

    const updatedPlayers = lobbyResult.rows;
    io.to(`game_${gameId}`).emit("game_start");

    io.to(`game_${gameId}`).emit("ul", {
      cards_per_player: cardsPerPlayer,
      round_no,
      players: updatedPlayers,
    });

    return res.status(200).json({ status: true });
  } catch (err) {
    await client.query("ROLLBACK");
    return res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  } finally {
    client.release();
  }
};

export const checkGroupAvail = async (req, res) => {
  try {
    const { groupId } = req.params || {};

    if (!groupId) {
      return res.status(400).json({
        message: "Required parameter does not passed.",
      });
    }
    const result = await pool.query(
      `
      SELECT EXISTS (
        SELECT 1 FROM groups WHERE id = $1 AND (user_id = $2 OR  $2::INTEGER = ANY(members))
      ) AS mem,
      NOT EXISTS (
        SELECT 1 FROM games
        WHERE group_id = $1 AND status < 2
      ) AS el`,
      [groupId, req.user.user_id],
    );
    const { el, mem } = result?.rows?.[0] || {};

    if (!el || !mem)
      return res.status(400).json({ message: "Invalid activity" });

    const token = generateAccessToken(
      { userId: req.user.user_id, t: Date.now() },
      "2m",
    );
    return res.status(200).json({ status: true, token });
  } catch (err) {
    return res.status(501).json({
      message: "Something went wrong.",
      error: err.message,
    });
  }
};

export const switchAdmin = async (req, res) => {
  const client = await pool.connect();
  try {
    const { groupId, gameId } = req.params || {};

    if (!groupId || !gameId) {
      return res.status(400).json({
        message: "Required parameter does not passed.",
      });
    }
    await client.query("BEGIN");
    const result = await client.query(
      `
      WITH eligible_admin AS (
          SELECT gp.user_id
          FROM game_players gp
          JOIN users u ON u.id = gp.user_id
          WHERE gp.game_id = $1
            AND gp.user_id <> $2::INTEGER
            AND gp.is_ready = $3
          ORDER BY gp.user_id
          LIMIT 1
      )
      UPDATE games g
      SET created_by = ea.user_id
      FROM eligible_admin ea
      WHERE g.id = $1
        AND g.created_by = $2::INTEGER
      RETURNING g.*;
      `,
      [gameId, req.user.user_id, true],
    );
    // AND u.role = 'group_admin'

    if (result.rowCount === 0) {
      return res.status(409).json({
        message:
          "Ownership transfer failed: game not found, ownership changed, or no eligible group admin is available.",
      });
    }

    const lobby = await client.query(
      `
      SELECT 
        gp.is_ready,
        u.name,
        u.id,
        gp.joined_at,
        (
          SELECT COUNT(*)
          FROM game_cards gc
          WHERE gc.game_id = gp.game_id
            AND gc.owner_user_id = gp.user_id
            AND gc.status = 'hand'
        ) AS card_count
       FROM game_players gp
       JOIN users u ON u.id = gp.user_id
       WHERE gp.game_id = $1
       AND gp.is_ready = $2 
       ORDER BY gp.joined_at ASC
      `,
      [gameId, true],
    );
    await client.query("COMMIT");

    const lobbyUser = lobby?.rows;
    io.to(`game_${gameId}`).emit("sa", {
      players: lobbyUser,
      ga: result.rows[0].created_by,
    });

    return res.json({ status: true });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(501).json({
      message: "Something went wrong.",
      error: err.message,
    });
  } finally {
    client.release();
  }
};

export const pauseGame = async (req, res) => {
  try {
    const { gameId, groupId } = req.params || {};

    if (!groupId || !gameId) {
      return res.status(400).json({
        message: "Required parameter does not passed.",
      });
    }

    io.to(`game_${gameId}`).emit("gp");

    return res.json({ status: true });
  } catch (err) {
    return res.status(501).json({
      message: "Something went wrong.",
      error: err.message,
    });
  }
};

export const resumeGame = async (req, res) => {
  try {
    const { gameId, groupId } = req.params || {};

    if (!groupId || !gameId) {
      return res.status(400).json({
        message: "Required parameter does not passed.",
      });
    }

    io.to(`game_${gameId}`).emit("gr");

    return res.json({ status: true });
  } catch (err) {
    return res.status(501).json({
      message: "Something went wrong.",
      error: err.message,
    });
  }
};

export const endGame = async (req, res) => {
  const client = await pool.connect();

  try {
    const { gameId, groupId } = req.params || {};

    if (!groupId || !gameId) {
      return res.status(400).json({
        message: "Required parameter does not passed.",
      });
    }

    await client.query("BEGIN");

    // 1. Update game status and ended_at
    const gameResult = await client.query(
      `
      UPDATE games
      SET
        ended_at = CURRENT_TIMESTAMP,
        status = 2
      WHERE id = $1
        AND group_id = $2
      RETURNING id, group_id, status, ended_at;
      `,
      [gameId, groupId],
    );

    if (gameResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Game not found.",
      });
    }

    // 2. Reset all game players readiness
    await client.query(
      `
      UPDATE game_players
      SET is_ready = false
      WHERE game_id = $1;
      `,
      [gameId],
    );

    // 3. Commit all database operations
    await client.query("COMMIT");

    // 4. Broadcast only after successful commit
    io.to(`game_${gameId}`).emit("end");

    return res.status(200).json({
      status: true,
      message: "Game ended successfully.",
      game: gameResult.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");

    console.error("END GAME ERROR:", err);

    return res.status(500).json({
      message: "Something went wrong.",
      error: err.message,
    });
  } finally {
    client.release();
  }
};
