import Workspace from "./workspace";
import {getResearchTopic} from "../../lib/topic-research";
export default async function ResearchPage({searchParams}:{searchParams:Promise<{topic?:string;q?:string}>}){
 const params=await searchParams;
 const topic=typeof params.topic==="string"?getResearchTopic(params.topic):null;
 const initialQuery=typeof params.q==="string"?params.q.slice(0,300):"";
 return <main className="research-page"><a href="/">← Симфония</a><p className="eyebrow">ИССЛЕДОВАНИЕ</p><h1>Вопрос и первоисточники</h1>
   <Workspace topicId={topic?.id} title={topic?.title} initialQuery={initialQuery}/>
 </main>;
}
