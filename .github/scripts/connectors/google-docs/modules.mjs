/** Déclare le connecteur Google Docs et ses options de lancement. */
export const googleDocsMimeType = "application/vnd.google-apps.document";

export const googleDriveModules = Object.freeze({
  "google-docs": Object.freeze({
    configKey: "documents",
    defaultEnabled: true,
    mimeType: googleDocsMimeType,
    apiScope: "https://www.googleapis.com/auth/documents.readonly",
  }),
});
