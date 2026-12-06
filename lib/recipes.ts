// Integration recipes: the Google APIs a destination app needs, and the scopes it will typically request.
// Scopes are copied into the guide for reference; the destination app decides what it actually asks for.
export type Recipe = {
  id: string;
  label: string;
  services: string[];
  scopes: string[];
};

export const RECIPES: Recipe[] = [
  { id: "drive", label: "Google Drive", services: ["drive.googleapis.com"], scopes: ["https://www.googleapis.com/auth/drive.file"] },
  { id: "gmail", label: "Gmail", services: ["gmail.googleapis.com"], scopes: ["https://www.googleapis.com/auth/gmail.readonly"] },
  { id: "calendar", label: "Google Calendar", services: ["calendar-json.googleapis.com"], scopes: ["https://www.googleapis.com/auth/calendar.events"] },
  { id: "sheets", label: "Google Sheets", services: ["sheets.googleapis.com", "drive.googleapis.com"], scopes: ["https://www.googleapis.com/auth/spreadsheets"] },
  { id: "docs", label: "Google Docs", services: ["docs.googleapis.com", "drive.googleapis.com"], scopes: ["https://www.googleapis.com/auth/documents"] },
  { id: "people", label: "Sign in with Google (profile and email)", services: ["people.googleapis.com"], scopes: ["openid", "email", "profile"] },
  { id: "custom", label: "Something else", services: [], scopes: [] },
];

export const consoleLinks = (projectId: string) => ({
  branding: `https://console.cloud.google.com/auth/branding?project=${encodeURIComponent(projectId)}`,
  audience: `https://console.cloud.google.com/auth/audience?project=${encodeURIComponent(projectId)}`,
  dataAccess: `https://console.cloud.google.com/auth/scopes?project=${encodeURIComponent(projectId)}`,
  clients: `https://console.cloud.google.com/auth/clients?project=${encodeURIComponent(projectId)}`,
});
