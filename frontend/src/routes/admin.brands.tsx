import { createFileRoute } from '@tanstack/react-router';
import { EntityManager } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/brands')({head:()=>pageHead('Manage brands'),component:()=> <EntityManager kind="brands"/>});
