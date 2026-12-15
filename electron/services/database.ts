import DatabaseDriver from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export class Database {
  private db: DatabaseDriver.Database;

  constructor(databasePath: string) {
    const directory = path.dirname(databasePath);

    fs.mkdirSync(directory, { recursive: true });

    this.db = new DatabaseDriver(databasePath);

    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("busy_timeout = 5000");

    // Keep a rolling pre-migration backup so app updates never overwrite user content.
    if (fs.existsSync(databasePath) && fs.statSync(databasePath).size > 0) {
      try {
        this.db.pragma("wal_checkpoint(FULL)");
        const backupDir = path.join(directory, "backups");
        fs.mkdirSync(backupDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        fs.copyFileSync(databasePath, path.join(backupDir, `studio-${stamp}.sqlite`));
        const backups = fs.readdirSync(backupDir)
          .filter((name) => name.endsWith(".sqlite"))
          .sort()
          .reverse();
        for (const oldBackup of backups.slice(5)) {
          fs.unlinkSync(path.join(backupDir, oldBackup));
        }
      } catch (backupError) {
        console.warn("Could not create the pre-update database backup:", backupError);
      }
    }

    this.initialize();
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS social_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        category TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS social_drafts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        caption TEXT NOT NULL,
        channels TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'draft',
        scheduled_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES social_clients(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_social_drafts_client ON social_drafts(client_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS social_draft_targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        draft_id INTEGER NOT NULL,
        platform TEXT NOT NULL,
        caption TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'draft',
        remote_post_id TEXT,
        error_message TEXT,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (draft_id) REFERENCES social_drafts(id) ON DELETE CASCADE,
        UNIQUE(draft_id, platform)
      );
      CREATE INDEX IF NOT EXISTS idx_social_targets_draft ON social_draft_targets(draft_id, id);
      CREATE TABLE IF NOT EXISTS social_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        platform TEXT NOT NULL,
        external_account_id TEXT NOT NULL,
        account_name TEXT NOT NULL,
        account_type TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'connected',
        granted_scopes TEXT NOT NULL DEFAULT '[]',
        connected_at TEXT,
        token_expires_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES social_clients(id) ON DELETE CASCADE,
        UNIQUE(client_id, platform, external_account_id)
      );
      CREATE INDEX IF NOT EXISTS idx_social_accounts_client ON social_accounts(client_id, platform);
      CREATE TABLE IF NOT EXISTS social_media_assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        original_filename TEXT NOT NULL,
        stored_path TEXT NOT NULL UNIQUE,
        mime_type TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES social_clients(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_social_media_client ON social_media_assets(client_id, created_at DESC);

    `);
    const socialDraftColumns = this.db.prepare("PRAGMA table_info(social_drafts)").all() as any[];
    if (!socialDraftColumns.some((column) => column.name === "media_ids")) {
      this.db.exec("ALTER TABLE social_drafts ADD COLUMN media_ids TEXT NOT NULL DEFAULT '[]'");
    }
    if (!socialDraftColumns.some((column) => column.name === "scheduled_at")) {
      this.db.exec("ALTER TABLE social_drafts ADD COLUMN scheduled_at TEXT");
    }
    // Backfill existing drafts once; legacy drafts retain their original caption and destinations.
    const legacyDrafts = this.db.prepare("SELECT id, caption, channels FROM social_drafts").all() as any[];
    const insertLegacyTarget = this.db.prepare("INSERT OR IGNORE INTO social_draft_targets (draft_id, platform, caption) VALUES (?, ?, ?)");
    const backfillTargets = this.db.transaction((rows: any[]) => {
      for (const row of rows) {
        let channels: string[] = [];
        try {
          const parsed = JSON.parse(String(row.channels || "[]"));
          if (Array.isArray(parsed)) channels = parsed.map((item) => String(item));
        } catch { channels = []; }
        for (const platform of channels) insertLegacyTarget.run(row.id, platform, row.caption);
      }
    });
    backfillTargets(legacyDrafts);
    const socialClientCount = Number((this.db.prepare("SELECT COUNT(*) AS count FROM social_clients").get() as any).count);
    if (socialClientCount === 0) {
      const seedClient = this.db.prepare("INSERT INTO social_clients (name, category) VALUES (?, ?)");
      const seed = this.db.transaction(() => {
        seedClient.run("Pioneer Billing", "Healthcare · USA");
        seedClient.run("Alfajar Travel", "Travel · UK");
        seedClient.run("MadCraves", "Agency brand");
      });
      seed();
    }
    const providerColumns = this.db.prepare("PRAGMA table_info(providers)").all() as any[];
    if (!providerColumns.some((column) => column.name === "base_url")) {
      this.db.exec("ALTER TABLE providers ADD COLUMN base_url TEXT");
    }
    const articleColumns = this.db.prepare("PRAGMA table_info(articles)").all() as any[];
    if (!articleColumns.some((column) => column.name === "featured_image_path")) {
      this.db.exec("ALTER TABLE articles ADD COLUMN featured_image_path TEXT");
    }
    const scheduleColumns = this.db.prepare("PRAGMA table_info(schedules)").all() as any[];
    if (!scheduleColumns.some((column) => column.name === "article_id")) {
      this.db.exec("ALTER TABLE schedules ADD COLUMN article_id INTEGER");
    }
  }

  // --------------------------------------------------
  // Database initialization
  // --------------------------------------------------

  private initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        token TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS providers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        base_url TEXT,
        api_key TEXT,
        encrypted INTEGER DEFAULT 0,
        enabled INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic TEXT,
        site_id INTEGER,
        status TEXT DEFAULT 'pending',
        error TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS articles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id INTEGER,
        provider TEXT,
        model TEXT,
        title TEXT NOT NULL,
        content TEXT,
        excerpt TEXT,
        slug TEXT,
        meta_title TEXT,
        meta_description TEXT,
        focus_keyword TEXT,
        keywords TEXT,
        status TEXT DEFAULT 'generated',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (job_id) REFERENCES jobs(id)
      );

      CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        topic TEXT,
        site_id INTEGER,
        run_at TEXT NOT NULL,
        enabled INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );


      CREATE TABLE IF NOT EXISTS agent_topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        site_id INTEGER,
        title TEXT NOT NULL,
        rationale TEXT DEFAULT '',
        search_intent TEXT DEFAULT '',
        primary_keyword TEXT DEFAULT '',
        secondary_keywords TEXT DEFAULT '[]',
        priority_score INTEGER DEFAULT 0,
        competition_signal TEXT DEFAULT '',
        research_notes TEXT DEFAULT '',
        sources TEXT DEFAULT '[]',
        status TEXT DEFAULT 'suggested',
        article_id INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
        FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_agent_topics_status ON agent_topics(status);

      CREATE INDEX IF NOT EXISTS idx_articles_job_id
      ON articles(job_id);

      CREATE INDEX IF NOT EXISTS idx_articles_status
      ON articles(status);

      CREATE INDEX IF NOT EXISTS idx_schedules_run_at
      ON schedules(run_at);

      CREATE INDEX IF NOT EXISTS idx_jobs_status
      ON jobs(status);
    `);
  }

  // --------------------------------------------------
  // Dashboard
  // --------------------------------------------------

  dashboard(): any {
    const totalArticles = this.db
      .prepare("SELECT COUNT(*) AS count FROM articles")
      .get() as any;

    const scheduled = this.db
      .prepare(
        "SELECT COUNT(*) AS count FROM schedules WHERE enabled = 1"
      )
      .get() as any;

    const totalSites = this.db
      .prepare("SELECT COUNT(*) AS count FROM sites")
      .get() as any;

    const totalProviders = this.db
      .prepare(
        "SELECT COUNT(*) AS count FROM providers WHERE enabled = 1"
      )
      .get() as any;

    const completedJobs = this.db
      .prepare(
        "SELECT COUNT(*) AS count FROM jobs WHERE status = 'completed'"
      )
      .get() as any;

    const failedJobs = this.db
      .prepare(
        "SELECT COUNT(*) AS count FROM jobs WHERE status = 'failed'"
      )
      .get() as any;

    return {
      totalArticles: totalArticles.count,
      scheduled: scheduled.count,
      totalSites: totalSites.count,
      totalProviders: totalProviders.count,
      completedJobs: completedJobs.count,
      failedJobs: failedJobs.count
    };
  }

  // --------------------------------------------------
  // WordPress websites
  // --------------------------------------------------

  listSites(): any[] {
    return this.db
      .prepare(`
        SELECT id, name, url, created_at
        FROM sites
        ORDER BY id DESC
      `)
      .all() as any[];
  }

  addSite(site: any): any {
    if (!site?.name || !site?.url || !site?.token) {
      throw new Error(
        "Website name, URL and authentication token are required."
      );
    }

    const result = this.db.prepare(`
      INSERT INTO sites (name, url, token)
      VALUES (?, ?, ?)
    `).run(
      String(site.name).trim(),
      String(site.url).trim().replace(/\/+$/, ""),
      String(site.token).trim()
    );

    return this.getSite(Number(result.lastInsertRowid));
  }

  getSite(id: number): any {
    return this.db
      .prepare("SELECT * FROM sites WHERE id = ?")
      .get(id) as any;
  }

  deleteSite(id: number): any {
    return this.db
      .prepare("DELETE FROM sites WHERE id = ?")
      .run(id);
  }

  // --------------------------------------------------
  // AI providers
  // --------------------------------------------------

  saveProvider(provider: any): any {
    if (
      !provider?.name ||
      !provider?.provider ||
      !provider?.model
    ) {
      throw new Error(
        "Provider name, provider type and model are required."
      );
    }

    const apiKey =
      provider.api_key ??
      provider.apiKey ??
      null;

    if (provider.id) {
      const existing = this.db
        .prepare("SELECT id FROM providers WHERE id = ?")
        .get(provider.id) as any;

      if (existing) {
        this.db.prepare(`
          UPDATE providers
          SET name = ?,
              provider = ?,
              model = ?,
              base_url = ?,
              api_key = ?,
              encrypted = ?,
              enabled = ?
          WHERE id = ?
        `).run(
          provider.name,
          provider.provider,
          provider.model,
          provider.base_url || provider.baseUrl || null,
          apiKey,
          provider.encrypted ? 1 : 0,
          provider.enabled === false ? 0 : 1,
          provider.id
        );

        return {
          id: provider.id,
          success: true
        };
      }
    }

    const result = this.db.prepare(`
      INSERT INTO providers (
        name,
        provider,
        model,
        base_url,
        api_key,
        encrypted,
        enabled
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      provider.name,
      provider.provider,
      provider.model,
      provider.base_url || provider.baseUrl || null,
      apiKey,
      provider.encrypted ? 1 : 0,
      provider.enabled === false ? 0 : 1
    );

    return {
      id: Number(result.lastInsertRowid),
      success: true
    };
  }

  listProviders(): any[] {
    return this.db.prepare(`
      SELECT
        id,
        name,
        provider,
        model,
        base_url,
        enabled,
        created_at
      FROM providers
      ORDER BY id DESC
    `).all() as any[];
  }

  getProvider(id: number): any {
    return this.db.prepare("SELECT * FROM providers WHERE id = ?").get(id) as any;
  }

  getEnabledProviders(): any[] {
    return this.db.prepare(`
      SELECT *
      FROM providers
      WHERE enabled = 1
      ORDER BY id ASC
    `).all() as any[];
  }

  deleteProvider(id: number): any {
    return this.db
      .prepare("DELETE FROM providers WHERE id = ?")
      .run(id);
  }

  // --------------------------------------------------
  // Articles
  // --------------------------------------------------

  listArticles(): any[] {
    return this.db.prepare(`
      SELECT *
      FROM articles
      ORDER BY id DESC
    `).all() as any[];
  }

  getArticle(id: number): any {
    return this.db
      .prepare("SELECT * FROM articles WHERE id = ?")
      .get(id) as any;
  }

  deleteArticle(id: number): any {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error("A valid article ID is required.");
    }
    return this.db.prepare("DELETE FROM articles WHERE id = ?").run(id);
  }

  setArticleImage(id: number, imagePath: string): any {
    return this.db.prepare(
      "UPDATE articles SET featured_image_path = ? WHERE id = ?"
    ).run(imagePath, id);
  }

  // --------------------------------------------------
  // Jobs
  // --------------------------------------------------

  createJob(input: any): number {
    const result = this.db.prepare(`
      INSERT INTO jobs (topic, site_id, status)
      VALUES (?, ?, 'processing')
    `).run(
      input?.topic ?? input?.keyword ?? "",
      input?.siteId ?? input?.site_id ?? null
    );

    return Number(result.lastInsertRowid);
  }

  getJob(id: number): any {
    return this.db
      .prepare("SELECT * FROM jobs WHERE id = ?")
      .get(id) as any;
  }

  listJobs(): any[] {
    return this.db.prepare(`
      SELECT *
      FROM jobs
      ORDER BY id DESC
    `).all() as any[];
  }

  // --------------------------------------------------
  // Save AI generation results
  // --------------------------------------------------

  saveGenerationResults(jobId: number, results: any[]): void {
    if (!Array.isArray(results) || results.length === 0) {
      throw new Error("AI generation returned no articles.");
    }

    const insert = this.db.prepare(`
      INSERT INTO articles (
        job_id,
        provider,
        model,
        title,
        content,
        excerpt,
        slug,
        meta_title,
        meta_description,
        focus_keyword,
        keywords,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generated')
    `);

    const saveAll = this.db.transaction((items: any[]) => {
      for (const item of items) {
        const article = item?.article ?? item;

        if (!article?.title || !article?.content) {
          throw new Error(
            "An AI result is missing its title or article content."
          );
        }

        insert.run(
          jobId,
          item.provider ?? article.provider ?? "",
          item.model ?? article.model ?? "",
          article.title,
          article.content,
          article.excerpt ?? "",
          article.slug ?? "",
          article.meta_title ??
            article.metaTitle ??
            article.title,
          article.meta_description ??
            article.metaDescription ??
            "",
          article.focus_keyword ??
            article.focusKeyword ??
            "",
          Array.isArray(article.keywords)
            ? article.keywords.join(", ")
            : article.keywords ?? ""
        );
      }
    });

    saveAll(results);

    this.db.prepare(`
      UPDATE jobs
      SET status = 'completed', error = NULL
      WHERE id = ?
    `).run(jobId);
  }

  failJob(jobId: number, error: any): void {
    this.db.prepare(`
      UPDATE jobs
      SET status = 'failed',
          error = ?
      WHERE id = ?
    `).run(
      String(error?.message ?? error),
      jobId
    );
  }

  // --------------------------------------------------
  // Edit articles
  // --------------------------------------------------

  updateArticle(article: any): any {
    if (!article?.id) {
      throw new Error("Article ID is required.");
    }

    return this.db.prepare(`
      UPDATE articles
      SET title = ?,
          content = ?,
          excerpt = ?,
          slug = ?,
          meta_title = ?,
          meta_description = ?,
          focus_keyword = ?,
          keywords = ?
      WHERE id = ?
    `).run(
      article.title ?? "",
      article.content ?? "",
      article.excerpt ?? "",
      article.slug ?? "",
      article.meta_title ?? article.metaTitle ?? "",
      article.meta_description ??
        article.metaDescription ??
        "",
      article.focus_keyword ??
        article.focusKeyword ??
        "",
      Array.isArray(article.keywords)
        ? article.keywords.join(", ")
        : article.keywords ?? "",
      article.id
    );
  }

  // --------------------------------------------------
  // WordPress publishing status
  // --------------------------------------------------

  markPublished(id: number): any {
    return this.db.prepare(`
      UPDATE articles
      SET status = 'draft'
      WHERE id = ?
    `).run(id);
  }

  // --------------------------------------------------
  // Scheduling
  // --------------------------------------------------

  addSchedule(item: any): any {
    const runAt = item?.run_at ?? item?.runAt ?? item?.scheduled_at ?? item?.scheduledAt;
    const articleId = Number(item?.article_id ?? item?.articleId);
    const siteId = Number(item?.site_id ?? item?.siteId);
    if (typeof runAt !== "string" || !runAt.trim() || Number.isNaN(Date.parse(runAt.replace(" ", "T")))) {
      throw new Error("A valid schedule date and time are required.");
    }
    if (!Number.isInteger(articleId) || articleId <= 0 || !this.getArticle(articleId)) {
      throw new Error("Select a valid generated article.");
    }
    if (!Number.isInteger(siteId) || siteId <= 0 || !this.getSite(siteId)) {
      throw new Error("Select a valid connected WordPress website.");
    }
    const normalizedRunAt = runAt.trim().replace("T", " ").replace(/Z$/, "").replace(/\\.\\d+$/, "");
    const result = this.db.prepare(`
      INSERT INTO schedules (title, topic, site_id, article_id, run_at, enabled)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      String(item.title ?? item.topic ?? "Scheduled article"),
      String(item.topic ?? item.title ?? ""),
      siteId,
      articleId,
      normalizedRunAt,
      item.enabled === false ? 0 : 1
    );
    return { id: Number(result.lastInsertRowid), success: true };
  }

  listSchedules(): any[] {
    return this.db.prepare(`
      SELECT schedules.*, articles.title AS article_title, sites.name AS site_name
      FROM schedules
      LEFT JOIN articles ON articles.id = schedules.article_id
      LEFT JOIN sites ON sites.id = schedules.site_id
      ORDER BY schedules.run_at ASC
    `).all() as any[];
  }

  // Newly added method required by main.ts
  getSchedule(id: number): any {
    return this.db.prepare(`
      SELECT *
      FROM schedules
      WHERE id = ?
      LIMIT 1
    `).get(id) as any;
  }

  deleteSchedule(id: number): any {
    return this.db
      .prepare("DELETE FROM schedules WHERE id = ?")
      .run(id);
  }

  getDueSchedules(): any[] {
    return this.db.prepare(`
      SELECT *
      FROM schedules
      WHERE enabled = 1
      AND datetime(run_at) <= datetime('now', 'localtime')
      ORDER BY run_at ASC
    `).all() as any[];
  }

  markScheduleTriggered(id: number): void {
    this.db.prepare(`
      UPDATE schedules
      SET enabled = 0
      WHERE id = ?
    `).run(id);
  }


  // --------------------------------------------------
  // Social Hub: persistent local client workspaces and drafts
  // --------------------------------------------------

  listSocialClients(): any[] {
    return this.db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM social_drafts d WHERE d.client_id = c.id) AS draft_count
      FROM social_clients c
      ORDER BY c.name COLLATE NOCASE ASC
    `).all() as any[];
  }

  addSocialClient(input: any): any {
    const name = typeof input?.name === "string" ? input.name.trim() : "";
    const category = typeof input?.category === "string" ? input.category.trim() : "";
    if (!name || name.length > 120) throw new Error("Client name is required and must be 120 characters or fewer.");
    if (category.length > 120) throw new Error("Client category must be 120 characters or fewer.");
    try {
      const result = this.db.prepare("INSERT INTO social_clients (name, category) VALUES (?, ?)").run(name, category);
      return this.getSocialClient(Number(result.lastInsertRowid));
    } catch (error: any) {
      if (String(error?.message || "").includes("UNIQUE")) throw new Error("A client workspace with this name already exists.");
      throw error;
    }
  }

  getSocialClient(id: number): any {
    return this.db.prepare("SELECT * FROM social_clients WHERE id = ?").get(id) as any;
  }

  updateSocialClient(input: any): any {
    const id = Number(input?.id);
    const name = typeof input?.name === "string" ? input.name.trim() : "";
    const category = typeof input?.category === "string" ? input.category.trim() : "";
    if (!Number.isInteger(id) || id <= 0 || !this.getSocialClient(id)) throw new Error("Client workspace not found.");
    if (!name || name.length > 120 || category.length > 120) throw new Error("Enter a valid client name and category.");
    try {
      this.db.prepare("UPDATE social_clients SET name = ?, category = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(name, category, id);
      return this.getSocialClient(id);
    } catch (error: any) {
      if (String(error?.message || "").includes("UNIQUE")) throw new Error("A client workspace with this name already exists.");
      throw error;
    }
  }

  deleteSocialClient(id: number): any {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid client workspace.");
    const count = Number((this.db.prepare("SELECT COUNT(*) AS count FROM social_clients").get() as any).count);
    if (count <= 1) throw new Error("At least one client workspace must remain.");
    return this.db.prepare("DELETE FROM social_clients WHERE id = ?").run(id);
  }

  // Connection cache contains profile metadata only. OAuth credentials are never stored in SQLite.
  listSocialAccounts(clientId: number): any[] {
    if (!Number.isInteger(clientId) || clientId <= 0 || !this.getSocialClient(clientId)) {
      throw new Error("Client workspace not found.");
    }
    const rows = this.db.prepare(`
      SELECT id, client_id, platform, external_account_id, account_name, account_type,
        status, granted_scopes, connected_at, token_expires_at, last_error, created_at, updated_at
      FROM social_accounts
      WHERE client_id = ?
      ORDER BY platform ASC, account_name COLLATE NOCASE ASC
    `).all(clientId) as any[];
    return rows.map((row) => ({ ...row, granted_scopes: this.safeJsonArray(row.granted_scopes) }));
  }

  private getSocialDraftTargets(draftId: number): any[] {
    return this.db.prepare(`
      SELECT id, draft_id, platform, caption, status, remote_post_id, error_message, published_at, created_at, updated_at
      FROM social_draft_targets
      WHERE draft_id = ?
      ORDER BY id ASC
    `).all(draftId) as any[];
  }

  listSocialDrafts(clientId?: number): any[] {
    const rows = clientId
      ? this.db.prepare("SELECT * FROM social_drafts WHERE client_id = ? ORDER BY updated_at DESC, id DESC").all(clientId)
      : this.db.prepare("SELECT * FROM social_drafts ORDER BY updated_at DESC, id DESC").all();
    return (rows as any[]).map((row) => ({
      ...row,
      channels: this.safeJsonArray(row.channels),
      media_ids: this.safeJsonArray(row.media_ids),
      targets: this.getSocialDraftTargets(Number(row.id)),
    }));
  }

  private normalizeSocialSchedule(value: unknown): string | null {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
      throw new Error("Choose a valid scheduled date and time.");
    }
    const date = new Date(value);
    if (date.getTime() <= Date.now()) throw new Error("Scheduled time must be in the future.");
    return date.toISOString();
  }

  private normalizeSocialMediaIds(value: unknown, clientId: number): number[] {
    const ids = Array.isArray(value) ? [...new Set(value.map(Number))] : [];
    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) throw new Error("Invalid media selection.");
    for (const id of ids) {
      const asset = this.db.prepare("SELECT id FROM social_media_assets WHERE id = ? AND client_id = ?").get(id, clientId);
      if (!asset) throw new Error("Selected media does not belong to this client workspace.");
    }
    return ids;
  }

  saveSocialDraft(input: any): any {
    const clientId = Number(input?.clientId);
    const caption = typeof input?.caption === "string" ? input.caption.trim() : "";
    const scheduledAt = this.normalizeSocialSchedule(input?.scheduledAt);
    const channels: string[] = Array.isArray(input?.channels) ? [...new Set<string>(input.channels.map((item: unknown) => String(item)))] : [];
    const allowed = ["Facebook", "Instagram", "TikTok", "YouTube", "LinkedIn", "X", "Pinterest"];
    if (!Number.isInteger(clientId) || clientId <= 0 || !this.getSocialClient(clientId)) throw new Error("Choose a valid client workspace.");
    if (!caption || caption.length > 10000) throw new Error("Post caption is required and must be 10,000 characters or fewer.");
    if (!channels.length || channels.some((channel) => !allowed.includes(channel))) throw new Error("Choose at least one supported social platform.");
    const save = this.db.transaction(() => {
      const mediaIds = this.normalizeSocialMediaIds(input?.mediaIds, clientId);
      const result = this.db.prepare("INSERT INTO social_drafts (client_id, caption, channels, status, scheduled_at, media_ids) VALUES (?, ?, ?, ?, ?, ?)").run(clientId, caption, JSON.stringify(channels), scheduledAt ? "scheduled" : "draft", scheduledAt, JSON.stringify(mediaIds));
      const draftId = Number(result.lastInsertRowid);
      const insertTarget = this.db.prepare("INSERT INTO social_draft_targets (draft_id, platform, caption, status) VALUES (?, ?, ?, 'draft')");
      const rawTargetCaptions: unknown = input?.targetCaptions;
      const targetCaptions: Record<string, string> =
        rawTargetCaptions !== null &&
        typeof rawTargetCaptions === "object" &&
        !Array.isArray(rawTargetCaptions)
          ? Object.fromEntries(
              Object.entries(rawTargetCaptions as Record<string, unknown>)
                .filter((entry): entry is [string, string] => typeof entry[1] === "string")
            )
          : {};
      for (const platform of channels) {
        const override = typeof targetCaptions[platform] === "string" ? targetCaptions[platform].trim() : "";
        if (override.length > 10000) throw new Error(`${platform} caption must be 10,000 characters or fewer.`);
        insertTarget.run(draftId, platform, override || caption);
      }
      return draftId;
    });
    return this.getSocialDraft(save());
  }

  updateSocialDraft(input: any): any {
    const id = Number(input?.id);
    const existing = Number.isInteger(id) && id > 0
      ? this.db.prepare("SELECT * FROM social_drafts WHERE id = ?").get(id) as any
      : null;
    if (!existing) throw new Error("Draft not found.");
    const existingTargets = this.getSocialDraftTargets(id);
    if (existingTargets.some((target) => target.status !== "draft")) {
      throw new Error("A post with publishing activity cannot be edited.");
    }
    const clientId = Number(input?.clientId);
    const caption = typeof input?.caption === "string" ? input.caption.trim() : "";
    const channels: string[] = Array.isArray(input?.channels)
      ? [...new Set<string>(input.channels.filter((item: unknown): item is string => typeof item === "string"))]
      : [];
    const allowed = ["Facebook", "Instagram", "TikTok", "YouTube", "LinkedIn", "X", "Pinterest"];
    const scheduledAt = this.normalizeSocialSchedule(input?.scheduledAt);
    if (clientId !== Number(existing.client_id)) throw new Error("A draft must remain in its original client workspace.");
    if (!caption || caption.length > 10000) throw new Error("Post caption is required and must be 10,000 characters or fewer.");
    if (!channels.length || channels.some((channel) => !allowed.includes(channel))) throw new Error("Choose at least one supported social platform.");
    const rawTargetCaptions: unknown = input?.targetCaptions;
    const targetCaptions: Record<string, string> =
      rawTargetCaptions !== null && typeof rawTargetCaptions === "object" && !Array.isArray(rawTargetCaptions)
        ? Object.fromEntries(Object.entries(rawTargetCaptions as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
        : {};
    const save = this.db.transaction(() => {
      const mediaIds = this.normalizeSocialMediaIds(input?.mediaIds, clientId);
      this.db.prepare("UPDATE social_drafts SET caption = ?, channels = ?, status = ?, scheduled_at = ?, media_ids = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(caption, JSON.stringify(channels), scheduledAt ? "scheduled" : "draft", scheduledAt, JSON.stringify(mediaIds), id);
      this.db.prepare("DELETE FROM social_draft_targets WHERE draft_id = ?").run(id);
      const insertTarget = this.db.prepare("INSERT INTO social_draft_targets (draft_id, platform, caption, status) VALUES (?, ?, ?, 'draft')");
      for (const platform of channels) {
        const override = (targetCaptions[platform] || "").trim();
        if (override.length > 10000) throw new Error(`${platform} caption must be 10,000 characters or fewer.`);
        insertTarget.run(id, platform, override || caption);
      }
    });
    save();
    return this.getSocialDraft(id);
  }

  getSocialDraft(id: number): any {
    const row: any = this.db.prepare("SELECT * FROM social_drafts WHERE id = ?").get(id);
    return row ? {
      ...row,
      channels: this.safeJsonArray(row.channels),
      media_ids: this.safeJsonArray(row.media_ids),
      targets: this.getSocialDraftTargets(id),
    } : null;
  }

  deleteSocialDraft(id: number): any {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid draft.");
    return this.db.prepare("DELETE FROM social_drafts WHERE id = ?").run(id);
  }

  // --------------------------------------------------
  // Social Hub: local media asset metadata
  // --------------------------------------------------

  listSocialMedia(clientId: number): any[] {
    if (!Number.isInteger(clientId) || clientId <= 0 || !this.getSocialClient(clientId)) {
      throw new Error("Client workspace not found.");
    }
    return this.db.prepare(`
      SELECT id, client_id, original_filename, mime_type, file_size_bytes, created_at
      FROM social_media_assets
      WHERE client_id = ?
      ORDER BY created_at DESC, id DESC
    `).all(clientId) as any[];
  }

  getSocialMediaAsset(id: number): any {
    if (!Number.isInteger(id) || id <= 0) return null;
    return this.db.prepare("SELECT * FROM social_media_assets WHERE id = ?").get(id) as any;
  }

  addSocialMedia(input: any): any {
    const clientId = Number(input?.clientId);
    const filename = typeof input?.originalFilename === "string" ? input.originalFilename.trim() : "";
    const storedPath = typeof input?.storedPath === "string" ? input.storedPath.trim() : "";
    const mimeType = typeof input?.mimeType === "string" ? input.mimeType.trim().toLowerCase() : "";
    const fileSize = Number(input?.fileSizeBytes);
    if (!Number.isInteger(clientId) || clientId <= 0 || !this.getSocialClient(clientId)) throw new Error("Client workspace not found.");
    if (!filename || filename.length > 255 || !storedPath || !mimeType || !Number.isSafeInteger(fileSize) || fileSize <= 0) {
      throw new Error("Invalid media asset metadata.");
    }
    const result = this.db.prepare(`
      INSERT INTO social_media_assets (client_id, original_filename, stored_path, mime_type, file_size_bytes)
      VALUES (?, ?, ?, ?, ?)
    `).run(clientId, filename, storedPath, mimeType, fileSize);
    return this.getSocialMediaAsset(Number(result.lastInsertRowid));
  }

  deleteSocialMedia(id: number): any {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid media asset.");
    const remove = this.db.transaction(() => {
      const asset = this.getSocialMediaAsset(id);
      if (!asset) return null;
      const drafts = this.db.prepare("SELECT id, media_ids FROM social_drafts WHERE client_id = ?").all(asset.client_id) as any[];
      const updateDraft = this.db.prepare("UPDATE social_drafts SET media_ids = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
      for (const draft of drafts) {
        const ids = this.safeJsonArray(draft.media_ids).map(Number).filter((mediaId) => mediaId !== id);
        updateDraft.run(JSON.stringify(ids), draft.id);
      }
      this.db.prepare("DELETE FROM social_media_assets WHERE id = ?").run(id);
      return asset;
    });
    return remove();
  }

  // --------------------------------------------------
  // Database shutdown
  // --------------------------------------------------

  // Agentic AI topic pipeline persistence.
  saveAgentTopics(siteId: number, topics: any[]): any[] {
    const insert = this.db.prepare(`
      INSERT INTO agent_topics (
        site_id, title, rationale, search_intent, primary_keyword,
        secondary_keywords, priority_score, competition_signal, research_notes, sources, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'suggested')
    `);
    const save = this.db.transaction((items: any[]) => items.map((topic) => {
      const result = insert.run(
        siteId,
        String(topic.title || "").slice(0, 240),
        String(topic.rationale || ""),
        String(topic.searchIntent || ""),
        String(topic.primaryKeyword || ""),
        JSON.stringify(Array.isArray(topic.secondaryKeywords) ? topic.secondaryKeywords.slice(0, 4) : []),
        Math.max(0, Math.min(100, Number(topic.priorityScore) || 0)),
        String(topic.competitionSignal || ""),
        String(topic.researchNotes || ""),
        JSON.stringify(Array.isArray(topic.sources) ? topic.sources : [])
      );
      return Number(result.lastInsertRowid);
    }));
    return save(topics).map((id) => this.getAgentTopic(id));
  }

  listAgentTopics(siteId?: number): any[] {
    const rows = siteId
      ? this.db.prepare("SELECT * FROM agent_topics WHERE site_id = ? ORDER BY priority_score DESC, id DESC").all(siteId)
      : this.db.prepare("SELECT * FROM agent_topics ORDER BY priority_score DESC, id DESC").all();
    return (rows as any[]).map((row) => ({
      ...row,
      secondary_keywords: this.safeJsonArray(row.secondary_keywords),
      sources: this.safeJsonArray(row.sources),
    }));
  }

  getAgentTopic(id: number): any {
    const row: any = this.db.prepare("SELECT * FROM agent_topics WHERE id = ?").get(id);
    if (!row) return null;
    return { ...row, secondary_keywords: this.safeJsonArray(row.secondary_keywords), sources: this.safeJsonArray(row.sources) };
  }

  updateAgentTopic(id: number, status: string, articleId?: number): any {
    const allowed = ["suggested", "approved", "writing", "draft_ready", "rejected", "failed"];
    if (!allowed.includes(status)) throw new Error("Invalid topic pipeline status.");
    this.db.prepare("UPDATE agent_topics SET status = ?, article_id = COALESCE(?, article_id) WHERE id = ?").run(status, articleId || null, id);
    return this.getAgentTopic(id);
  }

  private safeJsonArray(value: any): any[] {
    try {
      const parsed = JSON.parse(String(value || "[]"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  close(): void {
    if (this.db.open) {
      this.db.close();
    }
  }
}
