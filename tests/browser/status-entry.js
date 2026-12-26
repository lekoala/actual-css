// Test bundle for status.test.js: the status bar with what refreshes and hosts it.
import "../../src/js/dialog.js";
import "../../src/js/ajax.js";
import { status } from "../../src/js/status.js";

window.showStatus = status;
