"use strict";
(function(){
  const $=(s,el=document)=>el.querySelector(s);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const courseId=(sem,name)=>`s${sem}:${name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`;
  const allCourses=LEXSCAN_ROADMAP.flatMap(s=>s.courses.map(c=>({sem:s.sem,name:c[0],id:courseId(s.sem,c[0])})));

  let done=new Set();
  try{ done=new Set(JSON.parse(localStorage.getItem("lexscan:roadmap:done")||"[]")); }catch{}
  let mySem=0;
  try{ mySem=+localStorage.getItem("lexscan:roadmap:semester")||0; }catch{}
  let active=mySem||1;

  function persist(){
    try{
      localStorage.setItem("lexscan:roadmap:done",JSON.stringify([...done]));
      localStorage.setItem("lexscan:roadmap:semester",String(mySem));
    }catch{}
  }
  function semProgress(sem){
    const list=allCourses.filter(c=>c.sem===sem);
    const d=list.filter(c=>done.has(c.id)).length;
    return {d,total:list.length,pct:list.length?Math.round(d/list.length*100):0};
  }
  function renderOverall(){
    const pct=allCourses.length?Math.round(done.size/allCourses.length*100):0;
    $("#roadmapPct").textContent=pct+"%";
    $("#roadmapCount").textContent=`${done.size} dari ${allCourses.length} mata kuliah dikuasai`;
    $("#roadmapBar").style.width=pct+"%";
  }
  function renderTabs(){
    $("#semesterTabs").innerHTML=LEXSCAN_ROADMAP.map(s=>{
      const p=semProgress(s.sem);
      return `<button type="button" role="tab" aria-selected="${s.sem===active}"
        class="semTab${s.sem===active?" active":""}${s.sem===mySem?" mine":""}" data-sem="${s.sem}">
        <span class="semNum">S${s.sem}</span>
        <span class="semName">${esc(s.title)}</span>
        <span class="semBar"><i style="width:${p.pct}%"></i></span>
        <span class="semPct">${p.d}/${p.total}</span>${s.sem===mySem?'<span class="semMine">kamu di sini</span>':""}
      </button>`;
    }).join("");
    document.querySelectorAll(".semTab").forEach(b=>b.addEventListener("click",()=>{
      active=+b.dataset.sem; renderTabs(); renderDetail();
    }));
  }
  function renderDetail(){
    const s=LEXSCAN_ROADMAP.find(x=>x.sem===active);
    const p=semProgress(s.sem);
    $("#semesterDetail").innerHTML=`
      <div class="semHead">
        <div>
          <p class="qmeta" id="semMeta">Semester ${s.sem}${s.sem===mySem?" · semester kamu":""} · ${p.pct}% selesai</p>
          <h3>${esc(s.title)}</h3>
          <p class="hint">${esc(s.theme)}</p>
        </div>
        <div class="milestone"><strong>Target akhir semester</strong><span>${esc(s.milestone)}</span></div>
      </div>
      <div class="skills">${s.skills.map(k=>`<span class="badge">${esc(k)}</span>`).join("")}</div>
      <div class="courseGrid">
        ${s.courses.map(([name,query,drill,desc])=>{
          const id=courseId(s.sem,name), isDone=done.has(id);
          return `<article class="course${isDone?" done":""}">
            <label class="courseCheck">
              <input type="checkbox" data-course="${esc(id)}" ${isDone?"checked":""}>
              <span class="box" aria-hidden="true"></span>
              <span class="courseName">${esc(name)}</span>
            </label>
            <p>${esc(desc)}</p>
            <div class="courseActions">
              <button type="button" class="ghost" data-scan="${esc(query)}">Scan materi</button>
              <button type="button" class="ghost" data-soal="${esc(query)}">Cari soal</button>
              ${drill?`<button type="button" class="ghost" data-drill="${esc(drill)}">Latihan</button>`:""}
            </div>
          </article>`;
        }).join("")}
      </div>`;
    document.querySelectorAll("[data-course]").forEach(cb=>cb.addEventListener("change",()=>{
      cb.checked?done.add(cb.dataset.course):done.delete(cb.dataset.course);
      persist(); renderOverall(); renderTabs();
      cb.closest(".course").classList.toggle("done",cb.checked);
      const meta=$("#semMeta"), p2=semProgress(active);
      if(meta) meta.textContent=`Semester ${active}${active===mySem?" · semester kamu":""} · ${p2.pct}% selesai`;
    }));
    document.querySelectorAll("[data-scan]").forEach(b=>b.addEventListener("click",()=>
      window.lexscanScan?.(b.dataset.scan,"materi")));
    document.querySelectorAll("[data-soal]").forEach(b=>b.addEventListener("click",()=>
      window.lexscanScan?.(b.dataset.soal,"soal")));
    document.querySelectorAll("[data-drill]").forEach(b=>b.addEventListener("click",()=>{
      const sel=$("#drillSubject");
      if(sel){ sel.value=b.dataset.drill; }
      $("#soal").scrollIntoView({behavior:"smooth",block:"start"});
      $("#drillStart")?.click();
    }));
  }
  function init(){
    const sel=$("#mySemester");
    sel.innerHTML='<option value="0">Belum dipilih</option>'+
      LEXSCAN_ROADMAP.map(s=>`<option value="${s.sem}">Semester ${s.sem} — ${esc(s.title)}</option>`).join("");
    sel.value=String(mySem);
    sel.addEventListener("change",()=>{
      mySem=+sel.value;
      if(mySem) active=mySem;
      persist(); renderTabs(); renderDetail();
    });
    const resetBtn=$("#roadmapReset");
    resetBtn.addEventListener("click",()=>{
      if(!done.size) return;
      if(resetBtn.dataset.armed){
        done.clear(); persist(); renderOverall(); renderTabs(); renderDetail();
        delete resetBtn.dataset.armed; resetBtn.textContent="Reset progres";
      }else{
        resetBtn.dataset.armed="1"; resetBtn.textContent="Yakin? Klik lagi untuk reset";
        setTimeout(()=>{delete resetBtn.dataset.armed;resetBtn.textContent="Reset progres";},4000);
      }
    });
    renderOverall(); renderTabs(); renderDetail();
  }
  document.addEventListener("DOMContentLoaded",init);
})();
