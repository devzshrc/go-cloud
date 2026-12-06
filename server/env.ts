import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get appUrl() {
    return required("APP_URL").replace(/\/$/, "");
  },
  get corsairKek() {
    return required("CORSAIR_KEK");
  },
  get vaultKey() {
    return required("VAULT_KEY");
  },
  get quotaProject() {
    return process.env.GOOGLE_QUOTA_PROJECT || undefined;
  },
  get secureCookies() {
    return this.appUrl.startsWith("https://");
  },
  get callbackUrl() {
    return `${this.appUrl}/api/oauth/google/callback`;
  },
};
