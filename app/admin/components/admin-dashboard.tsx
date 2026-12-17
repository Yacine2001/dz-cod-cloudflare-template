'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WILAYAS } from '@/lib/admin/wilayas';
import { ImageUpload } from './image-upload';
import { ArrowDownToLine, ArrowUpRight, BarChart3, Boxes, Check, ChevronDown, CircleDollarSign, ClipboardList, Image as ImageIcon, LogOut, MapPinned, Package, Pencil, Plus, Search, ShieldCheck, Trash2, Truck, X } from 'lucide-react';

type Status = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
type DbOrder = { id: string; order_number: string; customer_name: string; phone: string; wilaya_code: number; commune: string; delivery_type: 'home'|'stopdesk'; items: any; subtotal_dzd: number; shipping_dzd: number; total_dzd: number; status: Status; tracking_code: string | null; created_at: string };
type DbProduct = { id: string; title_fr: string; title_ar: string; description_fr: string; description_ar: string; price_dzd: number; original_price_dzd: number | null; category_id: string; sizes: string[]; colors: any[]; in_stock: boolean; created_at: string };
type DbBanner = { id: string; image_url: string; title_fr: string; title_ar: string; link_slug: string; is_active: boolean };
type Category = { id: string; name_fr: string; name_ar: string; slug: string };
type DbRate = { wilaya_code: number; wilaya_name_fr: string; wilaya_name_ar: string; home_price_dzd: number; desk_price_dzd: number; is_active: boolean };
type Tab = 'orders'|'catalog'|'banners'|'shipping';
type Range = 'today'|'yesterday'|'7days'|'month'|'custom';
type ColorForm = { name_fr: string; name_ar: string; hex: string; images: string };
const statuses: Status[] = ['pending','confirmed','shipped','delivered','cancelled'];
const money = (value: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value) || 0)} DA`;
const dateLabel = (value: string) => new Intl.DateTimeFormat('fr-FR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }).format(new Date(value));
const rangeLabel: Record<Range,string> = { today:'Aujourd’hui', yesterday:'Hier', '7days':'7 derniers jours', month:'Ce mois', custom:'Période personnalisée' };
function localDayStart(date = new Date()) { const d = new Date(date); d.setHours(0,0,0,0); return d; }
function dateBounds(range: Range, from: string, to: string) {
  const now = new Date(); const today = localDayStart(now); let start = new Date(today); let end = new Date(today); end.setDate(end.getDate()+1);
  if (range === 'yesterday') { start.setDate(start.getDate()-1); end = new Date(today); }
  if (range === '7days') start.setDate(start.getDate()-6);
  if (range === 'month') start = new Date(now.getFullYear(), now.getMonth(), 1);
  if (range === 'custom' && from) start = new Date(`${from}T00:00:00`);
  if (range === 'custom' && to) { end = new Date(`${to}T00:00:00`); end.setDate(end.getDate()+1); }
  const duration = Math.max(86400000, end.getTime()-start.getTime());
  return { start, end, prevStart: new Date(start.getTime()-duration), prevEnd: start };
}
function growth(current: number, previous: number) { if (!previous) return current ? '+100%' : '0%'; const pct = Math.round(((current-previous)/Math.abs(previous))*100); return `${pct > 0 ? '+' : ''}${pct}%`; }
function csvCell(value: unknown) { return `"${String(value ?? '').replaceAll('"','""')}"`; }

/** Small fetch wrapper for the /api/admin/* REST endpoints. */
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    window.location.href = '/admin/login?next=/admin';
    throw new Error('Session expirée.');
  }
  if (!response.ok) throw new Error((data as { error?: string }).error ?? 'Erreur serveur.');
  return data as T;
}
const jsonInit = (method: string, body?: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

export default function AdminDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('orders');
  const [range, setRange] = useState<Range>('7days');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [orders, setOrders] = useState<DbOrder[]>([]);
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [banners, setBanners] = useState<DbBanner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rates, setRates] = useState<DbRate[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [productModal, setProductModal] = useState<DbProduct | 'new' | null>(null);
  const [bannerModal, setBannerModal] = useState<DbBanner | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingRate, setSavingRate] = useState<number | null>(null);
  const [rateDrafts, setRateDrafts] = useState<Record<number, { home: string; desk: string; active: boolean }>>({});
  const [senderWilaya, setSenderWilaya] = useState('16');
  const [metaPixelId, setMetaPixelId] = useState('');
  const [tiktokPixelId, setTiktokPixelId] = useState('');
  const [pixelEnabled, setPixelEnabled] = useState(true);
  const [savingSettings, setSavingSettings] = useState<'sender' | 'pixels' | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState('');
  const [syncCountdown, setSyncCountdown] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [orderData, productData, bannerData, categoryData, rateData, settingsData] = await Promise.all([
        api<{ orders: DbOrder[] }>('/api/admin/orders'),
        api<{ products: DbProduct[] }>('/api/admin/products'),
        api<{ banners: DbBanner[] }>('/api/admin/banners'),
        api<{ categories: Category[] }>('/api/admin/categories'),
        api<{ rates: DbRate[] }>('/api/admin/shipping-rates'),
        api<{ settings: { sender_wilaya_id: number; meta_pixel_id: string | null; tiktok_pixel_id: string | null; pixel_enabled: boolean } | null }>('/api/admin/settings'),
      ]);
      setOrders(orderData.orders); setProducts(productData.products);
      setBanners(bannerData.banners); setCategories(categoryData.categories);
      const settings = settingsData.settings;
      if (settings) {
        setSenderWilaya(String(settings.sender_wilaya_id ?? 16));
        setMetaPixelId(settings.meta_pixel_id ?? '');
        setTiktokPixelId(settings.tiktok_pixel_id ?? '');
        setPixelEnabled(Boolean(settings.pixel_enabled));
      }
      const fetched = rateData.rates; setRates(fetched);
      const drafts: Record<number,{home:string;desk:string;active:boolean}> = {};
      fetched.forEach((r) => drafts[r.wilaya_code] = { home: String(r.home_price_dzd), desk: String(r.desk_price_dzd), active: r.is_active });
      setRateDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur serveur.');
    }
    setLoading(false);
  }, []);
  useEffect(() => { void loadData(); }, [loadData]);

  const bounds = useMemo(() => dateBounds(range, fromDate, toDate), [range, fromDate, toDate]);
  const inRange = (order: DbOrder, start = bounds.start, end = bounds.end) => { const d = new Date(order.created_at); return d >= start && d < end; };
  const rangeOrders = orders.filter((order) => inRange(order));
  const priorOrders = orders.filter((order) => inRange(order, bounds.prevStart, bounds.prevEnd));
  const confirmedValue = (items: DbOrder[]) => items.filter((o) => ['confirmed','shipped','delivered'].includes(o.status)).reduce((sum,o) => sum + Number(o.total_dzd), 0);
  const total = rangeOrders.length;
  const revenue = confirmedValue(rangeOrders);
  const rate = total ? (rangeOrders.filter((o) => ['confirmed','shipped','delivered'].includes(o.status)).length / total) * 100 : 0;
  const pending = rangeOrders.filter((o) => o.status === 'pending').length;
  const prevRate = priorOrders.length ? (priorOrders.filter((o) => ['confirmed','shipped','delivered'].includes(o.status)).length / priorOrders.length) * 100 : 0;
  const filteredOrders = rangeOrders.filter((o) => (statusFilter === 'all' || o.status === statusFilter) && `${o.customer_name} ${o.phone} ${o.order_number}`.toLowerCase().includes(search.toLowerCase()));

  const flash = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(''), 3200); };
  const exportCsv = () => {
    const rows = rangeOrders.filter((o) => ['confirmed','shipped','delivered'].includes(o.status));
    const csv = ['Order,Date,Customer,Phone,Wilaya,Commune,Status,Subtotal,Shipping,Total,Items', ...rows.map((o) => [o.order_number,dateLabel(o.created_at),o.customer_name,o.phone,o.wilaya_code,o.commune,o.status,o.subtotal_dzd,o.shipping_dzd,o.total_dzd,JSON.stringify(o.items)].map(csvCell).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff'+csv], { type:'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = `commandes-confirmees-${range}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const changeStatus = async (order: DbOrder, status: Status) => {
    try {
      await api(`/api/admin/orders/${order.id}`, jsonInit('PATCH', { status }));
      setOrders((prev) => prev.map((o) => o.id === order.id ? { ...o, status } : o)); flash(`Commande #${order.order_number} mise à jour.`);
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
  };
  const deleteOrder = async (order: DbOrder) => {
    if (!window.confirm(`Supprimer la commande #${order.order_number} ?`)) return;
    try {
      await api(`/api/admin/orders/${order.id}`, { method: 'DELETE' });
      setOrders((prev) => prev.filter((o) => o.id !== order.id)); flash('Commande supprimée.');
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
  };
  const signOut = async () => { await fetch('/api/admin/logout', { method: 'POST' }); router.replace('/admin/login'); router.refresh(); };
  const saveRate = async (wilaya: typeof WILAYAS[number]) => {
    setSavingRate(wilaya.code); const d = rateDrafts[wilaya.code] ?? { home:'0', desk:'0', active:true };
    const row = { wilaya_code: wilaya.code, wilaya_name_fr: wilaya.fr, wilaya_name_ar: wilaya.ar, home_price_dzd: Number(d.home)||0, desk_price_dzd: Number(d.desk)||0, is_active: d.active };
    try {
      await api('/api/admin/shipping-rates', jsonInit('PUT', row));
      setRates((prev) => [...prev.filter((r) => r.wilaya_code !== wilaya.code), row].sort((a,b)=>a.wilaya_code-b.wilaya_code)); flash(`${wilaya.fr} — tarif enregistré.`);
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
    setSavingRate(null);
  };
  const saveSender = async () => {
    setSavingSettings('sender');
    try {
      await api('/api/admin/settings', jsonInit('PUT', { sender_wilaya_id: Number(senderWilaya) }));
      flash('Wilaya de départ enregistrée.');
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
    setSavingSettings(null);
  };
  const savePixels = async () => {
    setSavingSettings('pixels');
    try {
      await api('/api/admin/settings', jsonInit('PUT', { meta_pixel_id: metaPixelId.trim(), tiktok_pixel_id: tiktokPixelId.trim(), pixel_enabled: pixelEnabled }));
      flash('Paramètres Pixel enregistrés.');
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
    setSavingSettings(null);
  };
  /** One-click demo data: POST /api/admin/seed-demo inserts 6 demo products + 2 banners (INSERT OR IGNORE). */
  const seedDemo = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      const data = await api<{ ok: boolean; products_added: number; banners_added: number }>('/api/admin/seed-demo', { method: 'POST' });
      flash(`Démo boutique chargée : ${data.products_added} produit(s) et ${data.banners_added} bannière(s) ajoutés.`);
      await loadData();
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
    setSeeding(false);
  };
  /** Removes only the demo records (id LIKE 'demo-%') — real client data is never touched. */
  const removeDemo = async () => {
    if (seeding) return;
    if (!window.confirm('Supprimer les données de démonstration (produits et bannières « demo-… ») ?')) return;
    setSeeding(true);
    try {
      await api('/api/admin/seed-demo', { method: 'DELETE' });
      flash('Données de démonstration supprimées.');
      await loadData();
    } catch (err) { flash(err instanceof Error ? err.message : 'Erreur serveur.'); }
    setSeeding(false);
  };
  /** Runs the 4 sequential Yalidine calls (fees 1–20, 21–40, 41–58, centers) with 60s rate-limit resume. */
  const runYalidineSync = async () => {
    if (syncing) return;
    setSyncing(true);
    const steps = [
      { label: 'Tarifs 1–20', step: 'fees', start: 1, end: 20 },
      { label: 'Tarifs 21–40', step: 'fees', start: 21, end: 40 },
      { label: 'Tarifs 41–58', step: 'fees', start: 41, end: 58 },
      { label: 'Stop desks (centers)', step: 'centers', start: 0, end: 0 },
    ];
    let failed = false;
    try {
      for (let i = 0; i < steps.length; i++) {
        let current = steps[i];
        for (;;) {
          setSyncProgress(`Étape ${i + 1}/4 — ${current.label}…`);
          const url = current.step === 'fees'
            ? `/api/yalidine/sync?step=fees&start=${current.start}&end=${current.end}`
            : '/api/yalidine/sync?step=centers';
          const response = await fetch(url, { method: 'POST' });
          const data: any = await response.json().catch(() => ({}));
          if (data?.rate_limited) {
            if (current.step === 'fees' && typeof data.failed_wilaya === 'number' && data.failed_wilaya >= current.start && data.failed_wilaya <= current.end) {
              current = { ...current, start: data.failed_wilaya };
            }
            for (let seconds = 60; seconds > 0; seconds--) {
              setSyncCountdown(seconds);
              await new Promise((resolve) => setTimeout(resolve, 1000));
            }
            setSyncCountdown(null);
            continue;
          }
          if (!response.ok || data?.ok === false) {
            flash(data?.error ?? `Échec de l’étape ${current.label}.`);
            failed = true;
            break;
          }
          break;
        }
        if (failed) break;
      }
    } finally {
      setSyncing(false);
      setSyncProgress('');
      setSyncCountdown(null);
    }
    if (!failed) {
      flash('Synchronisation Yalidine terminée.');
      try {
        const rateData = await api<{ rates: DbRate[] }>('/api/admin/shipping-rates');
        setRates(rateData.rates);
        const drafts: Record<number, { home: string; desk: string; active: boolean }> = {};
        rateData.rates.forEach((r) => drafts[r.wilaya_code] = { home: String(r.home_price_dzd), desk: String(r.desk_price_dzd), active: r.is_active });
        setRateDrafts(drafts);
      } catch { /* keep the current table on refresh failure */ }
    }
  };

  const tabs: { id:Tab; label:string; icon: typeof ClipboardList }[] = [
    { id:'orders', label:'Commandes', icon:ClipboardList }, { id:'catalog', label:'Catalogue', icon:Boxes }, { id:'banners', label:'Bannières', icon:ImageIcon }, { id:'shipping', label:'Livraison · 58 wilayas', icon:MapPinned },
  ];
  const dateFilters: Range[] = ['today','yesterday','7days','month','custom'];

  return <main className="admin-shell min-h-screen bg-[#F6F5F1] text-[#20211F]">
    <aside className="admin-sidebar hidden lg:flex"><div className="px-6 pb-8 pt-7"><div className="font-serif text-[26px] font-bold tracking-[.16em] text-white">DAR<span className="text-[#C9894E]">.</span></div><div className="mt-1 text-[9px] uppercase tracking-[.2em] text-white/45">Commerce studio</div></div><div className="px-3">{tabs.map(({id,label,icon:Icon})=><button key={id} onClick={()=>setTab(id)} className={`admin-nav ${tab===id?'active':''}`}><Icon size={17}/>{label}</button>)}</div><div className="mt-auto p-4"><div className="mb-3 rounded-xl bg-white/5 px-3 py-3 text-[10px] leading-5 text-white/55"><ShieldCheck size={14} className="mb-1 text-[#C9894E]"/>Session sécurisée<br/>Accès administrateur</div><button onClick={signOut} className="admin-nav w-full"><LogOut size={16}/>Déconnexion</button></div></aside>
    <div className="admin-content"><header className="admin-topbar"><div className="flex items-center gap-3"><div className="font-serif text-[23px] font-bold tracking-[.15em] lg:hidden">DAR<span className="text-sand">.</span></div><div><p className="text-[9px] font-bold uppercase tracking-[.17em] text-[#9A6D43]">Espace de gestion</p><h1 className="mt-0.5 text-[17px] font-semibold sm:text-[20px]">{tabs.find((x)=>x.id===tab)?.label}</h1></div></div><div className="flex items-center gap-3"><a href="/" className="hidden text-[11px] font-medium text-[#746E65] hover:text-sand sm:block">← Voir la boutique</a><button onClick={signOut} className="flex h-9 items-center gap-2 rounded-lg border border-[#E5E1D9] px-3 text-[11px] font-semibold hover:bg-white"><LogOut size={14}/><span className="hidden sm:inline">Quitter</span></button></div></header>
      <div className="admin-main">
        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">{error}</div>}
        {notice && <div className="admin-toast"><Check size={15}/>{notice}</div>}
        {loading ? <div className="admin-loading"><span className="admin-spinner"/>Chargement des données…</div> : <>
        {tab==='orders' && <>
          <div className="mb-5 flex flex-col justify-between gap-4 xl:flex-row xl:items-end"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A6D43]">Vue d’ensemble</p><h2 className="mt-1 font-serif text-[28px] font-medium sm:text-[34px]">Bonjour, admin.</h2><p className="mt-1 text-[12px] text-[#88847C]">Suivez votre activité et vos commandes en un coup d’œil.</p></div><button onClick={exportCsv} className="flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-[#20211F] px-4 text-[11px] font-semibold text-white transition hover:bg-[#3A3B38] xl:self-auto"><ArrowDownToLine size={15}/>Exporter les commandes confirmées (CSV)</button></div>
          <div className="mb-5 flex flex-wrap items-center gap-2">{dateFilters.map((item)=><button key={item} onClick={()=>setRange(item)} className={`rounded-full border px-3.5 py-2 text-[10px] font-semibold transition ${range===item?'border-[#20211F] bg-[#20211F] text-white':'border-[#E0DDD5] bg-white text-[#6F6B63] hover:border-[#9D968C]'}`}>{rangeLabel[item]}</button>)}{range==='custom'&&<div className="flex flex-wrap gap-2"><input type="date" value={fromDate} onChange={(e)=>setFromDate(e.target.value)} className="admin-input !w-auto !py-2"/><span className="self-center text-xs text-[#8B857D]">à</span><input type="date" value={toDate} onChange={(e)=>setToDate(e.target.value)} className="admin-input !w-auto !py-2"/></div>}</div>
          <div className="mb-7 grid grid-cols-2 gap-3 xl:grid-cols-4">{[
            {label:'Total commandes',value:String(total),delta:growth(total,priorOrders.length),icon:ClipboardList,sub:'sur la période'},
            {label:'Chiffre confirmé',value:money(revenue),delta:growth(revenue,confirmedValue(priorOrders)),icon:CircleDollarSign,sub:'commandes confirmées'},
            {label:'Taux de confirmation',value:`${rate.toFixed(1)}%`,delta:growth(rate,prevRate),icon:BarChart3,sub:'confirmées / total'},
            {label:'En attente',value:String(pending),delta:growth(pending,priorOrders.filter((o)=>o.status==='pending').length),icon:Package,sub:'à traiter'},
          ].map((kpi)=><div key={kpi.label} className="admin-kpi"><div className="flex items-start justify-between"><span className="text-[10px] font-semibold text-[#77736D] sm:text-[11px]">{kpi.label}</span><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3ECE4] text-[#A56834]"><kpi.icon size={16}/></span></div><div className="mt-3 break-words text-[21px] font-bold tracking-[-.04em] sm:text-[25px]" dir={kpi.label==='Chiffre confirmé'?'ltr':undefined}>{kpi.value}</div><div className="mt-2 flex items-center justify-between gap-1"><span className={`inline-flex items-center gap-1 text-[9px] font-bold ${kpi.delta.startsWith('-')?'text-red-600':'text-emerald-700'}`}><ArrowUpRight size={12}/>{kpi.delta}</span><span className="truncate text-[9px] text-[#9A958D]">{kpi.sub}</span></div></div>)}</div>
          <section className="admin-panel"><div className="flex flex-col justify-between gap-3 border-b border-[#EFECE6] px-4 py-4 sm:flex-row sm:items-center sm:px-5"><div><h3 className="text-[14px] font-semibold">Commandes récentes</h3><p className="mt-1 text-[10px] text-[#8D877E]">{filteredOrders.length} résultat(s) · {rangeLabel[range]}</p></div><div className="flex gap-2"><div className="relative min-w-0 flex-1 sm:w-[230px]"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#969087]"/><input className="admin-input !ps-9" placeholder="Nom ou téléphone…" value={search} onChange={(e)=>setSearch(e.target.value)}/></div><div className="relative"><select value={statusFilter} onChange={(e)=>setStatusFilter(e.target.value)} className="admin-input !w-[125px] appearance-none pe-7"><option value="all">Tous les statuts</option>{statuses.map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={13} className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-[#77736D]"/></div></div></div>
            <div className="overflow-x-auto"><table className="admin-table min-w-[800px]"><thead><tr><th>Commande</th><th>Client</th><th>Wilaya / Commune</th><th>Montant</th><th>Date</th><th>Statut</th><th></th></tr></thead><tbody>
              {filteredOrders.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-[12px] text-[#969087]">Aucune commande sur cette période.</td></tr>
              ) : filteredOrders.map((o) => (
                <tr key={o.id}>
                  <td><span className="font-bold">#{o.order_number}</span><span className="mt-1 block text-[9px] text-[#969087]">{Array.isArray(o.items) ? o.items.length : 0} article(s)</span></td>
                  <td><span className="font-semibold">{o.customer_name}</span><span className="mt-1 block text-[10px] text-[#817B73]">{o.phone}</span></td>
                  <td><span>{WILAYAS.find((w) => w.code === Number(o.wilaya_code))?.fr ?? o.wilaya_code}</span><span className="mt-1 block text-[10px] text-[#817B73]">{o.commune} · {o.delivery_type === 'home' ? 'Domicile' : 'Stop desk'}</span></td>
                  <td dir="ltr" className="font-bold tabular-nums">{money(Number(o.total_dzd))}</td>
                  <td className="whitespace-nowrap text-[10px]">{dateLabel(o.created_at)}</td>
                  <td><select value={o.status} onChange={(e) => void changeStatus(o, e.target.value as Status)} className={`status-select status-${o.status}`}>{statuses.map((st) => <option key={st} value={st}>{st}</option>)}</select></td>
                  <td><button onClick={() => void deleteOrder(o)} title="Supprimer" className="rounded-lg p-2 text-[#9A958D] transition hover:bg-red-50 hover:text-red-600"><Trash2 size={15}/></button></td>
                </tr>
              ))}
            </tbody></table></div>
          </section>
        </>}
        {tab==='catalog'&&<section><div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A6D43]">Gestion boutique</p><h2 className="mt-1 font-serif text-[29px]">Catalogue produits</h2><p className="mt-1 text-[11px] text-[#88847C]">{products.length} produits dans votre boutique</p></div><div className="flex flex-wrap items-center gap-2"><button onClick={seedDemo} disabled={seeding} className="flex items-center gap-2 rounded-lg border border-[#E8E3DA] bg-white px-4 py-3 text-[11px] font-bold text-[#5A554E] hover:bg-[#F7F5F1] disabled:opacity-50"><ArrowDownToLine size={14}/>Charger démo boutique</button><button onClick={removeDemo} disabled={seeding} className="flex items-center gap-2 rounded-lg border border-[#E8E3DA] bg-white px-4 py-3 text-[11px] font-bold text-[#A85045] hover:bg-red-50 disabled:opacity-50"><Trash2 size={14}/>Supprimer démo</button><button onClick={()=>setProductModal('new')} className="flex items-center gap-2 rounded-lg bg-[#20211F] px-4 py-3 text-[11px] font-bold text-white"><Plus size={15}/>Nouveau produit</button></div></div><div className="admin-panel overflow-hidden"><div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">{products.map((p)=><article key={p.id} className="rounded-xl border border-[#EBE7DF] bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-[13px] font-semibold">{p.title_fr}</h3><p className="mt-1 truncate text-[11px] text-[#77736D]" dir="rtl">{p.title_ar}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${p.in_stock?'bg-emerald-50 text-emerald-700':'bg-red-50 text-red-700'}`}>{p.in_stock?'En stock':'Épuisé'}</span></div><div className="mt-4 flex items-end justify-between"><div><b dir="ltr" className="block text-[13px] tabular-nums">{money(Number(p.price_dzd))}</b><span className="mt-1 block text-[9px] text-[#969087]">{categories.find(c=>c.id===p.category_id)?.name_fr??'Sans catégorie'} · {(p.colors??[]).length} couleur(s)</span></div><div className="flex gap-1.5"><button onClick={()=>setProductModal(p)} className="rounded-lg border border-[#E8E3DA] p-2 hover:bg-[#F7F5F1]" title="Modifier"><Pencil size={14}/></button><button onClick={()=>void (async()=>{if(!confirm(`Supprimer « ${p.title_fr} » ?`))return; try{await api(`/api/admin/products/${p.id}`,{method:'DELETE'});setProducts(x=>x.filter(y=>y.id!==p.id));flash('Produit supprimé.');}catch(err){flash(err instanceof Error?err.message:'Erreur serveur.');}})()} className="rounded-lg border border-[#E8E3DA] p-2 text-[#A85045] hover:bg-red-50" title="Supprimer"><Trash2 size={14}/></button></div></div></article>)}{products.length===0&&<div className="col-span-full py-16 text-center text-[12px] text-[#969087]">Aucun produit pour le moment.</div>}</div></div></section>}
        {tab==='banners'&&<section><div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A6D43]">Accueil de la boutique</p><h2 className="mt-1 font-serif text-[29px]">Bannières hero</h2><p className="mt-1 text-[11px] text-[#88847C]">Gérez le carrousel principal en français et en arabe.</p></div><button onClick={()=>setBannerModal('new')} className="flex items-center gap-2 rounded-lg bg-[#20211F] px-4 py-3 text-[11px] font-bold text-white"><Plus size={15}/>Ajouter une bannière</button></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{banners.map((b)=><article key={b.id} className="admin-panel overflow-hidden"><div className="relative h-[180px] bg-[#E9E4DA]"><img src={b.image_url} alt="" className="h-full w-full object-cover"/><span className={`absolute start-3 top-3 rounded-full px-2.5 py-1 text-[9px] font-bold ${b.is_active?'bg-emerald-700 text-white':'bg-white/90 text-[#68635D]'}`}>{b.is_active?'Active':'Inactive'}</span></div><div className="p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-[13px] font-semibold">{b.title_fr}</h3><p dir="rtl" className="mt-1 truncate text-[12px] text-[#77736D]">{b.title_ar}</p><p className="mt-2 text-[9px] text-[#969087]">Lien catégorie : /{b.link_slug}</p></div><button onClick={()=>setBannerModal(b)} className="rounded-lg border border-[#E8E3DA] p-2 hover:bg-[#F7F5F1]" title="Modifier"><Pencil size={14}/></button></div><div className="mt-3 flex items-center justify-between border-t border-[#F0EDE7] pt-3"><span className="text-[10px] text-[#77736D]">Afficher sur la boutique</span><button onClick={()=>void (async()=>{try{await api(`/api/admin/banners/${b.id}`,jsonInit('PUT',{is_active:!b.is_active}));setBanners(x=>x.map(y=>y.id===b.id?{...y,is_active:!y.is_active}:y));flash('État de la bannière mis à jour.');}catch(err){flash(err instanceof Error?err.message:'Erreur serveur.');}})()} className={`relative h-6 w-11 rounded-full transition ${b.is_active?'bg-emerald-700':'bg-[#D5D1C9]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${b.is_active?'end-1':'start-1'}`}/></button></div><button onClick={()=>void (async()=>{if(!confirm('Supprimer cette bannière ?'))return;try{await api(`/api/admin/banners/${b.id}`,{method:'DELETE'});setBanners(x=>x.filter(y=>y.id!==b.id));flash('Bannière supprimée.');}catch(err){flash(err instanceof Error?err.message:'Erreur serveur.');}})()} className="mt-3 flex items-center gap-1 text-[10px] font-semibold text-[#A85045]"><Trash2 size={13}/>Supprimer</button></div></article>)}{banners.length===0&&<div className="admin-panel col-span-full py-16 text-center text-[12px] text-[#969087]">Aucune bannière créée. Ajoutez une image hero pour l’accueil.</div>}</div></section>}
        {tab==='shipping'&&<section><div className="mb-5"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A6D43]">Tarification nationale</p><h2 className="mt-1 font-serif text-[29px]">Tarifs de livraison</h2><p className="mt-1 text-[11px] text-[#88847C]">Modifiez les tarifs à domicile et stop desk des 58 wilayas.</p></div>
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <div className="admin-panel p-4 sm:p-5">
            <h3 className="text-[13px] font-bold">Livraison & Yalidine</h3>
            <p className="mt-1 text-[10px] leading-4 text-[#88847C]">Wilaya de départ des tarifs Yalidine, puis synchronisation des tarifs, communes et stop desks depuis l’API Yalidine.</p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-[#666159]">Wilaya de départ</span>
                <select className="admin-input !w-[190px]" value={senderWilaya} onChange={(e)=>setSenderWilaya(e.target.value)}>{WILAYAS.map((w)=><option key={w.code} value={w.code}>{String(w.code).padStart(2,'0')} — {w.fr}</option>)}</select>
              </label>
              <button onClick={()=>void saveSender()} disabled={savingSettings!==null||syncing} className="rounded-lg bg-[#20211F] px-4 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#3A3B38] disabled:opacity-50">{savingSettings==='sender'?'…':'Enregistrer'}</button>
              <button onClick={()=>void runYalidineSync()} disabled={syncing||savingSettings!==null} className="flex items-center gap-2 rounded-lg border border-[#E4DED5] bg-white px-4 py-2.5 text-[11px] font-bold transition hover:bg-[#F5F2EC] disabled:opacity-50">{syncing?<span className="admin-spinner !h-3.5 !w-3.5"/>:<Truck size={14}/>}Synchroniser avec Yalidine</button>
            </div>
            {(syncProgress||syncCountdown!==null)&&<p role="status" className="mt-3 rounded-lg bg-[#F3ECE4] px-3 py-2.5 text-[10px] font-semibold text-[#8B6543]">{syncCountdown!==null?`Quota atteint — reprise automatique dans ${syncCountdown}s…`:syncProgress}</p>}
          </div>
          <div className="admin-panel p-4 sm:p-5">
            <h3 className="text-[13px] font-bold">Marketing Pixels</h3>
            <p className="mt-1 text-[10px] leading-4 text-[#88847C]">Suivi Meta (Facebook) et TikTok en DZD sur la boutique. Aucun événement n’est envoyé sur /admin ni quand le suivi est désactivé.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-[#666159]">Meta Pixel ID</span><input className="admin-input" placeholder="123456789012345" value={metaPixelId} onChange={(e)=>setMetaPixelId(e.target.value)}/></label>
              <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-[#666159]">TikTok Pixel ID</span><input className="admin-input" placeholder="ABCDEF123456" value={tiktokPixelId} onChange={(e)=>setTiktokPixelId(e.target.value)}/></label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[11px] font-semibold"><button type="button" onClick={()=>setPixelEnabled((v)=>!v)} className={`relative h-6 w-11 rounded-full transition ${pixelEnabled?'bg-emerald-700':'bg-[#D5D1C9]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${pixelEnabled?'end-1':'start-1'}`}/></button>Activer le suivi Pixel</label>
              <button onClick={()=>void savePixels()} disabled={savingSettings!==null||syncing} className="rounded-lg bg-[#20211F] px-4 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#3A3B38] disabled:opacity-50">{savingSettings==='pixels'?'…':'Enregistrer'}</button>
            </div>
          </div>
        </div>
        <div className="admin-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] px-4 py-3"><span className="text-[11px] font-semibold">58 wilayas</span><span className="flex items-center gap-1 text-[9px] text-[#858078]"><Truck size={13}/> Tarifs en DZD · valeurs actives visibles sur la boutique</span></div><div className="overflow-x-auto"><table className="admin-table min-w-[780px]"><thead><tr><th>Code</th><th>Wilaya</th><th>À domicile (DA)</th><th>Stop desk (DA)</th><th>Active</th><th></th></tr></thead><tbody>{WILAYAS.map((w)=>{const draft=rateDrafts[w.code]??{home:'0',desk:'0',active:true};return <tr key={w.code}><td className="font-bold">{String(w.code).padStart(2,'0')}</td><td><span className="font-semibold">{w.fr}</span><span dir="rtl" className="ms-2 text-[10px] text-[#88847C]">{w.ar}</span></td><td><input inputMode="numeric" value={draft.home} onChange={(e)=>setRateDrafts(x=>({...x,[w.code]:{...draft,home:e.target.value}}))} className="admin-input !w-[115px]"/></td><td><input inputMode="numeric" value={draft.desk} onChange={(e)=>setRateDrafts(x=>({...x,[w.code]:{...draft,desk:e.target.value}}))} className="admin-input !w-[115px]"/></td><td><button onClick={()=>setRateDrafts(x=>({...x,[w.code]:{...draft,active:!draft.active}}))} className={`relative h-6 w-11 rounded-full transition ${draft.active?'bg-emerald-700':'bg-[#D5D1C9]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${draft.active?'end-1':'start-1'}`}/></button></td><td><button disabled={savingRate===w.code} onClick={()=>void saveRate(w)} className="rounded-lg border border-[#E4DED5] px-3 py-2 text-[10px] font-bold hover:bg-[#F5F2EC] disabled:opacity-50">{savingRate===w.code?'…':'Enregistrer'}</button></td></tr>})}</tbody></table></div></div></section>}
        </>}
      </div>
    </div>
    {productModal&&<ProductEditor product={productModal==='new'?null:productModal} categories={categories} onClose={()=>setProductModal(null)} onSaved={(p)=>{setProducts(old=>p.id? [p,...old.filter(x=>x.id!==p.id)]:[p,...old]);setProductModal(null);flash('Produit enregistré.')}}/>}
    {bannerModal&&<BannerEditor banner={bannerModal==='new'?null:bannerModal} onClose={()=>setBannerModal(null)} onSaved={(b)=>{setBanners(old=>b.id?[b,...old.filter(x=>x.id!==b.id)]:[b,...old]);setBannerModal(null);flash('Bannière enregistrée.')}}/>}
  </main>;
}

function ProductEditor({ product, categories, onClose, onSaved }: { product: DbProduct|null; categories:Category[]; onClose:()=>void; onSaved:(p:DbProduct)=>void }) {
  const [busy,setBusy]=useState(false); const [uploading,setUploading]=useState(false); const [error,setError]=useState('');
  const [titleFr,setTitleFr]=useState(product?.title_fr??''); const [titleAr,setTitleAr]=useState(product?.title_ar??'');
  const [descFr,setDescFr]=useState(product?.description_fr??''); const [descAr,setDescAr]=useState(product?.description_ar??'');
  const [price,setPrice]=useState(String(product?.price_dzd??'')); const [oldPrice,setOldPrice]=useState(product?.original_price_dzd==null?'':String(product.original_price_dzd));
  const [categoryId,setCategoryId]=useState(product?.category_id??categories[0]?.id??''); const [sizes,setSizes]=useState((product?.sizes??[]).join(', ')); const [stock,setStock]=useState(product?.in_stock??true);
  const [colors,setColors]=useState<ColorForm[]>((product?.colors??[]).map(c=>({name_fr:c.name_fr??'',name_ar:c.name_ar??'',hex:c.hex??'#C8B49A',images:(c.images??[]).join('\n')})));
  const save=async(e:React.FormEvent)=>{e.preventDefault();if(uploading||busy)return;setBusy(true);setError('');const payload={title_fr:titleFr.trim(),title_ar:titleAr.trim(),description_fr:descFr.trim(),description_ar:descAr.trim(),price_dzd:Number(price),original_price_dzd:oldPrice?Number(oldPrice):null,category_id:categoryId,sizes:sizes.split(',').map(x=>x.trim()).filter(Boolean),colors:colors.filter(c=>c.name_fr||c.name_ar||c.images).map(c=>({name_fr:c.name_fr,name_ar:c.name_ar,hex:c.hex,images:c.images.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean)})),in_stock:stock};try{const saved=await api<DbProduct>(product?`/api/admin/products/${product.id}`:'/api/admin/products',jsonInit(product?'PUT':'POST',payload));setBusy(false);onSaved(saved);}catch(err){setBusy(false);setError(err instanceof Error?err.message:'Erreur serveur.');}};
  const label='mb-1.5 block text-[10px] font-semibold text-[#666159]';
  return <div className="admin-modal-backdrop" onMouseDown={(e)=>e.currentTarget===e.target&&!uploading&&onClose()}><form onSubmit={save} className="admin-modal max-h-[92vh] overflow-y-auto"><div className="flex items-center justify-between border-b border-[#EEEAE3] px-5 py-4"><div><h2 className="font-serif text-[22px]">{product?'Modifier le produit':'Nouveau produit'}</h2><p className="mt-1 text-[10px] text-[#88847C]">Informations catalogue bilingues et variantes.</p></div><button type="button" onClick={onClose} disabled={uploading} className="rounded-full p-2 hover:bg-[#F3F0EA]"><X size={17}/></button></div><div className="space-y-4 p-5"><div className="grid gap-3 sm:grid-cols-2"><label><span className={label}>Titre français *</span><input required className="admin-input" value={titleFr} onChange={e=>setTitleFr(e.target.value)}/></label><label><span className={label}>العنوان بالعربية *</span><input required dir="rtl" className="admin-input" value={titleAr} onChange={e=>setTitleAr(e.target.value)}/></label><label><span className={label}>Description française *</span><textarea required rows={3} className="admin-input resize-y" value={descFr} onChange={e=>setDescFr(e.target.value)}/></label><label><span className={label}>الوصف بالعربية *</span><textarea required dir="rtl" rows={3} className="admin-input resize-y" value={descAr} onChange={e=>setDescAr(e.target.value)}/></label></div><div className="grid gap-3 sm:grid-cols-3"><label><span className={label}>Prix DZD *</span><input required min="0" type="number" className="admin-input" value={price} onChange={e=>setPrice(e.target.value)}/></label><label><span className={label}>Ancien prix (optionnel)</span><input min="0" type="number" className="admin-input" value={oldPrice} onChange={e=>setOldPrice(e.target.value)}/></label><label><span className={label}>Catégorie *</span><select required className="admin-input" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name_fr}</option>)}</select></label></div><div><label className={label}>Tailles · séparées par virgules</label><input className="admin-input" placeholder="S, M, L, XL" value={sizes} onChange={e=>setSizes(e.target.value)}/></div><label className="flex items-center gap-2 text-[11px] font-semibold"><input type="checkbox" checked={stock} onChange={e=>setStock(e.target.checked)} className="accent-[#B45309]"/>En stock</label>
    <div className="border-t border-[#EEEAE3] pt-4"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-[12px] font-bold">Variantes couleur</h3><p className="mt-1 text-[9px] text-[#88847C]">Hex et une URL d’image par ligne.</p></div><button type="button" onClick={()=>setColors(x=>[...x,{name_fr:'',name_ar:'',hex:'#C8B49A',images:''}])} className="flex items-center gap-1 rounded-lg border border-[#E5E0D8] px-3 py-2 text-[10px] font-bold"><Plus size={13}/>Ajouter une couleur</button></div>{colors.map((c,i)=><div key={i} className="mb-3 rounded-xl border border-[#ECE8E0] bg-[#FAF9F6] p-3"><div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-bold text-[#8B6543]">Couleur {i+1}</span><button type="button" onClick={()=>setColors(x=>x.filter((_,n)=>n!==i))} disabled={uploading} className="text-[#A85045]"><Trash2 size={14}/></button></div><div className="grid gap-2 sm:grid-cols-2"><input className="admin-input" placeholder="Nom FR" value={c.name_fr} onChange={e=>setColors(x=>x.map((v,n)=>n===i?{...v,name_fr:e.target.value}:v))}/><input dir="rtl" className="admin-input" placeholder="الاسم AR" value={c.name_ar} onChange={e=>setColors(x=>x.map((v,n)=>n===i?{...v,name_ar:e.target.value}:v))}/><div className="flex gap-2"><input type="color" value={c.hex} onChange={e=>setColors(x=>x.map((v,n)=>n===i?{...v,hex:e.target.value}:v))} className="h-10 w-12 rounded-lg border border-[#E3DED5] bg-white p-1"/><input className="admin-input" value={c.hex} onChange={e=>setColors(x=>x.map((v,n)=>n===i?{...v,hex:e.target.value}:v))}/></div><div className="flex min-w-0 flex-wrap items-start gap-2"><textarea className="admin-input min-w-0 flex-1 resize-y" rows={2} placeholder="https://image… (une URL par ligne)" value={c.images} onChange={e=>setColors(x=>x.map((v,n)=>n===i?{...v,images:e.target.value}:v))}/><ImageUpload folder="products" multiple disabled={uploading} onUploadingChange={setUploading} urls={c.images.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean)} onAppend={url=>setColors(x=>x.map((v,n)=>n===i?{...v,images:[v.images.trim(),url].filter(Boolean).join('\n')}:v))} onRemove={index=>setColors(x=>x.map((v,n)=>n===i?{...v,images:v.images.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean).filter((_,j)=>j!==index).join('\n')}:v))}/></div></div></div>)}</div>{error&&<p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}</div><div className="flex justify-end gap-2 border-t border-[#EEEAE3] px-5 py-4"><button type="button" onClick={onClose} disabled={uploading} className="rounded-lg border border-[#E3DED5] px-4 py-2.5 text-[11px] font-semibold">Annuler</button><button disabled={busy||uploading} className="rounded-lg bg-[#20211F] px-5 py-2.5 text-[11px] font-bold text-white disabled:opacity-50">{busy?'Enregistrement…':'Enregistrer'}</button></div></form></div>;
}

function BannerEditor({ banner, onClose, onSaved }: { banner:DbBanner|null; onClose:()=>void; onSaved:(b:DbBanner)=>void }) {
  const [busy,setBusy]=useState(false); const [uploading,setUploading]=useState(false); const [error,setError]=useState('');
  const [image,setImage]=useState(banner?.image_url??'');const [titleFr,setTitleFr]=useState(banner?.title_fr??'');const [titleAr,setTitleAr]=useState(banner?.title_ar??'');const [slug,setSlug]=useState(banner?.link_slug??'');const [active,setActive]=useState(banner?.is_active??true);
  const save=async(e:React.FormEvent)=>{e.preventDefault();if(uploading||busy)return;setBusy(true);setError('');const payload={image_url:image.trim(),title_fr:titleFr.trim(),title_ar:titleAr.trim(),link_slug:slug.trim(),is_active:active};try{const saved=await api<DbBanner>(banner?`/api/admin/banners/${banner.id}`:'/api/admin/banners',jsonInit(banner?'PUT':'POST',payload));setBusy(false);onSaved(saved);}catch(err){setBusy(false);setError(err instanceof Error?err.message:'Erreur serveur.');}};
  const label='mb-1.5 block text-[10px] font-semibold text-[#666159]';
  return <div className="admin-modal-backdrop" onMouseDown={e=>e.currentTarget===e.target&&!uploading&&onClose()}><form onSubmit={save} className="admin-modal max-w-[520px]"><div className="flex items-center justify-between border-b border-[#EEEAE3] px-5 py-4"><div><h2 className="font-serif text-[22px]">{banner?'Modifier la bannière':'Ajouter une bannière'}</h2><p className="mt-1 text-[10px] text-[#88847C]">Le carrousel boutique utilise les bannières actives.</p></div><button type="button" onClick={onClose} disabled={uploading} className="rounded-full p-2 hover:bg-[#F3F0EA]"><X size={17}/></button></div><div className="space-y-3.5 p-5"><div><label className={label} htmlFor="banner-image">URL de l’image *</label><div className="flex flex-wrap items-start gap-2"><input id="banner-image" required type="url" className="admin-input min-w-0 flex-1" placeholder="https://…" value={image} onChange={e=>setImage(e.target.value)}/><ImageUpload folder="banners" disabled={uploading} onUploadingChange={setUploading} urls={image.trim()?[image.trim()]:[]} onAppend={setImage} onRemove={()=>setImage('')}/></div></div><div className="grid gap-3 sm:grid-cols-2"><label><span className={label}>Titre français *</span><input required className="admin-input" value={titleFr} onChange={e=>setTitleFr(e.target.value)}/></label><label><span className={label}>العنوان بالعربية *</span><input required dir="rtl" className="admin-input" value={titleAr} onChange={e=>setTitleAr(e.target.value)}/></label></div><label className="block"><span className={label}>Slug de catégorie du lien *</span><input required className="admin-input" placeholder="vetements" value={slug} onChange={e=>setSlug(e.target.value)}/></label><label className="flex items-center gap-2 text-[11px] font-semibold"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)} className="accent-[#B45309]"/>Bannière active</label>{error&&<p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}</div><div className="flex justify-end gap-2 border-t border-[#EEEAE3] px-5 py-4"><button type="button" onClick={onClose} disabled={uploading} className="rounded-lg border border-[#E3DED5] px-4 py-2.5 text-[11px] font-semibold">Annuler</button><button disabled={busy||uploading} className="rounded-lg bg-[#20211F] px-5 py-2.5 text-[11px] font-bold text-white disabled:opacity-50">{busy?'Enregistrement…':'Enregistrer'}</button></div></form></div>;
}
