import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';
import { makeDemoData, uid, type DemoData } from './catalogue';
interface Store { data: DemoData; update: (change: (data: DemoData) => DemoData, message: string) => void; reset: () => void; loggedIn: boolean; login: () => void; logout: () => void }
const Context = createContext<Store | null>(null);
export function DemoProvider({children}: {children: ReactNode}) {
 const [data,setData] = useState(makeDemoData);
 const [loggedIn,setLoggedIn] = useState(false);
 const [ready,setReady] = useState(false);
 useEffect(()=>{try{const saved=localStorage.getItem("saraswati-catalogue-v1");if(saved){const parsed=JSON.parse(saved);if(parsed.products&&parsed.brands&&parsed.categories&&parsed.priceTypes&&parsed.settings&&parsed.activity&&parsed.history)setData(parsed);}setLoggedIn(sessionStorage.getItem("saraswati-demo-session")==="yes");}catch{toast.error("Saved demo data could not be read. Original catalogue restored.");}setReady(true);},[]);
 useEffect(()=>{if(!ready)return;try{localStorage.setItem("saraswati-catalogue-v1",JSON.stringify(data));}catch{toast.error("Browser storage is full. Changes remain in memory only. Remove some uploaded images.");}},[data,ready]);
 function update(change: (data: DemoData) => DemoData, message: string) {
 setData(old=>{const next=change(old); return {...next,activity:[{id:uid(),message,date:new Date().toISOString()},...next.activity].slice(0,30)};});toast.success(message);
 }
 return <Context.Provider value={{data,update,loggedIn,login:()=>{sessionStorage.setItem("saraswati-demo-session","yes");setLoggedIn(true);},logout:()=>{sessionStorage.removeItem("saraswati-demo-session");setLoggedIn(false);},reset:()=>{setData(makeDemoData());toast.success('Demo data reset');}}}>{children}</Context.Provider>;
}
export function useDemo() {const store=useContext(Context);if(!store)throw new Error('DemoProvider is required');return store;}
export function pageHead(title: string,description='Explore hardware, tools, adhesives and building materials at Saraswati Agency.') {return {meta:[{title:`${title} | Saraswati Agency`},{name:'description',content:description},{property:'og:title',content:`${title} | Saraswati Agency`},{property:'og:description',content:description},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]};}
