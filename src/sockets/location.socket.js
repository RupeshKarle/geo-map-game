export default function registerLocationSocket(socket, io) {
  socket.on("join_location", (locationId) => {
    socket.join(`location_${locationId}`);
    // console.log(
    //   `User ${socket.user.user_id} joined location_${locationId}`
    // );
  });

  socket.on("leave_location", (locationId) => {
    socket.leave(`location_${locationId}`);
    // console.log(
    //   `User ${socket.user.user_id} leaved location_${locationId}`
    // );
  });
}
