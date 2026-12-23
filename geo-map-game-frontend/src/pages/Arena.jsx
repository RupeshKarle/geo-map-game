import { useState, useEffect } from "react";
import api from "../api/axios.js";
import { subscribeSocket } from "../services/socketService.js";
import { useNavigate, useParams } from "react-router-dom";
import { Modal } from "../components/Modal.jsx";
import axios from "axios";

export default function Arena() {
  const { gameId: urlGameId, groupId: urlGroupId } = useParams();

  const [gameId, setGameId] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [activeGame, setActiveGame] = useState(false);
  const [gameStatus, setGameStatus] = useState(false);
  const [currentTurnUserId, setCurrentTurnUserId] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [lobbyStatus, setLobbyStatus] = useState(true);
  const [token, setToken] = useState(null);
  const [showModal, setShowModal] = useState({ create: false });
  var [selectedGroup, setSelectedGroup] = useState("");
  const [user, setUser] = useState({});
  const [lobby, setLobby] = useState([]);
  const [gAdmin, setGAdmin] = useState(false);
  const [isAdmin, setAdmin] = useState(false);
  const navigate = useNavigate();
  const GA = import.meta.env.VITE_GROUP_ADMIN_ROLE;
  const ADMIN_ROLE = import.meta.env.VITE_ADMIN_ROLE;

  const [myCards, setMyCards] = useState([]);

  useEffect(() => {
    if (!gameId) return;
    let activeSocket = null;

    const handleGameStart = (data) => {
      setGameStatus(true);
      if (data?.user_id === user?.id) return;
      alert("Game started.");
    };

    const handleLobby = (data) => {
      setLobby(data?.players ?? {});
    };

    const switchAdmin = (data) => {
      setLobby(data?.players ?? {});
      if (data?.ga == user?.id) setGAdmin(true);
    };

    const gamePaused = () => setIsPaused((prev) => !prev);

    const gameResumed = () => setIsPaused((prev) => !prev);

    const endG = () => {
      setGameStatus(false);
      setActiveGame(false);
      // setGameId(null);
      // setGroupId(null);
      setMyCards([]);
      navigate("/");
    };

    const handleMyHand = (data) => {
      // Ignore events belonging to another game.
      if (String(data.game_id) != String(gameId)) return;
      setMyCards(data.cards || []);
    };

    const joinGameRoom = () => {
      console.log("Joining game room:", gameId);
      activeSocket.emit("join_game", gameId);
    };

    const unsubscribe = subscribeSocket((socket) => {
      if (!socket) return;

      if (activeSocket && activeSocket !== socket) {
        activeSocket.off("connect", joinGameRoom);
      }
      // remove old listener
      if (activeSocket) {
        activeSocket.off("game_start", handleGameStart);
        activeSocket.off("ul", handleLobby);
        activeSocket.off("sa", switchAdmin);
        activeSocket.off("gp", gamePaused);
        activeSocket.off("gr", gameResumed);
        activeSocket.off("end", endG);
        activeSocket.off("your_hand", handleMyHand);
      }

      activeSocket = socket;

      socket.off("game_start", handleGameStart);
      socket.off("ul", handleLobby);
      socket.off("sa", switchAdmin);
      socket.off("gp", gamePaused);
      socket.off("gr", gameResumed);
      socket.off("end", endG);
      socket.off("your_hand", handleMyHand);

      socket.on("game_start", handleGameStart);
      socket.on("ul", handleLobby);
      socket.on("sa", switchAdmin);
      socket.on("gp", gamePaused);
      socket.on("gr", gameResumed);
      socket.on("end", endG);
      socket.on("your_hand", handleMyHand);
      socket.on("connect", joinGameRoom);

      if (socket.connected) {
        joinGameRoom();
      }
    });

    return () => {
      unsubscribe();

      if (activeSocket) {
        activeSocket.off("connect", joinGameRoom);
        activeSocket.off("game_start", handleGameStart);
        activeSocket.off("ul", handleLobby);
        activeSocket.off("sa", switchAdmin);
        activeSocket.off("gp", gamePaused);
        activeSocket.off("gr", gameResumed);
        activeSocket.off("end", endG);
        activeSocket.off("your_hand", handleMyHand);
      }
    };
  }, [gameId, user?.id, navigate]);

  useEffect(() => {
    if (urlGameId) {
      setGameId(urlGameId);
    }
    if (urlGroupId) {
      setGroupId(urlGroupId);
    }
  }, [urlGameId, urlGroupId]);

  useEffect(() => {
    const getGameSettings = async () => {
      try {
        const res = await api.get(
          `donkey-monkey/game-settings/${gameId}/${groupId}`,
        );

        const { game, players, cards } = res.data;

        setLobby(players || []);
        setMyCards(cards || []);

        setActiveGame(true);
        setGameStatus(game.game_status ?? false);

        setGAdmin(game.gameAdmin ?? false);

        // Restore other game settings if needed.
        // setRoundNo(game.round_no);
        // setCurrentTurnUserId(game.current_turn_user_id);
        // setCardsPerPlayer(game.cards_per_player);
      } catch (err) {
        console.error("Game recovery failed:", err);

        navigate("/");
      }
    };

    const getGameLobby = async () => {
      try {
        await api.post(`donkey-monkey/join/${gameId}/${groupId}`);
        setActiveGame(true);
      } catch (err) {
        try {
          await getGameSettings();
        } catch (error) {
          alert("Error while getting your cards");
        }
      }
    };
    if (gameId && groupId) {
      getGameLobby();
    }
  }, [gameId, groupId]);
  /*
  useEffect(() => {
    if (!socket) return;
    const handleGameStart = (data) => {
      if (data?.user_id == user?.id) return;
    };

    const handleLobby = (data) => {
      setLobby(data?.players ?? {});
    };

    socket.on("game_start", handleGameStart);
    socket.on("ul", handleLobby);

    return () => {
      socket.off("game_start", handleGameStart);
      socket.off("ul", handleLobby);
    };
  }, [socket]);

*/

  const getUser = async () => {
    try {
      const res = await api.get(`/users/role`);
      setUser(res.data);
      [GA, ADMIN_ROLE].includes(res?.data?.role) ? setAdmin(true) : null;
      setUser(res.data);
    } catch (error) {
      navigate("login");
    }
  };

  useEffect(() => {
    getUser();
  }, []);

  const createGame = async () => {
    try {
      if (activeGame) return alert("Only single game can be active.");
      if (!token)
        return alert("Token not found refresh the page and try again.");
      const res = await api.post(`donkey-monkey/create`, {
        groupId: selectedGroup,
        token,
      });
      setGameId(res.data.id ?? null);
      // setActiveGame(true);
      setGroupId(selectedGroup);
      setGAdmin(true);
      // await api.post(`donkey-monkey/join/${res?.data?.id}/${selectedGroup}`);
      setShowModal((prev) => ({ ...prev, create: false }));
    } catch (error) {
      alert("Something went wrong.");
      console.log({ error });
      // setActiveGame(false);
      setGameId(null);
      setGroupId("");
      setGAdmin(false);
      setShowModal((prev) => ({ ...prev, create: false }));
    }
  };

  const startGame = async () => {
    try {
      if (!gameId) return alert("No active game found at this moment.");
      await api.post(`donkey-monkey/start-game/${gameId}`);
      setGameStatus(true);
    } catch (err) {
      setGameStatus(false);
      console.log(err.message);
      alert("Error while game starting.");
    }
  };

  const checkForVal = async (groupId) => {
    try {
      const res = await api.get(`donkey-monkey/group-availability/${groupId}`);
      setToken(res?.data?.token);
    } catch (err) {
      alert("Error while checking the group availability.");
    }
  };

  const closeLobby = async () => {
    try {
      if (!gameId || !groupId)
        return alert("No active game found at this moment.");
      await api.post(`donkey-monkey/lobby/close/${gameId}/${groupId}`);
      setLobbyStatus(false);
    } catch (err) {
      alert("Error while checking the group availability.");
    }
  };

  const openLobby = async () => {
    try {
      if (!gameId || !groupId)
        return alert("No active game found at this moment.");
      const res = await api.post(
        `donkey-monkey/lobby/open/${gameId}/${groupId}`,
      );
      setLobbyStatus(true);
    } catch (err) {
      alert("Error while checking the group availability.");
    }
  };

  // const distCards = async () => {
  //   if (lobbyStatus === true) return alert("Please close the lobby first.");
  //   if (gameStatus === false) return alert("Please start the game first.");
  //   try {
  //     if (!gameId || !groupId)
  //       return alert("No active game found at this moment.");
  //     const res = await api.post(`donkey-monkey/dist-cards/${gameId}`);
  //   } catch (err) {
  //     alert("Error while checking the group availability.");
  //   }
  // };

  const getSettings = async () => {
    try {
      if (!gameId) return alert("No active game found at this moment.");
      const res = await api.get(`donkey-monkey/settings/${gameId}`);
      setSettings(res?.data);
    } catch (err) {
      alert("Error while checking the group availability.");
    }
  };

  const leaveGame = async () => {
    try {
      if (!gameId || !groupId) return alert("No active game found!");
      if (gAdmin) {
        await api.post(`donkey-monkey/switch-admin/${gameId}/${groupId}`);
      }
      await api.post(`donkey-monkey/leave/${gameId}/${groupId}`);
      navigate("/");
    } catch (err) {
      alert(err.message ?? "Error while leave the game");
    }
  };

  const pause = async () => {
    try {
      if (!gameId || !groupId) return alert("No active game found!");
      if (gAdmin) {
        await api.post(`donkey-monkey/pause/${gameId}/${groupId}`);
      }
    } catch (err) {
      alert(err.message ?? "Error while pause the game");
    }
  };

  const resume = async () => {
    try {
      if (!gameId || !groupId) return alert("No active game found!");
      if (gAdmin) {
        await api.post(`donkey-monkey/resume/${gameId}/${groupId}`);
      }
    } catch (err) {
      alert(err.message ?? "Error while leave the game");
    }
  };

  const endGame = async () => {
    try {
      if (!gameId || !groupId) return alert("No active game found!");
      if (gAdmin) {
        await api.post(`donkey-monkey/end/${gameId}/${groupId}`);
        navigate("/");
      }
    } catch (err) {
      alert(err.message ?? "Error while leave the game");
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg p-5">
        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* {isAdmin && (
            <button
              onClick={() =>
                setShowModal((prev) => ({ ...prev, create: true }))
              }
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition"
            >
              ➕ Create Game
            </button>
          )} */}
          {activeGame && (isAdmin || gAdmin) && (
            <>
              {lobbyStatus === true && (
                <button
                  onClick={() => closeLobby()}
                  className="w-full py-3 rounded-xl bg-orange-500 text-white font-semibold"
                >
                  🔒 Close Lobby
                </button>
              )}
              {lobbyStatus == false && (
                <button
                  onClick={() => openLobby()}
                  className="bg-green-600 text-white"
                >
                  🔓 Open Lobby
                </button>
              )}
              {/* {gameStatus && (isAdmin || gAdmin) && (
                <button
                  onClick={() => distCards()}
                  className="w-full py-3 rounded-xl bg-purple-600 text-white font-semibold"
                >
                  🃏 Distribute Cards
                </button>
              )} */}
              <button
                onClick={() => leaveGame()}
                className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold transition"
              >
                ↩️ Leave Game
              </button>
            </>
          )}

          {gameStatus && activeGame && (isAdmin || gAdmin) && !isPaused && (
            <button
              onClick={() => pause()}
              className="w-full py-3 rounded-xl bg-slate-700 text-white font-semibold"
            >
              ⏸ Pause
            </button>
          )}

          {gameId && (isAdmin || gAdmin) && isPaused && (
            <button
              onClick={() => resume()}
              className="w-full py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold transition"
            >
              🚀 Resume
            </button>
          )}

          {activeGame && (isAdmin || gAdmin) && (
            <button
              className="w-full py-3 rounded-xl bg-red-600 text-white font-semibold"
              onClick={() => endGame()}
            >
              🛑 End Game
            </button>
          )}

          {activeGame && (isAdmin || gAdmin) && (
            <button
              className="w-full py-3 rounded-xl bg-red-600 text-white font-semibold"
              onClick={() => startGame()}
            >
              🟢 Start Game
            </button>
          )}
        </div>

        {/* Status Row (for later) */}
        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-100 dark:bg-slate-700 p-3 text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400">Status</p>
            <p className="font-semibold">Waiting</p>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-700 p-3 text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400">Players</p>
            <p className="font-semibold">0 / 10</p>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-700 p-3 text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400">Cards</p>
            <p className="font-semibold">52</p>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-700 p-3 text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400">Turn</p>
            <p className="font-semibold">-</p>
          </div>
        </div>
        {/* Players list */}
        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          {lobby?.map((player) => {
            const isMe = String(player.id) === String(user?.id);

            const cardCount = Number(player.card_count || 0);

            // Adapt this condition to your actual game status values.
            const hasStarted = Number(gameStatus) === 1;

            // Use your actual current-turn user ID state/property.
            const isMyTurn =
              hasStarted && String(player.id) === String(currentTurnUserId);

            return (
              <div
                key={player.id}
                className={`rounded-xl border p-4 text-center flex flex-col items-center
          ${
            isMyTurn
              ? "border-green-500 bg-green-50 dark:bg-green-950/30"
              : isMe
                ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                : "border-slate-200 dark:border-slate-600 bg-slate-100 dark:bg-slate-700"
          }`}
              >
                {/* Player icon */}
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center
            ${
              isMyTurn
                ? "bg-green-200 text-green-700 dark:bg-green-900 dark:text-green-300"
                : "bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-white"
            }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-7 h-7"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.24-8 5v3h16v-3c0-2.76-3.58-5-8-5Z" />
                  </svg>
                </div>

                {/* Player name */}
                <p className="font-semibold mt-2 truncate max-w-full">
                  {isMe ? `${player.name} (You)` : player.name}
                </p>

                {/* Card count and backs: only after game starts */}
                {hasStarted ? (
                  <div className="mt-2">
                    <p className="text-xs text-gray-500 mb-2">
                      🃏 {cardCount} Cards
                    </p>

                    <div className="flex justify-center gap-1">
                      {Array.from(
                        { length: Math.min(cardCount, 5) },
                        (_, index) => (
                          <div
                            key={index}
                            className="w-5 h-7 rounded-sm bg-indigo-700
                      border border-white dark:border-slate-400
                      flex items-center justify-center text-white text-xs"
                          >
                            ✦
                          </div>
                        ),
                      )}

                      {cardCount > 5 && (
                        <span className="text-xs text-gray-500 self-center">
                          +{cardCount - 5}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 mt-3">
                    Waiting for game to start
                  </p>
                )}

                {/* Player status */}
                <div className="mt-3">
                  {!hasStarted ? (
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full
              ${
                isMe
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-200"
              }`}
                    >
                      {isMe ? "You" : "Joined"}
                    </span>
                  ) : (
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full
              ${
                isMyTurn
                  ? "bg-green-200 text-green-800 dark:bg-green-900 dark:text-green-300"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-200"
              }`}
                    >
                      {isMyTurn ? "Your Turn" : "Waiting"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* My Cards: show only after game starts */}
        {Number(gameStatus) === 1 && (
          <div className="mt-6 rounded-xl bg-slate-100 dark:bg-slate-700 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">🃏 Your Cards</h3>

              <span className="text-sm text-gray-500">
                {myCards.length} Cards
              </span>
            </div>

            {myCards.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">
                Your cards are loading...
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {myCards.map((card) => {
                  const suit = String(card.suit || "").toUpperCase();

                  const isRed = suit === "HEARTS" || suit === "DIAMONDS";

                  const symbols = {
                    HEARTS: "♥",
                    DIAMONDS: "♦",
                    CLUBS: "♣",
                    SPADES: "♠",
                  };

                  const symbol = symbols[suit] || "?";

                  const colorClass = isRed
                    ? "text-red-500"
                    : "text-slate-900 dark:text-white";

                  return (
                    <div
                      key={card.id}
                      className="relative bg-white dark:bg-slate-900
                rounded-xl shadow-md border dark:border-slate-600
                p-3 min-h-32 aspect-[3/4]
                flex flex-col justify-between"
                    >
                      <span className={`text-xl font-bold ${colorClass}`}>
                        {card.value}
                        {symbol}
                      </span>

                      <span className={`text-4xl text-center ${colorClass}`}>
                        {symbol}
                      </span>

                      <span
                        className={`text-xl font-bold self-end ${colorClass}`}
                      >
                        {card.value}
                        {symbol}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      {showModal["create"] && (
        <Modal
          header="Create Donkey Monkey Game"
          closeBtn={
            <button
              onClick={() =>
                setShowModal((prev) => ({ ...prev, create: false }))
              }
              className="text-2xl hover:text-red-500 transition"
            >
              ✕
            </button>
          }
          mBody={
            <div className="p-6 space-y-6">
              <div className="rounded-xl border border-yellow-300 bg-yellow-50 dark:bg-yellow-900/20 dark:border-yellow-700 p-4">
                <p className="font-semibold text-yellow-700 dark:text-yellow-300 mb-2">
                  ⚠ Important
                </p>

                <p className="text-sm text-gray-700 dark:text-gray-300 leading-6">
                  Selecting a group below will immediately create and launch a
                  new game lobby for that group. Players belonging to the
                  selected group will be able to join until the lobby is closed.
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-2">Select Group</label>

                <select
                  value={selectedGroup}
                  onChange={(e) => {
                    setSelectedGroup(e.target.value);
                    checkForVal(e.target.value);
                  }}
                  className="
              w-full
              rounded-xl
              border
              border-gray-300
              dark:border-slate-600
              bg-white
              dark:bg-slate-700
              px-4
              py-3
              focus:ring-2
              focus:ring-blue-500
              outline-none
            "
                >
                  {user && user?.grps?.length > 0 && (
                    <>
                      <option value="">Select group</option>
                      {user.grps.map((gr) => (
                        <option key={gr.id} value={gr.id}>
                          {gr.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
            </div>
          }
          mFooter={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-slate-700">
              <button
                onClick={() =>
                  setShowModal((prev) => ({ ...prev, create: false }))
                }
                className="w-full sm:w-auto rounded-xl border border-gray-300 dark:border-slate-600 px-5 py-2.5"
              >
                Cancel
              </button>

              <button
                disabled={!selectedGroup}
                className="
            w-full
            sm:w-auto
            rounded-xl
            bg-blue-600
            hover:bg-blue-700
            disabled:bg-gray-400
            disabled:cursor-not-allowed
            text-white
            px-6
            py-2.5
            font-semibold
            transition
          "
                onClick={() => createGame()}
              >
                Create & Launch Lobby
              </button>
            </div>
          }
        />
      )}

      {showModal["setting"] && (
        <Modal
          header="Game settings"
          closeBtn={
            <button
              onClick={() =>
                setShowModal((prev) => ({ ...prev, setting: false }))
              }
              className="text-2xl hover:text-red-500 transition"
            >
              ✕
            </button>
          }
          mBody={
            <div className="p-6 space-y-6">
              <p>Body</p>
            </div>
          }
          mFooter={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-slate-700">
              <button
                onClick={() =>
                  setShowModal((prev) => ({ ...prev, setting: false }))
                }
                className="w-full sm:w-auto rounded-xl border border-gray-300 dark:border-slate-600 px-5 py-2.5"
              >
                Cancel
              </button>

              <button
                className="
            w-full
            sm:w-auto
            rounded-xl
            bg-blue-600
            hover:bg-blue-700
            text-white
            px-6
            py-2.5
            font-semibold
            transition
          "
                onClick={() => startGame()}
              >
                Start Game
              </button>
            </div>
          }
        />
      )}
    </div>
  );
}
