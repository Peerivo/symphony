import PublicSearch from "../components/PublicSearch";
export const metadata={title:"Симфония — поиск истины",description:"Священное Писание и наследие святых отцов. Поиск по вопросу, цитате и стиху."};
export const dynamic="force-dynamic";
export default function Home(){
 return <PublicSearch researchLinks={process.env.SYMPHONY_PUBLIC_PREVIEW!=="true"}/>;
}
