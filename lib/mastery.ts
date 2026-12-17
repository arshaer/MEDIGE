type Chapter=[string,number[],string,string,string,string,string];
export type Visual=["structure"|"path"|"cycle",string,number,[string,string][]];
export type Question=[number,string,string,string];
type Book={adaptiveTopic?:string;edition?:number;external?:string;citation?:string;title:string;intro:string;prereq:string;chapters:Chapter[];edges:[number,number][];visuals:Visual[];questions:Question[]};
const str=(v:unknown)=>typeof v==="string";
export function validateBook(value:unknown){
 const x=value as Book;
 if(x?.external!=null&&(!str(x.external)||typeof x.citation!=="string"||!/^https:\/\//.test(x.citation)))return;
 if(!x||![x.title,x.intro,x.prereq].every(str)||!Array.isArray(x.chapters)||!x.chapters.length||!x.chapters.every(c=>Array.isArray(c)&&c.length===7&&c.every((a,i)=>i===1?Array.isArray(a)&&a.length&&a.every(n=>Number.isInteger(n)&&n>0):str(a))))return;
 if(!Array.isArray(x.visuals)||!x.visuals.every(v=>Array.isArray(v)&&["structure","path","cycle"].includes(v[0])&&str(v[1])&&Number.isInteger(v[2])&&Array.isArray(v[3])&&v[3].length>0&&v[3].length<=16&&v[3].every(s=>Array.isArray(s)&&s.length===2&&s.every(str))&&(v[0]!=="cycle"||v[3].length===2)&&(v[0]!=="structure"||v[3].length===5)))return;
 if(!Array.isArray(x.questions)||!x.questions.every(q=>Array.isArray(q)&&q.length===4&&Number.isInteger(q[0])&&x.chapters[q[0]]&&q.slice(1).every(str))||!Array.isArray(x.edges)||!x.edges.every(e=>Array.isArray(e)&&e.length===2&&e.every(n=>Number.isInteger(n)&&x.chapters[n])))return;
 return x;
}
