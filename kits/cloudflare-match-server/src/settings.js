import { checkPlatform } from "./playroom.js";

/** A game's settings, such as the secret TIC_TAC_TOE_SERVER_KEY, or null when it is not set up. */
export function settings(env, game) {
  const key =
    env[game.toUpperCase().replaceAll("-", "_") + "_SERVER_KEY"]?.trim();
  if (!key) return null;
  checkPlatform(env.PLATFORM);
  return { platform: env.PLATFORM, key };
}
