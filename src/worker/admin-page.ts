/** Daniel's approval page for the suggestion board. Plain HTML, served only after the admin lock passes. */
export function adminPage(): string {
  return `<!doctype html>
<html lang="en-CA"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Suggestions · Ontario Money admin</title>
<style>
:root{--brand:#0d5c73;--brand-soft:#e1eff3;--bg:#f4f7f8;--surface:#fff;--line:#d4dfe3;--ink:#102229;--ink-2:#445962;--ink-3:#6b7f88;--good:#1d7a4e;--good-soft:#e4f3ea;--warn:#9a6200;--warn-soft:#fbf0d9;--bad:#b3261e;--bad-soft:#fbe6e4}
@media (prefers-color-scheme:dark){:root{--brand:#5fb3cc;--brand-soft:#123843;--bg:#0c1518;--surface:#132026;--line:#2a3b42;--ink:#e6eef1;--ink-2:#b4c4ca;--ink-3:#8399a1;--good:#5cc596;--good-soft:#123326;--warn:#e0a84a;--warn-soft:#3a2c10;--bad:#ef7d74;--bad-soft:#3d1b19}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:860px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.15rem;margin:32px 0 12px}
.sub{color:var(--ink-2);margin:0 0 8px}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}
.tabs button{font:inherit;font-weight:600;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:6px 14px;cursor:pointer}
.tabs button[aria-pressed=true]{background:var(--brand);border-color:var(--brand);color:#fff}
.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:16px;margin:0 0 12px;display:grid;gap:10px}
.meta{font-size:.85rem;color:var(--ink-3);display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.pill{border-radius:999px;padding:1px 8px;font-weight:600;font-size:.78rem}
.pill.pending{background:var(--warn-soft);color:var(--warn)}.pill.approved{background:var(--good-soft);color:var(--good)}.pill.rejected{background:var(--bad-soft);color:var(--bad)}
.flag{color:var(--bad);font-weight:600}
textarea{width:100%;font:inherit;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:8px 10px;min-height:64px;resize:vertical}
.row{display:flex;gap:8px;flex-wrap:wrap}
.btn{font:inherit;font-weight:600;font-size:.9rem;border-radius:6px;padding:8px 14px;min-height:40px;cursor:pointer;border:1px solid var(--brand);background:var(--brand);color:#fff}
.btn.no{background:transparent;color:var(--bad);border-color:var(--bad)}
.btn.ghost{background:transparent;color:var(--brand)}
.empty{color:var(--ink-3);padding:24px 0}
#msg{min-height:1.5em;color:var(--ink-2)}
</style></head>
<body><main>
<h1>Visitor suggestions</h1>
<p class="sub">Nothing appears on the site until you approve it. You can fix a typo in the box before approving. Rejected ones are kept so repeats are easy to spot.</p>
<div class="tabs" role="group" aria-label="Show">
  <button data-f="pending" aria-pressed="true">Waiting <span id="n-pending"></span></button>
  <button data-f="approved" aria-pressed="false">Approved <span id="n-approved"></span></button>
  <button data-f="rejected" aria-pressed="false">Rejected <span id="n-rejected"></span></button>
</div>
<p id="msg" role="status"></p>
<div id="list"></div>
</main>
<script>
let all=[],pages={},filter="pending";
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e};
const when=s=>new Date(s*1000).toLocaleString("en-CA",{dateStyle:"medium",timeStyle:"short"});
async function load(){
  const r=await fetch("/api/admin/list",{cache:"no-store"});
  if(!r.ok){document.getElementById("msg").textContent="Could not load ("+r.status+").";return}
  const j=await r.json();all=j.suggestions;pages=j.pages;draw();
}
function draw(){
  for(const s of ["pending","approved","rejected"])document.getElementById("n-"+s).textContent="("+all.filter(x=>x.status===s).length+")";
  const box=document.getElementById("list");box.replaceChildren();
  const rows=all.filter(x=>x.status===filter);
  if(!rows.length){box.append(el("p","empty",filter==="pending"?"Nothing waiting. All caught up.":"None yet."));return}
  for(const s of rows){
    const c=el("div","card");
    const m=el("div","meta");
    m.append(el("span","pill "+s.status,s.status==="pending"?"waiting":s.status),el("span","",pages[s.page]||s.page),el("span","",when(s.created_at)));
    if(s.status==="approved")m.append(el("span","",s.votes+" vote"+(s.votes===1?"":"s")));
    if(s.repeat_of_rejected&&s.status==="pending")m.append(el("span","flag","Same as one you rejected before"));
    const ta=el("textarea");ta.value=s.text;ta.maxLength=280;ta.setAttribute("aria-label","Suggestion text");
    const row=el("div","row");
    if(s.status!=="approved"){const b=el("button","btn","Approve");b.onclick=()=>decide(s.id,"approve",ta.value);row.append(b)}
    if(s.status!=="rejected"){const b=el("button","btn no",s.status==="approved"?"Take down":"Reject");b.onclick=()=>decide(s.id,"reject",ta.value);row.append(b)}
    c.append(m,ta,row);box.append(c);
  }
}
async function decide(id,what,text){
  const r=await fetch("/api/admin/"+what,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,text})});
  document.getElementById("msg").textContent=r.ok?(what==="approve"?"Approved. It is now on the page.":"Done. It is hidden."):"That did not work ("+r.status+").";
  await load();
}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{filter=b.dataset.f;document.querySelectorAll(".tabs button").forEach(x=>x.setAttribute("aria-pressed",x===b));draw()});
load();
</script>
</body></html>`;
}
