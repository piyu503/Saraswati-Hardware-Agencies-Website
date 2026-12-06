import { createFileRoute } from '@tanstack/react-router';
import { PricesManager } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/prices')({head:()=>pageHead('Price management'),component:()=> <PricesManager/>});
