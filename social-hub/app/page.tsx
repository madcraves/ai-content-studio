"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Command,
  Facebook, FileText, Filter, Grid2X2, Image as ImageIcon, Instagram,
  Linkedin, Menu, MessageCircle, MoreHorizontal, Plus, Search, Send,
  Settings2, ShieldCheck, Sparkles, Youtube, Music2, X as XIcon,
  ChartNoAxesCombined, LayoutDashboard, Users, BriefcaseBusiness, type LucideIcon
} from "lucide-react";

type Channel = { name: string; handle: string; color: string; Icon: LucideIcon; connected: boolean };
type Client = { id: string; name: string; initials: string; color: string; category: string; channels: Channel[]; posts: number; status: string };

const channelCatalog: Omit<Channel, "handle" | "connected">[] = [
  { name: "Facebook", color: "#1877F2", Icon: Facebook },
  { name: "Instagram", color: "#D94691", Icon: Instagram },
  { name: "TikTok", color: "#171717", Icon: Music2 },
  { name: "YouTube", color: "#FF0033", Icon: Youtube },
  { name: "LinkedIn", color: "#0A66C2", Icon: Linkedin },
  { name: "X", color: "#111827", Icon: XIcon },
  { name: "Pinterest", color: "#BD081C", Icon: ImageIcon },
];

const initialClients: Client[] = [
  { id: "pioneer", name: "Pioneer Billing", initials: "PB", color: "#DCEAFE", category: "Healthcare · United States", posts: 12, status: "Active", channels: [
    { name: "Facebook", handle: "@pioneerbilling", color: "#1877F2", Icon: Facebook, connected: false },
    { name: "Instagram", handle: "@pioneer.billing", color: "#D94691", Icon: Instagram, connected: false },
    { name: "LinkedIn", handle: "Pioneer Billing", color: "#0A66C2", Icon: Linkedin, connected: false },
  ]},
  { id: "alfajar", name: "Alfajar Travel", initials: "AT", color: "#DDF4E8", category: "Travel · United Kingdom", posts: 8, status: "Active", channels: [
    { name: "Facebook", handle: "@alfajartravel", color: "#1877F2", Icon: Facebook, connected: false },
    { name: "Instagram", handle: "@alfajartravel", color: "#D94691", Icon: Instagram, connected: false },
    { name: "TikTok", handle: "@alfajartravel", color: "#171717", Icon: Music2, connected: false },
  ]},
  { id: "madcraves", name: "MadCraves", initials: "MC", color: "#F0E6FF", category: "Digital agency · Global", posts: 16, status: "Active", channels: [
    { name: "Facebook", handle: "@madcraves", color: "#1877F2", Icon: Facebook, connected: false },
    { name: "Instagram", handle: "@madcraves", color: "#D94691", Icon: Instagram, connected: false },
    { name: "LinkedIn", handle: "MadCraves", color: "#0A66C2", Icon: Linkedin, connected: false },
    { name: "YouTube", handle: "MadCraves", color: "#FF0033", Icon: Youtube, connected: false },
  ]},
];

const navGroups = [
  { title: "WORKSPACE", items: [
    { label: "Overview", icon: LayoutDashboard },
    { label: "Clients & brands", icon: BriefcaseBusiness },
    { label: "Social accounts", icon: Grid2X2 },
    { label: "Team members", icon: Users },
  ]},
  { title: "PUBLISHING", items: [
    { label: "Content calendar", icon: CalendarDays },
    { label: "Create post", icon: Plus },
    { label: "Posts & drafts", icon: FileText },
    { label: "Media library", icon: ImageIcon },
  ]},
  { title: "INSIGHTS", items: [
    { label: "Analytics", icon: ChartNoAxesCombined },
    { label: "Inbox", icon: MessageCircle },
  ]},
];

export default function Home() {
  const [clients, setClients] = useState(initialClients);
  const [selectedClient, setSelectedClient] = useState("all");
  const [activeNav, setActiveNav] = useState("Overview");
  const [search, setSearch] = useState("");
  const [showAddClient, setShowAddClient] = useState(false);
  const [newClient, setNewClient] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState("You're viewing sample workspace data. Connect your accounts when integrations are ready.");
  const [showComposer, setShowComposer] = useState(false);

  const visibleClients = useMemo(() => clients.filter(c =>
    (selectedClient === "all" || c.id === selectedClient) &&
    c.name.toLowerCase().includes(search.toLowerCase())
  ), [clients, selectedClient, search]);

  const totalProfiles = clients.reduce((sum, c) => sum + c.channels.length, 0);
  const selectedName = selectedClient === "all" ? "All clients" : clients.find(c => c.id === selectedClient)?.name ?? "All clients";

  function addClient() {
    const name = newClient.trim();
    if (!name) return;
    const initials = name.split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase();
    setClients(prev => [...prev, { id: `client-${Date.now()}`, name, initials, color: "#E8EAFD", category: "New client", posts: 0, status: "Setup needed", channels: [] }]);
    setNewClient("");
    setShowAddClient(false);
    setNotice(`${name} workspace created locally. Connect social profiles after backend setup.`);
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><span>m</span></div>
          <div><div className="brand-name">madcraves<span>.</span></div><div className="brand-product">SOCIAL HUB</div></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><XIcon size={18}/></button>
        </div>
        <button className="agency-switcher">
          <div className="agency-avatar">M</div>
          <div className="agency-copy"><strong>MadCraves Agency</strong><span>Agency workspace</span></div>
          <ChevronDown size={15}/>
        </button>
        <div className="side-label">MAIN MENU</div>
        {navGroups.map(group => <div className="nav-group" key={group.title}>
          <div className="nav-heading">{group.title}</div>
          {group.items.map(item => <button key={item.label} className={`nav-item ${activeNav === item.label ? "active" : ""}`} onClick={() => { setActiveNav(item.label); setMobileNav(false); if (item.label === "Create post") setShowComposer(true); }}>
            <item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span>
            {item.label === "Inbox" && <span className="nav-count">3</span>}
          </button>)}
        </div>)}
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Explore the workspace setup guide.</p><button onClick={() => setNotice("Setup guide: create a client workspace, add brands, then connect eligible social profiles.")}>View setup guide <ArrowUpRight size={13}/></button></div>
          <button className="nav-item"><Settings2 size={17}/><span>Settings</span></button>
          <div className="profile-row"><div className="user-avatar">DS</div><div className="profile-copy"><strong>Agency Admin</strong><span>admin@madcraves.com</span></div><MoreHorizontal size={18}/></div>
        </div>
      </aside>

      {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}

      <section className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={19}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{activeNav}</strong></div></div>
          <div className="topbar-right"><div className="search-box"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients..." /><kbd>⌘ K</kbd></div><button className="icon-button notification-button" onClick={() => setNotice("You're all caught up. Notifications will appear here.")} aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar">DS</div></div>
        </header>

        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> AGENCY WORKSPACE</div><h1>{activeNav === "Overview" ? "Good afternoon, Daniyal" : activeNav}</h1><p className="subtitle">Here's what's happening across your client accounts.</p></div><div className="welcome-actions"><button className="button button-secondary" onClick={() => setNotice("Reporting export will be enabled with the analytics service.")}><ArrowDownRight size={16}/> Export report</button><button className="button button-primary" onClick={() => setShowComposer(true)}><Plus size={17}/> Create post</button></div></div>

          {notice && <div className="notice"><Sparkles size={15}/><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss notice"><XIcon size={14}/></button></div>}

          <div className="metric-grid">
            <div className="metric-card"><div className="metric-top"><span>Client workspaces</span><span className="metric-icon purple"><BriefcaseBusiness size={17}/></span></div><div className="metric-value">{clients.length}<span className="metric-change neutral">All active</span></div><div className="metric-foot">Across your agency</div></div>
            <div className="metric-card"><div className="metric-top"><span>Social profiles</span><span className="metric-icon blue"><Grid2X2 size={17}/></span></div><div className="metric-value">{totalProfiles}<span className="metric-change neutral">Setup examples</span></div><div className="metric-foot">Across {channelCatalog.length} supported networks</div></div>
            <div className="metric-card"><div className="metric-top"><span>Posts this month</span><span className="metric-icon green"><Send size={17}/></span></div><div className="metric-value">{clients.reduce((s,c)=>s+c.posts,0)}<span className="metric-change positive"><ArrowUpRight size={13}/> Planned</span></div><div className="metric-foot">Sample planning data</div></div>
            <div className="metric-card"><div className="metric-top"><span>Awaiting approval</span><span className="metric-icon orange"><Clock3 size={17}/></span></div><div className="metric-value">0<span className="metric-change neutral">No pending items</span></div><div className="metric-foot">Client review queue</div></div>
          </div>

          <div className="section-heading"><div><h2>Client workspaces</h2><p>Manage brands and social channels for every client.</p></div><button className="button button-secondary button-small" onClick={() => setShowAddClient(true)}><Plus size={15}/> Add client</button></div>

          <div className="toolbar"><div className="filter-tabs"><button className={selectedClient === "all" ? "selected" : ""} onClick={() => setSelectedClient("all")}>All clients <span>{clients.length}</span></button>{clients.slice(0,3).map(c => <button key={c.id} className={selectedClient === c.id ? "selected" : ""} onClick={() => setSelectedClient(c.id)}>{c.name}</button>)}</div><button className="filter-button" onClick={() => setNotice("Filters: active status, industry, connected networks and approval settings are planned.")}><Filter size={15}/> Filters</button></div>

          <div className="client-grid">
            {visibleClients.map(client => <article className="client-card" key={client.id}>
              <div className="client-card-top"><div className="client-identity"><div className="client-logo" style={{background:client.color}}>{client.initials}</div><div><h3>{client.name}</h3><span>{client.category}</span></div></div><button className="icon-button card-more" aria-label={`More options for ${client.name}`} onClick={() => setNotice(`Workspace settings for ${client.name} will be available with the client management API.`)}><MoreHorizontal size={18}/></button></div>
              <div className="client-status"><span className={client.status === "Active" ? "status-dot" : "status-dot muted"}/>{client.status}<span className="status-divider"/> {client.channels.length} social profiles</div>
              <div className="channel-row">{client.channels.length ? client.channels.map((ch, i) => <span className="channel-pill" key={ch.name} title={ch.name}><ch.Icon size={16} style={{color:ch.color}}/><span>{ch.name}</span></span>) : <span className="empty-channel">No social accounts connected</span>}</div>
              <div className="client-card-footer"><span><FileText size={14}/> {client.posts} planned posts</span><button onClick={() => {setSelectedClient(client.id); setNotice(`Showing the ${client.name} workspace. Account connections are not live yet.`);}}>Open workspace <ArrowUpRight size={14}/></button></div>
            </article>)}
            <button className="add-client-card" onClick={() => setShowAddClient(true)}><span className="add-client-icon"><Plus size={20}/></span><strong>Add a client workspace</strong><span>Bring another brand into your agency</span></button>
          </div>

          <div className="lower-grid"><section className="panel"><div className="panel-heading"><div><h2>Publishing overview</h2><p>Content activity across your agency</p></div><button className="icon-button" onClick={() => setActiveNav("Content calendar")}><ArrowUpRight size={17}/></button></div><div className="empty-state"><div className="empty-illustration"><CalendarDays size={25}/><span><Check size={12}/></span></div><strong>Your publishing calendar starts here</strong><p>Once your social accounts are connected, scheduled posts will appear here.</p><button className="text-action" onClick={() => setShowComposer(true)}>Create your first post <ArrowUpRight size={14}/></button></div></section>
          <section className="panel"><div className="panel-heading"><div><h2>Connected networks</h2><p>Available platform integrations</p></div><span className="coming-soon">SETUP PHASE</span></div><div className="network-list">{channelCatalog.map(network => <div className="network-item" key={network.name}><span className="network-icon"><network.Icon size={17} style={{color:network.color}}/></span><span className="network-name">{network.name}</span><span className="network-state">Not connected</span><span className="network-indicator"/></div>)}</div></section></div>

          <footer className="footer"><span>© 2026 MadCraves Social Hub</span><span><ShieldCheck size={13}/> Agency workspace · Secure by design</span><span>v0.1.0 · Foundation preview</span></footer>
        </div>
      </section>

      {showAddClient && <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setShowAddClient(false);}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">NEW WORKSPACE</span><h2>Add a client</h2></div><button className="icon-button" onClick={() => setShowAddClient(false)} aria-label="Close"><XIcon size={18}/></button></div><p className="modal-copy">Create a separate workspace for a client brand. You can add social profiles and team access later.</p><label htmlFor="client-name">Client or company name</label><input id="client-name" className="modal-input" autoFocus value={newClient} onChange={e=>setNewClient(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")addClient();}} placeholder="e.g. Acme Healthcare"/><div className="modal-actions"><button className="button button-secondary" onClick={()=>setShowAddClient(false)}>Cancel</button><button className="button button-primary" disabled={!newClient.trim()} onClick={addClient}><Plus size={16}/> Create workspace</button></div></div></div>}

      {showComposer && <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setShowComposer(false);}}><div className="modal composer-modal"><div className="modal-head"><div><span className="eyebrow">CONTENT STUDIO</span><h2>Create a post</h2></div><button className="icon-button" onClick={()=>setShowComposer(false)} aria-label="Close"><XIcon size={18}/></button></div><p className="modal-copy">Prepare a post for a client workspace. Publishing is not enabled in this foundation preview.</p><label>Client workspace</label><select className="modal-input" value={selectedClient === "all" ? "" : selectedClient} onChange={e=>setSelectedClient(e.target.value || "all")}><option value="">Choose a client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><label>Post caption</label><textarea className="modal-input composer-textarea" placeholder="Write something worth sharing..." rows={5}/><label>Select networks</label><div className="composer-networks">{channelCatalog.map(n=><span key={n.name}><n.Icon size={16} style={{color:n.color}}/>{n.name}</span>)}</div><div className="modal-actions"><button className="button button-secondary" onClick={()=>setShowComposer(false)}>Save for later</button><button className="button button-primary" onClick={()=>{setShowComposer(false);setNotice("Composer preview only: connect social accounts and publishing services before scheduling or publishing.");}}>Save draft <FileText size={15}/></button></div></div></div>}
    </main>
  );
}