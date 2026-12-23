import { Router } from "express";
import {
  joinGame,
  leaveGame,
  create,
  index,
  checkGroupAvail,
  openLobby,
  closeLobby,
  startGame,
  switchAdmin,
  pauseGame,
  resumeGame,
  endGame,
  getGameSettings,
  // startGameValidation,
} from "./game.controller.js";
// import rateLimit from "express-rate-limit";

const router = Router();

router.post("/join/:gameId/:groupId", joinGame);
router.post("/leave/:gameId/:groupId", leaveGame);
router.post("/create", create);
router.post("/games", index);
router.get("/game-settings/:gameId/:groupId", getGameSettings);
router.post("/lobby/close/:gameId/:groupId", closeLobby);
router.post("/lobby/open/:gameId/:groupId", openLobby);
router.post("/start-game/:gameId", startGame);
router.post("/switch-admin/:gameId/:groupId", switchAdmin);
router.post("/pause/:gameId/:groupId", pauseGame);
router.post("/resume/:gameId/:groupId", resumeGame);
router.post("/end/:gameId/:groupId", endGame);

router.get("/group-availability{/:groupId}", checkGroupAvail);
// router.get("/my-hand/:gameId", getMyHand);
// router.post("/:gameId/validate-start", startGameValidation);

export default router;
