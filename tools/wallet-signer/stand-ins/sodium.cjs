// Stand-in for sodium-native in a tab. WDK calls one function of it, sodium_memzero. Unlike the empty one Tether's
// own note suggests, this one does overwrite the bytes (a best effort: the engine may have kept copies).
module.exports = { sodium_memzero(b) { if (b && typeof b.fill === "function") b.fill(0); } };
