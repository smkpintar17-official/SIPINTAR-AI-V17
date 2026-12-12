const $ = (s) => document.querySelector(s);
const introView=$("#introView"), authView=$("#authView"), chatView=$("#chatView"), adminView=$("#adminView");
let persona=localStorage.getItem("siPintarPersona")==="wanita"?"wanita":"pria";
let history=[], busy=false;
const personaData={
  pria:{title:"Kak Si Pintar siap membantu",sub:"Asisten AI versi pria · Maskulin & bersahabat",name:"Kak Si Pintar",image:"/assets/si-pintar-pria.webp",pitch:.78,rate:.94},
  wanita:{title:"Si Pintari siap menemani",sub:"Asisten AI versi perempuan · Ceria & sedikit centil",name:"Si Pintari",image:"/assets/si-pintar-wanita.webp",pitch:1.28,rate:1.04}
};
function notice(el,msg,ok=false){el.textContent=msg;el.classList.toggle("success",ok);el.classList.toggle("error",!ok&&!!msg)}
async function api(url,options={}){
  const target = new URL(url, window.location.origin);
  let response;
  try {
    response = await fetch(target.href, {
      ...options,
      headers: {"content-type":"application/json", ...(options.headers||{})},
      credentials:"same-origin",
      cache:"no-store",
      redirect:"follow"
    });
  } catch(e) {
    console.error("Si Pintar API network error:", target.href, e);
    throw new Error("Server API tidak dapat dijangkau (" + target.pathname + "). Pastikan folder /functions ikut ter-deploy pada project Pages yang sama. Detail browser: " + (e?.message || "NetworkError"));
  }

  const raw = await response.text();
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    console.error("Si Pintar API returned non-JSON:", response.status, raw.slice(0,300));
    throw new Error("Endpoint " + target.pathname + " tidak mengirim JSON (HTTP " + response.status + "). Kemungkinan Pages Function belum terpasang atau route tertimpa.");
  }
  if (!response.ok) {
    const message = data.message || data.error || ("Permintaan gagal (HTTP " + response.status + ").");
    throw new Error(message + " [" + (data.status || response.status) + "]");
  }
  return data;
}
function showIntro(){introView.classList.remove("hidden");authView.classList.add("hidden");chatView.classList.add("hidden");adminView.classList.add("hidden");renderPersonaChoices()}
function showAuth(){introView.classList.add("hidden");authView.classList.remove("hidden");chatView.classList.add("hidden");adminView.classList.add("hidden");renderPersonaChoices()}
function showChat(user){
  if(!user || !user.username){showAuth();notice($("#authNotice"),"Data sesi tidak lengkap. Silakan masuk kembali.");return}
  introView.classList.add("hidden");authView.classList.add("hidden");chatView.classList.remove("hidden");adminView.classList.add("hidden");$("#welcomeUser").textContent="Halo, "+user.username;selectPersona(persona);resetChat()
}
function renderPersonaChoices(){
  document.querySelectorAll("[data-persona-choice]").forEach(b=>b.classList.toggle("selected",b.dataset.personaChoice===persona));
}
function activateTab(tab){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));$("#loginForm").classList.toggle("hidden",tab!=="login");$("#registerForm").classList.toggle("hidden",tab!=="register");notice($("#authNotice"),"")}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>activateTab(b.dataset.tab)));
document.querySelectorAll("[data-persona-choice]").forEach(b=>b.addEventListener("click",()=>{persona=b.dataset.personaChoice;localStorage.setItem("siPintarPersona",persona);renderPersonaChoices();selectPersona(persona)}));
$("#backToIntro").addEventListener("click",showIntro);

async function handleAuth(form,endpoint,successText){
  const button=form.querySelector(".submit-btn");
  if(button.disabled)return;
  const formData=Object.fromEntries(new FormData(form));
  button.disabled=true;button.dataset.original=button.innerHTML;button.textContent=endpoint==="/api/register"?"Membuat akun...":"Memeriksa akun...";
  notice($("#authNotice"),endpoint==="/api/register"?"Sedang menyimpan data pendaftaran...":"Sedang masuk...");
  try{
    const d=await api(endpoint,{method:"POST",body:JSON.stringify(formData)});
    if(!d?.user?.username)throw new Error("Server tidak mengirim data akun. Periksa koneksi database lalu coba lagi.");
    notice($("#authNotice"),successText,true);
    showChat(d.user);
  }catch(err){notice($("#authNotice"),err.message)}
  finally{button.disabled=false;button.innerHTML=button.dataset.original||"Lanjutkan";}
}
$("#loginForm").addEventListener("submit",e=>{e.preventDefault();handleAuth(e.currentTarget,"/api/login","Login berhasil.")});
$("#registerForm").addEventListener("submit",e=>{e.preventDefault();handleAuth(e.currentTarget,"/api/register","Pendaftaran berhasil.")});
$("#logoutBtn").addEventListener("click",async()=>{
  try{await api("/api/logout",{method:"POST",body:"{}"})}
  catch(err){console.warn("Logout request failed:",err.message)}
  finally{history=[];window.speechSynthesis?.cancel();showAuth();activateTab("login")}
});
function selectPersona(p){
  persona=p;localStorage.setItem("siPintarPersona",p);
  document.querySelectorAll(".persona-card").forEach(b=>b.classList.toggle("selected",b.dataset.persona===p));
  renderPersonaChoices();
  const d=personaData[p];
  const title=$("#personaTitle"),sub=$("#personaSub"),image=$("#welcomeImage"),mascot=$("#welcomeMascot");
  if(title)title.textContent=d.title;if(sub)sub.textContent=d.sub;if(image)image.src=d.image;if(mascot)mascot.classList.remove("talking");
}
document.querySelectorAll(".persona-card").forEach(b=>b.addEventListener("click",()=>{selectPersona(b.dataset.persona);resetChat()}));
function addBubble(role,content){
  const box=document.createElement("div");box.className="bubble "+role;
  const sender=document.createElement("span");sender.className="sender";sender.textContent=role==="user"?"KAMU":personaData[persona].name.toUpperCase();
  const body=document.createElement("div");body.textContent=content;box.append(sender,body);$("#messages").append(box);$("#messages").scrollTop=$("#messages").scrollHeight;
}
function resetChat(){
  history=[];
  $("#messages").innerHTML=`<div class="welcome-card"><div class="welcome-mascot" id="welcomeMascot"><img id="welcomeImage" src="${personaData[persona].image}" alt="${personaData[persona].name}"></div><div class="welcome-copy"><span class="hello-label">HALO, SOBAT PINTAR! 👋</span><h2>Ada yang bisa aku bantu?</h2><p>Aku ${personaData[persona].name}. Kita bisa belajar, mencari ide, berdiskusi, atau sekadar ngobrol santai.</p></div></div><div class="suggestions"><button>Jelaskan apa itu HTML</button><button>Bantu aku belajar</button><button>Aku ingin curhat</button></div>`;
  bindSuggestions();
}
function bindSuggestions(){document.querySelectorAll(".suggestions button").forEach(b=>b.addEventListener("click",()=>{$("#messageInput").value=b.textContent;sendMessage()}))}
$("#clearChat").addEventListener("click",resetChat);
async function sendMessage(){
  if(busy)return;const input=$("#messageInput"),content=input.value.trim();if(!content)return;
  input.value="";input.style.height="auto";if(!history.length)$("#messages").innerHTML="";
  history.push({role:"user",content});addBubble("user",content);busy=true;$("#sendBtn").disabled=true;
  const typing=document.createElement("div");typing.className="typing";typing.textContent=personaData[persona].name+" sedang mengetik...";$("#messages").append(typing);$("#messages").scrollTop=$("#messages").scrollHeight;
  try{
    const d=await api("/api/chat",{method:"POST",body:JSON.stringify({persona,messages:history})});
    typing.remove();history.push({role:"assistant",content:d.reply});addBubble("assistant",d.reply);speak(d.reply);
  }catch(err){typing.remove();addBubble("assistant","Maaf, "+err.message)}
  finally{busy=false;$("#sendBtn").disabled=false;input.focus()}
}
$("#sendBtn").addEventListener("click",sendMessage);
$("#messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}});
$("#messageInput").addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,130)+"px"});
function speak(text){
  if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();
  const utter=new SpeechSynthesisUtterance(text),d=personaData[persona];utter.lang="id-ID";utter.pitch=d.pitch;utter.rate=d.rate;
  const voices=window.speechSynthesis.getVoices(),idVoice=voices.find(v=>v.lang.toLowerCase().startsWith("id"));if(idVoice)utter.voice=idVoice;
  const mascot=$("#welcomeMascot");if(mascot){mascot.classList.add("talking");utter.onend=()=>mascot.classList.remove("talking");utter.onerror=()=>mascot.classList.remove("talking")}
  window.speechSynthesis.speak(utter);
}
let recognition=null;
$("#micBtn").addEventListener("click",()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){notice($("#authNotice"),"");alert("Fitur mikrofon memerlukan Chrome terbaru dan izin mikrofon.");return}
  if(recognition){recognition.stop();recognition=null;$("#micBtn").textContent="🎙";return}
  recognition=new SR();recognition.lang="id-ID";recognition.interimResults=false;
  recognition.onresult=e=>{$("#messageInput").value=e.results[0][0].transcript;$("#messageInput").focus()};
  recognition.onerror=()=>{};recognition.onend=()=>{$("#micBtn").textContent="🎙";recognition=null};
  $("#micBtn").textContent="■";recognition.start();
});
async function boot(){
  if(location.pathname==="/admin"){introView.classList.add("hidden");authView.classList.add("hidden");chatView.classList.add("hidden");adminView.classList.remove("hidden");return}
  showIntro();
  // Do not block the landing screen while checking session; user can enter immediately.
}
$("#enterAppBtn").addEventListener("click",async()=>{
  const btn=$("#enterAppBtn");btn.disabled=true;btn.textContent="Memeriksa sesi...";
  try{const d=await api("/api/me");showChat(d.user)}
  catch(err){
    // A 401 simply means the visitor needs to log in; other errors are surfaced.
    if(/HTTP 401/.test(err.message)||/Silakan masuk/i.test(err.message)){showAuth();return}
    showAuth();notice($("#authNotice"),err.message);
  }finally{btn.disabled=false;btn.innerHTML='Masuk ke Si Pintar AI <span>→</span>'}
});
$("#loadUsers").addEventListener("click",async()=>{
  const key=$("#adminKey").value;notice($("#adminNotice"),"Memeriksa database...");
  try{
    const d=await api("/api/admin/users",{headers:{"x-admin-key":key}});
    $("#userRows").innerHTML="";
    d.users.forEach(u=>{const tr=document.createElement("tr");[u.username,u.email,u.whatsapp,u.created_at].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.append(td)});$("#userRows").append(tr)});
    notice($("#adminNotice"),"Berhasil memuat "+d.total+" akun.",true);
  }catch(err){notice($("#adminNotice"),err.message)}
});
const healthButton = $("#checkServerBtn");
if (healthButton) {
  healthButton.addEventListener("click", async () => {
    healthButton.disabled = true;
    healthButton.textContent = "Memeriksa server...";
    notice($("#authNotice"), "Memeriksa Cloudflare Pages Functions dan database D1...");
    try {
      const result = await api("/api/health");
      const c = result.checks || {};
      notice($("#authNotice"),
        "SERVER SIAP. Functions: " + (c.function || "-") +
        " · D1: " + (c.database_binding ? "Terhubung" : "Tidak terhubung") +
        " · Tabel users: " + (c.users_table ? "Ada" : "Tidak ada") +
        " · Tabel sessions: " + (c.sessions_table ? "Ada" : "Tidak ada"), true);
    } catch (err) {
      notice($("#authNotice"), "HASIL PEMERIKSAAN: " + err.message);
    } finally {
      healthButton.disabled = false;
      healthButton.textContent = "Periksa koneksi server";
    }
  });
}
bindSuggestions();boot();
