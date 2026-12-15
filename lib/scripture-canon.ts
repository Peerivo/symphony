/** Explicit allowlist of the 39 OT and 27 NT books in the Russian 66-book canonical collection. */
export const canonicalOT="Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal".split(" ");
export const canonicalNT="Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev".split(" ");
export const canonicalBooks=Object.freeze([...canonicalOT,...canonicalNT]);
export function assertCanonicalCollection(books:readonly {book:string}[]){
 if(books.length!==canonicalBooks.length||new Set(books.map(b=>b.book)).size!==canonicalBooks.length||books.some(b=>!canonicalBooks.includes(b.book)))throw Error("synodal_canon_mismatch");
}
