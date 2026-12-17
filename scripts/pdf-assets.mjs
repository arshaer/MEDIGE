import {mkdir,copyFile} from 'node:fs/promises';
await mkdir("public/pdfjs",{recursive:true});
for(const [file,out] of [["pdf","legacy"],["pdf.worker","worker"]]){
 await copyFile("node_modules/pdfjs-dist/legacy/build/"+file+".min.mjs","public/pdfjs/"+out+".mjs");
}
await copyFile("node_modules/pdfjs-dist/LICENSE","public/pdfjs/LICENSE");
