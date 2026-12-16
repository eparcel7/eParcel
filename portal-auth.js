import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
const modal=$("loginModal"),box=modal?.querySelector(".modalbox");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>"₹"+Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const date=v=>v?new Date(v).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"—";
const roles={super_admin:"Super Admin",franchise:"Franchise",customer:"Customer",sales_executive:"Sales Executive"};
let user=null,profile=null,mode="phone",phonePicker=null,authDigits="",pendingName="",pendingPin="";
function msg(el,s,bad=false){if(!el)return;el.hidden=false;el.textContent=s;el.style.color=bad?"#a32616":"#236b35";}
function phone(){return (phonePicker?.getNumber?.()||$("authPhone")?.value||"").replace(/\D/g,"");}
function authShell(){return '<button class="close" id="authClose">×</button><div class="eyebrow">eParcel secure portal</div><h2>WELCOME TO ePARCEL</h2>';}
function renderAuth(){
 if(!box)return;
 box.className="modalbox portal-box";
 let body="";
 if(mode==="phone"){
  body='<p class="muted">ENTER YOUR MOBILE NUMBER TO CONTINUE.</p><form id="authForm"><div class="field"><label>MOBILE NUMBER</label><input id="authPhone" type="tel" value="" required autocomplete="tel"></div><p id="authMessage" style="min-height:22px;font-size:13px"></p><button class="btn dark" id="authSubmit" style="width:100%">CONTINUE</button></form>';
 }else if(mode==="login"){
  body='<p class="muted">WELCOME BACK. ENTER YOUR 6-DIGIT MPIN.</p><form id="authForm"><div class="field"><label>MOBILE NUMBER</label><input value="'+esc("+"+authDigits)+'" disabled></div><div class="field"><label>MPIN</label><input id="authPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="current-password" required></div><p id="authMessage" style="min-height:22px;font-size:13px"></p><button class="btn dark" id="authSubmit" style="width:100%">LOGIN TO DASHBOARD</button></form><button class="auth-tab" id="forgotPin" type="button">FORGOT MPIN? CONTACT ADMIN</button><button class="auth-tab" id="backPhone" type="button">CHANGE NUMBER</button>';
 }else if(mode==="new"){
  body='<p class="muted">NEW CUSTOMER? CREATE YOUR ACCOUNT.</p><form id="authForm"><div class="field"><label>MOBILE NUMBER</label><input value="'+esc("+"+authDigits)+'" disabled></div><div class="field"><label>YOUR NAME</label><input id="authName" maxlength="80" required autocomplete="name"></div><div class="field"><label>CREATE 6-DIGIT MPIN</label><input id="authPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="new-password"></div><div class="field"><label>CONFIRM MPIN</label><input id="authConfirm" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="new-password"></div><p id="authMessage" style="min-height:22px;font-size:13px"></p><button class="btn dark" id="authSubmit" style="width:100%">VERIFY NUMBER & CREATE ACCOUNT</button></form><button class="auth-tab" id="backPhone" type="button">CHANGE NUMBER</button><div class="notice">MOBILE OTP VERIFICATION IS REQUIRED TO PROTECT YOUR ACCOUNT.</div>';
 }else{
  body='<p class="muted">ENTER THE SMS OTP SENT TO '+esc("+"+authDigits)+'.</p><form id="authForm"><div class="field"><label>6-DIGIT OTP</label><input id="authOtp" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="one-time-code"></div><p id="authMessage" style="min-height:22px;font-size:13px"></p><button class="btn dark" id="authSubmit" style="width:100%">VERIFY & OPEN DASHBOARD</button></form><button class="auth-tab" id="backPhone" type="button">CANCEL</button>';
 }
 box.innerHTML=authShell()+body;
 $("authClose").onclick=()=>modal.classList.remove("show");
 $("backPhone")?.addEventListener("click",()=>{mode="phone";renderAuth();});
 $("forgotPin")?.addEventListener("click",()=>msg($("authMessage"),"FOR MPIN RESET, CONTACT ePARCEL ADMIN: +91 8128558182."));
 if(mode==="phone"){
  phonePicker=window.intlTelInput?window.intlTelInput($("authPhone"),{initialCountry:"in",separateDialCode:true,nationalMode:false,preferredCountries:["in","ae","gb","us","ca","au"]}):null;
  if(authDigits)phonePicker?.setNumber("+"+authDigits);
  $("authForm").onsubmit=phoneContinue;
 }else if(mode==="login")$("authForm").onsubmit=existingLogin;
 else if(mode==="new")$("authForm").onsubmit=beginSignup;
 else $("authForm").onsubmit=verifySignup;
}
async function phoneContinue(e){
 e.preventDefault();authDigits=phone();const el=$("authMessage"),btn=$("authSubmit");
 if(authDigits.length<10||authDigits.length>15)return msg(el,"ENTER A VALID MOBILE NUMBER WITH COUNTRY CODE.",true);
 btn.disabled=true;
 try{
  const {data,error}=await supabase.rpc("phone_account_exists",{p_phone:"+"+authDigits});
  if(error)throw error;
  mode=data? "login":"new";renderAuth();
 }catch(err){msg(el,err.message||"COULD NOT CHECK THIS NUMBER.",true);}
 finally{if($("authSubmit"))$("authSubmit").disabled=false;}
}
async function existingLogin(e){
 e.preventDefault();const pin=$("authPin").value,el=$("authMessage"),btn=$("authSubmit");
 if(!/^\d{6}$/.test(pin))return msg(el,"MPIN MUST BE EXACTLY 6 DIGITS.",true);
 btn.disabled=true;
 try{
  let result=await supabase.auth.signInWithPassword({phone:"+"+authDigits,password:pin});
  if(result.error)result=await supabase.auth.signInWithPassword({email:authDigits+"@login.eparcel.invalid",password:pin});
  if(result.error)throw result.error;
  const {data:p,error:pe}=await supabase.from("profiles").select("*").eq("id",result.data.user.id).single();if(pe)throw pe;
  if(!p.active||!roles[p.role]){await supabase.auth.signOut();throw Error("ACCOUNT INACTIVE. PLEASE CONTACT ADMIN.");}
  user=result.data.user;profile=p;await dashboard();
 }catch(err){msg(el,err.message||"LOGIN FAILED.",true);}
 finally{if($("authSubmit"))$("authSubmit").disabled=false;}
}
async function beginSignup(e){
 e.preventDefault();const name=$("authName").value.trim().toUpperCase(),pin=$("authPin").value,confirm=$("authConfirm").value,el=$("authMessage"),btn=$("authSubmit");
 if(name.length<2)return msg(el,"PLEASE ENTER YOUR NAME.",true);
 if(!/^\d{6}$/.test(pin))return msg(el,"MPIN MUST BE EXACTLY 6 DIGITS.",true);
 if(pin!==confirm)return msg(el,"MPIN DOES NOT MATCH.",true);
 pendingName=name;pendingPin=pin;btn.disabled=true;
 try{
  const {error}=await supabase.auth.signInWithOtp({phone:"+"+authDigits,options:{shouldCreateUser:true,data:{display_name:pendingName}}});
  if(error)throw error;
  mode="otp";renderAuth();
 }catch(err){msg(el,"OTP COULD NOT BE SENT. ENABLE SUPABASE PHONE AUTH AND CONFIGURE AN SMS PROVIDER. "+(err.message||""),true);}
 finally{if($("authSubmit"))$("authSubmit").disabled=false;}
}
async function verifySignup(e){
 e.preventDefault();const token=$("authOtp").value,el=$("authMessage"),btn=$("authSubmit");
 if(!/^\d{6}$/.test(token))return msg(el,"ENTER THE 6-DIGIT OTP.",true);
 btn.disabled=true;
 try{
  const {data,error}=await supabase.auth.verifyOtp({phone:"+"+authDigits,token,type:"sms"});if(error)throw error;
  const {data:u,error:ue}=await supabase.auth.updateUser({password:pendingPin,data:{display_name:pendingName,phone:"+"+authDigits}});if(ue)throw ue;
  const {error:ae}=await supabase.rpc("activate_verified_phone_profile",{p_display_name:pendingName});if(ae)throw ae;
  const {data:p,error:pe}=await supabase.from("profiles").select("*").eq("id",u.user.id).single();if(pe)throw pe;
  if(!p.active||!roles[p.role])throw Error("ACCOUNT IS NOT ACTIVE. CONTACT ADMIN.");
  user=u.user;profile=p;pendingPin="";await dashboard();
 }catch(err){msg(el,err.message||"VERIFICATION FAILED.",true);}
 finally{if($("authSubmit"))$("authSubmit").disabled=false;}
}
function logout(){supabase.auth.signOut().finally(()=>{user=null;profile=null;mode="phone";authDigits="";renderAuth();modal.classList.add("show");});}
function table(head,rows){if(!rows.length)return '<div class="pd-empty">No records yet.</div>';return '<div class="pd-table-wrap"><table class="pd-table"><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';}
function tr(cells){return '<tr>'+cells.map(x=>'<td>'+(x??"—")+'</td>').join("")+'</tr>';}
function heading(h,s){return '<div class="pd-title"><div><h2>'+h+'</h2><div class="pd-muted">'+s+'</div></div></div>';}
function field(label,name,type="text",required=true){return '<div class="field"><label>'+label+'</label><input name="'+name+'" type="'+type+'" '+(required?"required":"")+'></div>';}
async function dashboard(){
 const all=["overview","enquiries","bookings","tracking","users","rates","franchises","customers","support","ledger","settings","addresses"];
 const allowed=profile.role==="super_admin"?all:profile.role==="franchise"?["overview","bookings","tracking","customers","support","ledger"]:profile.role==="sales_executive"?["overview","bookings","tracking","support"]:["overview","bookings","tracking","addresses","support","ledger"];
 box.className="modalbox portal-box portal-dashboard";
 box.innerHTML='<style>.portal-dashboard{max-width:1180px!important;width:min(1180px,96vw)!important;padding:0!important;overflow:hidden!important}.pd-head{display:flex;justify-content:space-between;align-items:center;background:#171717;color:white;padding:16px 20px;gap:10px}.pd-head small{display:block;color:#ffc800}.pd-layout{display:grid;grid-template-columns:195px 1fr;max-height:calc(90vh - 60px);min-height:600px}.pd-side{background:#f4f4f1;padding:12px;overflow:auto}.pd-nav{display:block;width:100%;text-align:left;padding:11px;border:0;border-radius:9px;background:none;font-weight:750;cursor:pointer}.pd-nav.active{background:#ffe58a}.pd-main{padding:20px;overflow:auto;background:#fafaf8}.pd-title{margin-bottom:16px}.pd-title h2{margin:0 0 4px}.pd-muted{color:#777;font-size:12px}.pd-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.pd-card{background:white;border:1px solid #e8e8e8;border-radius:13px;padding:14px;margin:10px 0}.pd-card strong{display:block;font-size:25px}.pd-table-wrap{overflow:auto;border:1px solid #eee;border-radius:12px;background:white}.pd-table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}.pd-table th,.pd-table td{padding:11px;border-bottom:1px solid #eee;text-align:left}.pd-table th{background:#f5f5f2}.pd-form{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:15px;background:white;border:1px solid #eee;border-radius:12px;margin-bottom:14px}.pd-form .field{margin:0}.pd-form input,.pd-form select,.pd-form textarea{width:100%;padding:10px;border:1px solid #ddd;border-radius:8px}.pd-form .wide{grid-column:1/-1}.pd-btn{background:#171717;color:white;border:0;border-radius:8px;padding:10px 13px;font-weight:800;cursor:pointer}.pd-btn.alt{background:#ffc800;color:#171717}.pd-note{background:#fff4cc;border:1px solid #efd16a;padding:12px;border-radius:10px;font-size:12px;margin:12px 0}.pd-empty{text-align:center;color:#777;padding:24px}@media(max-width:700px){.pd-layout{grid-template-columns:1fr}.pd-side{display:flex;gap:4px}.pd-nav{white-space:nowrap;width:auto}.pd-main{padding:12px}.pd-grid{grid-template-columns:1fr 1fr}.pd-form{grid-template-columns:1fr}.pd-form .wide{grid-column:auto}}</style><div class="pd-head"><div><small>INTERNATIONAL COURIER SERVICES</small><b>ePARCEL PORTAL</b></div><div>'+esc(profile.display_name)+' · '+roles[profile.role]+'</div><button class="btn light" id="pdLogout">Logout</button></div><div class="pd-layout"><aside class="pd-side">'+allowed.map(p=>'<button class="pd-nav" data-page="'+p+'">'+p.toUpperCase()+'</button>').join("")+'</aside><main class="pd-main" id="pdContent"></main></div>';
 $("pdLogout").onclick=logout;
 box.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{box.querySelectorAll(".pd-nav").forEach(x=>x.classList.toggle("active",x===b));loadPage(b.dataset.page);});
 modal.classList.add("show");await loadPage("overview");
}
async function rows(tableName,filter){let q=supabase.from(tableName).select("*");if(filter)q=filter(q);const {data,error}=await q.order("created_at",{ascending:false}).limit(200);if(error)throw error;return data||[];}
async function loadPage(page){
 const host=$("pdContent");host.innerHTML="Loading…";
 try{
 if(page==="overview"){
  const b=await rows("bookings",q=>profile.role==="super_admin"?q:q.eq(profile.role==="customer"?"customer_uid":profile.role==="franchise"?"branch_id":"sales_uid",profile.role==="franchise"?profile.franchise_id:user.id));
  const e=profile.role==="super_admin"?await rows("public_enquiries"):[];host.innerHTML=heading("Overview","eParcel business dashboard")+'<div class="pd-grid"><div class="pd-card">Bookings<strong>'+b.length+'</strong></div><div class="pd-card">In progress<strong>'+b.filter(x=>!["Delivered","Cancelled"].includes(x.status)).length+'</strong></div><div class="pd-card">Delivered<strong>'+b.filter(x=>x.status==="Delivered").length+'</strong></div><div class="pd-card">New enquiries<strong>'+e.filter(x=>x.status==="New").length+'</strong></div></div>'+table(["AWB","Shipper","Destination","Status","Date"],b.slice(0,10).map(x=>tr([esc(x.awb||x.id),esc(x.shipper_name),esc(x.destination_country),esc(x.status),date(x.created_at)])))+'<div class="pd-note">Website enquiries are stored in Supabase. No old booking records were assumed or fabricated.</div>';
 }else if(page==="enquiries"){
  if(profile.role!=="super_admin")throw Error("Admin only.");const a=await rows("public_enquiries");
  host.innerHTML=heading("Booking enquiries","New public website requests")+table(["Reference","Name","Phone","Destination","Weight","Details","Status","Action"],a.map(x=>tr([esc(x.reference_code),esc(x.name),esc(x.phone),esc(x.destination_country),esc(x.weight_kg||"—"),esc(x.parcel_details||"—"),esc(x.status),x.status==="Converted"?"Done":'<button class="pd-btn alt" data-convert="'+x.id+'">Create booking</button>'])));
  host.querySelectorAll("[data-convert]").forEach(btn=>btn.onclick=async()=>{btn.disabled=true;try{const x=a.find(y=>y.id===btn.dataset.convert);const {data:b,error}=await supabase.from("bookings").insert({shipper_name:x.name,shipper_mobile:x.phone,destination_country:x.destination_country,weight_kg:x.weight_kg,parcel_details:x.parcel_details,status:"Booked",created_by:user.id}).select().single();if(error)throw error;const {error:ue}=await supabase.from("public_enquiries").update({status:"Converted",converted_booking_id:b.id}).eq("id",x.id);if(ue)throw ue;await loadPage("enquiries");}catch(err){alert(err.message);btn.disabled=false;}});
 }else if(page==="bookings"||page==="tracking"){
  let q=supabase.from("bookings").select("*");if(profile.role==="customer")q=q.eq("customer_uid",user.id);if(profile.role==="franchise")q=q.eq("branch_id",profile.franchise_id);if(profile.role==="sales_executive")q=q.eq("sales_uid",user.id);const {data:a,error}=await q.order("created_at",{ascending:false}).limit(200);if(error)throw error;
  host.innerHTML=heading(page==="bookings"?"Bookings":"Shipment tracking",page==="tracking"?"Manual shipment status updates":"Shipment records")+(page==="tracking"&&profile.role==="super_admin"?'<form id="scanForm" class="pd-form">'+field("AWB","awb")+'<div class="field"><label>Status</label><select name="status"><option>Booked</option><option>Picked Up</option><option>In Transit</option><option>Customs Clearance</option><option>Out for Delivery</option><option>Delivered</option><option>On Hold</option><option>Exception</option></select></div>'+field("Location","location")+'<div class="field wide"><label>Update note</label><input name="description"></div><div class="wide"><button class="pd-btn">Save tracking update</button></div></form>':'')+table(["AWB","Shipper","Mobile","Destination","Weight","Status","Current location","Date"],a.map(x=>tr([esc(x.awb||"—"),esc(x.shipper_name),esc(x.shipper_mobile),esc(x.destination_country),esc(x.weight_kg||"—"),esc(x.status),esc(x.current_location||"—"),date(x.created_at)])));
  if($("scanForm"))$("scanForm").onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget),b=a.find(x=>x.awb===String(f.get("awb")).trim());if(!b)return alert("AWB not found.");const status=String(f.get("status")),location=String(f.get("location")),description=String(f.get("description"));const {error:ue}=await supabase.from("bookings").update({status,current_location:location,updated_at:new Date().toISOString()}).eq("id",b.id);if(ue)return alert(ue.message);const {error:te}=await supabase.from("tracking_events").insert({booking_id:b.id,awb:b.awb,customer_uid:b.customer_uid,branch_id:b.branch_id,sales_uid:b.sales_uid,status,location,description,created_by:user.id});if(te)return alert(te.message);alert("Tracking update saved.");await loadPage("tracking");};
 }else if(page==="users"){
  if(profile.role!=="super_admin")throw Error("Admin only.");const {data:a,error}=await supabase.from("profiles").select("*").order("created_at",{ascending:false});if(error)throw error;const branches=await rows("franchises");
  host.innerHTML=heading("Users & roles","Assign Customer / Franchise access. Super Admin is locked to the owner's verified number.")+table(["Name","Phone","Role","Franchise","Active","Action"],a.map(x=>tr([esc(x.display_name),esc(x.phone),'<select data-role="'+x.id+'">'+Object.entries(roles).map(([k,v])=>'<option value="'+k+'" '+(x.role===k?"selected":"")+'>'+v+'</option>').join("")+'</select>','<select data-franchise="'+x.id+'"><option value="">No franchise</option>'+branches.map(b=>'<option value="'+esc(b.id)+'" '+(x.franchise_id===b.id?"selected":"")+'>'+esc(b.name)+'</option>').join("")+'</select>',x.active?"Yes":"No",'<button class="pd-btn alt" data-save="'+x.id+'">Save / activate</button>'])));
  host.querySelectorAll("[data-save]").forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.save,role=host.querySelector('[data-role="'+id+'"]').value,franchiseId=host.querySelector('[data-franchise="'+id+'"]').value;if(role==="franchise"&&!franchiseId)return alert("Select a franchise branch first.");const {error:ue}=await supabase.from("profiles").update({role,franchise_id:role==="franchise"?franchiseId:null,active:true,updated_at:new Date().toISOString()}).eq("id",id);if(ue)alert(ue.message);else await loadPage("users");});
 }else if(page==="rates"){
  if(profile.role!=="super_admin")throw Error("Admin only.");const a=await rows("rate_master");host.innerHTML=heading("Rate master","Add actual rates; no sample pricing is preloaded")+'<form id="rateForm" class="pd-form">'+field("Country","country")+field("Carrier","carrier")+'<div class="field"><label>Min KG</label><input name="min_kg" type="number" min="0" step=".1" required></div><div class="field"><label>Max KG</label><input name="max_kg" type="number" min=".1" step=".1" required></div>'+field("Rate ₹","rate","number")+'<div class="wide"><button class="pd-btn">Add rate</button></div></form>'+table(["Country","Carrier","Weight","Rate","Active"],a.map(x=>tr([esc(x.country),esc(x.carrier),x.min_kg+"–"+x.max_kg+" kg",money(x.rate),x.active?"Yes":"No"])));$("rateForm").onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);const {error:ie}=await supabase.from("rate_master").insert({country:f.get("country"),carrier:f.get("carrier"),min_kg:Number(f.get("min_kg")),max_kg:Number(f.get("max_kg")),rate:Number(f.get("rate")),active:true});if(ie)alert(ie.message);else await loadPage("rates");};
 }else if(page==="franchises"){
  if(profile.role!=="super_admin")throw Error("Admin only.");const a=await rows("franchises");host.innerHTML=heading("Franchises","Create branch records")+'<form id="branchForm" class="pd-form">'+field("Name","name")+field("Phone","phone","tel")+'<div class="field wide"><label>Address</label><input name="address"></div><div class="wide"><button class="pd-btn">Add franchise</button></div></form>'+table(["Name","Phone","Address"],a.map(x=>tr([esc(x.name),esc(x.phone),esc(x.address)])));$("branchForm").onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);const {error:ie}=await supabase.from("franchises").insert({name:f.get("name"),phone:f.get("phone"),address:f.get("address")});if(ie)alert(ie.message);else await loadPage("franchises");};
 }else if(page==="customers"){
  const a=await rows("customers",q=>profile.role==="franchise"?q.eq("franchise_id",profile.franchise_id):q);host.innerHTML=heading("Customers","Customer directory")+table(["Name","Mobile","Email"],a.map(x=>tr([esc(x.name),esc(x.mobile),esc(x.email)])));
 }else if(page==="support"){
  const a=await rows("support_tickets",q=>profile.role==="super_admin"?q:q.eq("owner_uid",user.id));host.innerHTML=heading("Support tickets","Create support requests")+ '<form id="ticketForm" class="pd-form">'+field("AWB (optional)","awb","text",false)+field("Issue type","type")+'<div class="field wide"><label>Message</label><textarea name="message" required></textarea></div><div class="wide"><button class="pd-btn">Create ticket</button></div></form>'+table(["AWB","Type","Message","Status"],a.map(x=>tr([esc(x.awb),esc(x.type),esc(x.message),esc(x.status)])));$("ticketForm").onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);const {error:ie}=await supabase.from("support_tickets").insert({owner_uid:user.id,customer_uid:profile.role==="customer"?user.id:null,awb:f.get("awb"),type:f.get("type"),message:f.get("message")});if(ie)alert(ie.message);else await loadPage("support");};
 }else if(page==="ledger"){
  const a=await rows("ledger_entries",q=>profile.role==="customer"?q.eq("customer_uid",user.id):profile.role==="franchise"?q.eq("franchise_id",profile.franchise_id):q);host.innerHTML=heading("Ledger","Read-only account entries")+table(["Date","Type","Reference","Description","Amount"],a.map(x=>tr([date(x.created_at),esc(x.type),esc(x.reference),esc(x.description),money(x.amount)])));
 }else if(page==="settings"){
  if(profile.role!=="super_admin")throw Error("Admin only.");const {data:s}=await supabase.from("portal_settings").select("*").eq("id","main").maybeSingle();host.innerHTML=heading("Settings","Business details")+'<form id="settingsForm" class="pd-form">'+field("Business name","business_name")+field("Support phone","support_phone")+field("Brand colour","brand_colour")+field("Currency","currency")+'<div class="wide"><button class="pd-btn">Save settings</button></div></form>';const f=$("settingsForm");f.elements.business_name.value=s?.business_name||"eParcel";f.elements.support_phone.value=s?.support_phone||"9033525527";f.elements.brand_colour.value=s?.brand_colour||"#FFC800";f.elements.currency.value=s?.currency||"INR";f.onsubmit=async ev=>{ev.preventDefault();const v=new FormData(f);const {error:ue}=await supabase.from("portal_settings").upsert({id:"main",business_name:v.get("business_name"),support_phone:v.get("support_phone"),brand_colour:v.get("brand_colour"),currency:v.get("currency")});if(ue)alert(ue.message);else alert("Saved.");};
 }else if(page==="addresses"){
  const a=await rows("addresses",q=>q.eq("owner_uid",user.id));host.innerHTML=heading("Address book","Save shipper and receiver details")+table(["Type","Name","Phone","City","Address"],a.map(x=>tr([esc(x.type),esc(x.name),esc(x.phone),esc(x.city),esc(x.address)])));
 }
 }catch(err){host.innerHTML='<div class="pd-note">'+esc(err.message||err)+'</div>';}
}
function publicForms(){
 const form=$("bookingForm");if(form)form.onsubmit=async e=>{e.preventDefault();if(!$("destinationCountry").value)return alert("Please select a destination country.");const b=form.querySelector("button[type=submit]");b.disabled=true;b.textContent="Submitting…";try{const {data,error}=await supabase.rpc("submit_public_enquiry",{p_name:$("customerName").value.trim(),p_phone:$("customerPhone").value.trim(),p_country:$("destinationCountry").value.toUpperCase(),p_weight:$("weight").value?Number($("weight").value):null,p_details:$("parcelInfo").value.trim()});if(error)throw error;let out=$("bookingFeedback");if(!out){out=document.createElement("div");out.id="bookingFeedback";out.className="notice";form.after(out);}msg(out,"Request saved. Your reference number is "+data+". eParcel team will contact you.");form.reset();}catch(err){alert(err.message);}finally{b.disabled=false;b.textContent="Save booking request";}};
 const track=$("trackBtn");if(track)track.onclick=async()=>{const awb=$("trackNo").value.trim(),out=$("trackMessage");out.style.display="block";if(!awb)return msg(out,"Enter AWB number.",true);track.disabled=true;try{const {data,error}=await supabase.rpc("track_shipment",{p_awb:awb});if(error)throw error;if(!data?.found)return msg(out,"Shipment not found. Check AWB and try again.",true);out.innerHTML="<b>"+esc(data.awb)+"</b> · "+esc(data.status)+"<p>Destination: "+esc(data.destination_country)+"<br>Current location: "+esc(data.current_location||"Awaiting update")+"</p><ol>"+(data.events||[]).map(x=>"<li><b>"+esc(x.status)+"</b> — "+esc(x.location)+"<br>"+esc(x.description)+" · "+date(x.created_at)+"</li>").join("")+"</ol>";}catch(err){msg(out,err.message,true);}finally{track.disabled=false;}};
 const calc=$("calcBtn");if(calc)calc.onclick=async()=>{const country=$("calcCountry").value,weight=Number($("calcWeight").value),out=$("calcResult");out.style.display="block";if(!country||weight<=0)return msg(out,"Select country and enter a valid weight.",true);calc.disabled=true;try{const {data,error}=await supabase.rpc("get_public_rates",{p_country:country,p_weight:weight});if(error)throw error;out.innerHTML=data?.length?data.map(x=>"<p>"+esc(x.carrier)+": <b>"+money(x.quoted_rate)+"</b></p>").join(""):"No active rate for this destination/weight. Contact eParcel for a quote.";}catch(err){msg(out,err.message,true);}finally{calc.disabled=false;}};
}
if(modal&&box){renderAuth();const upperStyle=document.createElement("style");upperStyle.textContent="input:not([type=email]):not([type=tel]):not([type=password]):not([type=number]):not([type=url]),textarea{text-transform:uppercase}";document.head.appendChild(upperStyle);document.addEventListener("input",e=>{const t=e.target;if(t instanceof HTMLInputElement||t instanceof HTMLTextAreaElement){if(!["password","email","tel","number","url"].includes(t.type))t.value=t.value.toUpperCase();}},true);$("loginBtn")?.addEventListener("click",()=>{mode="phone";authDigits="";renderAuth();modal.classList.add("show");});$("closeModal")?.addEventListener("click",()=>modal.classList.remove("show"));publicForms();supabase.auth.getSession().then(async({data})=>{if(data.session){user=data.session.user;const {data:p}=await supabase.from("profiles").select("*").eq("id",user.id).maybeSingle();if(p?.active&&roles[p.role]){profile=p;await dashboard();}}});}
