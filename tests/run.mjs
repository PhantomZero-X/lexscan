import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const { LEXSCAN_QUESTIONS } = require("../js/questions.js");
const { LEXSCAN_ROADMAP } = require("../js/roadmap.js");

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };

// Bank soal
check("bank soal >= 60", LEXSCAN_QUESTIONS.length >= 60);
const subjects = new Set(LEXSCAN_QUESTIONS.map(q => q[0]));
check(">= 12 mata kuliah", subjects.size >= 12);
check("setiap mata kuliah >= 5 soal", [...subjects].every(s => LEXSCAN_QUESTIONS.filter(q => q[0] === s).length >= 5));
check("semua soal 4 opsi unik", LEXSCAN_QUESTIONS.every(q => q[2].length === 4 && new Set(q[2]).size === 4));
check("indeks jawaban valid", LEXSCAN_QUESTIONS.every(q => Number.isInteger(q[3]) && q[3] >= 0 && q[3] < 4));
check("semua ada pembahasan", LEXSCAN_QUESTIONS.every(q => q[4] && q[4].length > 30));
check("soal tidak duplikat", new Set(LEXSCAN_QUESTIONS.map(q => q[1])).size === LEXSCAN_QUESTIONS.length);
check("opsi diacak saat latihan (anti pola jawaban)", readFileSync(new URL("../js/app.js", import.meta.url), "utf8").includes("order.indexOf(ans)"));

// Sintaks JS
for (const f of ["js/app.js", "js/questions.js", "js/roadmap.js", "js/roadmap-ui.js"]) {
  let ok = true;
  try { new vm.Script(readFileSync(new URL("../" + f, import.meta.url), "utf8")); } catch { ok = false; }
  check(`sintaks ${f}`, ok);
}

// HTML: elemen kunci ada, tidak ada emoji dekoratif, canonical benar
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
for (const id of ["query","scanBtn","results","sourceStatus","officialLinks","drillBox","savedList","themeToggle","clearQuery"]) {
  check(`elemen #${id}`, html.includes(`id="${id}"`));
}
check("canonical lexscan", html.includes("https://phantomzero-x.github.io/lexscan/"));
check("mode soal ada", html.includes('data-mode="soal"'));
check("mode peraturan ada", html.includes('data-mode="peraturan"'));

// app.js: enam sumber live + tautan resmi, tanpa API key
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
for (const host of ["api.openalex.org","api.crossref.org","doaj.org/api","archive.org/advancedsearch","openlibrary.org/search.json","id.wikipedia.org/w/api.php"]) {
  check(`sumber ${host}`, app.includes(host));
}
for (const host of ["jdihn.go.id","peraturan.go.id","mkri.id","putusan3.mahkamahagung.go.id"]) {
  check(`tautan resmi ${host}`, app.includes(host));
}
check("filter relevansi pakai termMatch, bukan bonus OA", app.includes("termMatch(it,q)>0"));
check("skeleton loading saat scan", app.includes('class="skeleton"'));
check("tema terang/gelap persisten", app.includes("lexscan:theme"));
check("shortcut / fokus pencarian", app.includes('e.key==="/"'));
const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
check("dark theme di CSS", css.includes('[data-theme="dark"]'));
check("bottom nav mobile", css.includes(".bottomNav"));
check("scroll-margin anchor", css.includes("scroll-margin-top"));
check("skor drill update langsung", app.includes('$("#qmeta")'));
check("mode tidak wrap", css.includes("white-space:nowrap"));
// Roadmap
check("roadmap 8 semester berurutan", LEXSCAN_ROADMAP.length===8 && LEXSCAN_ROADMAP.every((s,i)=>s.sem===i+1));
check("tiap semester >=4 mata kuliah + milestone + skills", LEXSCAN_ROADMAP.every(s=>s.courses.length>=4 && s.milestone.length>30 && s.skills.length>=3));
const courseNames=LEXSCAN_ROADMAP.flatMap(s=>s.courses.map(c=>c[0]));
check("nama mata kuliah unik", new Set(courseNames).size===courseNames.length);
check("tiap mata kuliah ada query scan + deskripsi", LEXSCAN_ROADMAP.every(s=>s.courses.every(c=>c[1].length>5 && c[3].length>15)));
const drillSubjects=new Set(LEXSCAN_QUESTIONS.map(q=>q[0]));
check("drill roadmap cocok bank soal", LEXSCAN_ROADMAP.every(s=>s.courses.every(c=>c[2]===null||drillSubjects.has(c[2]))));
check("elemen roadmap di HTML", ["roadmap","semesterTabs","semesterDetail","mySemester","roadmapBar"].every(id=>html.includes(`id="${id}"`)));
check("roadmap progres persisten", readFileSync(new URL("../js/roadmap-ui.js", import.meta.url), "utf8").includes("lexscan:roadmap:done"));
check("persen detail roadmap update langsung", readFileSync(new URL("../js/roadmap-ui.js", import.meta.url), "utf8").includes('$("#semMeta")'));
check("reset dua langkah tanpa confirm native", !readFileSync(new URL("../js/roadmap-ui.js", import.meta.url), "utf8").includes("confirm(") && !app.includes("confirm("));
check("tanpa api key/token di kode", !/api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]/i.test(app));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
