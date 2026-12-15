export {};

declare global {
  interface Website {
    id: number;
    name: string;
    url: string;
    token?: string;
  }

  interface AIProvider {
    id: number;
    name: string;
    provider: string;
    model: string;
    baseUrl?: string;
    enabled?: boolean;
    builtIn?: boolean;
  }

  interface Article {
    id: number;
    title: string;
    content: string;
    provider?: string;
    model?: string;
    excerpt?: string;
    slug?: string;
    meta_title?: string;
    meta_description?: string;
    focus_keyword?: string;
    keywords?: string;
    status?: string;
    created_at?: string;
  }

  interface Schedule {
    id: number;
    title?: string;
    run_at: string;
    enabled: boolean;
    [key: string]: unknown;
  }

  interface DashboardStats {
    totalArticles?: number;
    scheduled?: number;
    [key: string]: unknown;
  }

  interface LicenseStatus {
    activated: boolean;
    valid: boolean;
    machineId: string;
    licensee?: string;
    message?: string;
  }

  interface StudioAPI {
    getLicenseStatus: () => Promise<LicenseStatus>;
    getMachineId: () => Promise<string>;
    activateLicense: (code: string) => Promise<LicenseStatus>;

    dashboard: () => Promise<DashboardStats>;
    listSocialClients: () => Promise<Array<{ id: number; name: string; category: string; draft_count?: number }>>;
    addSocialClient: (input: { name: string; category?: string }) => Promise<any>;
    updateSocialClient: (input: { id: number; name: string; category?: string }) => Promise<any>;
    deleteSocialClient: (id: number) => Promise<any>;
    listSocialMedia: (clientId: number) => Promise<Array<{ id: number; client_id: number; original_filename: string; mime_type: string; file_size_bytes: number; created_at: string; preview?: string | null }>>;
    uploadSocialMedia: (clientId: number) => Promise<any[]>;
    deleteSocialMedia: (id: number) => Promise<any>;
    listSocialAccounts: (clientId: number) => Promise<Array<{ id: number; client_id: number; platform: string; external_account_id: string; account_name: string; account_type: string; status: string; granted_scopes: string[]; connected_at?: string | null; token_expires_at?: string | null; last_error?: string | null }>>;
    getSocialCloudStatus: () => Promise<{ connected: boolean; email: string }>;
    loginSocialCloud: (input: { email: string; password: string }) => Promise<{ connected: boolean; email: string }>;
    logoutSocialCloud: () => Promise<{ connected: boolean }>;
    syncSocialCloudClient: (clientId: number) => Promise<{ id: string; local_workspace_id: number; name: string; category: string }>;
    listCloudSocialAccounts: (clientId: number) => Promise<Array<{ id: string; platform: string; external_account_id: string; account_name: string; account_type: string; status: string; granted_scopes: string[]; connected_at?: string | null; token_expires_at?: string | null; last_error?: string | null }>>;
    connectMetaAccount: (clientId: number) => Promise<{ opened: boolean; expires_in: number }>;
    disconnectCloudSocialAccount: (connectionId: string) => Promise<{ ok: boolean; disconnected: boolean }>;
    listSocialDrafts: (clientId?: number) => Promise<Array<{ id: number; client_id: number; caption: string; channels: string[]; media_ids?: number[]; targets: Array<{ id: number; draft_id: number; platform: string; caption: string; status: string; remote_post_id?: string | null; error_message?: string | null; published_at?: string | null }>; status: string; scheduled_at?: string | null; created_at: string; updated_at: string }>>;
    saveSocialDraft: (input: { clientId: number; caption: string; channels: string[]; targetCaptions?: Record<string, string>; mediaIds?: number[]; scheduledAt?: string | null }) => Promise<any>;
    updateSocialDraft: (input: { id: number; clientId: number; caption: string; channels: string[]; targetCaptions?: Record<string, string>; mediaIds?: number[]; scheduledAt?: string | null }) => Promise<any>;
    deleteSocialDraft: (id: number) => Promise<any>;
    listSites: () => Promise<Website[]>;
    addSite: (site: Partial<Website>) => Promise<any>;
    deleteSite: (id: number) => Promise<any>;

    saveProvider: (provider: Partial<AIProvider> & {
      apiKey?: string;
      api_key?: string;
      baseUrl?: string;
      base_url?: string;
    }) => Promise<any>;

    listProviders: () => Promise<AIProvider[]>;
    listArticles: () => Promise<Article[]>;
    searchArticleImages: (input: { articleId: number }) => Promise<any>;
    getArticleImage: (articleId: number) => Promise<string | null>;
    generate: (input: any) => Promise<any>;
    publish: (input: any) => Promise<any>;
    saveEdit: (article: Partial<Article>) => Promise<any>;
    aiEditArticle: (input: { articleId: number; instructions: string; providerId: string }) => Promise<any>;

    addSchedule: (item: Partial<Schedule>) => Promise<any>;
    listSchedules: () => Promise<Schedule[]>;
    deleteSchedule: (id: number) => Promise<any>;

    onScheduled: (callback: (id: number) => void) => () => void;
  }

  interface Window {
    studio: StudioAPI;
  }
}
