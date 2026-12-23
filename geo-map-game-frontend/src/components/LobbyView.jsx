export const LobbyView = async ({ lobbyData }) => {
  const { game, players } = lobbyData ?? {};

  return (
    <>
      <div> Players </div>
      {Object.keys(players).length > 0 && (
        <div key={players?.id}>{players.name}</div>
      )}
    </>
  );
};
