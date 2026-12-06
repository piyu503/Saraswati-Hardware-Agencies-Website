import adhesive from '@/assets/adhesive.asset.json';
import drill from '@/assets/drill.asset.json';
import hinges from '@/assets/hinges.asset.json';
import chemical from '@/assets/chemical.asset.json';
import plywood from '@/assets/plywood.asset.json';
import hammer from '@/assets/hammer.asset.json';
import hero from '@/assets/hero.asset.json';

export const images = { adhesive: adhesive.url, drill: drill.url, hinges: hinges.url, chemical: chemical.url, plywood: plywood.url, hammer: hammer.url, hero: hero.url };
export interface Brand { id: string; name: string; description: string; image: string }
export interface Category { id: string; name: string; description: string; image: string }
export interface PriceType { id: string; name: string }
export interface Price { id: string; typeId: string; amount: number; effective: string }
export interface Attribute { name: string; value: string }
export interface Variant { id: string; name: string; sku: string; size: string; packaging: string; attributes: Attribute[]; active: boolean; prices: Price[] }
export interface Product { id: string; name: string; brandId: string; categoryId: string; description: string; images: string[]; active: boolean; published: boolean; featured: boolean; variants: Variant[]; created: string }
export interface Settings { name: string; tagline: string; logo: string; phone: string; whatsapp: string; email: string; address: string }
export interface Activity { id: string; message: string; date: string }
export interface PriceHistory { id: string; product: string; variant: string; label: string; oldAmount: number | null; amount: number | null; date: string; effective: string }
export interface DemoData { products: Product[]; brands: Brand[]; categories: Category[]; priceTypes: PriceType[]; settings: Settings; activity: Activity[]; history: PriceHistory[] }
export const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
export const uid = () => crypto.randomUUID();
export const isDemoLogin = (email: string, password: string) => email.trim().toLowerCase() === 'admin@demo.com' && password === 'admin123';
export function availablePrices(variant: Variant, date = new Date().toISOString().slice(0, 10)) { return variant.prices.filter(p => !p.effective || p.effective <= date); }
export function minimumPrice(product: Product, date?: string) { const prices = product.variants.filter(v => v.active).flatMap(v => availablePrices(v, date).filter(p => p.typeId === 'mrp').map(p => p.amount)); return prices.length ? Math.min(...prices) : null; }
export function publicProducts(data: DemoData) { return data.products.filter(p => p.active && p.published); }
export function filterProducts(products: Product[], query: { q: string; brand: string; category: string; sort: string }) {
 return products.filter(p => p.name.toLowerCase().includes(query.q.toLowerCase()) && (!query.brand || p.brandId === query.brand) && (!query.category || p.categoryId === query.category)).sort((a,b) => query.sort === 'price-asc' ? (minimumPrice(a) ?? Infinity) - (minimumPrice(b) ?? Infinity) : query.sort === 'price-desc' ? (minimumPrice(b) ?? -Infinity) - (minimumPrice(a) ?? -Infinity) : a.name.localeCompare(b.name));
}
export function makeDemoData(): DemoData {
 const brands: Brand[] = [
 {id:'fevicol',name:'Fevicol',description:'Adhesives for woodwork, furniture and everyday bonding.',image:''},
 {id:'bosch',name:'Bosch',description:'Professional power tools for precision and dependable performance.',image:''},
 {id:'ebco',name:'Ebco',description:'Functional furniture fittings and architectural hardware.',image:''},
 {id:'dr-fixit',name:'Dr. Fixit',description:'Waterproofing and construction chemical solutions.',image:''},
 {id:'century',name:'CenturyPly',description:'Plywood and panel materials for interior applications.',image:''},
 {id:'stanley',name:'STANLEY',description:'Hand tools made for the workshop and the job site.',image:''}];
 const categories: Category[] = [
 {id:'adhesives',name:'Adhesives & Sealants',description:'The right bond for every application.',image:images.adhesive},
 {id:'tools',name:'Power Tools',description:'Power and precision for your projects.',image:images.drill},
 {id:'hardware',name:'Furniture Hardware',description:'Fittings that bring the details together.',image:images.hinges},
 {id:'chemicals',name:'Construction Chemicals',description:'Protect and strengthen your build.',image:images.chemical},
 {id:'plywood',name:'Plywood & Boards',description:'A dependable foundation for your interiors.',image:images.plywood},
 {id:'hand-tools',name:'Hand Tools',description:'Everyday essentials for skilled work.',image:images.hammer}];
 const specs = [
 ['Fevicol SH Synthetic Resin Adhesive','fevicol','adhesives','adhesive',385,'1 kg','Jar'],
 ['Bosch Professional Cordless Drill','bosch','tools','drill',6490,'12 V','Tool kit'],
 ['Ebco Soft Close Cabinet Hinges','ebco','hardware','hinges',245,'110°','Pair'],
 ['Dr. Fixit Pidiproof LW+','dr-fixit','chemicals','chemical',320,'1 litre','Bottle'],
 ['CenturyPly BWR Grade Plywood','century','plywood','plywood',1850,'18 mm','8 × 4 ft sheet'],
 ['Stanley Claw Hammer','stanley','hand-tools','hammer',595,'450 g','Single unit'],
 ['Fevicol Marine Waterproof Adhesive','fevicol','adhesives','adhesive',650,'1 kg','Jar'],
 ['Bosch GSR 18V Drill Driver','bosch','tools','drill',10990,'18 V','Tool kit'],
 ['Ebco Clip-on Concealed Hinge','ebco','hardware','hinges',180,'105°','Pair'],
 ['Dr. Fixit Waterproofing Compound','dr-fixit','chemicals','chemical',890,'5 litres','Can'],
 ['CenturyPly Club Prime Plywood','century','plywood','plywood',2450,'19 mm','8 × 4 ft sheet'],
 ['Stanley Fibreglass Hammer','stanley','hand-tools','hammer',780,'560 g','Single unit']
 ] as const;
 const products: Product[] = specs.map((s,i) => ({id:`product-${i+1}`,name:s[0],brandId:s[1],categoryId:s[2],description:`${s[0]} is a practical choice for professional contractors, fabricators and home improvement projects. Choose the appropriate specification for your application. Speak with our team for product suitability, current rates and packaging options. This is a representative demo product, not a verified manufacturer listing.`,images:[images[s[3]]],active:true,published:true,featured:i<4,created:`2026-12-${String(Math.max(1,6-i)).padStart(2,'0')}`,variants:[{id:`variant-${i+1}`,name:s[5],sku:`SA-${String(i+1).padStart(3,'0')}`,size:s[5],packaging:s[6],attributes:[],active:true,prices:[{id:`price-${i+1}`,typeId:'net',amount:s[4],effective:''},{id:`mrp-${i+1}`,typeId:'mrp',amount:Math.round(s[4]*1.18),effective:''}]}]}));
 return {products,brands,categories,priceTypes:[{id:'mrp',name:'MRP'},{id:'net',name:'Net Rate'},{id:'dealer',name:'Dealer Rate'},{id:'basic',name:'Basic Rate'},{id:'rtr',name:'RTR'},{id:'dlp',name:'DLP'},{id:'case',name:'CASE'},{id:'packing',name:'Packing'},{id:'sale',name:'Sale Rate'}],settings:{name:'Saraswati Agencies',tagline:'Hardware. Materials. Possibilities.',logo:'',phone:'',whatsapp:'',email:'',address:''},activity:[{id:'initial',message:'Sample catalogue is ready to explore',date:'2026-12-06'}],history:[]};
}
export function replaceProduct(data: DemoData, product: Product): DemoData {
 return {...data,products:data.products.some(p=>p.id===product.id)?data.products.map(p=>p.id===product.id?product:p):[product,...data.products]};
}
export function removeEntity(data: DemoData, kind: 'brands' | 'categories', id: string): DemoData {
 const field = kind === 'brands' ? 'brandId' : 'categoryId';
 return {...data,[kind]:data[kind].filter(e=>e.id!==id),products:data.products.map(p=>p[field]===id?{...p,[field]:''}:p)};
}
