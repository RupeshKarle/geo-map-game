import { useState, useEffect } from "react";
import api from "../api/axios.js";
import { getSocket } from "../services/socketService.js";
import { useNavigate } from "react-router-dom";

export default function Discover() {
  const [user, setUser] = useState({});
  const [games, setGames] = useState({});
  const navigate = useNavigate();

  const socket = getSocket();

  const getActiveGames = async () => {
    console.log({ games });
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
      console.log({ games });
    } catch (err) {
      console.log({ err });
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
    <div className="text-white p-6">
      {Object.keys(games)?.length == 0 && (
        <div className="text-red p-6">No game is found.</div>
      )}

      {Object.entries(games).map(([id, game]) => (
        <div key={`game-${id}`} className="p-6 text-center text-black bg-white">
          <button
            onClick={() => joinGame(game)}
            className="px-4 py-2 hover:bg-gray-100"
          >
            Join Game
          </button>
        </div>
      ))}
    </div>
  );
}
