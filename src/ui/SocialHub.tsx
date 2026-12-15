import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./social-hub.css";

type Client = { id: number; name: string; category: string; draft_count?: number };
type DraftTarget = { id: number; draft_id: number; platform: string; caption: string; status: string; remote_post_id?: string | null; error_message?: string | null; published_at?: string | null };
type Draft = { id: number; client_id: number; caption: string; channels: string[]; media_ids?: number[]; targets: DraftTarget[]; status: string; scheduled_at?: string | null; created_at: string; updated_at: string };
type MediaAsset = { id: number; client_id: number; original_filename: string; mime_type: string; file_size_bytes: number; created_at: string; preview?: string | null };
type SocialAccount = { id: number | string; client_id?: number; platform: string; external_account_id: string; account_name: string; account_type: string; status: string; granted_scopes: string[]; connected_at?: string | null; token_expires_at?: string | null; last_error?: string | null };

const platforms = ["Facebook", "Instagram", "TikTok", "YouTube", "LinkedIn", "X", "Pinterest"];

export default function SocialHub() {
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState<number | null>(null);
  const [newClient, setNewClient] = useState("");
  const [caption, setCaption] = useState("");
  const [targetCaptions, setTargetCaptions] = useState<Record<string, string>>({});
  const [scheduledAt, setScheduledAt] = useState("");
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null);
  const [selected, setSelected] = useState<string[]>(["Facebook", "Instagram", "LinkedIn"]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [selectedMediaIds, setSelectedMediaIds] = useState<number[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [cloudStatus, setCloudStatus] = useState<{ connected: boolean; email: string }>({ connected: false, email: "" });
  const [cloudEmail, setCloudEmail] = useState("");
  const [cloudPassword, setCloudPassword] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [category, setCategory] = useState("");
  const [tab, setTab] = useState("Overview");
  const activeClient = clients.find((client) => client.id === clientId) || clients[0];
  const clientDrafts = useMemo(() => drafts.filter((draft) => draft.client_id === clientId), [drafts, clientId]);
  const refreshClients = useCallback(async (preferredId?: number) => {
    const rows = await window.studio.listSocialClients();
    setClients(rows);
    setClientId((current) => preferredId && rows.some((item) => item.id === preferredId) ? preferredId : current && rows.some((item) => item.id === current) ? current : rows[0]?.id ?? null);
  }, []);
  const refreshDrafts = useCallback(async (id?: number | null) => {
    if (!id) { setDrafts([]); return; }
    setDrafts(await window.studio.listSocialDrafts(id));
  }, []);

  useEffect(() => {
    let alive = true;
    window.studio.getSocialCloudStatus()
      .then((status) => { if (alive) { setCloudStatus(status); setCloudEmail(status.email || ""); } })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    window.studio.listSocialClients().then((rows) => {
      if (!alive) return;
      setClients(rows);
      setClientId(rows[0]?.id ?? null);
    }).catch((error: any) => setNotice(error?.message || "Unable to load client workspaces."))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    void refreshDrafts(clientId).catch((error: any) => setNotice(error?.message || "Unable to load drafts."));
  }, [clientId, refreshDrafts]);

  useEffect(() => {
    let alive = true;
    if (!clientId) { setAccounts([]); return; }
    setAccounts([]);
    setAccountsLoading(true);
    const load = cloudStatus.connected
      ? window.studio.listCloudSocialAccounts(clientId)
      : window.studio.listSocialAccounts(clientId);
    load.then((rows) => { if (alive) setAccounts(rows as SocialAccount[]); })
      .catch((error: any) => { if (alive) setNotice(error?.message || "Unable to load connected accounts."); })
      .finally(() => { if (alive) setAccountsLoading(false); });
    return () => { alive = false; };
  }, [clientId, cloudStatus.connected]);

  useEffect(() => { setSelectedMediaIds([]); }, [clientId]);

  useEffect(() => {
    let alive = true;
    if (!clientId) { setMedia([]); return; }
    setMediaLoading(true);
    window.studio.listSocialMedia(clientId)
      .then((rows) => { if (alive) setMedia(rows); })
      .catch((error: any) => { if (alive) setNotice(error?.message || "Unable to load media library."); })
      .finally(() => { if (alive) setMediaLoading(false); });
    return () => { alive = false; };
  }, [clientId]);

  async function signInCloud(event: React.FormEvent) {
    event.preventDefault();
    if (!cloudEmail.trim() || !cloudPassword || cloudBusy) return;
    setCloudBusy(true); setNotice("");
    try {
      const status = await window.studio.loginSocialCloud({ email: cloudEmail.trim(), password: cloudPassword });
      setCloudStatus(status); setCloudPassword("");
      if (clientId) setAccounts(await window.studio.listCloudSocialAccounts(clientId) as SocialAccount[]);
      setNotice("Signed in to MadCraves Social Hub cloud.");
    } catch (error: any) { setNotice(error?.message || "Social Hub sign-in failed."); }
    finally { setCloudBusy(false); }
  }

  async function signOutCloud() {
    try {
      await window.studio.logoutSocialCloud();
      setCloudStatus({ connected: false, email: "" });
      setAccounts(clientId ? await window.studio.listSocialAccounts(clientId) as SocialAccount[] : []);
      setNotice("Signed out from Social Hub cloud. Local drafts and media remain on this computer.");
    } catch (error: any) { setNotice(error?.message || "Unable to sign out."); }
  }

  async function connectMeta() {
    if (!clientId || cloudBusy) return;
    setCloudBusy(true); setNotice("");
    try {
      await window.studio.syncSocialCloudClient(clientId);
      await window.studio.connectMetaAccount(clientId);
      setNotice("Meta authorization opened in your browser. Complete Facebook's approval, then click Refresh accounts.");
    } catch (error: any) { setNotice(error?.message || "Unable to start Meta authorization."); }
    finally { setCloudBusy(false); }
  }

  async function refreshCloudAccounts() {
    if (!clientId || !cloudStatus.connected) return;
    setAccountsLoading(true);
    try {
      const rows = await window.studio.listCloudSocialAccounts(clientId);
      setAccounts(rows as SocialAccount[]);
      setNotice(rows.length ? "Connected social accounts refreshed." : "No Meta Pages or Instagram Professional profiles have been connected yet.");
    } catch (error: any) { setNotice(error?.message || "Unable to refresh cloud accounts."); }
    finally { setAccountsLoading(false); }
  }

  async function disconnectAccount(id: string | number) {
    if (typeof id !== "string" || !window.confirm("Disconnect this social account and delete its stored access token?")) return;
    try {
      await window.studio.disconnectCloudSocialAccount(id);
      await refreshCloudAccounts();
      setNotice("Social account disconnected and its stored credential deleted.");
    } catch (error: any) { setNotice(error?.message || "Unable to disconnect account."); }
  }

  async function uploadMedia() {
    if (!clientId) return;
    try {
      const added = await window.studio.uploadSocialMedia(clientId);
      const rows = await window.studio.listSocialMedia(clientId);
      setMedia(rows);
      if (added.length) {
        setSelectedMediaIds((current) => [...new Set([...current, ...added.map((item: any) => Number(item.id))])]);
        setNotice(`${added.length} media file(s) added to this client library.`);
      }
    } catch (error: any) { setNotice(error?.message || "Unable to upload media."); }
  }

  async function deleteMedia(id: number) {
    if (!window.confirm("Delete this media file from the client library?")) return;
    try {
      await window.studio.deleteSocialMedia(id);
      setMedia((rows) => rows.filter((item) => item.id !== id));
      setSelectedMediaIds((ids) => ids.filter((item) => item !== id));
      setNotice("Media file deleted.");
    } catch (error: any) { setNotice(error?.message || "Unable to delete media."); }
  }

  async function addClient(event: React.FormEvent) {
    event.preventDefault();
    const name = newClient.trim();
    if (!name || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const created = await window.studio.addSocialClient({ name, category: category.trim() });
      await refreshClients(Number(created.id));
      setNewClient("");
      setCategory("");
      setNotice("Client workspace saved to this computer.");
    } catch (error: any) { setNotice(error?.message || "Unable to create client workspace."); }
    finally { setSaving(false); }
  }

  async function deleteClient() {
    if (!activeClient || clients.length <= 1) return;
    if (!window.confirm("Delete this client workspace and its saved Social Hub drafts?")) return;
    try {
      await window.studio.deleteSocialClient(activeClient.id);
      await refreshClients();
      setNotice("Client workspace and its drafts deleted.");
    } catch (error: any) { setNotice(error?.message || "Unable to delete client."); }
  }

  function toLocalDateTime(value?: string | null): string {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (part: number) => String(part).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function editDraft(draft: Draft) {
    setEditingDraftId(draft.id);
    setCaption(draft.caption);
    setSelected(draft.channels);
    setTargetCaptions(Object.fromEntries((draft.targets || []).map((target) => [target.platform, target.caption === draft.caption ? "" : target.caption])));
    setScheduledAt(toLocalDateTime(draft.scheduled_at));
    setTab("Create post");
  }

  async function saveDraft() {
    if (!caption.trim() || selected.length === 0 || !clientId || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const payload = { clientId, caption: caption.trim(), channels: selected, targetCaptions, mediaIds: selectedMediaIds, scheduledAt: scheduledAt || null };
      if (editingDraftId) await window.studio.updateSocialDraft({ ...payload, id: editingDraftId });
      else await window.studio.saveSocialDraft(payload);
      setCaption("");
      setTargetCaptions({});
      setScheduledAt("");
      setEditingDraftId(null);
      await refreshClients(clientId);
      await refreshDrafts(clientId);
      setTab("Posts & drafts");
      setNotice(editingDraftId ? "Post updated." : scheduledAt ? "Post added to your local schedule." : "Draft saved in your AI Content Studio database.");
    } catch (error: any) { setNotice(error?.message || "Unable to save draft."); }
    finally { setSaving(false); }
  }

  function cancelEditing() {
    setEditingDraftId(null);
    setCaption("");
    setTargetCaptions({});
    setScheduledAt("");
    setSelected(["Facebook", "Instagram", "LinkedIn"]);
    setSelectedMediaIds([]);
  }

  async function deleteDraft(id: number) {
    if (!window.confirm("Delete this saved draft?")) return;
    try {
      await window.studio.deleteSocialDraft(id);
      await refreshDrafts(clientId);
      await refreshClients(clientId || undefined);
      setNotice("Draft deleted.");
    } catch (error: any) { setNotice(error?.message || "Unable to delete draft."); }
  }

  return (
    <div className="social-hub">
      {notice && <div className="social-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")}>×</button></div>}
      {loading ? <section className="social-panel social-empty">Loading saved client workspaces…</section> : !clients.length ? <section className="social-panel social-empty">No client workspaces yet. Add your first client to get started.</section> : <>
      <div className="social-hub-heading">
        <div><span className="social-eyebrow">MADCRAVES · MULTI-CLIENT WORKSPACE</span><h2>Social Hub</h2><p>Plan, prepare and manage content across your clients' social channels.</p></div>
        <span className="social-demo-pill">Saved on this computer</span>
      </div>
      <div className="social-toolbar">
        <label className="social-client-select">Client workspace
          <select value={clientId ?? ""} onChange={(event) => setClientId(Number(event.target.value))}>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select>
        </label>
        <form className="social-add-client" onSubmit={addClient}><input value={newClient} onChange={(event) => setNewClient(event.target.value)} placeholder="New client name" aria-label="New client name" /><input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Industry / region (optional)" aria-label="Client category" /><button className="primary-button" type="submit" disabled={!newClient.trim() || saving}>{saving ? "Saving…" : "+ Add client"}</button></form>
      </div>
      <div className="social-tabs">{["Overview", "Accounts", "Create post", "Media Library", "Posts & drafts", "Calendar", "Analytics"].map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
      {tab === "Overview" && <>
        <div className="social-welcome"><div><span className="social-eyebrow">CURRENT WORKSPACE</span><h3>{activeClient?.name}</h3><p>{activeClient?.category || "Client workspace"} · Manage this client's social presence from one place.</p></div><div className="social-action-row"><button className="secondary-button" disabled={clients.length <= 1} onClick={() => void deleteClient()}>Delete client</button><button className="primary-button" onClick={() => setTab("Create post")}>Create a post</button></div></div>
        <div className="social-stat-grid"><div><span>Connected accounts</span><strong>{accounts.filter((account) => account.status === "connected").length}</strong><small>{accounts.length ? "Authorized profiles in this workspace" : "No profiles connected yet"}</small></div><div><span>Saved drafts</span><strong>{clientDrafts.length}</strong><small>Saved in local database</small></div><div><span>Scheduled posts</span><strong>{clientDrafts.filter((draft) => draft.scheduled_at && new Date(draft.scheduled_at).getTime() > Date.now()).length}</strong><small>Saved in local schedule</small></div><div><span>Platforms supported in roadmap</span><strong>7</strong><small>Availability depends on official APIs</small></div></div>
        <section className="social-panel"><div className="social-panel-title"><div><h3>Social channels</h3><p>Facebook Pages and Instagram Professional profiles can be connected from Accounts. Other platforms are being added in stages.</p></div><button className="secondary-button" onClick={() => setTab("Accounts")}>Manage accounts</button></div><div className="social-platform-grid">{platforms.map((platform) => <div className="social-platform" key={platform}><span className="social-platform-mark">{platform.slice(0,1)}</span><strong>{platform}</strong><small>{accounts.some((account) => account.platform.toLowerCase() === platform.toLowerCase() && account.status === "connected") ? "Connected" : "Not connected"}</small></div>)}</div></section>
      </>}
      {tab === "Accounts" && <section className="social-panel">
        <div className="social-panel-title"><div><h3>Connected social accounts</h3><p>{activeClient?.name} · Secure cloud connections are scoped to this client workspace.</p></div><span className="social-count">{accounts.length} profiles</span></div>
        {!cloudStatus.connected ? <div className="social-cloud-login">
          <h4>Connect MadCraves Social Hub</h4>
          <p>Sign in with your MadCraves/Supabase account. Your session is encrypted in Windows secure storage; no Supabase service key is placed in this desktop app.</p>
          <form onSubmit={signInCloud} className="social-add-client">
            <input type="email" autoComplete="username" value={cloudEmail} onChange={(event) => setCloudEmail(event.target.value)} placeholder="Account email" aria-label="Social Hub account email" required />
            <input type="password" autoComplete="current-password" value={cloudPassword} onChange={(event) => setCloudPassword(event.target.value)} placeholder="Password" aria-label="Social Hub account password" required />
            <button className="primary-button" type="submit" disabled={cloudBusy || !cloudEmail.trim() || !cloudPassword}>{cloudBusy ? "Signing in…" : "Sign in"}</button>
          </form>
        </div> : <div className="social-cloud-login">
          <div className="social-panel-title"><div><h4>Cloud account connected</h4><p>{cloudStatus.email} · {activeClient?.name} is securely mapped to your cloud workspace.</p></div><button className="secondary-button" onClick={() => void signOutCloud()}>Sign out</button></div>
          <div className="social-action-row"><button className="primary-button" disabled={cloudBusy || !clientId} onClick={() => void connectMeta()}>{cloudBusy ? "Opening…" : "Connect Facebook / Instagram"}</button><button className="secondary-button" disabled={accountsLoading} onClick={() => void refreshCloudAccounts()}>{accountsLoading ? "Refreshing…" : "Refresh accounts"}</button></div>
          <small>Meta authorization opens on Facebook. You must manage a Facebook Page; Instagram must be a linked Professional account.</small>
        </div>}
        {accountsLoading ? <div className="social-empty">Loading account profiles…</div> : accounts.length > 0 ? <div className="social-connected-list">{accounts.map((account) => <article className="social-connected-account" key={account.id}><span className="social-platform-mark">{account.platform.slice(0,1)}</span><div><strong>{account.account_name}</strong><small>{account.platform} · {account.account_type || "Social profile"}</small><small>Permissions: {account.granted_scopes?.length ? account.granted_scopes.join(", ") : "Not reported"}</small>{account.token_expires_at && <small>Token expiry: {new Date(account.token_expires_at).toLocaleString()}</small>}</div><span className={"social-account-state " + account.status}>{account.status.replace(/_/g, " ")}</span>{cloudStatus.connected && <button className="secondary-button" onClick={() => void disconnectAccount(account.id)}>Disconnect</button>}</article>)}</div> : <div className="social-empty"><strong>No accounts connected for {activeClient?.name}</strong><p>{cloudStatus.connected ? "Use Connect Facebook / Instagram above to authorize the Meta business accounts." : "Sign in to enable secure account connections. This app does not collect social-network passwords."}</p></div>}
        <div className="social-platform-grid">{platforms.map((platform) => <div className="social-platform" key={platform}><span className="social-platform-mark">{platform.slice(0,1)}</span><strong>{platform}</strong><small>{accounts.some((account) => account.platform.toLowerCase() === platform.toLowerCase() && account.status === "connected") ? "Profile connected" : platform === "Facebook" || platform === "Instagram" ? "Meta OAuth available" : "Provider integration pending"}</small></div>)}</div>
      </section>}
      {tab === "Create post" && <section className="social-panel social-composer"><div className="social-panel-title"><div><h3>{editingDraftId ? "Edit post" : "Create a multi-platform post"}</h3><p>Choose channels, write once, then optionally customize each platform's caption.</p></div><span className="social-count">{selected.length} channels selected</span></div><label>Post caption<textarea rows={7} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder={"Write a caption for " + (activeClient?.name || "this client") + "..."} /></label><div className="social-select-label">Publish destinations</div><div className="social-check-grid">{platforms.map((platform) => <label key={platform}><input type="checkbox" checked={selected.includes(platform)} onChange={(event) => setSelected((items) => event.target.checked ? [...items, platform] : items.filter((item) => item !== platform))} />{platform}</label>)}</div>{selected.length > 0 && <div className="social-platform-overrides"><div className="social-select-label">Platform-specific caption overrides <small>(optional — leave blank to use the main caption)</small></div>{selected.map((platform) => <label className="social-override-field" key={platform}><strong>{platform}</strong><textarea rows={3} maxLength={10000} value={targetCaptions[platform] || ""} onChange={(event) => setTargetCaptions((current) => ({ ...current, [platform]: event.target.value }))} placeholder={caption.trim() || "Enter the main caption above first…"} /></label>)}</div>}<div className="social-media-picker"><div className="social-panel-title"><div><h4>Media attachments</h4><p>Select files from this client's library or upload new images/videos.</p></div><button className="secondary-button" type="button" onClick={() => void uploadMedia()}>+ Upload media</button></div>{selectedMediaIds.length > 0 && <small>{selectedMediaIds.length} file(s) selected for this draft</small>}<div className="social-media-strip">{media.filter((item) => selectedMediaIds.includes(item.id)).map((item) => <span key={item.id}>{item.original_filename}</span>)}</div><button className="text-button" type="button" onClick={() => setTab("Media Library")}>Browse Media Library</button></div><label className="social-schedule-field">Schedule date & time <small>Optional · stored locally in this app's schedule</small><input type="datetime-local" value={scheduledAt} min={toLocalDateTime(new Date(Date.now() + 60_000).toISOString())} onChange={(event) => setScheduledAt(event.target.value)} /></label><div className="social-composer-footer"><span>{scheduledAt ? "This post will appear in your local schedule; it will not auto-publish until a platform connection is configured." : "Draft is saved locally. This does not publish to social platforms."}</span><div className="social-action-row">{editingDraftId && <button className="secondary-button" type="button" onClick={cancelEditing}>Cancel edit</button>}<button className="primary-button" disabled={!caption.trim() || selected.length === 0 || saving} onClick={() => void saveDraft()}>{saving ? "Saving…" : editingDraftId ? "Update post" : scheduledAt ? "Save schedule" : "Save draft"}</button></div></div></section>}
      {tab === "Media Library" && <section className="social-panel"><div className="social-panel-title"><div><h3>Media Library</h3><p>{activeClient?.name} · Files are saved in this app's local data folder.</p></div><button className="primary-button" onClick={() => void uploadMedia()}>+ Upload files</button></div><p className="social-media-hint">Images: JPG, PNG, WebP, GIF · Videos: MP4, WebM, MOV · Maximum 100 MB per file.</p>{mediaLoading ? <div className="social-empty">Loading media…</div> : media.length ? <div className="social-media-grid">{media.map((item) => <article className={"social-media-card " + (selectedMediaIds.includes(item.id) ? "selected" : "")} key={item.id}><label className="social-media-select"><input type="checkbox" checked={selectedMediaIds.includes(item.id)} onChange={(event) => setSelectedMediaIds((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))}/><span>Select for post</span></label>{item.preview ? <img src={item.preview} alt={item.original_filename}/> : <div className="social-media-file">{item.mime_type.startsWith("video/") ? "VIDEO" : "FILE"}</div>}<strong title={item.original_filename}>{item.original_filename}</strong><small>{(item.file_size_bytes / (1024 * 1024)).toFixed(2)} MB · {item.mime_type}</small><button className="secondary-button" onClick={() => void deleteMedia(item.id)}>Delete</button></article>)}</div> : <div className="social-empty"><strong>Your media library is empty</strong><p>Upload images and videos to reuse them in your social drafts.</p></div>}<div className="social-action-row"><button className="primary-button" onClick={() => setTab("Create post")}>Use selected media in post ({selectedMediaIds.length})</button></div></section>}
      {tab === "Posts & drafts" && <section className="social-panel"><div className="social-panel-title"><div><h3>Posts & drafts</h3><p>{activeClient?.name || "Client"} · Saved in AI Content Studio</p></div><button className="primary-button" onClick={() => setTab("Create post")}>+ Create post</button></div>{clientDrafts.length ? clientDrafts.map((draft) => <article className="social-draft" key={draft.id}><div><strong>{draft.caption.slice(0,100)}{draft.caption.length > 100 ? "…" : ""}</strong><small>{new Date(draft.created_at + "Z").toLocaleString()} · {draft.scheduled_at ? "Scheduled for " + new Date(draft.scheduled_at).toLocaleString() : "Draft"}</small><small>{draft.channels.join(" · ")}</small><div className="social-target-list">{(draft.targets || []).map((target) => <span className="social-target-chip" key={target.id}><strong>{target.platform}</strong><small>{target.status === "draft" ? "Draft target" : target.status}</small>{target.caption !== draft.caption && <small>Custom caption</small>}</span>)}</div></div><div className="social-action-row"><span className="social-draft-status">{draft.scheduled_at ? "Scheduled" : "Saved draft"}</span><button className="secondary-button" onClick={() => editDraft(draft)}>Edit</button><button className="secondary-button" onClick={() => void deleteDraft(draft.id)}>Delete</button></div></article>) : <div className="social-empty"><strong>No drafts yet</strong><p>Create a post and save it as a draft to see it here.</p></div>}</section>}
      {tab === "Calendar" && <section className="social-panel"><div className="social-panel-title"><div><h3>Publishing calendar</h3><p>Upcoming posts saved to this device for {activeClient?.name}.</p></div><button className="primary-button" onClick={() => { cancelEditing(); setTab("Create post"); }}>+ Schedule post</button></div>{clientDrafts.filter((draft) => draft.scheduled_at).sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at))).length ? clientDrafts.filter((draft) => draft.scheduled_at).sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at))).map((draft) => <article className="social-draft" key={draft.id}><div><strong>{draft.caption.slice(0,120)}{draft.caption.length > 120 ? "…" : ""}</strong><small>{new Date(draft.scheduled_at as string).toLocaleString()}</small><small>{draft.channels.join(" · ")}</small></div><div className="social-action-row"><span className="social-draft-status">{new Date(draft.scheduled_at as string).getTime() > Date.now() ? "Queued locally" : "Past due · Not published"}</span><button className="secondary-button" onClick={() => editDraft(draft)}>Edit</button></div></article>) : <div className="social-empty"><strong>No scheduled posts</strong><p>Choose a date and time in the composer to add a post to this calendar.</p></div>}</section>}
      {tab === "Analytics" && <section className="social-panel social-empty"><h3>Analytics</h3><p>Platform analytics will appear after supported social insights APIs are connected. No metrics are fabricated.</p></section>}
      <p className="social-disclaimer">Client workspaces, drafts and scheduled dates are stored in the local AI Content Studio SQLite database. Scheduled posts are reminders/queue entries only: they do not auto-publish. Meta OAuth requires the hosted service configuration and an approved Meta developer app. Other platform providers, publishing workers, cross-device draft sync, approvals and analytics are still in progress.</p>
      </>}
    </div>
  );
}
