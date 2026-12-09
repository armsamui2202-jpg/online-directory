const search = document.getElementById("search");
const peopleEl = document.getElementById("people");
const countEl = document.getElementById("count");
const emptyEl = document.getElementById("empty");
let timer;
async function loadPeople() {
  const q = search.value.trim();
  const res = await fetch("/api/people?q=" + encodeURIComponent(q));
  const people = await res.json();
  countEl.textContent = `${people.length} รายชื่อ`;
  peopleEl.innerHTML = "";
  emptyEl.hidden = people.length !== 0;
  people.forEach(p => {
    const card = document.createElement("article");
    card.className = "person";
    const avatar = p.photo ? `<img class="avatar" src="${p.photo}" alt="">` : `<div class="avatar">${escapeHtml((p.full_name||"?").slice(0,1))}</div>`;
    card.innerHTML = `${avatar}<div><h3>${escapeHtml(p.full_name)}</h3>${p.phone ? `<p>โทร. ${escapeHtml(p.phone)}</p>` : ""}${p.category ? `<span class="tag">${escapeHtml(p.category)}</span>` : ""}${p.details ? `<p>${escapeHtml(p.details)}</p>` : ""}</div>`;
    peopleEl.appendChild(card);
  });
}
function escapeHtml(v){return String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
search.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(loadPeople,180);});
loadPeople();