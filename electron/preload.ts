import { contextBridge, ipcRenderer } from "electron";

type NetworkStatus = {
  online: boolean;
};

contextBridge.exposeInMainWorld("studio", {
  // Offline license activation
  getLicenseStatus: () =>
    ipcRenderer.invoke("license:status"),

  getMachineId: () =>
    ipcRenderer.invoke("license:machine-id"),

  activateLicense: (code: string) =>
    ipcRenderer.invoke("license:activate", code),

  // Social Hub — persistent client workspaces and post drafts
  listSocialClients: () => ipcRenderer.invoke("social:clients:list"),
  addSocialClient: (input: any) => ipcRenderer.invoke("social:clients:add", input),
  updateSocialClient: (input: any) => ipcRenderer.invoke("social:clients:update", input),
  deleteSocialClient: (id: number) => ipcRenderer.invoke("social:clients:delete", id),
  listSocialAccounts: (clientId: number) => ipcRenderer.invoke("social:accounts:list", clientId),
  getSocialCloudStatus: () => ipcRenderer.invoke("social:cloud:status"),
  loginSocialCloud: (input: { email: string; password: string }) => ipcRenderer.invoke("social:cloud:login", input),
  logoutSocialCloud: () => ipcRenderer.invoke("social:cloud:logout"),
  syncSocialCloudClient: (clientId: number) => ipcRenderer.invoke("social:cloud:sync-client", clientId),
  listCloudSocialAccounts: (clientId: number) => ipcRenderer.invoke("social:cloud:accounts:list", clientId),
  connectMetaAccount: (clientId: number) => ipcRenderer.invoke("social:cloud:connect-meta", clientId),
  disconnectCloudSocialAccount: (connectionId: string) => ipcRenderer.invoke("social:cloud:disconnect", connectionId),
  listSocialMedia: (clientId: number) => ipcRenderer.invoke("social:media:list", clientId),
  uploadSocialMedia: (clientId: number) => ipcRenderer.invoke("social:media:upload", clientId),
  deleteSocialMedia: (id: number) => ipcRenderer.invoke("social:media:delete", id),
  listSocialDrafts: (clientId?: number) => ipcRenderer.invoke("social:drafts:list", clientId),
  saveSocialDraft: (input: any) => ipcRenderer.invoke("social:drafts:save", input),
  updateSocialDraft: (input: any) => ipcRenderer.invoke("social:drafts:update", input),
  deleteSocialDraft: (id: number) => ipcRenderer.invoke("social:drafts:delete", id),

  // Dashboard
  dashboard: () =>
    ipcRenderer.invoke("dashboard:get"),

  // WordPress websites
  listSites: () =>
    ipcRenderer.invoke("sites:list"),

  addSite: (site: any) =>
    ipcRenderer.invoke("sites:add", site),

  deleteSite: (id: number) =>
    ipcRenderer.invoke("sites:delete", id),

  testSite: (id: number) =>
    ipcRenderer.invoke("sites:test", id),

  // AI providers
  saveProvider: (provider: any) =>
    ipcRenderer.invoke("providers:save", provider),

  listProviders: () =>
    ipcRenderer.invoke("providers:list"),

  // Pass provider ID consistently from the UI
  testProvider: (providerId: number | string) =>
    ipcRenderer.invoke("providers:test", providerId),

  // Context-aware article image search
  searchArticleImages: (input: any) => ipcRenderer.invoke("images:search", input),
  getArticleImage: (articleId: number) => ipcRenderer.invoke("images:get", articleId),

  // Articles
  // Agentic AI research and topic pipeline
  researchBlogTopics: (input: any) => ipcRenderer.invoke("agentic:research", input),
  listAgentTopics: (siteId?: number | string) => ipcRenderer.invoke("agentic:topics:list", siteId),
  updateAgentTopic: (input: any) => ipcRenderer.invoke("agentic:topic:update", input),

  listArticles: () =>
    ipcRenderer.invoke("articles:list"),

  deleteArticle: (id: number) =>
    ipcRenderer.invoke("articles:delete", id),

  aiEditArticle: (input: any) =>
    ipcRenderer.invoke("articles:ai-edit", input),

  generate: (input: any) =>
    ipcRenderer.invoke("articles:generate", input),

  publish: (input: any) =>
    ipcRenderer.invoke("articles:publish", input),

  saveEdit: (article: any) =>
    ipcRenderer.invoke("articles:save-edit", article),

  // Scheduler
  addSchedule: (item: any) =>
    ipcRenderer.invoke("schedule:add", item),

  listSchedules: () =>
    ipcRenderer.invoke("schedule:list"),

  deleteSchedule: (id: number) =>
    ipcRenderer.invoke("schedule:delete", id),

  // Automatic application updates
  getUpdateStatus: () => ipcRenderer.invoke("updates:status"),
  checkForUpdates: () => ipcRenderer.invoke("updates:check"),
  installUpdate: () => ipcRenderer.invoke("updates:install"),
  onUpdateStatus: (callback: (status: any) => void) => {
    const listener = (_event: any, status: any) => callback(status);
    ipcRenderer.on("updates:status", listener);
    return () => ipcRenderer.removeListener("updates:status", listener);
  },

  // Network status
  getConnectionStatus: async (): Promise<NetworkStatus> => {
    const result = await ipcRenderer.invoke("network:status");

    return {
      online: typeof result === "boolean"
        ? result
        : Boolean(result?.online)
    };
  },

  onNetworkStatus: (callback: (status: NetworkStatus) => void) => {
    const listener = (_event: any, status: any) => {
      callback({
        online: typeof status === "boolean"
          ? status
          : Boolean(status?.online)
      });
    };

    ipcRenderer.on("network:status-changed", listener);

    return () => {
      ipcRenderer.removeListener("network:status-changed", listener);
    };
  },

  // Scheduled job notifications
  onScheduled: (callback: (id: number) => void) => {
    const listener = (_event: any, id: number) => {
      callback(id);
    };

    ipcRenderer.on("job:scheduled", listener);

    return () => {
      ipcRenderer.removeListener("job:scheduled", listener);
    };
  }
});
