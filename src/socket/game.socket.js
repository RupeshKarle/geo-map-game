export default function registerGameSocket(socket, io) {
  socket.on("join_game", (gameId) => {
    socket.join(`game_${gameId}`);
  });

  socket.on("leave_game", (gameId) => {
    socket.leave(`game_${gameId}`);
  });
}
