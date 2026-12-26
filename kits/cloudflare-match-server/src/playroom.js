// Everything Playroom signs or is told: allocation requests, tickets and callbacks.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const isUuid = (value) => typeof value === "string" && UUID.test(value);
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

export function checkPlatform(platform) {
  const url = new URL(platform);
  const local = url.protocol === "http:" && url.hostname === "127.0.0.1";
  if (url.origin !== platform || (url.protocol !== "https:" && !local))
    throw Error(
      "PLATFORM must be an https origin with no path, such as https://joinplayroom.in",
    );
}

export function connectPlayroom({ platform, key, callbackMs }) {
  const keys = createRemoteJWKSet(
    new URL("/.well-known/playroom-keys.json", platform),
    {
      timeoutDuration: callbackMs,
    },
  );
  const signing = hmac(
    createHash("sha256").update(key).digest(),
    "playroom.allocate.v1",
  );
  return {
    /** Fetches Playroom's public keys ahead of the first ticket. If it fails, that ticket fetches them. */
    warm: () => keys.reload().catch(() => {}),
    /** True when Playroom signed this exact request within the last minute. */
    signed(headers, body) {
      const stamp = headers.get("x-playroom-timestamp") ?? "";
      const signature = headers.get("x-playroom-signature") ?? "";
      if (!/^\d{10}$/.test(stamp) || !/^v1=[\da-f]{64}$/.test(signature))
        return false;
      if (Math.abs(Date.now() / 1000 - Number(stamp)) > 60) return false;
      const expected = hmac(
        signing,
        Buffer.concat([Buffer.from(stamp + "."), body]),
      );
      return timingSafeEqual(expected, Buffer.from(signature.slice(3), "hex"));
    },
    /**
     * The verified claims of a launch ticket or a recovery proof. Throws when invalid.
     * They name Playroom's ID for the game, which is not known before the game is published. What ties a
     * ticket to our game is its session: only a request signed with our server key can have reserved that.
     */
    async verify(token, recovery) {
      const lifetime = recovery ? 15 : 120;
      const { payload, protectedHeader } = await jwtVerify(token, keys, {
        issuer: platform,
        algorithms: ["EdDSA"],
        typ: recovery ? "playroom-recovery+jwt" : "playroom-launch+jwt",
        maxTokenAge: lifetime,
        requiredClaims: ["aud", "exp", "iat", "jti", "sub"],
      });
      if (
        !protectedHeader.kid ||
        !isUuid(payload.game) ||
        payload.aud !== payload.game ||
        payload.exp - payload.iat !== lifetime ||
        !isUuid(payload.jti)
      )
        throw Error("Invalid ticket");
      return payload;
    },
    call: (session, action, body) =>
      fetch(`${platform}/api/multiplayer/sessions/${session}/${action}`, {
        method: "POST",
        redirect: "manual", // a redirect is not a 200, so it counts as a failure
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + key,
        },
        body,
        signal: AbortSignal.timeout(callbackMs),
      }),
  };
}
