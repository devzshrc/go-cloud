import "server-only";
import { createCorsair, setupCorsair } from "corsair";
import { googlecloud } from "@corsair-dev/googlecloud";
import { env } from "@/server/env";
import { pool } from "@/server/db/pool";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/cloud-platform",
  "openid",
  "email",
];

function buildPlugin() {
  const base = googlecloud({ authType: "oauth_2", ...(env.quotaProject ? { quotaProject: env.quotaProject } : {}) });
  // The published plugin asks for cloud-platform only. Identity checks need openid + email, an account
  // chooser, and PKCE, so extend the public OAuth config (see PLAN.md, "Connect, reconnect, and disconnect").
  return {
    ...base,
    oauthConfig: {
      ...base.oauthConfig,
      scopes: GOOGLE_SCOPES,
      pkce: true,
      authParams: { access_type: "offline", prompt: "select_account consent" },
    },
  } as typeof base;
}

function create() {
  return createCorsair({
    plugins: [buildPlugin()],
    database: pool,
    kek: env.corsairKek,
    multiTenancy: true,
    manual: {
      baseUrl: `${env.appUrl}/connect`,
      redirectUri: env.callbackUrl,
    },
  });
}

const globalForCorsair = globalThis as unknown as {
  __gcdCorsair?: ReturnType<typeof create>;
  __gcdIntegration?: Promise<unknown>;
};

export const corsair = (globalForCorsair.__gcdCorsair ??= create());

/** Creates the integration row (idempotent). Integration-level credentials are set from Settings. */
export function ensureIntegration() {
  return (globalForCorsair.__gcdIntegration ??= setupCorsair(corsair).catch((error) => {
    globalForCorsair.__gcdIntegration = undefined;
    throw error;
  }));
}
