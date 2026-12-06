import { createFileRoute } from '@tanstack/react-router';
import { SettingsManager } from '@/components/admin';
import { pageHead } from '@/lib/demo-store';
export const Route=createFileRoute('/admin/settings')({head:()=>pageHead('Business settings'),component:()=> <SettingsManager/>});
