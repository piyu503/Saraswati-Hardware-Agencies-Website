import { createFileRoute } from '@tanstack/react-router';
import { Overview } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/')({head:()=>pageHead('Catalogue overview'),component:()=> <Overview/>});
