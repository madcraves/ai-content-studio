// Hostinger's LiteSpeed Node.js loader starts the configured entry file with require().
// This CommonJS bridge uses dynamic import(), which supports ESM dependency graphs
// containing top-level await (unlike require() of the same graph).
// This file is in src/, alongside index.js, so use a same-directory relative path.
import("./index.js").catch((error) => {
  console.error("MadCraves Social API failed to start", error);
  process.exitCode = 1;
});
