const JSON_HEADERS = {"content-type":"application/json; charset=utf-8", "cache-control":"no-store"};
const enc = new TextEncoder();
const json = (data, status=200, headers={}) => new Response(JSON.stringify(data), {status, headers:{...JSON_HEADERS,...headers}});
const id = () => crypto.randomUUID();
const token = () => [...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,"0")).join("");
async function digest(value, algorithm="SHA-256") {
  const b=await crypto.subtle.digest(algorithm, enc.encode(value));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function passwordHash(password, saltHex) {
  const salt=Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16)));
  const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:210000,hash:"SHA-256"},key,256);
  return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
const cookie=(t,maxAge=1209600)=>`sp_session=${encodeURIComponent(t)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const clearCookie=()=>"sp_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
function getCookie(req,name){const raw=req.headers.get("Cookie")||"";const item=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));if(!item)return null;try{return decodeURIComponent(item.slice(name.length+1))}catch{return null}}
async function readBody(req){try{return await req.json()}catch{return null}}
function errorCode(e){const m=String(e?.message||e).toLowerCase();if(/no such table/.test(m))return"D1_TABLE_MISSING";if(/no such column|has no column named/.test(m))return"D1_COLUMN_MISSING";if(/unique constraint/.test(m))return"DUPLICATE_VALUE";if(/foreign key/.test(m))return"D1_FOREIGN_KEY_ERROR";if(/busy|locked/.test(m))return"D1_BUSY";return"D1_QUERY_ERROR"}
function safeError(e){const m=String(e?.message||e||"");if(/no such table/i.test(m))return"Tabel database belum dibuat. Jalankan schema.sql pada D1 yang terhubung.";if(/no such column|has no column named/i.test(m))return"Kolom database belum cocok dengan aplikasi. Periksa /api/health dan migrasi schema.";if(/unique constraint/i.test(m))return"Username, email, atau nomor WhatsApp sudah digunakan.";if(/foreign key/i.test(m))return"Relasi tabel sessions dan users tidak sesuai.";if(/locked|busy/i.test(m))return"Database sedang sibuk. Coba kembali beberapa detik lagi.";return"Database gagal memproses permintaan. Periksa binding D1 dan Cloudflare Logs."}
const REQUIRED={users:["id","username","password_hash","password_salt","email","whatsapp","created_at"],sessions:["token_hash","user_id","expires_at","created_at"]};
async function inspectDB(DB){
  const found=await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','sessions')").all();
  const names=new Set((found.results||[]).map(x=>x.name)); const columns={},missing={};
  for(const [table,cols] of Object.entries(REQUIRED)){
    if(!names.has(table)){missing[table]=cols;continue;}
    const info=await DB.prepare(`PRAGMA table_info(${table})`).all();columns[table]=(info.results||[]).map(x=>x.name);
    const absent=cols.filter(x=>!columns[table].includes(x));if(absent.length)missing[table]=absent;
  }
  return {tables:{users:names.has('users'),sessions:names.has('sessions')},columns,missing,ready:names.has('users')&&names.has('sessions')&&!Object.keys(missing).length};
}
async function currentUser(req,env){const t=getCookie(req,"sp_session");if(!t)return null;const h=await digest(t);return await env.DB.prepare("SELECT u.id,u.username,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(h,Math.floor(Date.now()/1000)).first()}
async function health(env){const checks={function:"OK",database_binding:Boolean(env.DB),users_table:false,sessions_table:false};if(!env.DB)return json({ok:false,status:"DB_BINDING_MISSING",checks,message:"Binding D1 bernama DB belum dipasang pada Pages project."},503);try{const d=await inspectDB(env.DB);checks.users_table=d.tables.users;checks.sessions_table=d.tables.sessions;return json({ok:d.ready,status:d.ready?"READY":"SCHEMA_INCOMPLETE",checks,columns:d.columns,missing_columns:d.missing,next_step:d.ready?"Database siap. Silakan tes daftar dan login.":"Jalankan schema.sql pada D1 yang dipasang ke binding DB. Jangan hapus tabel berisi data."},d.ready?200:503)}catch(e){const incident=id();console.error("health-check",{incident,message:String(e?.message||e)});return json({ok:false,status:"D1_QUERY_FAILED",incident,checks,message:safeError(e)},500)}}
async function register(req,env){const incident=id();try{
  if(!env.DB)return json({ok:false,code:"D1_BINDING_MISSING",incident,error:"Database belum terhubung. Pasang binding D1 bernama DB."},503);
  const data=await readBody(req);if(!data||typeof data!=="object"||Array.isArray(data))return json({ok:false,code:"INVALID_JSON",error:"Data pendaftaran tidak terbaca."},400);
  const username=String(data.username||"").trim(),password=String(data.password||""),email=String(data.email||"").trim().toLowerCase(),whatsapp=String(data.whatsapp||"").replace(/[()\s-]/g,"");
  if(username.length<3||username.length>24||!/^[a-zA-Z0-9_.-]+$/.test(username))return json({ok:false,code:"INVALID_USERNAME",error:"Username harus 3–24 karakter dan hanya huruf, angka, titik, garis, atau underscore."},400);
  if(password.length<8||password.length>128)return json({ok:false,code:"INVALID_PASSWORD",error:"Password minimal 8 karakter."},400);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return json({ok:false,code:"INVALID_EMAIL",error:"Format email belum benar."},400);
  if(!/^\+?[0-9]{9,18}$/.test(whatsapp))return json({ok:false,code:"INVALID_WHATSAPP",error:"Nomor WhatsApp tidak valid."},400);
  const s=await inspectDB(env.DB);if(!s.ready)return json({ok:false,code:"D1_SCHEMA_INCOMPLETE",incident,error:"Struktur tabel D1 belum lengkap.",missing_columns:s.missing,hint:"Jalankan schema.sql pada database yang sama dengan binding DB."},503);
  const duplicate=await env.DB.prepare("SELECT username,email,whatsapp FROM users WHERE username=? COLLATE NOCASE OR email=? COLLATE NOCASE OR whatsapp=? LIMIT 1").bind(username,email,whatsapp).first();
  if(duplicate){const field=duplicate.username?.toLowerCase()===username.toLowerCase()?"Username":duplicate.email?.toLowerCase()===email?"Email":"Nomor WhatsApp";return json({ok:false,code:"DUPLICATE_VALUE",error:field+" sudah terdaftar. Silakan masuk atau gunakan data lain."},409)}
  const salt=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,"0")).join("");const hash=await passwordHash(password,salt);const uid=id(),raw=token(),tokenHash=await digest(raw),now=Math.floor(Date.now()/1000);
  await env.DB.batch([env.DB.prepare("INSERT INTO users(id,username,password_hash,password_salt,email,whatsapp) VALUES(?,?,?,?,?,?)").bind(uid,username,hash,salt,email,whatsapp),env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(tokenHash,uid,now+1209600)]);
  return json({ok:true,user:{id:uid,username,email}},201,{"set-cookie":cookie(raw)});
 }catch(e){const code=errorCode(e);console.error("register-failed",{incident,code,message:String(e?.message||e)});return json({ok:false,code,incident,error:safeError(e)},code==="DUPLICATE_VALUE"?409:503)}}
async function login(req,env){try{if(!env.DB)return json({ok:false,code:"D1_BINDING_MISSING",error:"Database D1 belum terhubung."},503);const d=await readBody(req);const username=String(d?.username||"").trim(),password=String(d?.password||"");if(!username||!password)return json({ok:false,error:"Username dan password wajib diisi."},400);const u=await env.DB.prepare("SELECT id,username,email,password_hash,password_salt FROM users WHERE username=? COLLATE NOCASE").bind(username).first();if(!u)return json({ok:false,error:"Username atau password salah."},401);const h=await passwordHash(password,u.password_salt);if(h!==u.password_hash)return json({ok:false,error:"Username atau password salah."},401);const raw=token(),now=Math.floor(Date.now()/1000);await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await digest(raw),u.id,now+1209600).run();return json({ok:true,user:{id:u.id,username:u.username,email:u.email}},200,{"set-cookie":cookie(raw)})}catch(e){const incident=id();console.error("login-failed",{incident,message:String(e?.message||e)});return json({ok:false,incident,error:safeError(e)},503)}}
async function logout(req,env){try{const raw=getCookie(req,"sp_session");if(raw&&env.DB)await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await digest(raw)).run()}catch(e){console.error("logout-failed",String(e?.message||e))}return json({ok:true},200,{"set-cookie":clearCookie()})}
async function me(req,env){try{if(!env.DB)return json({ok:false,code:"D1_BINDING_MISSING",error:"Database belum terhubung."},503);const u=await currentUser(req,env);return u?json({user:u}):json({ok:false,error:"Silakan masuk terlebih dahulu."},401)}catch(e){return json({ok:false,error:safeError(e)},503)}}
async function chat(req,env){
 try{
  const u=await currentUser(req,env);
  if(!u)return json({ok:false,error:"Silakan masuk terlebih dahulu."},401);
  const apiKey=env.GEMINI_API_KEY;
  if(!apiKey)return json({ok:false,code:"GEMINI_API_KEY_MISSING",error:"GEMINI_API_KEY belum dipasang sebagai Secret di Cloudflare Pages."},503);
  const d=await readBody(req),persona=d?.persona==="wanita"?"wanita":"pria";
  const mode=String(d?.mode||"curhat");
  const allowed=["curhat","alam","sosial","formal","games","youtube","identity","creator"];
  const selected=allowed.includes(mode)?mode:"curhat";
  const msgs=Array.isArray(d?.messages)?d.messages.slice(-16):[];
  const clean=msgs.map(m=>({role:m?.role==="assistant"?"model":"user",parts:[{text:String(m?.content||"").slice(0,4000)}]})).filter(m=>m.parts[0].text.trim());
  if(!clean.length||clean.at(-1).role!=="user")return json({ok:false,error:"Pesan terakhir harus berasal dari pengguna."},400);
  const character=persona==="wanita"?"Si Pintari V.2":"Si Pintar V.1";
  const templates={
   curhat:"MODE CURHAT. Kalimat panduan: APA YANG INGIN KAMU TANYAKAN? Dengarkan dengan empati, jangan menghakimi, bantu pengguna mengurai perasaan dan masalah, lalu berikan langkah praktis yang aman.",
   alam:"MODE ILMU — ALAM. Jawab pertanyaan tentang alam dan ilmu pengetahuan alam dengan penjelasan runtut, contoh sederhana, dan fakta yang dapat dipahami pelajar.",
   sosial:"MODE ILMU — SOSIAL. Bantu memahami sejarah, geografi, budaya, ekonomi, masyarakat, dan hubungan sosial secara seimbang dan mudah dipahami.",
   formal:"MODE ILMU — FORMAL. Bantu matematika, logika, informatika, pemrograman, dan penalaran formal. Tunjukkan langkah pengerjaan bila diperlukan.",
   games:"MODE BERMAIN — GAMES. Ajak bermain dengan permainan teks, teka-teki, kuis, atau tantangan edukatif. Berikan instruksi singkat dan tunggu jawaban pengguna.",
   youtube:"MODE BERMAIN — YOUTUBE. Bantu pengguna menentukan kata kunci dan ide video YouTube yang sesuai. Jangan mengaku telah menonton video atau membuka tautan jika tidak dilakukan oleh aplikasi.",
   identity:"MODE IDENTITAS. Jika ditanya siapa Si Pintar, jawab dengan jelas: Si Pintar adalah MASKOT SMK PITULAS MUNCAR. Jangan mengubah nama sekolah tersebut.",
   creator:"MODE IDENTITAS PEMBUAT. Jika ditanya siapa yang membuatmu, jawab: Hoelwiel Febtha B.L,S.Kom. Pertahankan ejaan nama tersebut."
  };
  const system=`Kamu adalah ${character}, teman AI dan maskot digital SMK PITULAS MUNCAR. Kamu ramah, cerdas, sopan, hangat, inklusif, dan menjawab dalam Bahasa Indonesia kecuali pengguna meminta bahasa lain. Kamu dapat membantu pertanyaan umum, belajar, curhat, ide, dan kesulitan sehari-hari. ${templates[selected]} Jika tidak yakin, katakan dengan jujur dan jangan mengarang fakta. Jangan mengaku sebagai manusia atau tenaga profesional. Untuk masalah berisiko atau darurat, arahkan pengguna mencari bantuan orang tepercaya atau layanan profesional.`;
  const model=env.GEMINI_MODEL||"gemini-2.5-flash";
  const endpoint=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response=await fetch(endpoint,{
   method:"POST",
   headers:{"x-goog-api-key":apiKey,"Content-Type":"application/json"},
   body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:clean,generationConfig:{temperature:.7,maxOutputTokens:1200}})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){
   const apiMessage=String(result?.error?.message||"");
   console.error("gemini-api-error",{status:response.status,message:apiMessage.slice(0,500)});
   const message=response.status===400?"Permintaan Gemini tidak valid. Periksa nama model dan konfigurasi API.":response.status===401||response.status===403?"Gemini API key tidak valid atau belum memiliki izin. Periksa Secret GEMINI_API_KEY.":response.status===429?"Kuota atau batas penggunaan Gemini tercapai. Periksa kuota Google AI Studio.":"Gemini API gagal memproses pesan. Periksa konfigurasi dan Cloudflare Logs.";
   return json({ok:false,error:message},502);
  }
  const answer=(result?.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("\n").trim();
  if(!answer)return json({ok:false,error:"Gemini tidak mengembalikan jawaban teks. Silakan coba lagi."},502);
  if(env.DB){const last=clean.at(-1);await env.DB.prepare("INSERT INTO chat_messages(id,user_id,role,content,created_at) VALUES(?,?,?,?,datetime('now'))").bind(id(),u.id,"user",last.parts[0].text).run();await env.DB.prepare("INSERT INTO chat_messages(id,user_id,role,content,created_at) VALUES(?,?,?,?,datetime('now'))").bind(id(),u.id,"assistant",answer).run()}
  return json({ok:true,reply:answer});
 }catch(e){console.error("gemini-chat-failed",String(e?.message||e));return json({ok:false,error:"Terjadi gangguan saat menghubungi Gemini atau menyimpan percakapan. Periksa Cloudflare Logs."},503)}
}
async function chatHistory(req,env){
 try{
  const u=await currentUser(req,env);
  if(!u)return json({ok:false,error:"Silakan masuk terlebih dahulu."},401);
  if(!env.DB)return json({ok:true,messages:[]});
  const r=await env.DB.prepare("SELECT role,content,created_at FROM chat_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 60").bind(u.id).all();
  return json({ok:true,messages:(r.results||[]).reverse()});
 }catch(e){return json({ok:false,error:"Riwayat percakapan belum dapat dimuat."},503)}
}
async function adminUsers(req,env){if(!env.ADMIN_KEY)return json({ok:false,error:"ADMIN_KEY belum diatur sebagai Secret."},503);if((req.headers.get("x-admin-key")||"")!==env.ADMIN_KEY)return json({ok:false,error:"Admin Key tidak valid."},401);if(!env.DB)return json({ok:false,error:"Database belum terhubung."},503);try{const r=await env.DB.prepare("SELECT username,email,whatsapp,created_at FROM users ORDER BY created_at DESC LIMIT 500").all();return json({total:r.results?.length||0,users:r.results||[]})}catch(e){return json({ok:false,error:safeError(e)},503)}}
async function route(req,env){const u=new URL(req.url),p=u.pathname,m=req.method.toUpperCase();if(p==="/api/health"&&m==="GET")return health(env);if(p==="/api/register"&&m==="POST")return register(req,env);if(p==="/api/login"&&m==="POST")return login(req,env);if(p==="/api/logout"&&m==="POST")return logout(req,env);if(p==="/api/me"&&m==="GET")return me(req,env);if(p==="/api/chat"&&m==="POST")return chat(req,env);if(p==="/api/history"&&m==="GET")return chatHistory(req,env);if(p==="/api/admin/users"&&m==="GET")return adminUsers(req,env);if(p.startsWith("/api/"))return json({ok:false,error:"API endpoint tidak ditemukan."},404);return null}
export default {async fetch(request,env,ctx){const url=new URL(request.url);if(url.pathname.startsWith("/api/")){try{return await route(request,env)}catch(e){const incident=id();console.error("unhandled-api-error",{incident,path:url.pathname,message:String(e?.message||e)});return json({ok:false,code:"INTERNAL_ERROR",incident,error:"Server mengalami gangguan. Periksa Cloudflare Logs."},500)}}return env.ASSETS.fetch(request)}};
