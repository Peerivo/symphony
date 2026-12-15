import type { ReactNode } from "react";
import "./globals.css";
export const metadata={title:"Симфония",description:"Писание, толкования, вопросы и первоисточники",icons:{icon:{url:"/symphony-icon.webp",type:"image/webp",sizes:"64x64"}}};
export default function Layout({children}:{children:ReactNode}){return <html lang="ru"><body>{children}</body></html>}