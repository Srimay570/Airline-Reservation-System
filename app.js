const $ = (id) => document.getElementById(id);
let selectedFlight = null;
let selectedSeats = [];
let currentSeats = [];
let toastTimer;
const today = new Date();
$("date").value = new Date(today.getTime() - today.getTimezoneOffset()*60000).toISOString().slice(0,10);
function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
}
function money(value) { return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value); }
function dateTime(value) {
  return new Date(value).toLocaleString("en-IN",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
}
async function api(url, options={}) {
  const response = await fetch(url,{headers:{"Content-Type":"application/json",...(options.headers||{})},...options});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
$("searchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("results").innerHTML = '<div class="empty-state">Finding available flights…</div>';
  const params = new URLSearchParams({from:$("from").value,to:$("to").value,date:$("date").value,passengers:$("passengers").value});
  try {
    const flights = await api(`/api/flights?${params}`);
    if(!flights.length){$("results").innerHTML='<div class="empty-state">No flights found for this route and date. Try another date or destination.</div>';return;}
    $("results").innerHTML = `<div class="results-heading"><h3>${flights.length} flight${flights.length===1?"":"s"} found</h3><span class="section-note">SELECT A FLIGHT TO CONTINUE</span></div>`+
      flights.map(f=>`<article class="flight-card">
        <div><div class="airline-name">${escapeHtml(f.airline)}</div><div class="flight-number">${escapeHtml(f.flight_number)} · ${escapeHtml(f.duration)}</div></div>
        <div class="route"><div><strong>${escapeHtml(f.origin_code)}</strong><small>${dateTime(f.departure)}</small></div><div class="route-line"></div><div><strong>${escapeHtml(f.destination_code)}</strong><small>${dateTime(f.arrival)}</small></div></div>
        <div class="fare"><strong>${money(4200)}</strong><small>${f.available_seats} seats available · from</small></div>
        <button class="select-flight" data-flight="${f.id}">Choose flight →</button>
      </article>`).join("");
    document.querySelectorAll("[data-flight]").forEach(btn=>btn.addEventListener("click",()=>openSeats(flights.find(f=>String(f.id)===btn.dataset.flight))));
  } catch(error){$("results").innerHTML=`<div class="empty-state">${escapeHtml(error.message)} Make sure the database has been initialized.</div>`;}
});
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function openSeats(flight){
  selectedFlight=flight;selectedSeats=[];
  try{
    currentSeats=await api(`/api/flights/${flight.id}/seats`);
    renderSeatModal();
    $("bookingModal").classList.remove("hidden");
  }catch(e){toast(e.message);}
}
function renderSeatModal(){
  $("modalContent").innerHTML=`<p class="section-note">${escapeHtml(selectedFlight.airline)} · ${escapeHtml(selectedFlight.flight_number)} · ${escapeHtml(selectedFlight.origin)} to ${escapeHtml(selectedFlight.destination)}</p>
    <div class="seat-legend"><span><i class="legend-dot"></i> Available</span><span><i class="legend-dot chosen"></i> Selected</span><span><i class="legend-dot taken"></i> Booked</span></div>
    <div class="seat-map">${currentSeats.map((s,i)=>`${i%6===3?'<span></span>':''}<button class="seat ${s.is_booked?'booked':''} ${selectedSeats.includes(s.id)?'selected':''}" data-seat="${s.id}" ${s.is_booked?'disabled':''} title="${s.seat_class} · ${money(s.price)}">${s.seat_number}</button>`).join("")}</div>
    <p style="text-align:center;font-size:12px;color:#718087">Selected: <strong>${selectedSeats.length}</strong> · Total: <strong>${money(currentSeats.filter(s=>selectedSeats.includes(s.id)).reduce((a,s)=>a+Number(s.price),0))}</strong></p>
    <button class="primary-btn" id="continuePassenger" style="width:100%" ${selectedSeats.length?'':'disabled'}>Continue to passenger details →</button>`;
  document.querySelectorAll("[data-seat]").forEach(btn=>btn.addEventListener("click",()=>{
    const id=Number(btn.dataset.seat),max=Number($("passengers").value);
    if(selectedSeats.includes(id))selectedSeats=selectedSeats.filter(x=>x!==id);
    else if(selectedSeats.length<max)selectedSeats.push(id);
    else toast(`You can select up to ${max} seat(s).`);
    renderSeatModal();
  }));
  $("continuePassenger").addEventListener("click",renderPassengerForm);
}
function renderPassengerForm(){
  const total=currentSeats.filter(s=>selectedSeats.includes(s.id)).reduce((a,s)=>a+Number(s.price),0);
  $("modalContent").innerHTML=`<p class="section-note">FLIGHT ${escapeHtml(selectedFlight.flight_number)} · ${selectedSeats.length} SEAT(S) · TOTAL ${money(total)}</p>
  <form class="passenger-form" id="passengerForm">
    <label>FULL NAME<input name="fullName" placeholder="As on government ID" required maxlength="150"></label>
    <label>EMAIL ADDRESS<input name="email" type="email" placeholder="name@example.com" required maxlength="200"></label>
    <label>PHONE NUMBER<input name="phone" type="tel" placeholder="10-digit mobile number" required maxlength="30"></label>
    <label>PAYMENT METHOD<select name="paymentMethod"><option>Demo Card</option><option>UPI (Demo)</option><option>Net Banking (Demo)</option></select></label>
    <p style="grid-column:1/-1;font-size:11px;color:#87938f;line-height:1.6">Demo payment only. No real card, UPI or bank details are collected and no real money is charged.</p>
    <button class="primary-btn" type="submit">Pay ${money(total)} & confirm booking →</button>
  </form>`;
  $("passengerForm").addEventListener("submit",submitBooking);
}
async function submitBooking(event){
  event.preventDefault();const form=new FormData(event.currentTarget);
  const passenger=Object.fromEntries(form.entries());
  const button=event.currentTarget.querySelector("button");button.disabled=true;button.textContent="Processing demo payment…";
  try{
    const result=await api("/api/bookings",{method:"POST",body:JSON.stringify({flightId:selectedFlight.id,seatIds:selectedSeats,passenger,paymentMethod:passenger.paymentMethod})});
    const b=result.booking;
    $("modalContent").innerHTML=`<div class="ticket"><div class="eyebrow">BOOKING CONFIRMED · E-TICKET</div><h3>You're ready to fly.</h3><p>Your demo payment was successful. Keep this booking reference safe.</p>
      <div class="ticket-grid"><div><span>BOOKING REFERENCE / PNR</span><strong style="font-size:20px;color:#0d7775">${escapeHtml(b.pnr)}</strong></div><div><span>PASSENGER</span><strong>${escapeHtml(b.passenger_name)}</strong></div>
      <div><span>FLIGHT</span><strong>${escapeHtml(selectedFlight.flight_number)}</strong></div><div><span>ROUTE</span><strong>${escapeHtml(selectedFlight.origin_code)} → ${escapeHtml(selectedFlight.destination_code)}</strong></div>
      <div><span>SEATS</span><strong>${selectedSeats.map(id=>currentSeats.find(s=>s.id===id)?.seat_number).join(", ")}</strong></div><div><span>TOTAL PAID (DEMO)</span><strong>${money(b.total_amount)}</strong></div></div>
      <p class="status">● CONFIRMED · PAYMENT: DEMO SUCCESS</p></div><button class="outline-btn" id="doneBooking" style="margin-top:15px">Done</button>`;
    $("doneBooking").addEventListener("click",()=>{$("bookingModal").classList.add("hidden");$("searchForm").requestSubmit();});
    toast(`Booking confirmed. Your PNR is ${b.pnr}`);
  }catch(e){toast(e.message);button.disabled=false;button.textContent="Try again";}
}
$("closeModal").addEventListener("click",()=>$("bookingModal").classList.add("hidden"));
$("bookingModal").addEventListener("click",e=>{if(e.target===$("bookingModal"))$("bookingModal").classList.add("hidden");});
$("pnrForm").addEventListener("submit",async e=>{
  e.preventDefault();const box=$("manageResult");box.innerHTML='<div class="manage-output">Looking up booking…</div>';
  try{const b=await api(`/api/bookings/${encodeURIComponent($("pnrInput").value.trim())}`);
    box.innerHTML=bookingMarkup(b,true);
    const cancel=$("cancelBooking");if(cancel)cancel.addEventListener("click",async()=>{if(!confirm("Cancel this booking?"))return;try{const r=await api(`/api/bookings/${encodeURIComponent(b.pnr)}/cancel`,{method:"POST"});toast(r.message);$("pnrForm").requestSubmit();}catch(err){toast(err.message);}});
  }catch(err){box.innerHTML=`<div class="manage-output">${escapeHtml(err.message)}</div>`;}
});
$("emailForm").addEventListener("submit",async e=>{
  e.preventDefault();const box=$("manageResult");box.innerHTML='<div class="manage-output">Loading bookings…</div>';
  try{const list=await api(`/api/bookings?email=${encodeURIComponent($("emailInput").value.trim())}`);
    box.innerHTML=list.length?list.map(b=>bookingMarkup(b,false)).join(""):'<div class="manage-output">No bookings found for that email address.</div>';
  }catch(err){box.innerHTML=`<div class="manage-output">${escapeHtml(err.message)}</div>`;}
});
function bookingMarkup(b,showCancel){
  return `<div class="manage-output"><strong>${escapeHtml(b.pnr)}</strong> · <span class="${b.booking_status==='CONFIRMED'?'status':''}">${escapeHtml(b.booking_status)}</span><br>
  ${escapeHtml(b.flight_number)} · ${escapeHtml(b.origin_code)} → ${escapeHtml(b.destination_code)} · ${dateTime(b.departure)}<br>
  Passenger: ${escapeHtml(b.passenger_name)} · Seat(s): ${(b.seats||[]).map(s=>escapeHtml(s.seat_number)).join(", ")||"—"} · ${money(b.total_amount)}
  ${showCancel&&b.booking_status==="CONFIRMED"?'<br><button class="outline-btn" id="cancelBooking" style="margin-top:12px;width:auto">Cancel booking</button>':""}</div>`;
}
