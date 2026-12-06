import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useDemo, pageHead } from '@/lib/demo-store';
import { publicProducts } from '@/lib/catalogue';
import { PublicShell, PageIntro, ContactStrip } from '@/components/site';
export const Route=createFileRoute('/categories')({head:()=>pageHead('Product categories'),component:Categories});
function Categories(){const {data}=useDemo();return <PublicShell><PageIntro label="Product categories" title="Every essential. In the right place." description="Find materials and tools organised around the work you do."/><section className="section-space container-shell"><div className="category-page-grid">{data.categories.map(c=><Link to="/products" search={{category:c.id}} key={c.id} className="category-page-card"><img src={c.image} alt={c.name} width="512" height="512" loading="lazy"/><div><h2>{c.name}</h2><p>{c.description}</p><span className="text-link">Explore {publicProducts(data).filter(p=>p.categoryId===c.id).length} products<ArrowRight size={16}/></span></div></Link>)}</div></section><ContactStrip/></PublicShell>;}
