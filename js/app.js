"use strict";
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];

const SUBJECTS = [
  ["Pengantar Ilmu Hukum","pengantar ilmu hukum"],
  ["HTN","hukum tata negara indonesia"],
  ["HAN","hukum administrasi negara"],
  ["Pidana","hukum pidana indonesia"],
  ["Perdata","hukum perdata indonesia"],
  ["Acara Pidana","hukum acara pidana"],
  ["Acara Perdata","hukum acara perdata"],
  ["Internasional","hukum internasional"],
  ["Agraria","hukum agraria pertanahan"],
  ["Bisnis","hukum bisnis perusahaan"],
  ["Ketenagakerjaan","hukum ketenagakerjaan"],
  ["Lingkungan","hukum lingkungan"],
  ["HAM","hak asasi manusia indonesia"],
  ["Cyber & ITE","hukum siber uu ite"],
  ["Pajak","hukum pajak indonesia"],
  ["Islam","hukum islam indonesia"],
  ["Adat","hukum adat indonesia"],
  ["KUHP Baru","kuhp baru uu 1 2023"],
];

const SOURCES = [
  {id:"openalex", name:"OpenAlex"},
  {id:"crossref", name:"Crossref"},
  {id:"doaj", name:"DOAJ"},
  {id:"archive", name:"Internet Archive"},
  {id:"openlibrary", name:"Open Library"},
  {id:"wikipedia", name:"Wikipedia ID"},
];

let state = { mode:"semua", results:[], query:"", scanning:false, abort:null };
let saved = loadSaved();

function loadSaved(){ try { return JSON.parse(localStorage.getItem("lexscan:saved")||"[]"); } catch { return []; } }
function persistSaved(){ localStorage.setItem("lexscan:saved", JSON.stringify(saved)); renderSaved(); }
function esc(s){ return String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function stripHtml(s){ const d=document.createElement("div"); d.innerHTML=String(s||""); return (d.textContent||"").replace(/\s+/g," ").trim(); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }
function normTitle(s){ return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim(); }

function dedupe(items){
  const seen=new Map();
  for(const it of items){
    const key=normTitle(it.title);
    if(!key) continue;
    const prev=seen.get(key);
    if(!prev || score(it)>score(prev)) seen.set(key,it);
  }
  return [...seen.values()];
}
function score(it){
  let s=0;
  if(it.openAccess) s+=3;
  if(it.snippet) s+=2;
  if(it.authors?.length) s+=1;
  if(it.year) s+=1;
  return s;
}
function termMatch(it, q){
  const terms=q.toLowerCase().split(/\s+/).filter(w=>w.length>2);
  const title=(it.title||"").toLowerCase(), snip=(it.snippet||"").toLowerCase();
  let s=0;
  for(const t of terms){ if(title.includes(t)) s+=5; if(snip.includes(t)) s+=1; }
  return s;
}
function relevance(it, q){
  let s=termMatch(it,q);
  if(it.openAccess) s+=2;
  if(it.cited) s+=Math.min(4, Math.log10(it.cited+1));
  return s;
}
function sortResults(items){
  const mode=$("#sort").value, q=state.query;
  const arr=[...items];
  if(mode==="terbaru") arr.sort((a,b)=>(b.date||b.year||0)-(a.date||a.year||0) || relevance(b,q)-relevance(a,q));
  else if(mode==="terlama") arr.sort((a,b)=>(a.date||a.year||9999)-(b.date||b.year||9999));
  else arr.sort((a,b)=>relevance(b,q)-relevance(a,q) || (b.year||0)-(a.year||0));
  return arr;
}
function filtered(items){
  const yearMin=+$("#yearMin").value, oa=$("#oaOnly").checked;
  const maxYear=new Date().getFullYear()+1;
  return items.filter(it=>{
    if(it.year && (it.year<1500 || it.year>maxYear)) return false;
    if(yearMin && (!it.year || it.year<yearMin)) return false;
    if(oa && !it.openAccess) return false;
    return true;
  });
}

async function fetchJson(url, signal){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),14000);
  const onAbort=()=>ctrl.abort();
  signal?.addEventListener("abort",onAbort);
  try{
    const r=await fetch(url,{signal:ctrl.signal,headers:{Accept:"application/json"}});
    if(!r.ok) throw new Error("HTTP "+r.status);
    return await r.json();
  } finally { clearTimeout(timer); signal?.removeEventListener("abort",onAbort); }
}

function modeQuery(q, sourceId){
  const m=state.mode;
  if(m==="soal") return q+" soal ujian";
  if(m==="materi" && sourceId==="wikipedia") return q;
  if(m==="materi") return q+" materi kuliah";
  if(m==="peraturan") return q+" peraturan perundang-undangan indonesia";
  return q;
}
function sourceEnabled(id){
  const m=state.mode;
  if(m==="buku") return ["archive","openlibrary","openalex","crossref"].includes(id);
  if(m==="jurnal") return ["openalex","crossref","doaj"].includes(id);
  return true;
}

const FETCHERS = {
  async openalex(q, signal){
    // Ambil yang paling relevan dari server; urutan "terbaru" diterapkan di
    // klien di antara hasil relevan itu. Sortir tanggal di server terbukti
    // mengembalikan karya terbaru yang tidak nyambung sama sekali.
    let url=`https://api.openalex.org/works?search=${encodeURIComponent(modeQuery(q,"openalex"))}&per-page=15`;
    if(state.mode==="buku") url+="&filter=type:book";
    if(state.mode==="jurnal") url+="&filter=type:article";
    const j=await fetchJson(url,signal);
    return (j.results||[]).map(w=>({
      id:"oa:"+w.id, title:w.display_name||"(tanpa judul)",
      authors:(w.authorships||[]).slice(0,4).map(a=>a.author?.display_name).filter(Boolean),
      year:w.publication_year||null,
      date:w.publication_date?Date.parse(w.publication_date):(w.publication_year?Date.UTC(w.publication_year,0,1):0),
      type: w.type==="book" ? "Buku" : (w.type==="article" ? "Jurnal" : "Karya ilmiah"),
      source:"OpenAlex", openAccess:!!w.open_access?.is_oa,
      url:w.open_access?.oa_url || w.primary_location?.landing_page_url || (w.doi?`https://doi.org/${String(w.doi).replace(/^https?:\/\/doi\.org\//,"")}`:w.id),
      snippet:abstractFromInverted(w.abstract_inverted_index),
      cited:w.cited_by_count||0,
    }));
  },
  async crossref(q, signal){
    let url=`https://api.crossref.org/works?query=${encodeURIComponent(modeQuery(q,"crossref"))}&rows=15&select=title,author,published,issued,DOI,URL,type,abstract,container-title&sort=score&order=desc`;
    if(state.mode==="buku") url+="&filter=type:book";
    if(state.mode==="jurnal") url+="&filter=type:journal-article";
    const j=await fetchJson(url,signal);
    return (j.message?.items||[]).map(w=>{
      const dp=(w.published||w.issued)?.["date-parts"]?.[0]||[];
      return {
        id:"cr:"+(w.DOI||w.URL), title:(w.title||["(tanpa judul)"])[0],
        authors:(w.author||[]).slice(0,4).map(a=>[a.given,a.family].filter(Boolean).join(" ")).filter(Boolean),
        year:dp[0]||null, date:dp[0]?Date.UTC(dp[0],(dp[1]||1)-1,dp[2]||1):0,
        type: w.type==="book"||w.type==="monograph" ? "Buku" : (w.type==="journal-article" ? "Jurnal" : "Karya ilmiah"),
        source:"Crossref", openAccess:false,
        url:w.URL||(w.DOI?`https://doi.org/${w.DOI}`:"#"),
        snippet:stripHtml(w.abstract||"") || (w["container-title"]?.[0] ? "Terbit di: "+w["container-title"][0] : ""),
        cited:0,
      };
    });
  },
  async doaj(q, signal){
    const url=`https://doaj.org/api/search/articles/${encodeURIComponent(modeQuery(q,"doaj"))}?pageSize=15`;
    const j=await fetchJson(url,signal);
    return (j.results||[]).map(r=>{
      const b=r.bibjson||{};
      const link=(b.link||[]).find(l=>l.type==="fulltext")||(b.link||[])[0];
      return {
        id:"doaj:"+r.id, title:b.title||"(tanpa judul)",
        authors:(b.author||[]).slice(0,4).map(a=>a.name).filter(Boolean),
        year:b.year||null, date:b.year?Date.UTC(b.year,0,1):0,
        type:"Jurnal", source:"DOAJ", openAccess:true,
        url:link?.url||"#", snippet:stripHtml(b.abstract||""), cited:0,
      };
    });
  },
  async archive(q, signal){
    const query=`(${modeQuery(q,"archive")}) AND mediatype:texts`;
    let url=`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=date&fl[]=description&rows=15&output=json`;
    const j=await fetchJson(url,signal);
    return (j.response?.docs||[]).map(d=>{
      const year=d.date?new Date(d.date).getUTCFullYear():null;
      return {
        id:"ia:"+d.identifier, title:Array.isArray(d.title)?d.title[0]:d.title||"(tanpa judul)",
        authors:[].concat(d.creator||[]).slice(0,4),
        year, date:d.date?Date.parse(d.date):0,
        type:"Buku / teks", source:"Internet Archive", openAccess:true,
        url:`https://archive.org/details/${encodeURIComponent(d.identifier)}`,
        snippet:stripHtml(Array.isArray(d.description)?d.description[0]:d.description||""), cited:0,
      };
    });
  },
  async openlibrary(q, signal){
    let url=`https://openlibrary.org/search.json?q=${encodeURIComponent(modeQuery(q,"openlibrary"))}&limit=15&fields=title,author_name,first_publish_year,key,ia,ebook_access,subject`;
    const j=await fetchJson(url,signal);
    return (j.docs||[]).map(d=>({
      id:"ol:"+d.key, title:d.title||"(tanpa judul)",
      authors:(d.author_name||[]).slice(0,4),
      year:d.first_publish_year||null, date:d.first_publish_year?Date.UTC(d.first_publish_year,0,1):0,
      type:"Buku", source:"Open Library",
      openAccess:d.ebook_access==="public"||d.ebook_access==="borrowable",
      url:"https://openlibrary.org"+d.key,
      snippet:(d.subject||[]).slice(0,6).join(" · "), cited:0,
    }));
  },
  async wikipedia(q, signal){
    const url=`https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(modeQuery(q,"wikipedia"))}&srlimit=10&format=json&origin=*`;
    const j=await fetchJson(url,signal);
    return (j.query?.search||[]).map(p=>({
      id:"wiki:"+p.pageid, title:p.title, authors:[],
      year:p.timestamp?new Date(p.timestamp).getUTCFullYear():null,
      date:p.timestamp?Date.parse(p.timestamp):0,
      type:"Materi", source:"Wikipedia ID", openAccess:true,
      url:`https://id.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g,"_"))}`,
      snippet:stripHtml(p.snippet||""), cited:0,
    }));
  },
};
function abstractFromInverted(inv){
  if(!inv) return "";
  const words=[];
  for(const [w,positions] of Object.entries(inv)) for(const p of positions) words[p]=w;
  return words.filter(Boolean).join(" ").slice(0,600);
}

function renderSourceStatus(map){
  $("#sourceStatus").innerHTML=SOURCES.map(s=>{
    const st=map[s.id]||{cls:"",label:"menunggu"};
    return `<span class="source ${st.cls}"><span class="dot"></span><b>${s.name}</b> ${esc(st.label)}</span>`;
  }).join("");
}

function officialLinks(q){
  const g=query=>`https://www.google.com/search?q=${encodeURIComponent(query)}`;
  const links=[
    ["JDIHN — Jaringan Dokumentasi Hukum Nasional","Peraturan pusat & daerah dari Kemenkumham",g(`site:jdihn.go.id ${q}`)],
    ["peraturan.go.id","Database peraturan perundang-undangan resmi",g(`site:peraturan.go.id ${q}`)],
    ["Mahkamah Konstitusi","Putusan pengujian undang-undang & sengketa pemilu",g(`site:mkri.id putusan ${q}`)],
    ["Direktori Putusan MA","Putusan pengadilan seluruh Indonesia",g(`site:putusan3.mahkamahagung.go.id ${q}`)],
    ["GARUDA Kemdiktisaintek","Portal jurnal & karya ilmiah Indonesia",g(`site:garuda.kemdiktisaintek.go.id ${q}`)],
    ["Soal ujian kampus (.ac.id)","PDF soal UTS/UAS yang dipublikasikan kampus",g(`site:ac.id filetype:pdf soal ujian ${q}`)],
    ["Materi kuliah kampus (.ac.id)","Slide & modul kuliah hukum dari universitas",g(`site:ac.id filetype:pdf materi kuliah ${q}`)],
    ["Hukumonline","Artikel & klinik hukum (sebagian berbayar)",g(`site:hukumonline.com ${q}`)],
  ];
  $("#officialLinks").innerHTML=links.map(([t,d,u])=>`<a href="${u}" target="_blank" rel="noopener"><strong>${esc(t)}</strong><span>${esc(d)}</span></a>`).join("");
  $("#officialPanel").hidden=false;
}

function cardHtml(it){
  const isSaved=saved.some(s=>s.id===it.id);
  return `<article class="card">
    <div class="cardRail">
      <div class="cardYear${it.year?"":" none"}">${it.year||"—"}</div>
      <div class="cardType">${esc(it.type)}</div>
    </div>
    <div class="cardBody">
      <div class="badges">
        <span class="badge">${esc(it.source)}</span>
        ${it.openAccess?`<span class="badge oa">Open access</span>`:""}
        ${it.cited?`<span class="badge">${it.cited} sitasi</span>`:""}
      </div>
      <h3><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a></h3>
      ${it.authors?.length?`<p class="authors">${esc(it.authors.join(", "))}</p>`:""}
      ${it.snippet?`<p class="snippet">${esc(it.snippet)}</p>`:""}
    </div>
    <div class="cardActions">
      <a class="open" href="${esc(it.url)}" target="_blank" rel="noopener">Buka sumber</a>
      <button type="button" class="ghost" data-save="${esc(it.id)}">${isSaved?"Tersimpan":"Simpan"}</button>
      <button type="button" class="ghost" data-cite="${esc(it.id)}">Salin sitasi</button>
    </div>
  </article>`;
}
function renderResults(){
  const items=sortResults(filtered(state.results));
  $("#results").innerHTML=items.map(cardHtml).join("");
  $("#empty").hidden=items.length>0;
  $("#resultsCount").textContent=items.length+" hasil";
}
function renderSaved(){
  $("#savedCount").textContent=saved.length;
  $("#savedList").innerHTML=saved.map(cardHtml).join("");
  $("#savedEmpty").hidden=saved.length>0;
}
function findItem(id){ return state.results.find(r=>r.id===id) || saved.find(r=>r.id===id); }
function citation(it){
  const a=it.authors?.length?it.authors.join(", "):"Anonim";
  return `${a} (${it.year||"tanpa tahun"}). ${it.title}. ${it.source}. ${it.url}`;
}

async function scan(force=false){
  const q=$("#query").value.trim();
  if(!q){ toast("Isi kata kuncinya dulu. Scanner bukan dukun."); return; }
  state.query=q;
  officialLinks(q);
  $("#resultsTitle").textContent = state.mode==="soal" ? `Soal & ujian: ${q}` :
    state.mode==="peraturan" ? `Peraturan & putusan: ${q}` : `Hasil scan: ${q}`;

  const cacheKey=`lexscan:cache:${state.mode}:${q.toLowerCase()}`;
  if(!force){
    try{
      const c=JSON.parse(localStorage.getItem(cacheKey)||"null");
      if(c && Date.now()-c.at<10*60*1000){
        state.results=c.items;
        renderSourceStatus(Object.fromEntries(SOURCES.map(s=>[s.id,{cls:"ok",label:"cache"}])));
        $("#scanMeta").textContent=`Dari cache ${new Date(c.at).toLocaleTimeString("id-ID")} (maksimal 10 menit). Tekan “Scan ulang paksa” untuk data paling segar.`;
        renderResults(); return;
      }
    }catch{}
  }

  state.abort?.abort();
  const ctrl=new AbortController(); state.abort=ctrl; state.scanning=true;
  const btn=$("#scanBtn"); btn.disabled=true; btn.textContent="Memindai…";
  const status={};
  for(const s of SOURCES) status[s.id]=sourceEnabled(s.id)?{cls:"scanning",label:"memindai…"}:{cls:"",label:"dilewati mode ini"};
  renderSourceStatus(status);
  $("#results").innerHTML='<div class="skeleton"></div>'.repeat(4);
  $("#empty").hidden=true;
  $("#scanMeta").textContent="Menembak API publik secara paralel…";
  const started=performance.now();

  const jobs=SOURCES.filter(s=>sourceEnabled(s.id)).map(async s=>{
    try{
      const items=await FETCHERS[s.id](q,ctrl.signal);
      status[s.id]={cls:"ok",label:items.length+" hasil"};
      renderSourceStatus(status);
      return items;
    }catch(e){
      status[s.id]={cls:"err",label:ctrl.signal.aborted?"dibatalkan":"gagal / timeout"};
      renderSourceStatus(status);
      return [];
    }
  });
  const all=(await Promise.all(jobs)).flat();
  if(ctrl.signal.aborted) return;
  const unique=dedupe(all);
  const relevant=unique.filter(it=>termMatch(it,q)>0);
  state.results=relevant.length?relevant:unique;
  state.scanning=false; btn.disabled=false; btn.textContent="Scan";
  const secs=((performance.now()-started)/1000).toFixed(1);
  $("#scanMeta").textContent=`Scan selesai ${new Date().toLocaleTimeString("id-ID")} dalam ${secs} detik — ${all.length} temuan mentah, ${state.results.length} lolos setelah duplikat dan yang tidak nyambung dibuang. Terbaru = terbaru di antara yang relevan.`;
  try{ localStorage.setItem(cacheKey,JSON.stringify({at:Date.now(),items:state.results})); }catch{}
  renderResults();
  if(state.mode==="soal") $("#soal").scrollIntoView({behavior:"smooth",block:"start"});
}

/* Dipakai roadmap: lompat ke scanner dengan kata kunci + mode tertentu. */
window.lexscanScan=function(q,mode="materi"){
  const btn=document.querySelector(`.mode[data-mode="${mode}"]`);
  if(btn && state.mode!==mode){
    $$(".mode").forEach(x=>{x.classList.remove("active");x.setAttribute("aria-selected","false");});
    btn.classList.add("active"); btn.setAttribute("aria-selected","true");
    state.mode=mode;
  }
  const input=$("#query"); input.value=q; input.dispatchEvent(new Event("input"));
  $("#scanner").scrollIntoView({behavior:"smooth",block:"start"});
  history.replaceState(null,"","#scanner");
  scan();
};

/* ---------- Latihan soal ---------- */
let drill=null;
function shuffle(a){ const x=[...a]; for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];} return x; }
function startDrill(){
  const subject=$("#drillSubject").value, count=+$("#drillCount").value;
  const pool=LEXSCAN_QUESTIONS.filter(q=>subject==="Semua"||q[0]===subject);
  // Acak urutan opsi tiap soal agar posisi jawaban tidak bisa ditebak dari pola.
  const qs=shuffle(pool).slice(0,Math.min(count,pool.length)).map(([s,q,opts,ans,ex])=>{
    const order=shuffle(opts.map((_,i)=>i));
    return [s,q,order.map(i=>opts[i]),order.indexOf(ans),ex];
  });
  drill={qs,i:0,score:0,answered:false,wrong:{}};
  renderDrill();
}
function renderDrill(){
  const box=$("#drillBox"); box.hidden=false;
  if(!drill || drill.i>=drill.qs.length){
    const weak=Object.entries(drill?.wrong||{}).sort((a,b)=>b[1]-a[1]);
    box.innerHTML=`<p class="qmeta">Selesai</p><p class="score">${drill?drill.score:0}/${drill?drill.qs.length:0}</p>
      <p>${weak.length?`Titik lemahmu: <strong>${esc(weak.map(w=>w[0]).join(", "))}</strong>. Scan materi mata kuliah itu di atas, baca, lalu ulangi. Jangan cuma mengoleksi skor.`:"Sempurna. Sekarang naikkan jumlah soal atau ganti mata kuliah, jangan berhenti di zona nyaman."}</p>
      <button type="button" id="drillAgain">Latihan lagi</button>`;
    $("#drillAgain").addEventListener("click",startDrill);
    return;
  }
  const [subject,q,opts,answer,explain]=drill.qs[drill.i];
  box.innerHTML=`
    <p class="qmeta" id="qmeta">Soal ${drill.i+1} dari ${drill.qs.length} · ${esc(subject)} · Skor ${drill.score}</p>
    <div class="progress"><i style="width:${(drill.i/drill.qs.length)*100}%"></i></div>
    <p class="qtext">${esc(q)}</p>
    <div class="opts">${opts.map((o,i)=>`<button type="button" class="opt" data-opt="${i}"><span class="letter">${"ABCD"[i]}</span><span>${esc(o)}</span></button>`).join("")}</div>
    <div id="drillFeedback"></div>`;
  drill.answered=false;
  $$(".opt",box).forEach(b=>b.addEventListener("click",()=>{
    if(drill.answered) return; drill.answered=true;
    const pick=+b.dataset.opt, right=pick===answer;
    if(right) drill.score++; else drill.wrong[subject]=(drill.wrong[subject]||0)+1;
    const qm=$("#qmeta"); if(qm) qm.textContent=`Soal ${drill.i+1} dari ${drill.qs.length} · ${subject} · Skor ${drill.score}`;
    $$(".opt",box).forEach((x,i)=>{ x.disabled=true; if(i===answer)x.classList.add("right"); if(i===pick&&!right)x.classList.add("wrong"); });
    $("#drillFeedback").innerHTML=`<div class="explain"><strong>${right?"Benar.":"Salah."}</strong> ${esc(explain)}</div>
      <p><button type="button" id="drillNext">${drill.i+1>=drill.qs.length?"Lihat hasil":"Soal berikutnya"}</button></p>`;
    $("#drillNext").addEventListener("click",()=>{drill.i++;renderDrill();});
  }));
}

/* ---------- Wiring ---------- */
function init(){
  $("#subjects").innerHTML=SUBJECTS.map(([label,q])=>`<button type="button" class="subject" data-q="${esc(q)}">${esc(label)}</button>`).join("");
  $$(".subject").forEach(b=>b.addEventListener("click",()=>{ const q=$("#query"); q.value=b.dataset.q; q.dispatchEvent(new Event("input")); scan(); }));
  $$(".mode").forEach(b=>b.addEventListener("click",()=>{
    $$(".mode").forEach(x=>{x.classList.remove("active");x.setAttribute("aria-selected","false");});
    b.classList.add("active"); b.setAttribute("aria-selected","true");
    state.mode=b.dataset.mode; scan();
  }));
  $("#searchForm").addEventListener("submit",e=>{e.preventDefault();scan();});
  $("#forceBtn").addEventListener("click",()=>scan(true));
  ["sort","yearMin","oaOnly"].forEach(id=>$("#"+id).addEventListener("change",renderResults));
  document.addEventListener("click",async e=>{
    const saveBtn=e.target.closest("[data-save]"), citeBtn=e.target.closest("[data-cite]");
    if(saveBtn){
      const it=findItem(saveBtn.dataset.save); if(!it) return;
      if(saved.some(s=>s.id===it.id)){ saved=saved.filter(s=>s.id!==it.id); toast("Dihapus dari daftar bacaan."); }
      else { saved.unshift(it); toast("Disimpan ke daftar bacaan."); }
      persistSaved(); renderResults();
    }
    if(citeBtn){
      const it=findItem(citeBtn.dataset.cite); if(!it) return;
      try{ await navigator.clipboard.writeText(citation(it)); toast("Sitasi disalin."); }
      catch{ toast("Clipboard ditolak browser. Salin manual dari kartu."); }
    }
  });
  $("#exportMd").addEventListener("click",()=>download("lexscan-bacaan.md",
    "# Daftar bacaan LexScan\n\n"+saved.map(it=>`- ${citation(it)}`).join("\n")+"\n","text/markdown"));
  $("#exportJson").addEventListener("click",()=>download("lexscan-bacaan.json",JSON.stringify(saved,null,2),"application/json"));
  const clearSavedBtn=$("#clearSaved");
  clearSavedBtn.addEventListener("click",()=>{
    if(!saved.length) return;
    if(clearSavedBtn.dataset.armed){
      saved=[]; persistSaved(); renderResults();
      delete clearSavedBtn.dataset.armed; clearSavedBtn.textContent="Hapus semua";
    }else{
      clearSavedBtn.dataset.armed="1"; clearSavedBtn.textContent="Yakin? Klik lagi";
      setTimeout(()=>{delete clearSavedBtn.dataset.armed;clearSavedBtn.textContent="Hapus semua";},4000);
    }
  });

  const subjects=["Semua",...new Set(LEXSCAN_QUESTIONS.map(q=>q[0]))];
  $("#drillSubject").innerHTML=subjects.map(s=>`<option>${esc(s)}</option>`).join("");
  $("#bankCount").textContent=LEXSCAN_QUESTIONS.length;
  $("#drillStart").addEventListener("click",startDrill);
  document.addEventListener("keydown",e=>{
    if(!drill || drill.answered || $("#drillBox").hidden) return;
    const n=parseInt(e.key,10);
    if(n>=1&&n<=4) $$(".opt")[n-1]?.click();
  });

  $("#bankCountStat").textContent=LEXSCAN_QUESTIONS.length;
  $("#themeToggle").addEventListener("click",()=>{
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    document.documentElement.dataset.theme=next;
    try{localStorage.setItem("lexscan:theme",next);}catch{}
  });
  const queryInput=$("#query"), clearBtn=$("#clearQuery");
  const syncClear=()=>{clearSavedBtn.hidden=!queryInput.value;};
  queryInput.addEventListener("input",syncClear); syncClear();
  clearSavedBtn.addEventListener("click",()=>{queryInput.value="";syncClear();queryInput.focus();});
  document.addEventListener("keydown",e=>{
    if(e.key==="/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||"")){
      e.preventDefault(); queryInput.focus(); queryInput.select();
    }
  });

  renderSaved();
  renderSourceStatus({});
  scan(); // radar terbaru langsung jalan
}
function download(name,content,type){
  if(!saved.length){ toast("Belum ada yang disimpan. Ekspor kekosongan itu bukan fitur."); return; }
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));
  a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
document.addEventListener("DOMContentLoaded",init);
