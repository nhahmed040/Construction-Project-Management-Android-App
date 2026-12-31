/* BoQ-linked Quantity Takeoff workspace */
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function itemKey(it){return String(it.id||it.no||it.desc);}
function normUnit(u){return String(u||'').trim().toLowerCase().replace(/²/g,'2').replace(/³/g,'3').replace(/[\s._-]/g,'');}
 function modeForUnit(u){u=normUnit(u);if(/^(m|meter|meters|metre|metres)$/.test(u))return 'Length';if(/^(m2|m\^2|sqm|sqmeter|squaremeter|squaremeters|squaremetre|squaremetres)$/.test(u))return 'Area';if(/^(m3|m\^3|cum|cbm|cubicmeter|cubicmeters|cubicmetre|cubicmetres)$/.test(u))return 'Volume';if(/^(kg|kilogram|kilograms)$/.test(u))return 'Weight';if(/^(pcs|pc|piece|pieces|unit|units)$/.test(u))return 'Pieces';if(/^(no|number|numbers|nr|count)$/.test(u))return 'Number';return null;}
 function unitsCompatible(a,b){var ma=modeForUnit(a),mb=modeForUnit(b);return !!ma&&ma===mb;}
var hooks={};
function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function recordsFor(p){return (p&&Array.isArray(p.takeoff)?p.takeoff:[]).filter(function(x){return x&&typeof x==='object'&&x.itemId!=null&&Number.isFinite(Number(x.qty));});}
function legacyFor(p){var key='cpm.qto.v1.'+p.id;try{if(localStorage.getItem('cpm.qto.mig.'+p.id))return[];var r=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(r)?r.filter(function(x){return x&&typeof x==='object'&&x.itemId!=null&&Number.isFinite(Number(x.qty));}):[];}catch(e){return[];}}
/* "From another BoQ item" lines (type Ref) follow the take-off total of the item they point to (plus its bar weight): qty = factor × that total, signed.
   Recomputed whenever the take-off is drawn or saved, so cartaway = 0.2 × clearing + bulk + pit + trench stays right when those items change. */
function refresh(p){if(!p||!Array.isArray(p.takeoff))return false;var recs=p.takeoff,changed=false;
 for(var pass=0;pass<4;pass++){var again=false;
  recs.forEach(function(r){if(!r||r.type!=='Ref'||r.refId==null)return;var src=0;recs.forEach(function(x){if(x!==r&&x&&String(x.itemId)===String(r.refId)&&Number.isFinite(Number(x.qty)))src+=Number(x.qty);});
   var it=null;(p.boq||[]).forEach(function(b){if(b&&itemKey(b)===String(r.refId))it=b;});var bars=window.CPBARC&&it?Number(window.CPBARC.totalFor(p,it))||0:0;
   var f=Number(r.factor);if(!Number.isFinite(f))f=1;var q=Math.round(f*(src+bars)*1e6)/1e6,v=r.deduction?-q:q;
   if(Math.abs(v-Number(r.qty))>1e-9||!Number.isFinite(Number(r.qty))){r.qty=v;again=true;changed=true;}});
  if(!again)break;}
 return changed;}
function totals(p){var map=Object.create(null);recordsFor(p).forEach(function(r){var k=String(r.itemId==null?'':r.itemId);var q=Number(r.qty);if(k&&Number.isFinite(q))map[k]=(map[k]||0)+q;});return map;}
function totalFor(p,it){if(!it)return 0;var m=totals(p);var k=itemKey(it);var bars=window.CPBARC?window.CPBARC.totalFor(p,it):0;return Number(m[k]||0)+Number(bars||0);}
function open(p,selectedId){
 if(!p||!Array.isArray(p.boq))return;
 if(!Array.isArray(p.takeoff))p.takeoff=[];
 var records=p.takeoff;
 var ov=document.createElement('div');ov.className='overlay open qtoov';ov.setAttribute('data-noguard','1');
 var modal=document.createElement('div');modal.className='modal qtomodal';
 modal.innerHTML='<div class="qtobar"><button type="button" class="setback winback" aria-label="Back">←</button><div><h2>Quantity Takeoff</h2><small>'+esc(p.name)+'</small></div><button class="qto-close">Close</button></div><div class="btnrow qto-top"><button class="primary qto-add">+ Add measurement</button><button class="qto-export">Export Excel</button><button class="qto-import">📥 Import Excel</button></div><div class="btnrow qto-prog"><button class="qto-toprog">Add new measurements to progress</button><button class="qto-legacy" hidden>Import measurements saved on this device</button></div><p class="qto-foot qto-progmsg"></p><label class="bar-payrow">Show payment <select class="qto-pay"></select></label><div class="qtoregister"><div class="qtoregisterhead"><h3>Take-off register</h3><small>BoQ order · grouped measurements · item totals</small></div><div class="qtotablewrap"><table class="qtotable qtocompact"><thead><tr><th>BoQ</th><th>N</th><th>L</th><th>W</th><th>H</th><th>Qty</th><th>Unit</th><th>Note</th><th></th></tr></thead><tbody></tbody></table></div></div><p class="qto-foot">Takeoff totals are calculated from these measurement records. Original contract BoQ quantities are not overwritten.</p>';
 ov.appendChild(modal);document.body.appendChild(ov);
 if(window.CPDrop)window.CPDrop.merge(modal,'.qto-top',['.qto-prog']);
 if(p.isDesign){['.qto-prog','.qto-progmsg','.bar-payrow'].forEach(function(c){var e=modal.querySelector(c);if(e)e.hidden=true;});var sm=modal.querySelector('.qtobar small');if(sm)sm.textContent=p.name+' \u00b7 Design documents';}
 var tbody=modal.querySelector('tbody');
 var items=p.boq.filter(function(it){return it&&it.desc&&it.unit&&!(it.type==='group'||it.type==='line'||it.type==='sum'||it.kind==='group'||it.kind==='line'||it.kind==='sum');});
 var presel=selectedId!=null?String(selectedId):'',only=presel;
 var onlyBar=document.createElement('div');onlyBar.className='btnrow qto-only';modal.insertBefore(onlyBar,modal.querySelector('.bar-payrow'));
 function drawOnly(){onlyBar.innerHTML='';onlyBar.hidden=!only;if(!only)return;var it=items.filter(function(x){return itemKey(x)===only;})[0],sp=document.createElement('span');sp.className='qto-foot';sp.textContent='Showing only: '+(it?((it.no?it.no+' ':'')+it.desc):'BoQ item');var b=document.createElement('button');b.type='button';b.textContent='Show all items';b.addEventListener('click',function(){only='';drawOnly();draw();});onlyBar.appendChild(sp);onlyBar.appendChild(b);}

var keyCounts={};items.forEach(function(it){var k=itemKey(it);keyCounts[k]=(keyCounts[k]||0)+1;});if(Object.keys(keyCounts).some(function(k){return keyCounts[k]>1;})){var warning=document.createElement('p');warning.className='qto-foot';warning.textContent='Warning: duplicate BoQ identifiers detected. Measurements may be grouped together for items sharing the same identifier.';modal.insertBefore(warning,modal.querySelector('.bar-payrow'));}
 refresh(p);
 function lockOk(r){var c=window.CPBARC&&window.CPBARC.certOf(p,r);return !c||confirm('This line is locked into '+window.CPBARC.certName(c)+'. Change it anyway?');}
 function mayWrite(){if(hooks.canWrite&&!hooks.canWrite(p)){alert('You can view the take-off but not change it.');return false;}return true;}
 function save(){try{refresh(p);if(hooks.onChange)hooks.onChange(p);return true;}catch(e){alert('Could not save takeoff records on this device.');return false;}}
 var pays=window.CPBARC?window.CPBARC.payments(p):[],paySel=modal.querySelector('.qto-pay');paySel.innerHTML='<option value="all">All payments</option>'+pays.map(function(x){return '<option value="'+x.key+'">'+esc(x.label)+'</option>';}).join('');paySel.value=window.CPBARC?window.CPBARC.defaultPay(pays):'all';paySel.addEventListener('change',function(){draw();});
 function inPay(r){var k=paySel.value;if(k==='all'||!window.CPBARC)return true;for(var i=0;i<pays.length;i++)if(pays[i].key===k)return window.CPBARC.inPayment(r,pays[i]);return true;}
 function orderedRecords(){var order=new Map();items.forEach(function(it,i){order.set(itemKey(it),i);});return records.map(function(r,ix){return{r:r,ix:ix};}).filter(function(x){return inPay(x.r)&&(!only||String(x.r.itemId)===only);}).sort(function(a,b){var ai=order.has(String(a.r.itemId))?order.get(String(a.r.itemId)):999999,bi=order.has(String(b.r.itemId))?order.get(String(b.r.itemId)):999999;return ai-bi||a.ix-b.ix;});}
 function decs(){var d=Number(p&&p.decimals);return Number.isFinite(d)?Math.min(4,Math.max(0,Math.round(d))):2;}
 function fq(n){var d=decs();return Number(n).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});}
 function fnum(n){return Number(n).toLocaleString(undefined,{maximumFractionDigits:6});}
 function draw(){refresh(p);tbody.innerHTML='';var frag=document.createDocumentFragment(),ordered=orderedRecords(),groups=new Map();
  ordered.forEach(function(x){var k=String(x.r.itemId);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);});
  groups.forEach(function(group){var sum=group.reduce(function(s,x){return s+Number(x.r.qty||0);},0),r0=group[0].r;
   var gh=document.createElement('tr');gh.className='qto-grouphead';gh.innerHTML='<td class="qto-bn">'+esc(r0.itemNo||'')+'</td><td colspan="8">'+esc(r0.desc||'BoQ item')+'</td>';frag.appendChild(gh);
   group.forEach(function(x){var r=x.r,ix=x.ix,tr=document.createElement('tr'),isRef=r.type==='Ref';tr.className=r.deduction?'qto-deduction-row':'';if(window.CBDrag)window.CBDrag.mark(tr,p,r,ix,String(r.itemId));
    var note=(isRef?'From '+(r.refNo?r.refNo+' ':'')+(r.refDesc||'')+' × '+fnum(r.factor==null?1:r.factor)+(r.note?' · ':''):'')+(r.deduction?'DEDUCTION — ':'')+(r.note||''),who=(r.date||'no date')+(r.name?' · '+r.name:'')+(r.applied?' · ✓ in progress '+r.applied:'');
    tr.innerHTML='<td></td><td>'+esc(isRef?'':(r.N||r.direct||''))+'</td><td>'+esc(r.L||'')+'</td><td>'+esc(r.W||'')+'</td><td>'+esc(r.H||'')+'</td><td class="qto-q">'+fq(r.qty)+'</td><td>'+esc(r.unit||r.boqUnit||'')+'</td><td class="qto-nt">'+esc(note)+'<br><small>'+esc(who)+'</small></td><td class="qto-act"><button type="button" data-edit="'+ix+'" aria-label="Edit measurement">✎</button><button type="button" data-del="'+ix+'" aria-label="Delete measurement">×</button></td>';frag.appendChild(tr);});
   var sr=document.createElement('tr');sr.className='qto-subtotal';sr.innerHTML='<td colspan="5"><strong>Total</strong></td><td class="qto-q"><strong>'+fq(sum)+'</strong></td><td>'+esc(r0.boqUnit||'')+'</td><td colspan="2"></td>';frag.appendChild(sr);});
  if(!groups.size&&only){var er=document.createElement('tr');er.innerHTML='<td colspan="9"><small>No measurements for this item yet. Tap + Add measurement.</small></td>';frag.appendChild(er);}
  tbody.appendChild(frag);}
 /* one popup for a new measurement and for editing (index = null: new) */
 var lastKey=presel;
 function unitOf(t){return t==='Length'?'m':t==='Area'?'m²':t==='Volume'?'m³':t==='Weight'?'kg':t==='Pieces'?'pcs':'No.';}
 function editor(index,below){
  var er=index==null?null:records[index];if(index!=null&&!er)return;
  var eo=document.createElement('div');eo.className='overlay open qto-edit-overlay';
  var em=document.createElement('div');em.className='modal qto-edit-modal';
  em.innerHTML='<div class="qtobar"><div><h2>'+(er?'Edit Measurement':'New Measurement')+'</h2><small>'+(er?'Update item, dimensions and calculation':'Item, dimensions and calculation')+'</small></div><button type="button" class="qto-edit-close">Cancel</button></div><div class="qtoselect"><label>BoQ item<select class="qto-edit-item"></select></label><div class="qto-rule" hidden></div><label>Measurement type<select class="qto-edit-type"><option value="Length">Length (L × N)</option><option value="Area">Area (L × W × N)</option><option value="Volume">Volume (L × W × H × N)</option><option value="Weight">Weight (kg)</option><option value="Pieces">Pieces (pcs)</option><option value="Number">Number (No.)</option><option value="Ref">From another BoQ item (× factor)</option></select></label></div><label class="qto-deduct"><input type="checkbox" class="qto-edit-negative"> Deduction (subtract)</label><div class="qto-edit-dims"></div><label class="qto-location">Date measured<input type="date" class="qto-edit-date"></label><label class="qto-location">Description / Location<input class="qto-edit-note" placeholder="Building, floor, room, drawing reference"></label><div class="qtocalc"><small>Calculated quantity</small><strong class="qto-edit-result">—</strong></div><div class="btnrow"><button type="button" class="primary qto-edit-save">'+(er?'Save changes':'Add measurement')+'</button>'+(er?'':'<button type="button" class="qto-edit-again">Save and add another</button>')+(er?'<button type="button" class="qto-edit-below">Add below</button>':'')+'<button type="button" class="qto-edit-cancel">Cancel</button></div>';
  eo.appendChild(em);document.body.appendChild(eo);
  var es=em.querySelector('.qto-edit-item'),et=em.querySelector('.qto-edit-type'),ed=em.querySelector('.qto-edit-dims'),en=em.querySelector('.qto-edit-note'),eg=em.querySelector('.qto-edit-negative'),erx=em.querySelector('.qto-edit-result'),edt=em.querySelector('.qto-edit-date');
  items.forEach(function(it,i){var op=document.createElement('option');op.value=i;op.textContent=(it.no?it.no+' — ':'')+it.desc+' ('+it.unit+')';es.appendChild(op);});
  function ruleHint(){var box=em.querySelector('.qto-rule'),it=items[Number(es.value)],r=it&&window.CBMeasure?window.CBMeasure.ruleFor(it.desc):null;if(!r){box.hidden=true;box.textContent='';return;}var u=modeForUnit(it.unit),note=u&&r.mode&&u!==r.mode&&u!=='Pieces'&&!(u==='Number'&&r.mode==='Number')?' Note: the standard measures this by '+r.mode.toLowerCase()+'; this item is in '+it.unit+'.':'';box.textContent='Measure: '+r.rule+note+' ('+r.ref+')';box.hidden=false;}

  var wantKey=er?String(er.itemId):below?String(below.itemId):lastKey,ci=items.findIndex(function(it){return itemKey(it)===wantKey;});if(ci>=0)es.value=String(ci);ruleHint();
  et.value=er?(er.type||modeForUnit(er.unit)||'Number'):(items[Number(es.value)]&&modeForUnit(items[Number(es.value)].unit))||'Length';
  eg.checked=!!(er&&er.deduction);en.value=er?er.note||'':'';edt.value=er?(er.date||''):today();
  var oldValues=er?{L:er.L,W:er.W,H:er.H,N:er.N,Q:er.direct,ref:er.refId,factor:er.factor}:{};
  function srcTotal(key){var s=0;records.forEach(function(x,i){if(x&&i!==index&&String(x.itemId)===String(key)&&Number.isFinite(Number(x.qty)))s+=Number(x.qty);});var it=null;items.forEach(function(b){if(itemKey(b)===String(key))it=b;});return s+(window.CPBARC&&it?Number(window.CPBARC.totalFor(p,it))||0:0);}
  /* a calculator sign at the end of each measurement box */
  function addCalc(){if(!window.CBCalc)return;ed.querySelectorAll('input[data-dim]').forEach(function(inp){var row=document.createElement('span');row.className='amtrow';inp.parentNode.insertBefore(row,inp);row.appendChild(inp);row.appendChild(window.CBCalc.button(inp));});}
  function editDims(){
   var t=et.value,fields=t==='Length'?['L','N']:t==='Area'?['L','W','N']:t==='Volume'?['L','W','H','N']:[];
   ed.innerHTML='';
   if(t==='Ref'){
    var l1=document.createElement('label');l1.textContent='Take from BoQ item';var rs=document.createElement('select');rs.className='qto-edit-ref';
    items.forEach(function(it,i){if(i===Number(es.value))return;var op=document.createElement('option');op.value=itemKey(it);op.textContent=(it.no?it.no+' — ':'')+it.desc+' ('+it.unit+')';rs.appendChild(op);});
    if(oldValues.ref!=null)rs.value=String(oldValues.ref);l1.appendChild(rs);ed.appendChild(l1);
    var l2=document.createElement('label');l2.textContent='Factor (× its take-off total, e.g. 0.2 for a 0.20 m depth)';var fi=document.createElement('input');fi.type='text';fi.inputMode='decimal';fi.autocomplete='off';fi.dataset.dim='F';fi.value=oldValues.factor!=null?oldValues.factor:'1';l2.appendChild(fi);ed.appendChild(l2);
    rs.addEventListener('change',editCalc);fi.addEventListener('input',editCalc);addCalc();editCalc();return;
   }
   if(fields.length){fields.forEach(function(f){var lab=document.createElement('label');lab.textContent=f;var inp=document.createElement('input');inp.type='text';inp.inputMode='decimal';inp.autocomplete='off';inp.dataset.dim=f;inp.value=oldValues[f]!=null&&oldValues[f]!==''?oldValues[f]:(f==='N'?'1':'');lab.appendChild(inp);ed.appendChild(lab);});}
   else{var lab=document.createElement('label');lab.textContent='Quantity ('+(t==='Weight'?'kg':t==='Pieces'?'pcs':'No.')+')';var inp=document.createElement('input');inp.type='text';inp.inputMode='decimal';inp.autocomplete='off';inp.dataset.dim='Q';inp.value=oldValues.Q||(er&&er.type!=='Ref'?Math.abs(Number(er.qty)||0):'');lab.appendChild(inp);ed.appendChild(lab);}
   ed.querySelectorAll('input').forEach(function(inp){inp.addEventListener('input',editCalc);});addCalc();editCalc();
  }
  function showQty(q,t){erx.textContent=fq(q)+' '+(t==='Ref'?((items[Number(es.value)]||{}).unit||''):unitOf(t));erx.dataset.qty=String(q);}
  function editCalc(){
   var t=et.value;
   if(t==='Ref'){var rs=ed.querySelector('.qto-edit-ref'),fi=ed.querySelector('[data-dim=F]');if(!rs||!rs.value||!fi||fi.value.trim()===''||!(Number(fi.value)>=0)){erx.textContent='—';erx.dataset.qty='';return;}showQty(Math.round(Number(fi.value)*srcTotal(rs.value)*1e6)/1e6,t);return;}
   var v={},bad=false;ed.querySelectorAll('input').forEach(function(inp){var raw=inp.value.trim(),n=raw===''?NaN:Number(raw);if(!Number.isFinite(n)||n<0)bad=true;v[inp.dataset.dim]=n;});
   var q=t==='Length'?v.L*v.N:t==='Area'?v.L*v.W*v.N:t==='Volume'?v.L*v.W*v.H*v.N:v.Q;
   if(bad||!Number.isFinite(q)||q<=0){erx.textContent='—';erx.dataset.qty='';return;}
   showQty(q,t);
  }
  function closeEditor(){eo.remove();}
  et.addEventListener('change',function(){oldValues={};editDims();});es.addEventListener('change',function(){ruleHint();oldValues={};var u=items[Number(es.value)]&&items[Number(es.value)].unit,auto=modeForUnit(u);if(auto&&et.value!=='Ref')et.value=auto;editDims();});
  em.querySelector('.qto-edit-close').onclick=closeEditor;em.querySelector('.qto-edit-cancel').onclick=closeEditor;eo.addEventListener('click',function(ev){if(ev.target===eo)closeEditor();});
  function doSave(again){
   var t=et.value,q=Number(erx.dataset.qty),isRef=t==='Ref';
   if(erx.dataset.qty===''||!Number.isFinite(q)||(!isRef&&q<=0)){alert(isRef?'Choose the BoQ item and enter a factor.':'Enter valid positive dimensions or quantity.');return false;}
   var selected=items[Number(es.value)];if(!selected){alert('Select a BoQ item.');return false;}
   var u=isRef?selected.unit:unitOf(t);
   if(!isRef&&!unitsCompatible(selected.unit,u)&&!confirm('Selected BoQ unit is '+selected.unit+', but this measurement mode is '+u+'. Save anyway?'))return false;
   var vals={};ed.querySelectorAll('input').forEach(function(inp){vals[inp.dataset.dim]=inp.value;});
   var signed=eg.checked?-q:q,core={itemId:itemKey(selected),itemNo:selected.no||'',desc:selected.desc,boqUnit:selected.unit,unit:u,type:t,L:vals.L||'',W:vals.W||'',H:vals.H||'',N:vals.N||'',direct:vals.Q||'',qty:signed,deduction:eg.checked,note:en.value,date:edt.value||today()};
   if(isRef){var rs=ed.querySelector('.qto-edit-ref'),ref=null;items.forEach(function(b){if(itemKey(b)===rs.value)ref=b;});core.refId=rs.value;core.refNo=ref?ref.no||'':'';core.refDesc=ref?String(ref.desc||'').slice(0,100):'';core.factor=Number(vals.F);}
   if(er){var prev=Object.assign({},er),nr=Object.assign({},er,core);if(!isRef){delete nr.refId;delete nr.refNo;delete nr.refDesc;delete nr.factor;}records[index]=nr;if(!save()){records[index]=prev;return false;}}
   else{var rec=Object.assign({created:Date.now(),id:hooks.newId?hooks.newId():Date.now(),by:hooks.me||'',name:hooks.name||'',applied:''},core);var at=below&&String(below.itemId)===String(rec.itemId)?records.indexOf(below):-1;if(at>=0){window.CBDrag.below(records,at,rec);below=rec;}else records.push(rec);if(!save()){records.splice(records.indexOf(rec),1);return false;}}
   lastKey=core.itemId;draw();showPending();return true;
  }
  var bl=em.querySelector('.qto-edit-below');if(bl)bl.onclick=function(){if(doSave(false)){var here=records[index];closeEditor();editor(null,here);}};
  em.querySelector('.qto-edit-save').onclick=function(){if(doSave(false))closeEditor();};
  var ag=em.querySelector('.qto-edit-again');if(ag)ag.onclick=function(){if(doSave(true)){eo._dirty=false;oldValues={};eg.checked=false;en.value='';editDims();var f=ed.querySelector('input,select');if(f)f.focus();}};
  editDims();
 }
 if(window.CBDrag)window.CBDrag(tbody,{can:function(){return !hooks.canWrite||hooks.canWrite(p);},moved:function(ixs){var undo=window.CBDrag.reorder(records,ixs);if(!save()){undo();draw();return;}var dr=window.CBDrag.draftOf(tbody,ixs);draw();window.CBDrag.toast(function(){undo();save();draw();},dr);}});
 /* kept for older callers */
 function editRecord(index){editor(index);}
 tbody.addEventListener('click',function(e){var eb=e.target.closest('[data-edit]');if(eb&&tbody.contains(eb)){var ei=Number(eb.dataset.edit);if(Number.isInteger(ei)&&ei>=0&&ei<records.length&&mayWrite()&&lockOk(records[ei]))editor(ei);return;}var b=e.target.closest('[data-del]');if(!b||!tbody.contains(b))return;var ix=Number(b.dataset.del);if(!Number.isInteger(ix)||ix<0||ix>=records.length)return;if(!mayWrite()||!lockOk(records[ix]))return;var rr=records[ix];if(!confirm('Delete this measurement?\n\n'+(rr.itemNo?rr.itemNo+' ':'')+String(rr.desc||'').slice(0,50)+': '+fq(rr.qty)+' '+(rr.unit||'')+(rr.applied?'\n\nIt was already added to progress ('+rr.applied+'). Deleting it does not change the progress.':'')))return;var removed=records.splice(ix,1)[0];if(!save()){records.splice(ix,0,removed);}draw();showPending();});
 modal.querySelector('.qto-add').onclick=function(){if(mayWrite())editor(null);};
 var progBtn=modal.querySelector('.qto-toprog'),legBtn=modal.querySelector('.qto-legacy'),progMsg=modal.querySelector('.qto-progmsg');
 function pending(){var m=Object.create(null);records.forEach(function(r){if(!r.applied&&Number.isFinite(Number(r.qty))){var k=String(r.itemId);m[k]=(m[k]||0)+Number(r.qty);}});return m;}
 function showPending(){var m=pending(),ks=Object.keys(m).filter(function(k){return Math.abs(m[k])>1e-9;});progBtn.disabled=!ks.length||!hooks.addProgress;progMsg.textContent=ks.length?ks.length+' item(s) have measurements not yet in progress.':'Every measurement is already in progress.';}
 progBtn.onclick=function(){
  if(!mayWrite())return;if(hooks.workGate&&!hooks.workGate(p))return;if(hooks.canProgress&&!hooks.canProgress(p)){alert('You cannot change progress.');return;}
  var m=pending(),lines=[],tot=[];items.forEach(function(it){var k=itemKey(it);if(m[k]!=null&&Math.abs(m[k])>1e-9){lines.push({it:it,q:Math.round(m[k]*1e6)/1e6});tot.push((it.no?it.no+' ':'')+it.desc.slice(0,40)+': +'+(Math.round(m[k]*100)/100)+' '+it.unit);}});
  if(!lines.length){showPending();return;}
  if(!confirm('Add these measured quantities to progress?\n\n'+tot.slice(0,12).join('\n')+(tot.length>12?'\n… and '+(tot.length-12)+' more':'')))return;
  var day=today();
  lines.forEach(function(l){l.it.done=Math.round(Math.max(0,Number(l.it.done||0)+l.q)*1e6)/1e6;});
  records.forEach(function(r){if(!r.applied&&m[String(r.itemId)]!=null)r.applied=day;});
  if(hooks.addProgress)hooks.addProgress(p,lines.length);save();draw();showPending();};
 var old=legacyFor(p);if(old.length&&!records.length){legBtn.hidden=false;legBtn.textContent='Import '+old.length+' measurement(s) saved on this device';}
 legBtn.onclick=function(){if(!mayWrite())return;if(!confirm('Import '+old.length+' measurements that were saved only on this device into the project? Do this on one device only; the team will see them.'))return;
  old.forEach(function(r){records.push(Object.assign({},r,{id:hooks.newId?hooks.newId():Date.now(),date:r.date||'',by:hooks.me||'',name:hooks.name||'',applied:'',deduction:!!r.deduction}));});
  try{localStorage.setItem('cpm.qto.mig.'+p.id,'1');}catch(e){}legBtn.hidden=true;save();draw();showPending();};
 modal.querySelector('.qto-close').onclick=function(){ov.remove();};
 ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
 modal.querySelector('.qto-import').onclick=function(){if(!mayWrite())return;window.CPMIUI.open(p,function(){draw();showPending();if(hooks.redraw)hooks.redraw();});};
 modal.querySelector('.qto-export').textContent='Export Excel';
 modal.querySelector('.qto-export').onclick=function(){
  try{
   if(!window.CBXlsx||typeof window.CBXlsx.build!=='function'){alert('Excel export library is unavailable. Reload the app and try again.');return;}
   if(!records.length){alert('There are no takeoff measurements to export. Add measurements first.');return;}
   if(!window.CPQTOX||typeof window.CPQTOX.sheet!=='function'){alert('Take-off export module is unavailable. Reload the app and try again.');return;}
   var data=window.CBXlsx.build({sheets:[window.CPQTOX.sheet(p,records)]});
   var bytes=data instanceof Uint8Array?data:new Uint8Array(data);
   if(bytes.length<100||bytes[0]!==0x50||bytes[1]!==0x4b||bytes[2]!==0x03||bytes[3]!==0x04){throw new Error('The workbook generator returned an invalid XLSX file.');}
   var filename='QTO-'+(p.name||'project').replace(/[\\/:*?"<>|]/g,'-')+'.xlsx';
   var mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
   if(window.AndroidBridge&&typeof window.AndroidBridge.saveFileB64==='function'){
    var bin='',chunk=8192;
    for(var bi=0;bi<bytes.length;bi+=chunk){bin+=String.fromCharCode.apply(null,bytes.subarray(bi,Math.min(bi+chunk,bytes.length)));}
    var saved=window.AndroidBridge.saveFileB64(filename,mime,btoa(bin));
    if(saved){alert('Excel file saved: '+saved+'\nOpen your phone Files app and check Downloads.');}
    else{alert('Android could not verify the Excel file in Downloads. The file was not reported as saved.');}
   }else{
    var blob=new Blob([bytes],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;a.style.display='none';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},1500);
   }
  }catch(err){console.error('QTO Excel export failed',err);alert('Excel export failed: '+(err&&err.message?err.message:err));}
 };
 drawOnly();draw();showPending();
}
window.CPQTO={hooks:hooks,open:open,refresh:refresh,totals:totals,totalFor:totalFor,recordsFor:recordsFor,itemKey:itemKey,modeForUnit:modeForUnit,unitsCompatible:unitsCompatible};
})();