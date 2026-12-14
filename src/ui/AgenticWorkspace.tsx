import React, { useEffect, useMemo, useState } from "react";

const studio = window.studio as any;

type Props = {
  sites: any[];
  providers: any[];
  onRefresh: () => Promise<void>;
  notify: (message: string, isError?: boolean) => void;
};

export default function AgenticWorkspace({ sites, providers, onRefresh, notify }: Props) {
  const [siteId, setSiteId] = useState("");
  const [providerId, setProviderId] = useState("");
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [topics, setTopics] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTopic, setActiveTopic] = useState<number | null>(null);

  const configuredProviders = useMemo(
    () => providers.filter((item: any) => item.configured && item.enabled !== false),
    [providers]
  );

  useEffect(() => {
    if (!siteId && sites.length) setSiteId(String(sites[0].id));
  }, [sites, siteId]);

  useEffect(() => {
    if (!providerId && configuredProviders.length) setProviderId(String(configuredProviders[0].id));
  }, [configuredProviders, providerId]);

  async function refreshTopics(selectedSite = siteId) {
    const result = await studio.listAgentTopics(selectedSite ? Number(selectedSite) : undefined);
    setTopics(Array.isArray(result) ? result : []);
  }

  useEffect(() => {
    void refreshTopics(siteId).catch((error: any) => notify(error?.message || "Could not load topic ideas.", true));
  }, [siteId]);

  async function research() {
    if (!siteId) return notify("Connect and select a WordPress website first.", true);
    if (!providerId) return notify("Configure an AI provider first.", true);
    if (niche.trim().length < 3) return notify("Describe the website niche or services before researching.", true);
    setLoading(true);
    try {
      const result = await studio.researchBlogTopics({ siteId: Number(siteId), providerId, niche: niche.trim(), audience: audience.trim() });
      setTopics(Array.isArray(result?.topics) ? result.topics : []);
      notify(`Research completed. ${result?.topics?.length || 0} new topic opportunities saved.`);
    } catch (error: any) {
      notify(error?.message || "Agentic research failed.", true);
    } finally {
      setLoading(false);
    }
  }

  async function setTopicStatus(topic: any, status: string) {
    setActiveTopic(Number(topic.id));
    try {
      const updated = await studio.updateAgentTopic({ id: Number(topic.id), status });
      setTopics((current) => current.map((item) => Number(item.id) === Number(topic.id) ? updated : item));
    } catch (error: any) {
      notify(error?.message || "Could not update topic status.", true);
    } finally {
      setActiveTopic(null);
    }
  }

  async function createArticle(topic: any) {
    if (!providerId) return notify("Configure an AI provider first.", true);
    setActiveTopic(Number(topic.id));
    try {
      await studio.updateAgentTopic({ id: Number(topic.id), status: "writing" });
      setTopics((current) => current.map((item) => Number(item.id) === Number(topic.id) ? { ...item, status: "writing" } : item));
      const sourceBrief = (Array.isArray(topic.sources) ? topic.sources : []).map((source: any) =>
        `- ${source.title} — ${source.url}\\n  Evidence: ${source.snippet || "No snippet supplied"}`
      ).join("\\n");
      const result = await studio.generate({
        topic: topic.title,
        keyword: topic.primary_keyword,
        providerId,
        wordCount: 2000,
        tone: "Professional, authoritative, reader-first",
        multiAgent: false,
        siteId: Number(siteId),
        instructions: [
          "AGENTIC RESEARCH BRIEF: Create a genuinely useful article based on the following researched opportunity.",
          "Research rationale: " + topic.rationale,
          "Search intent: " + topic.search_intent,
          "Research notes: " + topic.research_notes,
          "Exactly four secondary keywords must be used: " + (Array.isArray(topic.secondary_keywords) ? topic.secondary_keywords.join(", ") : ""),
          "Use the supplied source URLs only when relevant. Do not invent facts, statistics or citations. Link/cite only facts that the supplied evidence supports.",
          "Verified research sources:\\n" + (sourceBrief || "No sources attached; keep claims conservative and do not fabricate citations."),
          "Write an original article; do not mention that an AI agent generated it."
        ].join("\\n\\n"),
      });
      if (!result?.ok || !result?.jobId) throw new Error("Article generation did not complete successfully.");
      const saved = await studio.listArticles();
      const article = (Array.isArray(saved) ? saved : []).find((item: any) => Number(item.job_id) === Number(result.jobId));
      if (!article) throw new Error("Generation finished but the saved article could not be located.");
      const updated = await studio.updateAgentTopic({ id: Number(topic.id), status: "draft_ready", articleId: Number(article.id) });
      setTopics((current) => current.map((item) => Number(item.id) === Number(topic.id) ? updated : item));
      await onRefresh();
      notify(`Blog created and saved to Article Library: ${article.title}`);
    } catch (error: any) {
      await studio.updateAgentTopic({ id: Number(topic.id), status: "failed" }).catch(() => {});
      await refreshTopics();
      notify(error?.message || "Automatic blog creation failed.", true);
    } finally {
      setActiveTopic(null);
    }
  }

  const selectedSite = sites.find((site: any) => String(site.id) === siteId);

  return (
    <div className="agentic-workspace">
      <section className="welcome-panel agentic-hero">
        <div>
          <span className="eyebrow">AUTONOMOUS CONTENT STRATEGY</span>
          <h1>Agentic AI Research & Blog Studio</h1>
          <p>Research your website niche, discover evidence-backed blog opportunities, approve ideas and let AI create WordPress-ready articles.</p>
        </div>
        <div className="agentic-hero-mark">✦</div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><h3>Research Configuration</h3><p>The research agent reads your website context and live web search results before proposing topics.</p></div>
          <span className="status-badge">Live research</span>
        </div>
        <div className="form-grid">
          <div className="form-group">
            <label>Website</label>
            <select value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">Choose a connected website</option>
              {sites.map((site: any) => <option key={site.id} value={String(site.id)}>{site.name} — {site.url}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>AI Research Provider</label>
            <select value={providerId} onChange={(event) => setProviderId(event.target.value)}>
              <option value="">Choose a configured provider</option>
              {configuredProviders.map((provider: any) => <option key={provider.id} value={String(provider.id)}>{provider.name} · {provider.model}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Website Niche / Services</label>
            <input value={niche} onChange={(event) => setNiche(event.target.value)} placeholder="e.g. medical billing, Umrah travel, managed IT services" />
            <small>Be specific. Include your core services, products or subject area.</small>
          </div>
          <div className="form-group">
            <label>Target Audience (optional)</label>
            <input value={audience} onChange={(event) => setAudience(event.target.value)} placeholder="e.g. US healthcare providers and practice managers" />
          </div>
        </div>
        {selectedSite && <p className="agentic-selected-site">Researching <strong>{selectedSite.name}</strong> · {selectedSite.url}</p>}
        <div className="button-row agentic-research-actions">
          <button type="button" className="primary-button" disabled={loading || !siteId || !providerId || niche.trim().length < 3} onClick={() => void research()}>
            {loading ? <><span className="button-spinner" /> Researching web and finding topics...</> : "✦ Research & Suggest Blog Topics"}
          </button>
          <button type="button" className="secondary-button" disabled={loading || !siteId} onClick={() => void refreshTopics()}>Refresh Topic Pipeline</button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><h3>Blog Opportunity Pipeline</h3><p>Review topic recommendations, approve ideas and generate articles. New articles are saved to Article Library, not published live.</p></div>
          <span className="status-badge">{topics.length} topics</span>
        </div>
        {topics.length === 0 ? (
          <div className="agentic-empty"><div>✧</div><strong>No research topics yet</strong><span>Choose a website, describe its niche and run your first research cycle.</span></div>
        ) : (
          <div className="agentic-topic-list">
            {topics.map((topic: any) => {
              const busy = activeTopic === Number(topic.id);
              const secondary = Array.isArray(topic.secondary_keywords) ? topic.secondary_keywords : [];
              const sources = Array.isArray(topic.sources) ? topic.sources : [];
              return <article className="agentic-topic-card" key={topic.id}>
                <div className="agentic-topic-topline">
                  <span className="agentic-topic-intent">{topic.search_intent || "Informational"}</span>
                  <span className={`agentic-topic-status status-${topic.status || "suggested"}`}>{String(topic.status || "suggested").replace("_", " ")}</span>
                </div>
                <div className="agentic-topic-heading">
                  <div><h4>{topic.title}</h4><p>{topic.rationale}</p></div>
                  <div className="agentic-score"><strong>{topic.priority_score}</strong><span>Opportunity<br/>score</span></div>
                </div>
                <div className="agentic-topic-keywords">
                  <div><small>Primary keyword</small><strong>{topic.primary_keyword}</strong></div>
                  <div><small>Secondary keywords</small><span>{secondary.join(" · ")}</span></div>
                </div>
                <div className="agentic-topic-research"><strong>Research notes</strong><p>{topic.research_notes}</p><small>Competition signal: {topic.competition_signal}</small></div>
                {sources.length > 0 && <div className="agentic-sources"><strong>Research sources</strong>{sources.map((source: any, index: number) => <a key={source.url || index} href={source.url} target="_blank" rel="noreferrer">{source.title || source.url} ↗</a>)}</div>}
                <div className="button-row agentic-topic-actions">
                  {topic.status === "draft_ready" ? <span className="connected">✓ Article saved to Article Library</span> : <>
                    <button type="button" className="secondary-button" disabled={busy || topic.status === "writing"} onClick={() => void setTopicStatus(topic, "approved")}>Approve Topic</button>
                    <button type="button" className="primary-button" disabled={busy || !providerId || topic.status === "writing"} onClick={() => void createArticle(topic)}>{busy || topic.status === "writing" ? "Creating article..." : "✦ Create Blog Automatically"}</button>
                    <button type="button" className="danger-button" disabled={busy} onClick={() => void setTopicStatus(topic, "rejected")}>Dismiss</button>
                  </>}
                </div>
              </article>;
            })}
          </div>
        )}
      </section>
      <section className="agentic-process-note">
        <strong>Autonomy and publishing safeguards</strong>
        <span>Research and topic suggestions use live web results. Priority scores are editorial estimates, not measured search-volume metrics. Blog creation saves a new article in your library; publishing to WordPress remains a separate, human-approved action.</span>
      </section>
    </div>
  );
}
