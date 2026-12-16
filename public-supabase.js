import { supabase } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const show = (el, message, error = false) => {
  if (!el) return;
  el.hidden = false;
  el.textContent = message;
  el.style.color = error ? "#a32616" : "#236b35";
};

const bookingForm = $("bookingForm");
bookingForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = bookingForm.querySelector('[type="submit"]');
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "Saving…";
  try {
    const name = $("customerName").value.trim();
    const phone = $("customerPhone").value.trim();
    const country = $("destinationCountry").value;
    const rawWeight = $("weight").value.trim();
    const weight = rawWeight ? Number(rawWeight) : null;
    const details = $("parcelInfo").value.trim();
    if (!country) throw new Error("Please select destination country.");
    if (weight !== null && (!Number.isFinite(weight) || weight <= 0 || weight > 1000)) throw new Error("Please enter a valid parcel weight.");
    const { data, error } = await supabase.rpc("submit_public_enquiry", {
      p_name: name, p_phone: phone, p_country: country, p_weight: weight, p_details: details
    });
    if (error) throw error;
    bookingForm.reset();
    $("bookingSelectedCountry").textContent = "Select destination country";
    $("bookingSelectedFlag").textContent = "🌐";
    show(bookingForm.querySelector(".booking-feedback") || (() => {
      const p = document.createElement("p"); p.className = "booking-feedback notice"; p.setAttribute("role", "status"); bookingForm.append(p); return p;
    })(), "Request saved successfully. Your reference number is " + data + ". Our team will contact you.");
  } catch (error) {
    show(bookingForm.querySelector(".booking-feedback") || (() => {
      const p = document.createElement("p"); p.className = "booking-feedback notice"; p.setAttribute("role", "alert"); bookingForm.append(p); return p;
    })(), error.message || "Could not save your request. Please try again.", true);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
});

$("calcBtn")?.addEventListener("click", async () => {
  const country = $("calcCountry").value;
  const weight = Number($("calcWeight").value);
  const result = $("calcResult");
  result.style.display = "block";
  if (!country || !Number.isFinite(weight) || weight <= 0) { result.textContent = "Choose a destination and enter a valid weight."; return; }
  result.textContent = "Checking active rates…";
  const { data, error } = await supabase.rpc("get_public_rates", { p_country: country, p_weight: weight });
  if (error) { result.textContent = "Rates are temporarily unavailable. Please contact eParcel."; return; }
  if (!data?.length) { result.textContent = "No rate is configured for this destination and weight yet. Please contact eParcel for a quote."; return; }
  result.innerHTML = "<b>Available indicative rates</b><ul>" + data.map(x => "<li>" + String(x.carrier).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])) + " — ₹" + Number(x.quoted_rate).toLocaleString("en-IN") + "</li>").join("") + "</ul><small>Final quote is confirmed by eParcel.</small>";
});

$("trackBtn")?.addEventListener("click", async () => {
  const awb = $("trackNo").value.trim();
  const host = $("trackMessage");
  if (!awb) { show(host, "Enter your tracking / AWB number.", true); return; }
  show(host, "Searching shipment…");
  const { data, error } = await supabase.rpc("track_shipment", { p_awb: awb });
  if (error) { show(host, "Tracking is temporarily unavailable. Please contact eParcel.", true); return; }
  if (!data?.found) { show(host, "No shipment found for this tracking number.", true); return; }
  const events = Array.isArray(data.events) ? data.events : [];
  host.replaceChildren();
  const title = document.createElement("b"); title.textContent = data.awb + " · " + data.status; host.append(title);
  const p = document.createElement("p"); p.textContent = "Destination: " + data.destination_country + (data.current_location ? " · Current location: " + data.current_location : ""); host.append(p);
  const list = document.createElement("ol");
  events.forEach(item => { const li = document.createElement("li"); li.textContent = [item.status, item.location, item.description, item.created_at ? new Date(item.created_at).toLocaleString("en-IN") : ""].filter(Boolean).join(" — "); list.append(li); });
  if (events.length) host.append(list);
});
