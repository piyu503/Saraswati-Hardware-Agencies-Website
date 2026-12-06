import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { useDemo, pageHead } from '@/lib/demo-store';
import { publicProducts } from '@/lib/catalogue';
import { PublicShell, PageIntro, ContactStrip } from '@/components/site';
export const Route=createFileRoute('/brands')({head:()=>pageHead('Our brands'),component:Brands});
function Brands(){const {data}=useDemo();return <PublicShell><PageIntro label="Our brands" title="Great work starts with trusted names." description="Explore brands across adhesives, tools, hardware and building materials."/><section className="section-space container-shell"><div className="brand-page-grid">{data.brands.map(b=><Link to="/products" search={{brand:b.id}} key={b.id} className="brand-page-card"><div className={`brand-wordmark brand-${b.id}`}>{b.image?<img src={b.image} alt={b.name} width="180" height="90" loading="lazy"/>:<span>{b.name}</span>}</div><h2>{b.name}</h2><p>{b.description}</p><span className="text-link">{publicProducts(data).filter(p=>p.brandId===b.id).length} products<ArrowUpRight size={16}/></span></Link>)}</div></section><ContactStrip/></PublicShell>;}
