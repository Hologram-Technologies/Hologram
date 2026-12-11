// Starts the board in board.html (a file of its own, so the page's policy allows no inline script).
import { start } from "./board-host.mjs";
start(document.getElementById("board"));
