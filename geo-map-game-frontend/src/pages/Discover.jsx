import { useState, useEffect } from "react";
import api from "../api/axios.js";
import { getSocket } from "../services/socketService.js";
import { useNavigate } from "react-router-dom";
import { Modal } from "../components/Modal.jsx";

export default function Discover() {
  const [user, setUser] = useState({});
  const [games, setGames] = useState({});
  const [gameTitle, setGameTitle] = useState("");
  var [selectedGroup, setSelectedGroup] = useState("");
  const [showModal, setShowModal] = useState({ create: false });
  const [token, setToken] = useState(null);

  const navigate = useNavigate();

  const socket = getSocket();

  const getActiveGames = async () => {
    try {
      const userGroups = user?.grps?.map((c) => c.id) || [];
      if (!userGroups?.length) return;
      const res = await api.post(`donkey-monkey/games`, {
        groups: userGroups,
      });
      if (!res?.data?.length) return;
      const data = res.data;
      const gD = data.reduce((acc, c) => {
        acc[c.group_id] = c;
        return acc;
      }, {});
      setGames(gD);
    } catch (err) {
      console.log({ err });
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

  const createGame = async () => {
    try {
      if (!token)
        return alert("Token not found refresh the page and try again.");
      if (!gameTitle || gameTitle == "")
        return alert("Please enter the game title.");
      const res = await api.post(`donkey-monkey/create`, {
        groupId: selectedGroup,
        token,
        gameTitle,
      });
      setShowModal((prev) => ({ ...prev, create: false }));
      navigate(`/arena/${selectedGroup}/${res?.data?.id}`);
    } catch (error) {
      alert(error?.message);
    }
  };

  useEffect(() => {
    if (user && Object.keys(user)?.length > 0) {
      getActiveGames();
    }
  }, [user]);

  useEffect(() => {
    if (!socket) return;
    const handleGameLaunch = (data) => {
      if (data?.user_id == user?.id) return;
      setGames((prev) => {
        return {
          ...prev,
          [data.group_id]: data,
        };
      });
    };

    socket.on("game_launched", handleGameLaunch);

    return () => {
      socket.off("game_launched", handleGameLaunch);
    };
  }, [socket, user?.id]);

  const getUser = async () => {
    const res = await api.get(`/users/role`);
    setUser(res.data);
  };

  useEffect(() => {
    getUser();
  }, []);

  const joinGame = async (game) => {
    try {
      navigate(`/arena/${game.group_id}/${game.id}`);
    } catch (err) {
      console.log("Error while game joining.");
    }
  };

  return (
    <>
      <div className="max-w-6xl mx-auto p-4">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg p-5">
          {/* Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              onClick={() =>
                setShowModal((prev) => ({ ...prev, create: true }))
              }
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition"
            >
              ➕ Create Game
            </button>
          </div>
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
                {/* <div className="rounded-xl border border-yellow-300 bg-yellow-50 dark:bg-yellow-900/20 dark:border-yellow-700 p-4">
                  <p className="font-semibold text-yellow-700 dark:text-yellow-300 mb-2">
                    ⚠ Important
                  </p>

                  <p className="text-sm text-gray-700 dark:text-gray-300 leading-6">
                    Selecting a group below will immediately create and launch a
                    new game lobby for that group. Players belonging to the
                    selected group will be able to join until the lobby is closed.
                  </p>
                </div> */}

                <div>
                  <label className="block font-semibold mb-2">
                    Select Group
                  </label>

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
                <div>
                  <label className="block font-semibold mb-2">Game Title</label>

                  <input
                    type="text"
                    value={gameTitle}
                    onChange={(e) => setGameTitle(e.target.value)}
                    placeholder="Enter game title"
                    maxLength={150}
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
                  />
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
      </div>

      <div className="max-w-6xl mx-auto p-4">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg p-5">
          {/* Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {Object.keys(games)?.length == 0 && (
              <div className="text-red p-6">No game is found.</div>
            )}

            {Object.entries(games).map(([id, game]) => (
              // <div
              //   key={`game-${id}`}
              //   className="p-6 text-center text-black bg-white"
              // >
              <button
                key={`game-${id}`}
                onClick={() => joinGame(game)}
                className="w-full py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold transition"
              >
                <p className="text-xs text-white-700 dark:text-white-300 font-normal leading-6">
                  {game.title}
                </p>
                Join Game
              </button>
              // </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
