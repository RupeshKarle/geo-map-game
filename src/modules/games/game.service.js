import pool from "../../config/db.js";

export const createGame = async (req, res) => {
  const { group_id } = req.body || {};
  try {
    if (!group_id)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed" });

    const created_by = req.user.user_id ?? null;
    if (!created_by)
      return res.status(400).json({ message: "Unauthorized access" });

    const result = await pool.query(
      `
      SELECT EXISTS (
        SELECT 1
        FROM groups
        WHERE id = $1 AND user_id = $2
      ) AND NOT EXISTS (
        SELECT 1 FROM games
        WHERE created_by = $2 AND status > 2
      ) AS is_eligible`,
      [group_id, created_by],
    );

    if ((result.rows?.[0]?.is_eligible ?? false) == false)
      return res
        .status(403)
        .json({ message: "You are not authorized to create a game" });

    const insertResult = await pool.query(
      `
      INSERT INTO games (
        group_id, created_by
      ) VALUES ( $1, $2 ) RETURNING *;`,
      [group_id, req.user.user_id],
    );

    return res.status(201).json(insertResult.rows);
  } catch (err) {
    res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const joinGame = async (req, res) => {
  try {
    const { id, group_id } = req.body || {};
    if (!id || !group_id)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed" });

    const result = await pool.query(
      `
      SELECT EXISTS (
        SELECT 1 FROM games
        WHERE id = $1 AND status = $2
      ) AS game_started,
      EXISTS (
        SELECT 1 FROM groups WHERE id = $3 AND $4::INTEGER = ANY(members)
      ) AS is_member, 
      EXISTS (
        SELECT 1 FROM game_playes
        WHERE game_id = $1 AND user_id = $4
      ) AS already_joined`,
      [id, 0, group_id, req.user.user_id],
    );

    const checks = result.rows[0] || {
      game_started: false,
      is_member: false,
      already_joined: false,
    };

    // Rule 1: Check if game has already started
    if (checks.game_started) {
      return res.status(400).json({
        success: false,
        error: "game already started",
      });
    }

    // Rule 2: Check if user is a member of the group
    if (!checks.is_member) {
      return res.status(403).json({
        success: false,
        error: "you are not group member",
      });
    }

    // Rule 3: Check if user is already in the game
    if (checks.already_joined) {
      return res.status(409).json({
        success: false,
        error: "you have already joined the game",
      });
    }

    await pool.query(`
      INSERT INTO game_players
        (game_id, user_id)
        VALUES ($1, $2)
      `);

    return res.status(200);
  } catch (err) {
    return res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};
export const leaveGame = async (req, res) => {
  try {
    const { game_id } = req.body || {};
    if (!game_id)
      return res
        .status(400)
        .json({ message: "Required parameter does not passed" });
    const result = await pool.query(
      `
    DELETE FROM game_players WHERE game_id = $1 and user_id = $2`,
      [game_id, req.user.user_id],
    );
    return res.status(200);

    //   if creator leaves:
    // either transfer admin
    // or end game

    // Recommended:
    // 👉 transfer admin automatically.
  } catch (err) {
    return res
      .status(501)
      .json({ message: "Something went wrong", error: err.message });
  }
};

export const getGameLobby = (req, res) => {
  return res.status(200);
};
