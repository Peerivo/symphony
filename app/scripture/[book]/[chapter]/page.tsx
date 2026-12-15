import {bookTitle} from "../../../../lib/scripture-labels";
import {notFound} from "next/navigation";
import {indexedChapter,indexedBooks,synodalEdition} from "../../../../lib/scripture-index";
import {externalCommentaryForVerse} from "../../../../lib/external-commentary";
export const dynamic="force-dynamic";
export default async function Chapter({params}:{params:Promise<{book:string;chapter:string}>}){
 const {book,chapter:raw}=await params;
 if(!/^[1-3]?[A-Za-z]{2,8}$/.test(book)||! /^[1-9]\d{0,2}$/.test(raw))notFound();
 const chapter=Number(raw),verses=indexedChapter(book,chapter),entry=indexedBooks().find(b=>b.book===book);
 if(!entry||!verses.length)notFound();
 const preview=process.env.SYMPHONY_PUBLIC_PREVIEW==="true";
 return <main><a href="/scripture">← Все книги</a><h1>{preview?bookTitle(book):book} · глава {chapter}</h1><p>{synodalEdition.title} · <a href={synodalEdition.url}>Источник</a></p>
 <nav aria-label="Главы">{Array.from({length:entry.chapters},(_,i)=><span key={i}><a aria-current={i+1===chapter?"page":undefined} href={"/scripture/"+book+"/"+(i+1)}>{i+1}</a>{" · "}</span>)}</nav>
 {verses.map(v=>{const link=externalCommentaryForVerse(v.osis);return <article className="evidence" id={"v"+v.number} key={v.osis}><h2>{chapter}:{v.number}</h2><p>{v.text}</p><p><a href={(preview?"/?verse=":"/research?q=")+encodeURIComponent(v.osis)}>Исследовать стих</a>{link&&<> · <a href={link.url} rel="noreferrer">Азбука веры ↗</a></>}</p></article>})}</main>;
}
