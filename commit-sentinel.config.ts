/**
 * Workaround for commit-sentinel 0.3.0: importing `defineConfig` from the
 * package pulls in dist/index.js, which is still awaiting its top-level
 * `await run(...)`, creating an ESM cycle that deadlocks (exit 13).
 * Fixed on main / v0.4.0 by splitting the CLI entry (src/bin.ts).
 * Keep this config import-free until v0.4.0+ is on npm.
 *
 * @type {import('@silverwalls-labs/commit-sentinel').UserConfig}
 */
export default {
  extends: "conventional",
  rules: {
    "subject-case": ["error", { case: "lower" }],
    "subject-max-length": ["error", { max: 72 }],
  },
};
