import { createFileRoute } from '@tanstack/react-router';
import { ProductsManager } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/products')({head:()=>pageHead('Manage products'),component:()=> <ProductsManager/>});
