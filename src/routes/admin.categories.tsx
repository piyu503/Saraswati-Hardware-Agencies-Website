import { createFileRoute } from '@tanstack/react-router';
import { EntityManager } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/categories')({head:()=>pageHead('Manage categories'),component:()=> <EntityManager kind="categories"/>});
