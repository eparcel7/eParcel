const modal=document.getElementById("loginModal");
const box=modal?.querySelector(".modalbox");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
let activeUser=null,activeProfile=null,activeRole=null,dbApi=null,authApi=null;
function message(s,error=true){const el=$("pinLoginMessage");if(el){el.textContent=s;el.style.color=error?"#a32616":"#236b35";}}
let phonePicker=null,authMode="login";
function selectedPhoneDigits(){
 const raw=phonePicker?.getNumber?.()||$("pinLoginMobile")?.value||"";
 return raw.replace(/\D/g,"");
}
function setAuthMode(mode){
 authMode=mode;
 $("authLoginTab")?.classList.toggle("active",mode==="login");
 $("authRegisterTab")?.classList.toggle("active",mode==="register");
 $("registerNameField").hidden=mode!=="register";
 $("confirmPinField").hidden=mode!=="register";
 $("pinLoginSubmit").textContent=mode==="login"?"Login securely":"Create customer account";
 $("authIntro").textContent=mode==="login"?"Login using your registered mobile number and 6-digit PIN.":"Register with your name, mobile number and a 6-digit PIN. No OTP is sent.";
 $("authNotice").textContent=mode==="login"?"Accounts and roles are assigned by eParcel Admin.":"New registrations are created as Customer accounts and remain pending until eParcel Admin activates them.";
 message("",false);
}
function loginView(){
 if(!box)return;
 box.classList.remove("portal-dashboard");
 box.classList.add("portal-box");
 box.innerHTML=`<button class="close" id="loginClose" aria-label="Close">×</button>
 <div class="eyebrow">eParcel secure portal</div><h2>Welcome to eParcel.</h2>
 <div class="auth-tabs"><button type="button" id="authLoginTab" class="auth-tab active">Login</button><button type="button" id="authRegisterTab" class="auth-tab">Register</button></div>
 <p class="muted" id="authIntro">Login using your registered mobile number and 6-digit PIN.</p>
 <form id="pinLoginForm" autocomplete="on">
 <div class="field" id="registerNameField" hidden><label for="registerName">Full name</label><input id="registerName" type="text" autocomplete="name" maxlength="80" placeholder="Enter your full name"></div>
 <div class="field"><label for="pinLoginMobile">Mobile number</label><input id="pinLoginMobile" type="tel" inputmode="tel" autocomplete="tel" placeholder="Mobile number" required></div>
 <div class="field"><label for="pinLoginPin">6-digit PIN</label><input id="pinLoginPin" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" minlength="6" maxlength="6" required></div>
 <div class="field" id="confirmPinField" hidden><label for="confirmPin">Confirm 6-digit PIN</label><input id="confirmPin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{6}" minlength="6" maxlength="6"></div>
 <p id="pinLoginMessage" role="status" aria-live="polite" style="font-size:13px;line-height:1.5;min-height:20px"></p>
 <button class="btn dark" id="pinLoginSubmit" type="submit" style="width:100%">Login securely</button></form>
 <div class="notice" id="authNotice" style="margin-top:16px">Accounts and roles are assigned by eParcel Admin.</div>`;
 $("loginClose").onclick=()=>modal.classList.remove("show");
 $("authLoginTab").onclick=()=>setAuthMode("login");
 $("authRegisterTab").onclick=()=>setAuthMode("register");
 const mobile=$("pinLoginMobile");
 if(window.intlTelInput){
  phonePicker=window.intlTelInput(mobile,{initialCountry:"in",separateDialCode:true,nationalMode:false,preferredCountries:["in","ae","gb","us","ca","au"],utilsScript:"https://cdn.jsdelivr.net/npm/intl-tel-input@29.5.13/build/js/utils.js"});
 }else{phonePicker=null;}
 $("pinLoginForm").onsubmit=login;
 setAuthMode("login");
}
async function login(e){
 e.preventDefault();
 const phone=selectedPhoneDigits();
 const pin=$("pinLoginPin").value;
 if(phone.length<10||phone.length>15)return message("Please enter a valid mobile number with country code.");
 if(!/^\d{6}$/.test(pin))return message("PIN must contain exactly 6 digits.");
 if(authMode==="register"){
  const name=$("registerName").value.trim(),confirm=$("confirmPin").value;
  if(name.length<2)return message("Please enter your full name.");
  if(pin!==confirm)return message("PIN and confirm PIN do not match.");
 }
 const submit=$("pinLoginSubmit");submit.disabled=true;submit.textContent=authMode==="login"?"Checking...":"Creating account...";
 try{
  const fb=window.eParcelFirebase;if(!fb?.auth||!fb?.db)throw new Error("Firebase is not ready. Reload the page.");
  const [{signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut},{doc,getDoc,collection,query,where,getDocs,addDoc,updateDoc,serverTimestamp,orderBy,limit,setDoc}] = await Promise.all([
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js")]);
  authApi={signOut};dbApi={doc,getDoc,collection,query,where,getDocs,addDoc,updateDoc,serverTimestamp,orderBy,limit,setDoc};
  const identity=phone+"@login.eparcel.invalid";
  if(authMode==="register"){
   const cred=await createUserWithEmailAndPassword(fb.auth,identity,pin);
   await setDoc(doc(fb.db,"Users",cred.user.uid),{
    displayName:$("registerName").value.trim(),phone:"+"+phone,role:"customer",active:false,franchiseId:null,
    createdAt:serverTimestamp(),updatedAt:serverTimestamp()
   });
   await signOut(fb.auth);
   $("pinLoginForm").reset();phonePicker?.setCountry?.("in");setAuthMode("login");
   message("Registration submitted! Your Customer account is pending eParcel Admin approval. You can login after activation.",false);
   return;
  }
  const cred=await signInWithEmailAndPassword(fb.auth,identity,pin);
  const snap=await getDoc(doc(fb.db,"Users",cred.user.uid));
  if(!snap.exists()){await signOut(fb.auth);throw new Error("Your Firebase Authentication account has no Users/"+cred.user.uid+" profile. Contact Admin.");}
  const profile=snap.data(),roles=["super_admin","franchise","customer","sales_executive"];
  if(profile.active===false||!roles.includes(profile.role)){await signOut(fb.auth);throw new Error("Your account is awaiting Admin activation or its role is not assigned. Contact eParcel Admin.");}
  activeUser=cred.user;activeProfile=profile;activeRole=profile.role;
  await dashboard();
 }catch(err){
  let msg=err.message||err.code||"Authentication failed.";
  if(err.code==="auth/email-already-in-use")msg="This mobile number is already registered. Please use Login.";
  else if(err.code==="auth/invalid-credential")msg="Mobile number or 6-digit PIN is incorrect.";
  else if(err.code==="auth/weak-password")msg="Please choose a 6-digit PIN.";
  else if(err.code==="permission-denied")msg="Registration blocked by Firestore Rules. Publish the latest rules and try again.";
  message(msg);console.error("eParcel portal:",err);
 }finally{const b=$("pinLoginSubmit");if(b){b.disabled=false;b.textContent=authMode==="login"?"Login securely":"Create customer account";}}
}
const roleNames={super_admin:"Super Admin",franchise:"Franchise",customer:"Customer",sales_executive:"Sales Executive"};
const roleIcons={super_admin:"👑",franchise:"🏢",customer:"👤",sales_executive:"🤝"};
function allowedSections(){return activeRole==="super_admin"?["overview","bookings","dispatch","users","rates","customers","riders","tracking","addresses","invoices","support","settings"]:activeRole==="franchise"?["overview","bookings","dispatch","customers","tracking","addresses","support","ledger"]:activeRole==="sales_executive"?["overview","bookings","tracking","support"]:["overview","bookings","tracking","addresses","invoices","support","ledger"]; }
function dashShell(){
 const sections=allowedSections(),names={overview:"Overview",bookings:"Bookings",dispatch:"Dispatch queue",users:"Team & roles",rates:"Rate master",customers:"Customers",riders:"Rider fleet",tracking:"Tracking",addresses:"Address book",invoices:"Invoices & ledger",support:"Support tickets",settings:"Portal settings",ledger:"Ledger"};
 box.classList.add("portal-box");box.classList.add("portal-dashboard");
 box.innerHTML=`<style>
 .portal-dashboard{max-width:1180px!important;width:min(1180px,96vw)!important;padding:0!important;overflow:hidden!important}
 .pd-head{display:flex;align-items:center;justify-content:space-between;padding:17px 22px;background:#171717;color:#fff;gap:12px}
 .pd-brand{font-weight:950;letter-spacing:.08em}.pd-head small{color:#ffc800;display:block;font-size:10px;letter-spacing:.14em}
 .pd-user{font-size:12px;text-align:right}.pd-user b{display:block;color:#ffc800}
 .pd-layout{display:grid;grid-template-columns:205px 1fr;min-height:610px;max-height:calc(90vh - 65px)}
 .pd-side{background:#f5f5f2;padding:17px 12px;border-right:1px solid #e5e5e5}
 .pd-nav{width:100%;border:0;background:transparent;text-align:left;padding:12px;border-radius:10px;font-weight:750;margin:3px 0;cursor:pointer}
 .pd-nav.active,.pd-nav:hover{background:#ffe58a}
 .pd-main{padding:22px;overflow:auto;background:#fafaf8}
 .pd-title{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:18px}
 .pd-title h2{margin:0;font-size:26px}.pd-muted{color:#747474;font-size:13px}
 .pd-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}
 .pd-card{background:#fff;border:1px solid #e8e8e8;border-radius:14px;padding:16px;min-width:0}
 .pd-card small{display:block;color:#777;font-weight:700}.pd-card strong{display:block;font-size:27px;margin-top:7px}
 .pd-table-wrap{overflow:auto;background:#fff;border:1px solid #e8e8e8;border-radius:13px}
 .pd-table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}
 .pd-table th,.pd-table td{padding:12px;text-align:left;border-bottom:1px solid #eee}
 .pd-table th{background:#f7f7f4;font-size:11px;text-transform:uppercase;letter-spacing:.06em}
 .pd-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;background:#fff;border:1px solid #e8e8e8;border-radius:14px;padding:17px;margin-bottom:17px}
 .pd-form .field{margin:0}.pd-form .wide{grid-column:1/-1}
 .pd-form input,.pd-form select{width:100%;padding:11px;border:1px solid #ddd;border-radius:9px}
 .pd-btn{border:0;border-radius:9px;background:#171717;color:#fff;padding:10px 14px;font-weight:800;cursor:pointer}
 .pd-btn.alt{background:#ffc800;color:#171717}.pd-btn:disabled{opacity:.5}
 .pd-status{padding:5px 8px;border-radius:99px;background:#fff0bd;font-weight:800}
 .pd-note{padding:12px;border-radius:10px;background:#fff4cd;border:1px solid #efd16a;font-size:12px;line-height:1.5;margin:12px 0}
 .pd-empty{padding:28px;text-align:center;color:#777}
 @media(max-width:720px){.pd-layout{grid-template-columns:1fr;max-height:calc(90vh - 60px)}.pd-side{display:flex;overflow:auto;padding:8px;gap:5px;border-right:0;border-bottom:1px solid #ddd}.pd-nav{white-space:nowrap;width:auto;margin:0}.pd-main{padding:14px}.pd-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.pd-form{grid-template-columns:1fr}.pd-form .wide{grid-column:auto}.pd-user{display:none}}
 </style>
 <div class="pd-head"><div class="pd-brand"><small>INTERNATIONAL COURIER SERVICES</small>ePARCEL PORTAL</div><div class="pd-user"><b>${esc(activeProfile.displayName||roleNames[activeRole])}</b>${esc(roleNames[activeRole])}</div><button class="btn light" id="pdLogout">Logout</button></div>
 <div class="pd-layout"><aside class="pd-side">${sections.map(s=>`<button class="pd-nav ${s==="overview"?"active":""}" data-page="${s}">${({overview:"📊",bookings:"📦",dispatch:"🚚",users:"👥",rates:"💰",customers:"🏢",riders:"🛵",tracking:"🧭",addresses:"📍",invoices:"🧾",support:"🎫",settings:"⚙️",ledger:"🧾"})[s]} ${names[s]}</button>`).join("")}</aside>
 <main class="pd-main" id="pdContent"><div class="pd-empty">Loading your secure dashboard…</div></main></div>`;
 $("pdLogout").onclick=logout;
 box.querySelectorAll(".pd-nav").forEach(b=>b.onclick=()=>{box.querySelectorAll(".pd-nav").forEach(x=>x.classList.toggle("active",x===b));loadPage(b.dataset.page);});
}
async function getDocsFor(path,filters=[]){
 const {collection,query,where,getDocs}=dbApi,fb=window.eParcelFirebase;
 const constraints=filters.map(([field,op,val])=>where(field,op,val));
 const q=constraints.length?query(collection(fb.db,path),...constraints):collection(fb.db,path);
 const snap=await getDocs(q);return snap.docs.map(d=>({id:d.id,...d.data()}));
}
function bookingFilters(){
 if(activeRole==="franchise")return [["branchId","==",activeProfile.franchiseId]];
 if(activeRole==="sales_executive")return [["salesUid","==",activeUser.uid]];
 if(activeRole==="customer")return [["customerUid","==",activeUser.uid]];
 return [];
}
function money(v){return "₹"+Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2});}
function dateText(v){try{return v?.toDate?v.toDate().toLocaleDateString("en-IN"):v?new Date(v).toLocaleDateString("en-IN"):"—";}catch{return "—";}}
async function dashboard(){dashShell();await loadPage("overview");}
async function loadPage(page){
 const host=$("pdContent");host.innerHTML='<div class="pd-empty">Loading…</div>';
 try{
  if(page==="overview")return await overview(host);
  if(page==="bookings")return await bookings(host);
  if(page==="users")return await usersPage(host);
  if(page==="rates")return await ratesPage(host);
  if(page==="customers")return await customersPage(host);
  if(page==="tracking")return await trackingPage(host);
  if(page==="dispatch")return await dispatchPage(host);
  if(page==="riders")return await ridersPage(host);
  if(page==="addresses")return await addressesPage(host);
  if(page==="invoices"||page==="ledger")return await ledgerPage(host);
  if(page==="support")return await supportPage(host);
  if(page==="settings")return await settingsPage(host);
 }catch(err){host.innerHTML=`<div class="pd-note">Data load nahi hua: ${esc(err.message||err.code)}. Firestore Rules aur collection names verify karne honge.</div>`;}
}
async function overview(host){
 const rows=await getDocsFor("bookings",bookingFilters());
 const open=rows.filter(x=>!["Delivered","Cancelled"].includes(x.status)).length;
 const delivered=rows.filter(x=>x.status==="Delivered").length;
 host.innerHTML=`<div class="pd-title"><div><h2>Dashboard overview</h2><div class="pd-muted">Welcome back, ${esc(activeProfile.displayName||roleNames[activeRole])}.</div></div><button class="pd-btn alt" id="newBookingJump">+ New booking</button></div>
 <div class="pd-grid"><div class="pd-card"><small>Total visible bookings</small><strong>${rows.length}</strong></div><div class="pd-card"><small>In progress</small><strong>${open}</strong></div><div class="pd-card"><small>Delivered</small><strong>${delivered}</strong></div><div class="pd-card"><small>Role</small><strong style="font-size:17px">${esc(roleNames[activeRole])}</strong></div></div>
 <div class="pd-card"><b>Recent bookings</b><p class="pd-muted">Latest records available to your account.</p>${tableBookings(rows.slice().sort((a,b)=>String(b.createdAt?.seconds||0).localeCompare(String(a.createdAt?.seconds||0))).slice(0,8))}</div>
 <div class="pd-note">This portal reads and writes new portal records in Firebase Firestore. Existing Google Sheets/AppSheet booking records are not modified or automatically imported by this release.</div>`;
 $("newBookingJump").onclick=()=>{box.querySelector('[data-page="bookings"]')?.click();};
}
function tableBookings(rows){
 if(!rows.length)return '<div class="pd-empty">No bookings found for this account yet.</div>';
 return '<div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Booking ID</th><th>Customer / Shipper</th><th>Destination</th><th>Weight</th><th>Status</th><th>Date</th></tr></thead><tbody>'+rows.map(x=>`<tr><td>${esc(x.awb||x.id)}</td><td>${esc(x.shipperName||x.customerName||"—")}</td><td>${esc(x.destinationCountry||"—")}</td><td>${esc(x.weightKg||"—")} kg</td><td><span class="pd-status">${esc(x.status||"Booked")}</span></td><td>${dateText(x.createdAt)}</td></tr>`).join("")+'</tbody></table></div>';
}
async function bookings(host){
 const rows=await getDocsFor("bookings",bookingFilters());
 const canCreate=["super_admin","franchise","sales_executive","customer"].includes(activeRole);
 host.innerHTML=`<div class="pd-title"><div><h2>Bookings</h2><div class="pd-muted">Create and view shipments permitted for your role.</div></div></div>
 ${canCreate?`<form class="pd-form" id="newBooking"><div class="field"><label>Shipper name *</label><input name="shipperName" required></div><div class="field"><label>Shipper mobile *</label><input name="shipperMobile" required inputmode="tel"></div><div class="field"><label>Destination country *</label><input name="destinationCountry" required></div><div class="field"><label>Weight (KG) *</label><input name="weightKg" required type="number" min=".1" step=".1"></div><div class="field wide"><label>Parcel details</label><input name="parcelDetails" placeholder="Documents, clothes, gifts etc."></div><div class="wide"><button class="pd-btn" type="submit">Save booking</button><span id="bookingFeedback" class="pd-muted"></span></div></form>`:''}
 <div class="pd-card"><b>Booking register</b><p class="pd-muted">${rows.length} record(s) visible</p>${tableBookings(rows)}</div>`;
 const form=$("newBooking");if(form)form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector("button"),fd=new FormData(form);b.disabled=true;
 try{const record={shipperName:String(fd.get("shipperName")).trim(),shipperMobile:String(fd.get("shipperMobile")).trim(),destinationCountry:String(fd.get("destinationCountry")).trim(),weightKg:Number(fd.get("weightKg")),parcelDetails:String(fd.get("parcelDetails")||"").trim(),status:"Booked",customerUid:activeRole==="customer"?activeUser.uid:null,branchId:activeProfile.franchiseId||null,salesUid:activeRole==="sales_executive"?activeUser.uid:(activeProfile.salesUid||null),createdBy:activeUser.uid,createdAt:dbApi.serverTimestamp(),updatedAt:dbApi.serverTimestamp()};
 await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"bookings"),record);form.reset();$("bookingFeedback").textContent="Saved successfully.";await bookings(host);
 }catch(err){$("bookingFeedback").textContent="Save failed: "+(err.message||err.code);}finally{b.disabled=false;}};
}
async function usersPage(host){
 if(activeRole!=="super_admin")throw new Error("Admin only.");
 const rows=await getDocsFor("Users");
 host.innerHTML=`<div class="pd-title"><div><h2>Team & role access</h2><div class="pd-muted">Assign a profile to an existing Firebase Authentication UID.</div></div></div>
 <form class="pd-form" id="userForm"><div class="field"><label>Firebase Auth UID *</label><input name="uid" required></div><div class="field"><label>Display name *</label><input name="displayName" required></div><div class="field"><label>Mobile number *</label><input name="phone" required></div><div class="field"><label>Role *</label><select name="role"><option value="franchise">Franchise</option><option value="sales_executive">Sales Executive</option><option value="customer">Customer</option><option value="super_admin">Super Admin</option></select></div><div class="field"><label>Franchise ID (if franchise)</label><input name="franchiseId"></div><div class="field"><label>Active</label><select name="active"><option value="true">Active</option><option value="false">Inactive</option></select></div><div class="wide"><button class="pd-btn">Save / update role profile</button><span id="userFeedback" class="pd-muted"></span></div></form>
 <div class="pd-note">Security: this form does not create Auth accounts or PINs. Create the user's Firebase Authentication account securely first, then paste its UID here. Never share PINs.</div>
 <div class="pd-card"><b>Registered profiles</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Name</th><th>Mobile</th><th>Role</th><th>Active</th><th>UID</th></tr></thead><tbody>${rows.map(u=>`<tr><td>${esc(u.displayName)}</td><td>${esc(u.phone)}</td><td>${esc(roleNames[u.role]||u.role)}</td><td>${u.active===false?"No":"Yes"}</td><td>${esc(u.id)}</td></tr>`).join("")}</tbody></table></div></div>`;
 $("userForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),uid=String(f.get("uid")).trim();try{await dbApi.setDoc(dbApi.doc(window.eParcelFirebase.db,"Users",uid),{displayName:String(f.get("displayName")).trim(),phone:String(f.get("phone")).trim(),role:String(f.get("role")),franchiseId:String(f.get("franchiseId")||"").trim()||null,active:f.get("active")==="true",updatedAt:dbApi.serverTimestamp()},{merge:true});$("userFeedback").textContent="Profile saved.";await usersPage(host);}catch(err){$("userFeedback").textContent=err.message||err.code;}};
}
async function ratesPage(host){
 const rows=await getDocsFor("rateMaster");
 host.innerHTML=`<div class="pd-title"><div><h2>Rate master</h2><div class="pd-muted">Manage rate rows used for quotations.</div></div></div>
 <form class="pd-form" id="rateForm"><div class="field"><label>Country *</label><input name="country" required></div><div class="field"><label>Carrier / service *</label><input name="carrier" required></div><div class="field"><label>Minimum weight (KG) *</label><input name="minKg" type="number" min="0" step=".1" required></div><div class="field"><label>Maximum weight (KG) *</label><input name="maxKg" type="number" min=".1" step=".1" required></div><div class="field"><label>Rate (₹) *</label><input name="rate" type="number" min="0" step=".01" required></div><div class="field"><label>Active</label><select name="active"><option value="true">Yes</option><option value="false">No</option></select></div><div class="wide"><button class="pd-btn">Add rate row</button><span id="rateFeedback" class="pd-muted"></span></div></form>
 <div class="pd-card"><b>Current rate rows</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Country</th><th>Carrier</th><th>Weight slab</th><th>Rate</th><th>Active</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.country)}</td><td>${esc(r.carrier)}</td><td>${esc(r.minKg)}–${esc(r.maxKg)} kg</td><td>${money(r.rate)}</td><td>${r.active===false?"No":"Yes"}</td></tr>`).join("")}</tbody></table></div></div>`;
 $("rateForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"rateMaster"),{country:String(f.get("country")).trim(),carrier:String(f.get("carrier")).trim(),minKg:Number(f.get("minKg")),maxKg:Number(f.get("maxKg")),rate:Number(f.get("rate")),active:f.get("active")==="true",createdAt:dbApi.serverTimestamp()});$("rateFeedback").textContent="Rate saved.";await ratesPage(host);}catch(err){$("rateFeedback").textContent=err.message||err.code;}};
}
async function customersPage(host){
 let rows=[];
 if(activeRole==="super_admin")rows=await getDocsFor("customers");
 else if(activeRole==="franchise")rows=await getDocsFor("customers",[["franchiseId","==",activeProfile.franchiseId]]);
 host.innerHTML=`<div class="pd-title"><div><h2>Customers</h2><div class="pd-muted">Customer records visible to your role.</div></div></div><div class="pd-card"><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Name</th><th>Mobile</th><th>Franchise</th><th>Customer UID</th></tr></thead><tbody>${rows.map(c=>`<tr><td>${esc(c.name||c.displayName)}</td><td>${esc(c.mobile||c.phone)}</td><td>${esc(c.franchiseId||"—")}</td><td>${esc(c.authUid||c.id)}</td></tr>`).join("")}</tbody></table></div>${rows.length?"":'<div class="pd-empty">No customer records found.</div>'}</div>`;
}
async function trackingPage(host){
 const rows=await getDocsFor("bookings",bookingFilters());
 const eventFilters=activeRole==="customer"?[["customerUid","==",activeUser.uid]]:activeRole==="franchise"?[["branchId","==",activeProfile.franchiseId]]:activeRole==="sales_executive"?[["salesUid","==",activeUser.uid]]:[];
 const events=await getDocsFor("trackingEvents",eventFilters);
 host.innerHTML=`<div class="pd-title"><div><h2>Shipment tracking</h2><div class="pd-muted">Shipment scans and status history.</div></div></div>
 ${activeRole==="super_admin"?`<form class="pd-form" id="trackingForm"><div class="field"><label>AWB or Booking document ID *</label><input name="bookingRef" required></div><div class="field"><label>Status *</label><select name="status"><option>Booked</option><option>Picked Up</option><option>In Transit</option><option>Customs Clearance</option><option>Out for Delivery</option><option>Delivered</option><option>On Hold</option><option>Exception</option></select></div><div class="field"><label>Hub / Location *</label><input name="location" required></div><div class="field"><label>Scan note *</label><input name="description" required></div><div class="wide"><button class="pd-btn">Save tracking update</button><span id="trackingFeedback" class="pd-muted"></span></div></form>`:'<div class="pd-note">Tracking updates are managed by eParcel Admin. Your shipment status and scans are shown below.</div>'}
 <div class="pd-card"><b>Visible shipments</b>${tableBookings(rows)}</div>
 <div class="pd-card" style="margin-top:14px"><b>Tracking history</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>AWB</th><th>Status</th><th>Hub / Location</th><th>Update</th><th>Date</th></tr></thead><tbody>${events.slice().sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0)).map(x=>`<tr><td>${esc(x.awb||x.bookingId)}</td><td>${esc(x.status)}</td><td>${esc(x.location||"—")}</td><td>${esc(x.description||"—")}</td><td>${dateText(x.createdAt)}</td></tr>`).join("")}</tbody></table></div>${events.length?"":'<div class="pd-empty">No scan events available yet.</div>'}</div>
 <div class="pd-note">This portal supports manual eParcel scan updates. Automatic carrier-network tracking requires a carrier API integration.</div>`;
 const trackingForm=$("trackingForm");
 if(trackingForm)trackingForm.onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),ref=String(f.get("bookingRef")).trim(),booking=rows.find(x=>x.id===ref||x.awb===ref);if(!booking){$("trackingFeedback").textContent="Booking/AWB not found in your admin records.";return;}try{await dbApi.updateDoc(dbApi.doc(window.eParcelFirebase.db,"bookings",booking.id),{status:String(f.get("status")),currentLocation:String(f.get("location")).trim(),updatedAt:dbApi.serverTimestamp()});await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"trackingEvents"),{bookingId:booking.id,awb:booking.awb||booking.id,customerUid:booking.customerUid||null,branchId:booking.branchId||null,salesUid:booking.salesUid||null,status:String(f.get("status")),location:String(f.get("location")).trim(),description:String(f.get("description")).trim(),createdBy:activeUser.uid,createdAt:dbApi.serverTimestamp()});$("trackingFeedback").textContent="Tracking event and booking status updated.";await trackingPage(host);}catch(err){$("trackingFeedback").textContent=err.message||err.code;}};
}
async function dispatchPage(host){
 const rows=await getDocsFor("bookings",bookingFilters());
 host.innerHTML=`<div class="pd-title"><div><h2>Dispatch queue</h2><div class="pd-muted">Shipments waiting for pickup, transit or delivery.</div></div></div><div class="pd-card"><b>Open shipments</b>${tableBookings(rows.filter(x=>!["Delivered","Cancelled"].includes(x.status)))}</div>${activeRole==="super_admin"?'<div class="pd-note">Use Tracking to record scans and update shipment status. Carrier API integration is not configured yet.</div>':""}`;
}
async function ridersPage(host){
 if(activeRole!=="super_admin")throw new Error("Rider management is available to Super Admin only.");
 const rows=await getDocsFor("riders");
 host.innerHTML=`<div class="pd-title"><div><h2>Rider fleet</h2><div class="pd-muted">Register pickup and delivery riders.</div></div></div>
 <form class="pd-form" id="riderForm"><div class="field"><label>Rider name *</label><input name="name" required></div><div class="field"><label>Mobile *</label><input name="phone" required></div><div class="field"><label>Hub / City *</label><input name="hub" required></div><div class="field"><label>Active</label><select name="active"><option value="true">Active</option><option value="false">Inactive</option></select></div><div class="wide"><button class="pd-btn">Add rider</button><span id="riderFeedback" class="pd-muted"></span></div></form>
 <div class="pd-card"><b>Riders</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Name</th><th>Mobile</th><th>Hub</th><th>Active</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.phone)}</td><td>${esc(x.hub)}</td><td>${x.active===false?"No":"Yes"}</td></tr>`).join("")}</tbody></table></div></div>`;
 $("riderForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"riders"),{name:String(f.get("name")).trim(),phone:String(f.get("phone")).trim(),hub:String(f.get("hub")).trim(),active:f.get("active")==="true",createdAt:dbApi.serverTimestamp()});await ridersPage(host);}catch(err){$("riderFeedback").textContent=err.message||err.code;}};
}
async function addressesPage(host){
 const rows=await getDocsFor("addresses",[["ownerUid","==",activeUser.uid]]);
 host.innerHTML=`<div class="pd-title"><div><h2>Address book</h2><div class="pd-muted">Save shipper and receiver details for faster bookings.</div></div></div>
 <form class="pd-form" id="addressForm"><div class="field"><label>Address type *</label><select name="type"><option>Shipper</option><option>Receiver</option></select></div><div class="field"><label>Name *</label><input name="name" required></div><div class="field"><label>Mobile *</label><input name="phone" required></div><div class="field"><label>City *</label><input name="city" required></div><div class="field wide"><label>Full address *</label><input name="address" required></div><div class="wide"><button class="pd-btn">Save address</button><span id="addressFeedback" class="pd-muted"></span></div></form>
 <div class="pd-card"><b>Saved addresses</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Type</th><th>Name</th><th>Mobile</th><th>City</th><th>Address</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.type)}</td><td>${esc(x.name)}</td><td>${esc(x.phone)}</td><td>${esc(x.city)}</td><td>${esc(x.address)}</td></tr>`).join("")}</tbody></table></div>${rows.length?"":'<div class="pd-empty">No saved addresses yet.</div>'}</div>`;
 $("addressForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"addresses"),{ownerUid:activeUser.uid,type:String(f.get("type")),name:String(f.get("name")).trim(),phone:String(f.get("phone")).trim(),city:String(f.get("city")).trim(),address:String(f.get("address")).trim(),createdAt:dbApi.serverTimestamp()});await addressesPage(host);}catch(err){$("addressFeedback").textContent=err.message||err.code;}};
}
async function supportPage(host){
 const filters=activeRole==="super_admin"?[]:[["ownerUid","==",activeUser.uid]];
 const rows=await getDocsFor("supportTickets",filters);
 host.innerHTML=`<div class="pd-title"><div><h2>Support tickets & NDR</h2><div class="pd-muted">Create a query and follow its status.</div></div></div>
 <form class="pd-form" id="ticketForm"><div class="field"><label>AWB (optional)</label><input name="awb"></div><div class="field"><label>Issue type *</label><select name="type"><option>Shipment delay</option><option>Pickup request</option><option>Address correction</option><option>Delivery reschedule</option><option>Damaged parcel</option><option>Other</option></select></div><div class="field wide"><label>Message *</label><input name="message" required></div><div class="wide"><button class="pd-btn">Submit ticket</button><span id="ticketFeedback" class="pd-muted"></span></div></form>
 <div class="pd-card"><b>My tickets / support queue</b><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Ticket</th><th>AWB</th><th>Issue</th><th>Message</th><th>Status</th><th>Created</th>${activeRole==="super_admin"?"<th>Action</th>":""}</tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.id)}</td><td>${esc(x.awb||"—")}</td><td>${esc(x.type)}</td><td>${esc(x.message)}</td><td>${esc(x.status||"Open")}</td><td>${dateText(x.createdAt)}</td>${activeRole==="super_admin"?`<td><button class="pd-btn alt" data-ticket="${esc(x.id)}">Resolve</button></td>`:""}</tr>`).join("")}</tbody></table></div>${rows.length?"":'<div class="pd-empty">No tickets found.</div>'}</div>`;
 $("ticketForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await dbApi.addDoc(dbApi.collection(window.eParcelFirebase.db,"supportTickets"),{ownerUid:activeUser.uid,customerUid:activeRole==="customer"?activeUser.uid:null,awb:String(f.get("awb")||"").trim(),type:String(f.get("type")),message:String(f.get("message")).trim(),status:"Open",createdAt:dbApi.serverTimestamp()});await supportPage(host);}catch(err){$("ticketFeedback").textContent=err.message||err.code;}};
 host.querySelectorAll("[data-ticket]").forEach(b=>b.onclick=async()=>{try{await dbApi.updateDoc(dbApi.doc(window.eParcelFirebase.db,"supportTickets",b.dataset.ticket),{status:"Resolved",updatedAt:dbApi.serverTimestamp()});await supportPage(host);}catch(err){alert(err.message||err.code);}});
}
async function settingsPage(host){
 if(activeRole!=="super_admin")throw new Error("Admin only.");
 const snap=await dbApi.getDoc(dbApi.doc(window.eParcelFirebase.db,"portalSettings","main"));
 const s=snap.exists()?snap.data():{};
 host.innerHTML=`<div class="pd-title"><div><h2>Portal settings</h2><div class="pd-muted">Business contact and operational defaults.</div></div></div>
 <form class="pd-form" id="settingsForm"><div class="field"><label>Business name</label><input name="businessName" value="${esc(s.businessName||"eParcel")}"></div><div class="field"><label>Support WhatsApp</label><input name="supportPhone" value="${esc(s.supportPhone||"9033525527")}"></div><div class="field"><label>Brand colour</label><input name="brandColour" value="${esc(s.brandColour||"#FFC800")}"></div><div class="field"><label>Default currency</label><input name="currency" value="${esc(s.currency||"INR")}"></div><div class="wide"><button class="pd-btn">Save settings</button><span id="settingsFeedback" class="pd-muted"></span></div></form>`;
 $("settingsForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await dbApi.setDoc(dbApi.doc(window.eParcelFirebase.db,"portalSettings","main"),{businessName:String(f.get("businessName")),supportPhone:String(f.get("supportPhone")),brandColour:String(f.get("brandColour")),currency:String(f.get("currency")),updatedAt:dbApi.serverTimestamp()},{merge:true});$("settingsFeedback").textContent="Settings saved.";}catch(err){$("settingsFeedback").textContent=err.message||err.code;}};
}
async function ledgerPage(host){
 const filters=activeRole==="customer"?[["customerUid","==",activeUser.uid]]:activeRole==="franchise"?[["franchiseId","==",activeProfile.franchiseId]]:[];
 const rows=await getDocsFor("ledgerEntries",filters);
 host.innerHTML=`<div class="pd-title"><div><h2>Ledger & payments</h2><div class="pd-muted">Read-only account entries for now.</div></div></div><div class="pd-card"><div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Description</th><th>Amount</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${dateText(x.createdAt)}</td><td>${esc(x.type||"—")}</td><td>${esc(x.reference||x.bookingId||"—")}</td><td>${esc(x.description||"—")}</td><td>${money(x.amount)}</td></tr>`).join("")}</tbody></table></div>${rows.length?"":'<div class="pd-empty">No ledger entries found.</div>'}</div><div class="pd-note">Ledger entries are read-only in this release; no payment is collected or marked paid here.</div>`;
}
async function logout(){try{await authApi?.signOut(window.eParcelFirebase.auth);}finally{activeUser=null;activeProfile=null;activeRole=null;loginView();}}
if(modal&&box){loginView();window.addEventListener("eparcel-firebase-ready",()=>console.info("eParcel Firebase ready."));}
