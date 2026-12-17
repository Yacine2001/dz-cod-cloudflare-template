'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { trackAddToCart, trackInitiateCheckout, trackPurchase, trackViewContent } from '@/lib/pixels';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronLeft,
  ChevronRight, Heart, Menu, MessageCircle, Minus, Plus, Search, ShieldCheck,
  ShoppingBag, SlidersHorizontal, Star, Truck, X,
} from 'lucide-react';

type Lang = 'fr' | 'ar';
type Variant = { id: string; name: string; nameAr: string; hex: string; images: string[] };
type Product = {
  id: string; title: string; titleAr: string; description: string; descriptionAr: string;
  price: number; oldPrice?: number; category: string; sizes: string[]; rating: number;
  reviews: number; variants: Variant[]; inStock: boolean;
};
type CartLine = { productId: string; variantId: string; size: string; qty: number };
type Category = { id: string; slug: string; fr: string; ar: string };
type Rate = { code: string; fr: string; ar: string; home: number; desk: number; active: boolean };
type BannerRow = { id: string; image: string; title: string; titleAr: string; slug: string };
type OrderLine = { product_id: string; title_fr: string; title_ar: string; quantity: number; unit_price_dzd: number; size: string; color_fr: string; color_ar: string };

const copy = {
  fr: {
    announcement: 'Livraison partout en Algérie · Paiement à la livraison', search: 'Rechercher une pièce…', categories: 'Explorer par catégorie', colors: 'Couleurs', allColors: 'Toutes', collection: 'La sélection du moment', edit: 'Des pièces pensées pour vous accompagner, chaque jour.', seeAll: 'Voir toute la collection', available: 'Disponible', addFavorite: 'Ajouter aux favoris', removeFavorite: 'Retirer des favoris', select: 'Choisir', reviews: 'avis vérifiés', details: 'Le détail qui change tout', composition: 'Une belle pièce, sélectionnée avec soin. Livraison avec paiement à la réception, partout en Algérie.', size: 'Choisir votre taille', color: 'Couleur', order: 'Commande & livraison', fullName: 'Nom et prénom', phone: 'Téléphone mobile', wilaya: 'Wilaya', commune: 'Commune', home: 'À domicile', desk: 'Stop desk', shipping: 'Livraison', subtotal: 'Sous-total', total: 'Total à payer', deliveryInfo: 'Paiement à la livraison · Confirmation par téléphone', placeOrder: 'Commander maintenant', viaWhatsApp: 'Commander via WhatsApp', addToCart: 'Ajouter au panier', orderOk: 'Votre commande a bien été enregistrée. Notre équipe vous appellera pour la confirmer.', phoneError: 'Entrez un numéro algérien valide (05, 06 ou 07, 10 chiffres).', required: 'Veuillez remplir tous les champs.', cart: 'Mon panier', emptyCart: 'Votre panier est encore vide.', continue: 'Continuer mes achats', checkout: 'Valider ma commande', favorites: 'Mes favoris', shop: 'Boutique', basket: 'Panier', favoriteEmpty: 'Vos coups de cœur apparaîtront ici.', close: 'Fermer', delivery: 'Livraison offerte dès 12 000 DA', heroNote: 'Paiement sécurisé à la livraison', chooseProduct: 'Voir le produit', noResults: 'Aucune pièce trouvée. Essayez une autre recherche.', detailBack: 'Retour à la boutique', collectionName: 'Collection Essentiels', quantity: 'Quantité', remove: 'Retirer', cod: 'Paiement à la livraison', welcome: 'UNE HISTOIRE DE STYLE, ICI.', badge: 'NOUVEAU', titleForm: 'On vous livre ?', orderTrust: 'Simple, rapide et sans paiement en ligne.', stopDesk: 'Stop desk', french: 'Français', arabic: 'العربية', searchResults: 'Résultats de recherche', allProducts: 'Tous les modèles',
  },
  ar: {
    announcement: 'توصيل إلى كل الولايات · الدفع عند الاستلام', search: 'ابحثي عن قطعة…', categories: 'تسوقي حسب الفئة', colors: 'الألوان', allColors: 'الكل', collection: 'اختياراتنا لهذا الأسبوع', edit: 'قطع مختارة لترافقكِ في كل يوم.', seeAll: 'عرض المجموعة كاملة', available: 'متوفر', addFavorite: 'أضيفي للمفضلة', removeFavorite: 'إزالة من المفضلة', select: 'اختاري', reviews: 'تقييمات موثقة', details: 'تفاصيل تصنع الفرق', composition: 'قطعة أنيقة مختارة بعناية. الدفع عند الاستلام والتوصيل إلى جميع أنحاء الجزائر.', size: 'اختاري المقاس', color: 'اللون', order: 'الطلب والتوصيل', fullName: 'الاسم واللقب', phone: 'رقم الهاتف', wilaya: 'الولاية', commune: 'البلدية', home: 'إلى المنزل', desk: 'مكتب التوصيل', shipping: 'التوصيل', subtotal: 'المجموع الفرعي', total: 'المجموع للدفع', deliveryInfo: 'الدفع عند الاستلام · تأكيد عبر الهاتف', placeOrder: 'أكدي الطلب الآن', viaWhatsApp: 'الطلب عبر واتساب', addToCart: 'أضيفي إلى السلة', orderOk: 'تم تسجيل طلبك بنجاح. سيتصل بك فريقنا لتأكيده.', phoneError: 'أدخلي رقمًا جزائريًا صحيحًا (05 أو 06 أو 07، 10 أرقام).', required: 'يرجى ملء جميع الخانات.', cart: 'سلة التسوق', emptyCart: 'سلتك فارغة حاليًا.', continue: 'مواصلة التسوق', checkout: 'إتمام الطلب', favorites: 'المفضلة', shop: 'المتجر', basket: 'السلة', favoriteEmpty: 'ستظهر اختياراتك المفضلة هنا.', close: 'إغلاق', delivery: 'توصيل مجاني ابتداءً من 12,000 دج', heroNote: 'الدفع عند الاستلام بأمان', chooseProduct: 'اكتشفي المنتج', noResults: 'لم نعثر على قطع. جربي بحثًا آخر.', detailBack: 'العودة إلى المتجر', collectionName: 'مجموعة الأساسيات', quantity: 'الكمية', remove: 'حذف', cod: 'الدفع عند الاستلام', welcome: 'حكاية أناقة من هنا.', badge: 'جديد', titleForm: 'نوصّله إليكِ؟', orderTrust: 'بسهولة وسرعة، من دون دفع إلكتروني.', stopDesk: 'مكتب التوصيل', french: 'Français', arabic: 'العربية', searchResults: 'نتائج البحث', allProducts: 'كل القطع',
  },
} as const;
type Copy = { [K in keyof typeof copy.fr]: string };

function formatDzd(value: number) {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} DA`;
}
function percentOff(product: Product) {
  if (!product.oldPrice) return 0;
  return Math.round((1 - product.price / product.oldPrice) * 100);
}
function activeVariant(product: Product, selected?: string) {
  return product.variants.find((variant) => variant.id === selected) ?? product.variants[0];
}

function CodForm({ subtotal, lang, t, items, rates, compact = false }: { subtotal: number; lang: Lang; t: Copy; items: OrderLine[]; rates: Rate[]; compact?: boolean }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const activeRates = rates.filter((item) => item.active);
  const [wilayaCode, setWilayaCode] = useState('16');
  const [commune, setCommune] = useState('');
  const [deliveryType, setDeliveryType] = useState<'home' | 'desk'>('home');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const activeWilaya = activeRates.find((item) => item.code === wilayaCode) ?? activeRates[0];
  const shipping = activeWilaya ? (deliveryType === 'home' ? activeWilaya.home : activeWilaya.desk) : 0;
  const field = 'w-full rounded-xl border border-[#E8E3DA] bg-white/80 px-3.5 py-3 text-[13px] text-ink placeholder:text-[#9B958D] transition focus:border-sand';
  const submit = async (whatsapp: boolean) => {
    setError('');
    if (!name.trim() || !phone.trim() || !commune.trim()) { setError(t.required); return; }
    const normalized = phone.replace(/[\s.-]/g, '');
    if (!/^0[567]\d{8}$/.test(normalized)) { setError(t.phoneError); return; }
    if (!activeWilaya) { setError(lang === 'ar' ? 'لا توجد ولاية مفعّلة للتوصيل حاليًا.' : 'Aucun tarif de livraison actif. Contactez la boutique.'); return; }
    const popup = whatsapp ? window.open('', '_blank') : null;
    setBusy(true);
    let created: { order_number: string; subtotal_dzd: number; shipping_fee_dzd: number; total_dzd: number } | null = null;
    try {
      const response = await fetch('/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name.trim(), phone: normalized, wilaya_code: Number(activeWilaya.code),
          delivery_type: deliveryType, commune: commune.trim(), items,
        }),
      });
      const data: any = await response.json().catch(() => ({}));
      if (!response.ok || !data?.order_number) throw new Error(data?.error ?? (lang === 'ar' ? 'تعذر تسجيل الطلب.' : 'Impossible d’enregistrer la commande.'));
      created = data;
    } catch (err) {
      setBusy(false);
      popup?.close();
      setError(err instanceof Error ? err.message : (lang === 'ar' ? 'تعذر تسجيل الطلب.' : 'Impossible d’enregistrer la commande.'));
      return;
    }
    setBusy(false);
    if (!created) return;
    const generatedOrderNumber = created.order_number;
    if (whatsapp) {
      const itemLines = items.map((item) => `${item.quantity} × ${lang === 'ar' ? item.title_ar : item.title_fr} · ${formatDzd(item.unit_price_dzd)}`).join('\n');
      const text = `Commande #${generatedOrderNumber}\n${itemLines}\n${t.fullName}: ${name}\n${t.phone}: ${normalized}\n${t.wilaya}: ${lang === 'ar' ? activeWilaya.ar : activeWilaya.fr}, ${commune}\n${deliveryType === 'home' ? t.home : t.desk}\n${t.total}: ${formatDzd(created.total_dzd)}`;
      if (popup) popup.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    }
    trackPurchase(created.order_number, created.total_dzd, items.reduce((sum, item) => sum + item.quantity, 0));
    setOrderNumber(generatedOrderNumber);
  };
  return <>
    <div className={compact ? 'space-y-3' : 'space-y-3.5'}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#68635D]">{t.fullName}</span><input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.fullName} autoComplete="name" /></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#68635D]">{t.phone}</span><input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05 / 06 / 07 XX XX XX" inputMode="tel" autoComplete="tel" /></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#68635D]">{t.wilaya}</span><span className="relative block"><select className={`${field} appearance-none`} value={activeWilaya?.code ?? ''} onChange={(e) => setWilayaCode(e.target.value)}>{activeRates.map((w) => <option key={w.code} value={w.code}>{w.code.padStart(2, '0')} — {lang === 'ar' ? w.ar : w.fr}</option>)}</select><ChevronDown size={15} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[#77736D]" /></span></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#68635D]">{t.commune}</span><input className={field} value={commune} onChange={(e) => setCommune(e.target.value)} placeholder={t.commune} autoComplete="address-level2" /></label>
      </div>
      <div className="grid grid-cols-2 rounded-xl bg-[#F0EDE7] p-1">
        <button type="button" onClick={() => setDeliveryType('home')} className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[12px] font-semibold transition ${deliveryType === 'home' ? 'bg-white text-ink shadow-sm' : 'text-[#77736D]'}`}><Truck size={15} />{t.home}</button>
        <button type="button" onClick={() => setDeliveryType('desk')} className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[12px] font-semibold transition ${deliveryType === 'desk' ? 'bg-white text-ink shadow-sm' : 'text-[#77736D]'}`}><ShoppingBag size={14} />{t.desk}</button>
      </div>
      <div className="rounded-xl bg-[#F4F0E9] px-4 py-3.5 text-[12px]">
        <div className="flex items-center justify-between py-1 text-[#77736D]"><span>{t.subtotal}</span><b dir="ltr" className="price">{formatDzd(subtotal)}</b></div>
        <div className="flex items-center justify-between py-1 text-[#77736D]"><span>{t.shipping} · {activeWilaya ? (lang === 'ar' ? activeWilaya.ar : activeWilaya.fr) : '—'}</span><b dir="ltr" className="price">{formatDzd(shipping)}</b></div>
        <div className="mt-2 flex items-center justify-between border-t border-[#DED7CC] pt-3 text-[13px] font-bold text-ink"><span>{t.total}</span><b dir="ltr" className="price text-[15px]">{formatDzd(subtotal + shipping)}</b></div>
      </div>
      <p className="flex items-center gap-1.5 text-[10px] text-[#817B73]"><ShieldCheck size={13} className="text-sand" />{t.deliveryInfo}</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy} onClick={() => void submit(false)} className="rounded-xl bg-ink px-4 py-3.5 text-[12px] font-bold text-white transition hover:bg-[#333] disabled:opacity-50">{busy ? (lang === 'ar' ? 'جارٍ إرسال الطلب…' : 'Envoi…') : t.placeOrder}</button>
        <button type="button" disabled={busy} onClick={() => void submit(true)} className="flex items-center justify-center gap-2 rounded-xl border border-[#D9D1C5] bg-white px-4 py-3.5 text-[12px] font-bold text-ink transition hover:border-sand disabled:opacity-50"><MessageCircle size={15} className="text-[#38785A]" />{t.viaWhatsApp}</button>
      </div>
    </div>
    {orderNumber !== null && createPortal(<div className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="order-confirm-title"><div className="w-full max-w-[390px] rounded-[22px] bg-paper p-7 text-center shadow-2xl"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F0E6] text-[#397447]"><Check size={26}/></span><h2 id="order-confirm-title" className="mt-4 font-serif text-[25px]">{lang === 'ar' ? 'تم تسجيل طلبك' : 'Commande enregistrée'}</h2><p className="mt-2 text-[12px] leading-5 text-[#77736D]">{t.orderOk}</p><div className="my-5 rounded-xl bg-[#F0EDE7] px-4 py-3"><span className="text-[9px] font-bold uppercase tracking-[.15em] text-[#8B857D]">{lang === 'ar' ? 'رقم الطلب' : 'Numéro de commande'}</span><b dir="ltr" className="price mt-1 block text-[24px]">#{orderNumber}</b></div><button onClick={()=>setOrderNumber(null)} className="w-full rounded-xl bg-ink py-3 text-[12px] font-bold text-white">{lang === 'ar' ? 'متابعة التسوق' : 'Continuer mes achats'}</button></div></div>, document.body)}
  </>;
}

export default function Storefront() {
  const [lang, setLang] = useState<Lang>('fr');
  const [slide, setSlide] = useState(0);
  const [category, setCategory] = useState('all');
  const [colorFilter, setColorFilter] = useState<string | null>(null);
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailImage, setDetailImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState<'cart' | 'favorites' | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeError, setStoreError] = useState('');
  const rtl = lang === 'ar';
  const t = copy[lang];
  const categoryFilters: {id:string;fr:string;ar:string}[] = [{id:'all',fr:'Tout voir',ar:'كل المنتجات'}, ...categories.map((c)=>({id:c.slug,fr:c.fr,ar:c.ar}))];
  const slides = useMemo(() => banners.length ? banners.map((b)=>({eyebrow:rtl?'متجر دار':'COLLECTION DAR',title:b.title,titleAr:b.titleAr,sub:t.heroNote,subAr:t.heroNote,image:b.image,category:b.slug,cta:rtl?'اكتشفي المجموعة':'Découvrir',ctaAr:'اكتشفي',id:b.id})) : [{id:'welcome',eyebrow:rtl?'متجر دار':'COLLECTION DAR',title:'La mode d’ici, pour vous.',titleAr:'أناقة من هنا، إليكِ.',sub:t.heroNote,subAr:t.heroNote,image:'',category:'all',cta:'Découvrir la boutique',ctaAr:'تسوقي الآن'}], [banners, rtl, t.heroNote]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let store: any = null;
      try {
        const response = await fetch('/api/storefront', { cache: 'no-store' });
        const body: any = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body?.error ?? (lang === 'ar' ? 'تعذر تحميل المتجر.' : 'Impossible de charger la boutique.'));
        store = body;
      } catch (err) {
        if (!cancelled) {
          setStoreError(err instanceof Error ? err.message : (lang === 'ar' ? 'تعذر تحميل المتجر.' : 'Impossible de charger la boutique.'));
          setStoreLoading(false);
        }
        return;
      }
      if (cancelled) return;
      setCategories((store.categories ?? []).map((c:any)=>({id:c.id,slug:c.slug,fr:c.name_fr,ar:c.name_ar})));
      setProducts((store.products ?? []).map((row:any)=>{
        const variants:Variant[]=(Array.isArray(row.colors)?row.colors:[]).map((c:any,i:number)=>({id:String(c.hex||`${row.id}-${i}`).toLowerCase(),name:String(c.name_fr??'Couleur'),nameAr:String(c.name_ar??'لون'),hex:String(c.hex??'#C8B49A'),images:Array.isArray(c.images)?c.images.filter((image:any)=>typeof image==='string'):[]})).map((v:Variant)=>({...v,images:v.images.length?v.images:['']}));
        if (variants.length === 0) variants.push({id:`${row.id}-default`,name:'',nameAr:'',hex:'#C8B49A',images:['']});
        return {id:row.id,title:row.title_fr,titleAr:row.title_ar,description:row.description_fr??'',descriptionAr:row.description_ar??'',price:Number(row.price_dzd),oldPrice:row.original_price_dzd==null?undefined:Number(row.original_price_dzd),category:(store.categories??[]).find((c:any)=>c.id===row.category_id)?.slug??'',sizes:Array.isArray(row.sizes)?row.sizes:[],rating:0,reviews:0,variants,inStock:Boolean(row.in_stock)} as Product;
      }));
      setBanners((store.banners ?? []).map((b:any)=>({id:b.id,image:b.image_url,title:b.title_fr,titleAr:b.title_ar,slug:b.link_slug})));
      setRates((store.shipping_rates ?? []).map((r:any)=>({code:String(r.wilaya_code),fr:r.wilaya_name_fr,ar:r.wilaya_name_ar,home:Number(r.home_price_dzd),desk:Number(r.desk_price_dzd),active:Boolean(r.is_active)})));
      setStoreLoading(false);
    };
    void load();
    return ()=>{cancelled=true;};
  }, [lang]);
  useEffect(() => {
    if (slide >= slides.length) setSlide(0);
    const timer = window.setInterval(() => setSlide((current) => (current + 1) % slides.length), 5500);
    return () => window.clearInterval(timer);
  }, [slides.length, slide]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);

  const colorOptions = useMemo(() => {
    const map = new Map<string, Variant>();
    products.forEach((product) => product.variants.forEach((variant) => { if (!map.has(variant.id)) map.set(variant.id, variant); }));
    return Array.from(map.values());
  }, [products]);
  const filteredProducts = useMemo(() => products.filter((product) => {
    const categoryMatch = category === 'all' || product.category === category;
    const variantMatch = !colorFilter || product.variants.some((v) => v.id === colorFilter);
    const text = `${product.title} ${product.titleAr} ${product.description} ${product.descriptionAr}`.toLowerCase();
    const searchMatch = !query.trim() || text.includes(query.trim().toLowerCase());
    return categoryMatch && variantMatch && searchMatch;
  }), [products, category, colorFilter, query]);
  const cartCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const cartSubtotal = cart.reduce((sum, line) => sum + (products.find((p) => p.id === line.productId)?.price ?? 0) * line.qty, 0);
  useEffect(() => {
    // Checkout opened via the cart drawer (the COD form is right there).
    if (drawer === 'cart' && cart.length > 0) trackInitiateCheckout(cartSubtotal, cartCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawer]);
  const openProduct = (product: Product) => {
    const preferredVariant = colorFilter && product.variants.some((v) => v.id === colorFilter)
      ? colorFilter
      : selectedColors[product.id] ?? product.variants[0].id;
    setSelectedColors((state) => ({ ...state, [product.id]: preferredVariant }));
    setSelectedProduct(product); setDetailImage(0); setSelectedSize(product.sizes[0] ?? ''); setDrawer(null);
    trackViewContent({ id: product.id, title: product.title, price: product.price });
  };
  const toggleFavorite = (id: string) => setFavorites((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  const addToCart = (product: Product, variantId: string, size: string) => {
    trackAddToCart({ id: product.id, title: product.title, price: product.price }, 1);
    setCart((current) => {
      const found = current.find((line) => line.productId === product.id && line.variantId === variantId && line.size === size);
      return found ? current.map((line) => line === found ? { ...line, qty: line.qty + 1 } : line) : [...current, { productId: product.id, variantId, size, qty: 1 }];
    });
  };
  const updateQty = (line: CartLine, delta: number) => setCart((current) => current.map((item) => item === line ? { ...item, qty: Math.max(1, item.qty + delta) } : item));
  const removeLine = (line: CartLine) => setCart((current) => current.filter((item) => item !== line));
  const setLangAndMenu = (next: Lang) => { setLang(next); setMobileMenu(false); };

  const renderCard = (product: Product, index: number) => {
    const variant = activeVariant(product, colorFilter && product.variants.some((v) => v.id === colorFilter) ? colorFilter : selectedColors[product.id]);
    const favorite = favorites.includes(product.id);
    return (
      <article key={product.id} className="group min-w-0 animate-in" style={{ animationDelay: `${index * 55}ms` }}>
        <div className="relative overflow-hidden rounded-xl bg-[#EFECE6]">
          <button type="button" onClick={() => openProduct(product)} aria-label={`${t.chooseProduct}: ${rtl ? product.titleAr : product.title}`} className="block aspect-[.78] w-full overflow-hidden text-start">
            <img src={variant.images[0]} alt={rtl ? product.titleAr : product.title} className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.035]" loading={index < 4 ? 'eager' : 'lazy'} />
          </button>
          {percentOff(product) > 0 && <span className="absolute start-3 top-3 rounded-full bg-sand px-2.5 py-1 text-[10px] font-bold tracking-wide text-white">-{percentOff(product)}%</span>}
          <button type="button" onClick={() => toggleFavorite(product.id)} aria-label={favorite ? t.removeFavorite : t.addFavorite} className={`absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-105 ${favorite ? 'text-sand' : 'text-ink'}`}><Heart size={17} fill={favorite ? 'currentColor' : 'none'} strokeWidth={1.8} /></button>
          <button type="button" onClick={() => openProduct(product)} className="absolute bottom-3 end-3 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-white text-ink opacity-0 shadow-md transition group-hover:translate-y-0 group-hover:opacity-100" aria-label={t.chooseProduct}><ArrowUpRight size={17} /></button>
        </div>
        <div className="px-0.5 pt-3">
          <div className="flex items-start justify-between gap-1">
            <button type="button" onClick={() => openProduct(product)} className="truncate text-start text-[13px] font-semibold tracking-[-.02em] text-ink sm:text-[14px]">{rtl ? product.titleAr : product.title}</button>
            {product.rating > 0 && <span className="mt-0.5 flex shrink-0 items-center gap-1 text-[10px] text-[#77736D]"><Star size={11} fill="#B45309" stroke="#B45309" />{product.rating.toFixed(1)}</span>}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span dir="ltr" className="price text-[12px] font-bold text-ink sm:text-[13px]">{formatDzd(product.price)}</span>
            {product.oldPrice && <span dir="ltr" className="price text-[10px] text-[#9B958D] line-through">{formatDzd(product.oldPrice)}</span>}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            {product.variants.map((v) => <button key={v.id} type="button" onClick={() => setSelectedColors((state) => ({ ...state, [product.id]: v.id }))} className={`h-[15px] w-[15px] rounded-full border-2 transition ${variant.id === v.id ? 'border-white ring-1 ring-[#8E877D]' : 'border-white ring-1 ring-[#DEDAD2]'}`} style={{ backgroundColor: v.hex }} aria-label={rtl ? v.nameAr : v.name} title={rtl ? v.nameAr : v.name} />)}
            <span className="ms-1 text-[9px] text-[#9B958D]">{product.variants.length} {rtl ? 'ألوان' : 'couleurs'}</span>
          </div>
        </div>
      </article>
    );
  };

  const productVariant = selectedProduct ? activeVariant(selectedProduct, selectedColors[selectedProduct.id]) : null;
  const favoriteProducts = products.filter((product) => favorites.includes(product.id));
  const selectedOrderItems: OrderLine[] = selectedProduct && productVariant ? [{product_id:selectedProduct.id,title_fr:selectedProduct.title,title_ar:selectedProduct.titleAr,quantity:1,unit_price_dzd:selectedProduct.price,size:selectedSize,color_fr:productVariant.name,color_ar:productVariant.nameAr}] : [];
  const cartOrderItems: OrderLine[] = cart.flatMap((line)=>{const product=products.find((p)=>p.id===line.productId);if(!product)return [];const variant=activeVariant(product,line.variantId);return [{product_id:product.id,title_fr:product.title,title_ar:product.titleAr,quantity:line.qty,unit_price_dzd:product.price,size:line.size,color_fr:variant.name,color_ar:variant.nameAr}];});
  const hero = slides[slide];
  const closeOverlay = () => { setSelectedProduct(null); setDrawer(null); };

  return (
    <main dir={rtl ? 'rtl' : 'ltr'} className="min-h-screen bg-paper pb-[76px] text-ink md:pb-0">
      <div className="bg-ink px-3 py-2 text-center text-[10px] font-medium tracking-[.07em] text-[#F7F2EA] sm:text-[11px]">{t.announcement}</div>
      <header className="sticky top-0 z-30 border-b border-[#EDE9E2] bg-paper/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:px-8 lg:h-[76px] lg:px-12">
          <div className="flex shrink-0 items-center lg:hidden"><button onClick={() => setMobileMenu(true)} className="p-1.5" aria-label="Menu"><Menu size={20} strokeWidth={1.7} /></button></div>
          <nav className="hidden items-center gap-7 text-[11px] font-medium uppercase tracking-[.13em] text-[#615D56] lg:flex"><a href="#shop" className="hover:text-sand">{t.shop}</a><a href="#categories" className="hover:text-sand">{categoryFilters[1]?.[lang] ?? t.shop}</a><a href="#categories" className="hover:text-sand">{categoryFilters[2]?.[lang] ?? t.shop}</a></nav>
          <button type="button" onClick={() => { setCategory('all'); setColorFilter(null); setQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="min-w-0 flex-1 truncate text-start lg:text-center" aria-label="DAR home">
            <span className="block truncate font-serif text-base font-bold leading-none tracking-[.18em] sm:text-xl">DAR<span className="text-sand">.</span></span><span className="mt-1 hidden text-[8px] font-medium tracking-[.25em] text-[#878078] sm:block">{t.welcome}</span>
          </button>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[#F0EDE7]" aria-label={t.search}><Search size={18} strokeWidth={1.7} /></button>
            <div className="hidden h-5 w-px bg-[#E3DED5] sm:block" />
            <div className="flex items-center rounded-full border border-[#E4DFD7] p-0.5 text-[10px] font-semibold">
              <button onClick={() => setLangAndMenu('fr')} className={`rounded-full px-2.5 py-1.5 transition ${lang === 'fr' ? 'bg-ink text-white' : 'text-[#78736B]'}`}>FR</button>
              <button onClick={() => setLangAndMenu('ar')} className={`rounded-full px-2.5 py-1.5 transition ${lang === 'ar' ? 'bg-ink text-white' : 'text-[#78736B]'}`}>AR</button>
            </div>
            <button type="button" onClick={() => setDrawer('cart')} className="relative flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[#F0EDE7]" aria-label={t.cart}><ShoppingBag size={18} strokeWidth={1.7} />{cartCount > 0 && <span className="absolute -end-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-sand px-1 text-[9px] font-bold text-white">{cartCount}</span>}</button>
          </div>
        </div>
        {searchOpen && <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-3 pb-3 sm:px-4"><Search size={17} className="shrink-0 text-[#8D877E]" /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} className="min-w-0 flex-1 border-b border-[#D8D0C4] bg-transparent py-2 text-sm" /><button onClick={() => { setSearchOpen(false); setQuery(''); }} aria-label={t.close}><X size={17} /></button></div>}
      </header>
      {storeError && <div className="mx-auto mt-3 max-w-[1440px] px-4 sm:px-8 lg:px-12"><p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">{storeError}</p></div>}

      {mobileMenu && <div className="fixed inset-0 z-[60] bg-black/25 lg:hidden" onClick={() => setMobileMenu(false)}><div onClick={(e) => e.stopPropagation()} className="absolute start-0 top-0 h-full w-[82%] max-w-[330px] bg-paper p-6 shadow-xl"><div className="mb-10 flex items-center justify-between"><span className="text-xl font-bold tracking-[.18em]">DAR<span className="text-sand">.</span></span><button onClick={() => setMobileMenu(false)} aria-label={t.close}><X /></button></div><div className="space-y-5">{categoryFilters.map((cat) => <button key={cat.id} onClick={() => { setCategory(cat.id); setMobileMenu(false); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }} className="block w-full text-start text-lg font-medium">{cat[lang]}</button>)}</div><div className="mt-10 border-t border-[#E6E0D7] pt-5 text-[12px] text-[#817B73]">{t.announcement}</div></div></div>}

      <section className="relative mx-auto mt-3 max-w-[1440px] px-3 sm:mt-5 sm:px-8 lg:px-12">
        <div className="relative min-h-[450px] overflow-hidden rounded-[22px] bg-[#D8D2C8] sm:min-h-[470px] lg:min-h-[530px]">
          {slides.map((item, i) => item.image ? <img key={item.id} src={item.image} alt={item.title} className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ${i === slide ? 'opacity-100' : 'opacity-0'}`} /> : <div key={item.id} className={`absolute inset-0 bg-[radial-gradient(ellipse_at_70%_20%,#d9c9b1,#8f806c_62%,#49473f)] transition-opacity duration-1000 ${i === slide ? 'opacity-100' : 'opacity-0'}`} />)}
          <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/20 to-transparent rtl:bg-gradient-to-l" />
          <div className="absolute inset-0 flex items-center px-7 py-10 sm:px-12 lg:px-[8%]">
            <div key={slide} className="max-w-[510px] text-white animate-in">
              <span className="mb-5 flex items-center gap-2 text-[9px] font-semibold tracking-[.24em] text-white/80 sm:text-[10px]"><span className="h-px w-7 bg-[#D8AD7A]" />{rtl ? 'مجموعة جديدة' : hero.eyebrow}</span>
              <h1 className="whitespace-pre-line font-serif text-[38px] font-medium leading-[1.08] tracking-[-.035em] sm:text-[54px] lg:text-[66px]">{rtl ? hero.titleAr : hero.title}</h1>
              <p className="mt-4 max-w-[350px] text-[12px] leading-6 text-white/85 sm:text-[14px]">{rtl ? hero.subAr : hero.sub}</p>
              <button onClick={() => { setCategory(hero.category); setColorFilter(null); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }} className="mt-7 inline-flex items-center gap-3 rounded-full bg-paper px-5 py-3 text-[11px] font-semibold text-ink transition hover:bg-white">{rtl ? hero.ctaAr : hero.cta}<span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F0EDE7]"><ArrowUpRight size={14} /></span></button>
            </div>
          </div>
          <div className="absolute bottom-5 end-5 flex items-center gap-2 sm:bottom-7 sm:end-8">
            <button onClick={() => setSlide((slide + slides.length - 1) % slides.length)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/10 text-white backdrop-blur" aria-label="Previous slide">{rtl ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}</button>
            <div className="flex gap-1.5">{slides.map((_, i) => <button key={i} onClick={() => setSlide(i)} aria-label={`Slide ${i + 1}`} className={`h-1 rounded-full transition-all ${i === slide ? 'w-7 bg-white' : 'w-3 bg-white/50'}`} />)}</div>
            <button onClick={() => setSlide((slide + 1) % slides.length)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/10 text-white backdrop-blur" aria-label="Next slide">{rtl ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}</button>
          </div>
          <span className="absolute bottom-7 start-6 hidden text-[9px] font-medium tracking-[.16em] text-white/75 sm:block">0{slide + 1} <span className="mx-1">/</span> 0{slides.length}</span>
        </div>
      </section>

      <section id="categories" className="mx-auto max-w-[1440px] px-4 pt-10 sm:px-8 sm:pt-14 lg:px-12">
        <div className="flex items-end justify-between"><div><p className="text-[9px] font-bold tracking-[.23em] text-sand">{rtl ? 'اكتشفي دار' : 'LE MONDE DAR'}</p><h2 className="mt-2 font-serif text-[23px] font-medium tracking-[-.025em] sm:text-[28px]">{t.categories}</h2></div><SlidersHorizontal size={17} className="mb-1 text-[#8D877E]" /></div>
        <div className="scrollbar-hide mt-5 flex gap-2 overflow-x-auto pb-1">
          {categoryFilters.map((cat) => <button key={cat.id} onClick={() => setCategory(cat.id)} className={`shrink-0 rounded-full border px-4 py-2.5 text-[11px] font-medium transition ${category === cat.id ? 'border-ink bg-ink text-white' : 'border-[#E5E0D8] bg-white/60 text-[#615D56] hover:border-[#B7AFA3]'}`}>{cat[lang]}</button>)}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <span className="shrink-0 text-[10px] font-semibold text-[#77736D]">{t.colors}</span>
          <button onClick={() => setColorFilter(null)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-medium ${colorFilter === null ? 'border-sand bg-[#F4E9DD] text-sand' : 'border-[#E6E0D7] text-[#77736D]'}`}>{t.allColors}</button>
          <div className="scrollbar-hide flex items-center gap-2 overflow-x-auto py-1">{colorOptions.map((color) => <button key={color.id} onClick={() => setColorFilter(colorFilter === color.id ? null : color.id)} title={rtl ? color.nameAr : color.name} aria-label={rtl ? color.nameAr : color.name} className={`h-[22px] w-[22px] shrink-0 rounded-full border-[3px] border-paper transition ${colorFilter === color.id ? 'ring-1 ring-sand' : 'ring-1 ring-[#E2DDD4]'}`} style={{ background: color.hex }} />)}</div>
        </div>
      </section>

      <section id="shop" className="mx-auto max-w-[1440px] px-4 pb-16 pt-9 sm:px-8 sm:pt-12 lg:px-12">
        <div className="mb-5 flex items-end justify-between sm:mb-7"><div><p className="text-[9px] font-bold tracking-[.22em] text-sand">{t.collectionName}</p><h2 className="mt-2 font-serif text-[25px] font-medium tracking-[-.03em] sm:text-[34px]">{query ? t.searchResults : t.collection}</h2><p className="mt-1 text-[11px] text-[#827C73]">{t.edit}</p></div><span className="hidden text-[10px] text-[#827C73] sm:block">{filteredProducts.length} {rtl ? 'منتجات' : 'pièces'}</span></div>
        {storeLoading ? <div className="rounded-2xl border border-dashed border-[#DED7CC] py-16 text-center text-sm text-[#77736D]">{rtl ? 'جارٍ تحميل المنتجات…' : 'Chargement de la collection…'}</div> : filteredProducts.length ? <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-4 lg:gap-x-6">{filteredProducts.map(renderCard)}</div> : <div className="rounded-2xl border border-dashed border-[#DED7CC] py-16 text-center text-sm text-[#77736D]">{t.noResults}</div>}
        <div className="mt-10 flex justify-center"><button onClick={() => { setCategory('all'); setColorFilter(null); setQuery(''); }} className="rounded-full border border-[#D8D1C6] px-6 py-3 text-[11px] font-semibold transition hover:border-ink">{t.seeAll}<span className="ms-2">{rtl ? '←' : '→'}</span></button></div>
      </section>

      <section className="mx-3 mb-12 overflow-hidden rounded-[20px] bg-[#EEE9E0] sm:mx-8 lg:mx-12">
        <div className="mx-auto flex max-w-[1100px] flex-col items-center justify-between gap-4 px-6 py-9 text-center sm:flex-row sm:px-10 sm:py-8 sm:text-start"><div><p className="text-[9px] font-bold tracking-[.2em] text-sand">{rtl ? 'خدمة محلية، بكل عناية' : 'LE PLAISIR DE RECEVOIR'}</p><h3 className="mt-2 font-serif text-[20px] sm:text-[25px]">{t.delivery}</h3><p className="mt-1 text-[11px] text-[#77736D]">{t.heroNote}</p></div><div className="flex items-center gap-2 text-[11px] font-semibold"><Truck size={17} className="text-sand" />{rtl ? 'توصيل موثوق لكل الولايات' : 'Livraison suivie dans les 58 wilayas'}</div></div>
      </section>
      <footer className="border-t border-[#E7E2D9] px-5 py-7 text-center"><span className="font-serif text-[19px] font-bold tracking-[.17em]">DAR<span className="text-sand">.</span></span><p className="mt-1 text-[9px] tracking-[.08em] text-[#8B857D]">{rtl ? 'الأناقة من هنا، إليكِ.' : 'Le style d’ici, pour vous.'}</p></footer>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E7E2D9] bg-paper/95 px-5 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          <button onClick={() => { setDrawer(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex min-w-[80px] flex-col items-center gap-1 py-1 text-sand"><span className="flex h-6 items-center"><Menu size={19} /></span><span className="text-[9px] font-semibold">{t.shop}</span></button>
          <button onClick={() => setDrawer('favorites')} className="flex min-w-[80px] flex-col items-center gap-1 py-1 text-[#827C73]"><span className="relative flex h-6 items-center"><Heart size={19} />{favorites.length > 0 && <span className="absolute -end-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sand px-1 text-[8px] text-white">{favorites.length}</span>}</span><span className="text-[9px] font-medium">{t.favorites}</span></button>
          <button onClick={() => setDrawer('cart')} className="flex min-w-[80px] flex-col items-center gap-1 py-1 text-[#827C73]"><span className="relative flex h-6 items-center"><ShoppingBag size={19} />{cartCount > 0 && <span className="absolute -end-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sand px-1 text-[8px] text-white">{cartCount}</span>}</span><span className="text-[9px] font-medium">{t.basket}</span></button>
        </div>
      </nav>

      {(selectedProduct || drawer) && <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) closeOverlay(); }}>
        {selectedProduct && productVariant && <div className="drawer-in absolute inset-x-0 bottom-0 flex max-h-[94vh] flex-col overflow-hidden rounded-t-[22px] bg-paper shadow-2xl md:inset-y-0 md:inset-x-auto md:end-0 md:h-full md:max-h-none md:w-[min(840px,78vw)] md:rounded-none">
          <div className="flex shrink-0 items-center justify-between border-b border-[#E9E4DB] px-4 py-3 sm:px-6"><button onClick={closeOverlay} className="flex items-center gap-2 text-[11px] font-medium text-[#77736D]"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F0EDE7]"><ArrowLeft size={15} /></span>{t.detailBack}</button><button onClick={() => toggleFavorite(selectedProduct.id)} aria-label={favorites.includes(selectedProduct.id) ? t.removeFavorite : t.addFavorite} className={`flex h-9 w-9 items-center justify-center rounded-full ${favorites.includes(selectedProduct.id) ? 'text-sand' : 'text-ink'}`}><Heart size={18} fill={favorites.includes(selectedProduct.id) ? 'currentColor' : 'none'} /></button></div>
          <div className="scrollbar-hide overflow-y-auto"><div className="grid md:grid-cols-2">
            <div className="relative bg-[#F0EDE7] md:min-h-[650px]">
              <div className="relative aspect-[.92] md:sticky md:top-0 md:aspect-auto md:h-[calc(100vh-58px)]"><img src={productVariant.images[detailImage % productVariant.images.length]} alt={rtl ? selectedProduct.titleAr : selectedProduct.title} className="h-full w-full object-cover" />{selectedProduct.oldPrice && <span className="absolute start-4 top-4 rounded-full bg-sand px-3 py-1.5 text-[10px] font-bold text-white">-{percentOff(selectedProduct)}%</span>}<div className="absolute bottom-4 start-0 end-0 flex justify-center gap-2">{productVariant.images.map((_, i) => <button key={i} onClick={() => setDetailImage(i)} aria-label={`Image ${i+1}`} className={`h-1.5 rounded-full ${detailImage === i ? 'w-6 bg-white' : 'w-2 bg-white/60'}`} />)}</div><button onClick={() => setDetailImage((detailImage + productVariant.images.length - 1) % productVariant.images.length)} className="absolute start-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90"><ChevronLeft size={17} /></button><button onClick={() => setDetailImage((detailImage + 1) % productVariant.images.length)} className="absolute end-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90"><ChevronRight size={17} /></button></div>
            </div>
            <div className="px-5 pb-8 pt-6 sm:px-8 md:px-7 md:py-8">
              <div className="flex items-center gap-1.5 text-[10px] text-[#8A8379]"><span className="tracking-[.12em]">{t.collectionName.toUpperCase()}</span><span>·</span><span className="flex items-center gap-1 text-ink"><Star size={11} fill="#B45309" stroke="#B45309" />{selectedProduct.rating}</span><span>({selectedProduct.reviews} {t.reviews})</span></div>
              <h2 className="mt-2 font-serif text-[28px] font-medium tracking-[-.03em] sm:text-[34px]">{rtl ? selectedProduct.titleAr : selectedProduct.title}</h2>
              <div className="mt-3 flex items-center gap-3"><span dir="ltr" className="price text-[17px] font-bold">{formatDzd(selectedProduct.price)}</span>{selectedProduct.oldPrice && <span dir="ltr" className="price text-[12px] text-[#9B958D] line-through">{formatDzd(selectedProduct.oldPrice)}</span>}<span className="flex items-center gap-1 text-[10px] text-[#678260]"><Check size={12} />{t.available}</span></div>
              <p className="mt-4 text-[12px] leading-6 text-[#77736D]">{rtl ? selectedProduct.descriptionAr : selectedProduct.description}</p>
              <div className="mt-6"><div className="mb-2.5 flex items-center justify-between"><span className="text-[11px] font-semibold">{t.color}</span><span className="text-[10px] text-[#77736D]">{rtl ? productVariant.nameAr : productVariant.name}</span></div><div className="flex gap-2.5">{selectedProduct.variants.map((v) => <button key={v.id} onClick={() => { setSelectedColors((state) => ({ ...state, [selectedProduct.id]: v.id })); setDetailImage(0); }} aria-label={rtl ? v.nameAr : v.name} title={rtl ? v.nameAr : v.name} className={`h-8 w-8 rounded-full border-[4px] border-paper transition ${productVariant.id === v.id ? 'ring-1 ring-ink' : 'ring-1 ring-[#D8D2C9]'}`} style={{ backgroundColor: v.hex }} />)}</div></div>
              {selectedProduct.sizes.length > 0 && <div className="mt-6"><div className="mb-2.5 flex items-center justify-between"><span className="text-[11px] font-semibold">{t.size}</span><button className="text-[10px] text-[#8A8379] underline underline-offset-2">{rtl ? 'دليل المقاسات' : 'Guide des tailles'}</button></div><div className="flex flex-wrap gap-2">{selectedProduct.sizes.map((size) => <button key={size} onClick={() => setSelectedSize(size)} className={`min-w-[43px] rounded-lg border px-3 py-2 text-[11px] font-medium transition ${selectedSize === size ? 'border-ink bg-ink text-white' : 'border-[#E0DBD2] bg-white text-ink hover:border-ink'}`}>{size}</button>)}</div></div>}
              <div className="mt-6 grid grid-cols-2 gap-2"><button onClick={() => addToCart(selectedProduct, productVariant.id, selectedSize)} className="flex items-center justify-center gap-2 rounded-xl border border-ink px-3 py-3 text-[11px] font-bold transition hover:bg-[#F0EDE7]"><ShoppingBag size={15} />{t.addToCart}</button><button onClick={() => { trackInitiateCheckout(selectedProduct.price, 1); document.getElementById('cod-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className="rounded-xl bg-ink px-3 py-3 text-[11px] font-bold text-white transition hover:bg-[#333]">{t.placeOrder}</button></div>
              <div className="mt-8 border-t border-[#E7E2D9] pt-6"><h3 className="font-serif text-[19px]">{t.details}</h3><p className="mt-2 text-[11px] leading-5 text-[#77736D]">{rtl ? 'تفاصيل أنيقة وجودة مختارة بعناية. توصيل مع الدفع عند الاستلام إلى كل الولايات.' : t.composition}</p><div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F1EEE8] px-3 py-3 text-[10px] text-[#69645D]"><Truck size={15} className="text-sand" />{t.deliveryInfo}</div></div>
              <div className="mt-8 border-t border-[#E7E2D9] pt-6"><h3 className="font-serif text-[19px]">{rtl ? 'آراء الزبائن' : 'Avis clients'}</h3><p className="mt-3 rounded-xl bg-white p-4 text-[11px] leading-5 text-[#77736D]">{rtl ? 'لا توجد تقييمات منشورة لهذا المنتج بعد.' : 'Aucun avis publié pour le moment.'}</p></div>
              <div id="cod-form" className="mt-8 scroll-mt-6 border-t border-[#E7E2D9] pt-6"><div className="mb-4"><p className="text-[9px] font-bold tracking-[.18em] text-sand">{t.cod.toUpperCase()}</p><h3 className="mt-1 font-serif text-[21px]">{t.titleForm}</h3><p className="mt-1 text-[10px] text-[#817B73]">{t.orderTrust}</p></div><CodForm subtotal={selectedProduct.price} lang={lang} t={t} items={selectedOrderItems} rates={rates} compact /></div>
            </div>
          </div></div>
        </div>}

        {drawer && <div className="drawer-in absolute inset-x-0 bottom-0 flex max-h-[90vh] flex-col overflow-hidden rounded-t-[22px] bg-paper shadow-2xl md:inset-y-0 md:inset-x-auto md:end-0 md:h-full md:max-h-none md:w-[min(500px,92vw)] md:rounded-none">
          <div className="flex items-center justify-between border-b border-[#E9E4DB] px-5 py-4"><h2 className="font-serif text-[23px]">{drawer === 'cart' ? t.cart : t.favorites}</h2><button onClick={closeOverlay} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F0EDE7]" aria-label={t.close}><X size={17} /></button></div>
          <div className="scrollbar-hide flex-1 overflow-y-auto px-5 py-4">
            {drawer === 'cart' ? <>
              {cart.length === 0 ? <div className="flex h-48 flex-col items-center justify-center gap-3 text-center text-[#827C73]"><ShoppingBag size={28} strokeWidth={1.3} /><p className="text-[12px]">{t.emptyCart}</p><button onClick={closeOverlay} className="mt-1 text-[11px] font-semibold text-sand underline underline-offset-4">{t.continue}</button></div> : <>
                <div className="space-y-4">{cart.map((line, i) => { const product = products.find((p) => p.id === line.productId)!; const variant = activeVariant(product, line.variantId); return <div key={`${line.productId}-${line.variantId}-${line.size}-${i}`} className="flex gap-3 border-b border-[#ECE7DF] pb-4"><img src={variant.images[0]} alt="" className="h-[92px] w-[72px] rounded-lg object-cover" /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div><p className="text-[12px] font-semibold">{rtl ? product.titleAr : product.title}</p><p className="mt-1 text-[10px] text-[#827C73]">{rtl ? variant.nameAr : variant.name}{line.size ? ` · ${line.size}` : ''}</p></div><button onClick={() => removeLine(line)} className="text-[10px] text-[#9B958D] underline">{t.remove}</button></div><div className="mt-3 flex items-center justify-between"><div className="flex items-center gap-2 rounded-full border border-[#E4DED5] px-2 py-1"><button onClick={() => line.qty === 1 ? removeLine(line) : updateQty(line, -1)} aria-label="Decrease"><Minus size={12} /></button><span className="w-4 text-center text-[10px]">{line.qty}</span><button onClick={() => updateQty(line, 1)} aria-label="Increase"><Plus size={12} /></button></div><b dir="ltr" className="price text-[11px]">{formatDzd(product.price * line.qty)}</b></div></div></div>; })}</div>
                <div className="mt-5"><div className="mb-3 flex items-center justify-between text-[12px] font-semibold"><span>{t.subtotal}</span><b dir="ltr" className="price">{formatDzd(cartSubtotal)}</b></div><p className="mb-5 flex items-center gap-2 rounded-lg bg-[#F0EDE7] px-3 py-2.5 text-[10px] text-[#77736D]"><Truck size={14} className="text-sand" />{t.deliveryInfo}</p><h3 className="mb-3 font-serif text-[18px]">{t.checkout}</h3><CodForm subtotal={cartSubtotal} lang={lang} t={t} items={cartOrderItems} rates={rates} compact /></div>
              </>}
            </> : favoriteProducts.length === 0 ? <div className="flex h-48 flex-col items-center justify-center gap-3 text-center text-[#827C73]"><Heart size={27} strokeWidth={1.3} /><p className="text-[12px]">{t.favoriteEmpty}</p><button onClick={closeOverlay} className="mt-1 text-[11px] font-semibold text-sand underline underline-offset-4">{t.continue}</button></div> : <div className="grid grid-cols-2 gap-x-3 gap-y-6">{favoriteProducts.map((product, index) => renderCard(product, index))}</div>}
          </div>
        </div>}
      </div>}
    </main>
  );
}
