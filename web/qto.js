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
function totals(p){var map=Object.create(null);recordsFor(p).forEach(function(r){var k=String(r.itemId==null?'':r.itemId);var q=Number(r.qty);if(k&&Number.isFinite(q))map[k]=(map[k]||0)+q;});return map;}
function totalFor(p,it){if(!it)return 0;var m=totals(p);var k=itemKey(it);return Number(m[k]||0);}
function open(p,selectedId){
 if(!p||!Array.isArray(p.boq))return;
 if(!Array.isArray(p.takeoff))p.takeoff=[];
 var records=p.takeoff;
 var ov=document.createElement('div');ov.className='overlay open qtoov';
 var modal=document.createElement('div');modal.className='modal qtomodal';
 modal.innerHTML='<div class="qtobar"><div><h2>Quantity Takeoff</h2><small>'+esc(p.name)+'</small></div><button class="qto-close">Close</button></div><div class="qtoselect"><label>BoQ item<select class="qto-item"></select></label><label>Measurement type<select class="qto-type"><option value="Length">Length (L × N)</option><option value="Area">Area (L × W × N)</option><option value="Volume">Volume (L × W × H × N)</option><option value="Weight">Weight (kg)</option><option value="Pieces">Pieces (pcs)</option><option value="Number">Number (No.)</option></select></label></div><label class="qto-deduct"><input type="checkbox" class="qto-negative"> Deduction (subtract)</label><div class="qtodesc"></div><div class="qtodims"></div><label class="qto-location">Date measured<input type="date" class="qto-date"></label><label class="qto-location">Description / Location<input class="qto-note" placeholder="Building, floor, room, drawing reference"></label><div class="qtocalc"><small>Calculated quantity</small><strong class="qto-result">0</strong></div><div class="btnrow"><button class="primary qto-add">Add measurement</button><button class="qto-export">Export Excel</button></div><div class="btnrow qto-prog"><button class="qto-toprog">Add new measurements to progress</button><button class="qto-legacy" hidden>Import measurements saved on this device</button></div><p class="qto-foot qto-progmsg"></p><div class="qtoregister"><div class="qtoregisterhead"><h3>Take-off register</h3><small>BoQ order · grouped measurements · item totals</small></div><div class="qtotablewrap"><table class="qtotable"><thead><tr><th>BoQ</th><th>T</th><th>D</th><th>S</th><th>N</th><th>Unit</th><th>Description</th><th>Qty</th><th></th></tr></thead><tbody></tbody></table></div></div><p class="qto-foot">Takeoff totals are calculated from these measurement records. Original contract BoQ quantities are not overwritten.</p>';
 ov.appendChild(modal);document.body.appendChild(ov);
 var dateIn=modal.querySelector('.qto-date');dateIn.value=today();
 var sel=modal.querySelector('.qto-item'),type=modal.querySelector('.qto-type'),dims=modal.querySelector('.qtodims'),note=modal.querySelector('.qto-note'),desc=modal.querySelector('.qtodesc'),res=modal.querySelector('.qto-result'),tbody=modal.querySelector('tbody'),negative=modal.querySelector('.qto-negative');
 var items=p.boq.filter(function(it){return it&&it.desc&&it.unit&&!(it.type==='group'||it.type==='line'||it.type==='sum'||it.kind==='group'||it.kind==='line'||it.kind==='sum');});
 items.forEach(function(it,i){var o=document.createElement('option');o.value=String(i);o.textContent=(it.no?it.no+' — ':'')+it.desc+' ('+it.unit+')';sel.appendChild(o);});
 if(selectedId!=null){var wanted=String(selectedId);for(var si=0;si<items.length;si++){if(itemKey(items[si])===wanted){sel.value=String(si);break;}}}
var keyCounts={};items.forEach(function(it){var k=itemKey(it);keyCounts[k]=(keyCounts[k]||0)+1;});if(Object.keys(keyCounts).some(function(k){return keyCounts[k]>1;})){var warning=document.createElement('p');warning.className='qto-foot';warning.textContent='Warning: duplicate BoQ identifiers detected. Measurements may be grouped together for items sharing the same identifier.';modal.querySelector('.qtoselect').appendChild(warning);}
  var chosen=null;
 function item(){return items[Number(sel.value)]||null;}

 function build(){chosen=item();var unit=chosen?chosen.unit:'';desc.textContent=chosen?chosen.desc+' · BoQ Unit: '+unit:'';var auto=modeForUnit(unit);if(auto)type.value=auto;renderDims();draw();}
 function renderDims(){var t=type.value;var fields=(t==='Length'?['L','N']:t==='Area'?['L','W','N']:t==='Volume'?['L','W','H','N']:[]);dims.innerHTML='';if(fields.length){fields.forEach(function(f){var lab=document.createElement('label');lab.textContent=f;var inp=document.createElement('input');inp.type='number';inp.step='any';inp.min='0';inp.value=f==='N'?'1':'';inp.dataset.dim=f;lab.appendChild(inp);dims.appendChild(lab);});}else{var lab=document.createElement('label');lab.textContent='Quantity ('+(t==='Weight'?'kg':t==='Pieces'?'pcs':'No.')+')';var inp=document.createElement('input');inp.type='number';inp.step='any';inp.min='0';inp.dataset.dim='Q';lab.appendChild(inp);dims.appendChild(lab);}dims.querySelectorAll('input').forEach(function(i){i.addEventListener('input',calc);});calc();}
 function calc(){var t=type.value,vals={},invalid=false;dims.querySelectorAll('input').forEach(function(i){var raw=i.value.trim(),v=raw===''?NaN:Number(raw);if(!Number.isFinite(v)||v<0)invalid=true;vals[i.dataset.dim]=v;});var q=t==='Length'?vals.L*vals.N:t==='Area'?vals.L*vals.W*vals.N:t==='Volume'?vals.L*vals.W*vals.H*vals.N:vals.Q;if(!Number.isFinite(q)||invalid)q=NaN;res.textContent=(Number.isFinite(q)?q.toLocaleString(undefined,{maximumFractionDigits:4}):'—')+' '+(t==='Length'?'m':t==='Area'?'m²':t==='Volume'?'m³':t==='Weight'?'kg':t==='Pieces'?'pcs':'No.');res.dataset.qty=Number.isFinite(q)?String(q):'';}
 function mayWrite(){if(hooks.canWrite&&!hooks.canWrite(p)){alert('You can view the take-off but not change it.');return false;}return true;}
 function save(){try{if(hooks.onChange)hooks.onChange(p);return true;}catch(e){alert('Could not save takeoff records on this device.');return false;}}
 function orderedRecords(){var order=new Map();items.forEach(function(it,i){order.set(itemKey(it),i);});return records.map(function(r,ix){return{r:r,ix:ix};}).sort(function(a,b){var ai=order.has(String(a.r.itemId))?order.get(String(a.r.itemId)):999999,bi=order.has(String(b.r.itemId))?order.get(String(b.r.itemId)):999999;return ai-bi||a.ix-b.ix;});}
 function draw(){tbody.innerHTML='';var frag=document.createDocumentFragment(),ordered=orderedRecords(),groups=new Map();ordered.forEach(function(x){var k=String(x.r.itemId);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);});groups.forEach(function(group){var sum=group.reduce(function(s,x){return s+Number(x.r.qty||0);},0);var gh=document.createElement('tr');gh.className='qto-grouphead';gh.innerHTML='<td colspan="9">'+esc(group[0].r.itemNo||'')+' — '+esc(group[0].r.desc||'BoQ item')+'</td>';frag.appendChild(gh);group.forEach(function(x){var r=x.r,ix=x.ix,tr=document.createElement('tr');tr.className=r.deduction?'qto-deduction-row':'';tr.innerHTML='<td>'+esc(r.itemNo)+'</td><td>'+esc(r.L||'')+'</td><td>'+esc(r.W||'')+'</td><td>'+esc(r.H||'')+'</td><td>'+esc(r.N||r.direct||'')+'</td><td>'+esc(r.unit)+'</td><td>'+esc((r.deduction?'DEDUCTION — ':'')+(r.note||r.desc))+'<br><small>'+esc((r.date||'no date')+(r.name?' · '+r.name:'')+(r.applied?' · ✓ in progress '+r.applied:''))+'</small></td><td>'+Number(r.qty).toLocaleString(undefined,{maximumFractionDigits:4})+'</td><td><button type="button" data-edit="'+ix+'" aria-label="Edit measurement">Edit</button> <button type="button" data-del="'+ix+'" aria-label="Delete measurement">×</button></td>';frag.appendChild(tr);});var sr=document.createElement('tr');sr.className='qto-subtotal';sr.innerHTML='<td colspan="7"><strong>SUM — '+esc(group[0].r.itemNo)+' · '+esc(group[0].r.desc)+'</strong></td><td><strong>'+sum.toLocaleString(undefined,{maximumFractionDigits:4})+'</strong></td><td></td>';frag.appendChild(sr);});tbody.appendChild(frag);}
 function editRecord(index){
  var er=records[index];if(!er)return;
  var eo=document.createElement('div');eo.className='overlay open qto-edit-overlay';
  var em=document.createElement('div');em.className='modal qto-edit-modal';
  em.style.maxWidth='680px';em.style.width='min(680px,96vw)';
  em.innerHTML='<div class="qtobar"><div><h2>Edit Measurement</h2><small>Update item, dimensions and calculation</small></div><button type="button" class="qto-edit-close">Cancel</button></div><div class="qtoselect"><label>BoQ item<select class="qto-edit-item"></select></label><label>Measurement type<select class="qto-edit-type"><option value="Length">Length (L × N)</option><option value="Area">Area (L × W × N)</option><option value="Volume">Volume (L × W × H × N)</option><option value="Weight">Weight (kg)</option><option value="Pieces">Pieces (pcs)</option><option value="Number">Number (No.)</option></select></label></div><label class="qto-deduct"><input type="checkbox" class="qto-edit-negative"> Deduction (subtract)</label><div class="qto-edit-dims"></div><label class="qto-location">Description / Location<input class="qto-edit-note"></label><div class="qtocalc"><small>Calculated quantity</small><strong class="qto-edit-result">—</strong></div><div class="btnrow"><button type="button" class="primary qto-edit-save">Save changes</button><button type="button" class="qto-edit-cancel">Cancel</button></div>';
  eo.appendChild(em);document.body.appendChild(eo);
  var es=em.querySelector('.qto-edit-item'),et=em.querySelector('.qto-edit-type'),ed=em.querySelector('.qto-edit-dims'),en=em.querySelector('.qto-edit-note'),eg=em.querySelector('.qto-edit-negative'),erx=em.querySelector('.qto-edit-result');
  items.forEach(function(it,i){var op=document.createElement('option');op.value=i;op.textContent=(it.no?it.no+' — ':'')+it.desc+' ('+it.unit+')';es.appendChild(op);});
  var currentIndex=items.findIndex(function(it){return itemKey(it)===String(er.itemId);});if(currentIndex>=0)es.value=String(currentIndex);
  et.value=er.type||modeForUnit(er.unit)||'Number';eg.checked=!!er.deduction;en.value=er.note||'';
  var oldValues={L:er.L,W:er.W,H:er.H,N:er.N,Q:er.direct};
  function editDims(){
   var t=et.value,fields=t==='Length'?['L','N']:t==='Area'?['L','W','N']:t==='Volume'?['L','W','H','N']:[];
   ed.innerHTML='';
   if(fields.length){fields.forEach(function(f){var lab=document.createElement('label');lab.textContent=f;var inp=document.createElement('input');inp.type='number';inp.step='any';inp.min='0';inp.dataset.dim=f;inp.value=oldValues[f]!=null&&oldValues[f]!==''?oldValues[f]:(f==='N'?'1':'');lab.appendChild(inp);ed.appendChild(lab);});}
   else{var lab=document.createElement('label');lab.textContent='Quantity ('+(t==='Weight'?'kg':t==='Pieces'?'pcs':'No.')+')';var inp=document.createElement('input');inp.type='number';inp.step='any';inp.min='0';inp.dataset.dim='Q';inp.value=oldValues.Q||Math.abs(Number(er.qty)||0);lab.appendChild(inp);ed.appendChild(lab);}
   ed.querySelectorAll('input').forEach(function(inp){inp.addEventListener('input',editCalc);});editCalc();
  }
  function editCalc(){
   var v={},bad=false;ed.querySelectorAll('input').forEach(function(inp){var raw=inp.value.trim(),n=raw===''?NaN:Number(raw);if(!Number.isFinite(n)||n<0)bad=true;v[inp.dataset.dim]=n;});
   var t=et.value,q=t==='Length'?v.L*v.N:t==='Area'?v.L*v.W*v.N:t==='Volume'?v.L*v.W*v.H*v.N:v.Q;
   if(bad||!Number.isFinite(q)||q<=0){erx.textContent='—';erx.dataset.qty='';return;}
   erx.textContent=q.toLocaleString(undefined,{maximumFractionDigits:4})+' '+(t==='Length'?'m':t==='Area'?'m²':t==='Volume'?'m³':t==='Weight'?'kg':t==='Pieces'?'pcs':'No.');erx.dataset.qty=String(q);
  }
  function closeEditor(){eo.remove();}
  et.addEventListener('change',editDims);es.addEventListener('change',function(){oldValues={};var u=items[Number(es.value)]&&items[Number(es.value)].unit,auto=modeForUnit(u);if(auto)et.value=auto;editDims();});
  em.querySelector('.qto-edit-close').onclick=closeEditor;em.querySelector('.qto-edit-cancel').onclick=closeEditor;eo.addEventListener('click',function(ev){if(ev.target===eo)closeEditor();});
  em.querySelector('.qto-edit-save').onclick=function(){
   var q=Number(erx.dataset.qty);if(!Number.isFinite(q)||q<=0){alert('Enter valid positive dimensions or quantity.');return;}
   var selected=items[Number(es.value)];if(!selected){alert('Select a BoQ item.');return;}
   var t=et.value,u=t==='Length'?'m':t==='Area'?'m²':t==='Volume'?'m³':t==='Weight'?'kg':t==='Pieces'?'pcs':'No.';
   if(!unitsCompatible(selected.unit,u)&&!confirm('Selected BoQ unit is '+selected.unit+', but this measurement mode is '+u+'. Save anyway?'))return;
   var vals={};ed.querySelectorAll('input').forEach(function(inp){vals[inp.dataset.dim]=inp.value;});
   var prev=Object.assign({},er),signed=eg.checked?-q:q;
   records[index]=Object.assign({},er,{itemId:itemKey(selected),itemNo:selected.no||'',desc:selected.desc,boqUnit:selected.unit,unit:u,type:t,L:vals.L||'',W:vals.W||'',H:vals.H||'',N:vals.N||'',direct:vals.Q||'',qty:signed,deduction:eg.checked,note:en.value});
   if(!save()){records[index]=prev;return;}closeEditor();draw();
  };
  editDims();
 }
 tbody.addEventListener('click',function(e){var eb=e.target.closest('[data-edit]');if(eb&&tbody.contains(eb)){var ei=Number(eb.dataset.edit);if(Number.isInteger(ei)&&ei>=0&&ei<records.length&&mayWrite())editRecord(ei);return;}var b=e.target.closest('[data-del]');if(!b||!tbody.contains(b))return;var ix=Number(b.dataset.del);if(!Number.isInteger(ix)||ix<0||ix>=records.length)return;if(!mayWrite())return;if(records[ix].applied&&!confirm('This line was already added to progress ('+records[ix].applied+'). Deleting it does not change the progress. Delete anyway?'))return;var removed=records.splice(ix,1)[0];if(!save()){records.splice(ix,0,removed);}draw();});
 sel.addEventListener('change',build);type.addEventListener('change',renderDims);
 modal.querySelector('.qto-add').onclick=function(){chosen=item();if(!chosen){alert('This project has no BoQ items.');return;}var t=type.value,vals={};dims.querySelectorAll('input').forEach(function(i){vals[i.dataset.dim]=Number(i.value)||0;});var q=Number(res.dataset.qty);if(!Number.isFinite(q)||q<=0){alert('Enter valid positive dimensions or quantity in all required fields.');return;}var unit=t==='Length'?'m':t==='Area'?'m²':t==='Volume'?'m³':t==='Weight'?'kg':t==='Pieces'?'pcs':'No.';if(!unitsCompatible(chosen.unit,unit)){if(!confirm('Selected BoQ unit is '+chosen.unit+', but this measurement mode is '+unit+'. Add anyway?'))return;}var deduction=negative.checked,record={itemId:itemKey(chosen),itemNo:chosen.no||'',desc:chosen.desc,boqUnit:chosen.unit,unit:unit,type:t,L:vals.L||'',W:vals.W||'',H:vals.H||'',N:vals.N||'',direct:vals.Q||'',qty:deduction?-q:q,deduction:deduction,note:note.value,created:Date.now(),id:hooks.newId?hooks.newId():Date.now(),date:(dateIn.value||today()),by:hooks.me||'',name:hooks.name||'',applied:''};if(!mayWrite())return;records.push(record);if(!save()){records.pop();return;}negative.checked=false;note.value='';draw();};
 var progBtn=modal.querySelector('.qto-toprog'),legBtn=modal.querySelector('.qto-legacy'),progMsg=modal.querySelector('.qto-progmsg');
 function pending(){var m=Object.create(null);records.forEach(function(r){if(!r.applied&&Number.isFinite(Number(r.qty))){var k=String(r.itemId);m[k]=(m[k]||0)+Number(r.qty);}});return m;}
 function showPending(){var m=pending(),ks=Object.keys(m).filter(function(k){return Math.abs(m[k])>1e-9;});progBtn.disabled=!ks.length||!hooks.addProgress;progMsg.textContent=ks.length?ks.length+' item(s) have measurements not yet in progress.':'Every measurement is already in progress.';}
 progBtn.onclick=function(){
  if(!mayWrite())return;if(hooks.canProgress&&!hooks.canProgress(p)){alert('You cannot change progress.');return;}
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
 modal.querySelector('.qto-export').textContent='Export Excel';
 modal.querySelector('.qto-export').onclick=function(){
  try{
   if(!window.CBXlsx||typeof window.CBXlsx.build!=='function'){alert('Excel export library is unavailable. Reload the app and try again.');return;}
   var ordered=orderedRecords();
   if(!ordered.length){alert('There are no takeoff measurements to export. Add measurements first.');return;}
   var groups=new Map();
   ordered.forEach(function(x){var k=String(x.r.itemId);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);});
   // Reproduce the uploaded Take Off Sheet layout: paired T/D/S/Unit/Description blocks (B:F and G:K).
   var rows=[],merges=[],lineNo=0;
   var titleStyle={b:true,sz:18,color:'FFFFFF',fill:'244062',h:'center',v:'center'};
   var metaStyle={b:true,sz:11,color:'244062'};
   var headerStyle={b:true,color:'FFFFFF',fill:'4472C4',border:'medium',h:'center',v:'center',wrap:true};
   var bodyStyle={border:'thin',v:'center',wrap:true};
   function blank11(){return [null,null,null,null,null,null,null,null,null,null,null];}
   rows.push(blank11());rows[0][1]={v:'TAKE OFF SHEET',s:titleStyle};merges.push('B1:K1');
   rows.push(blank11());rows[1][1]={v:'Project :- '+(p.name||''),s:metaStyle};merges.push('B2:K2');
   rows.push(blank11());rows[2][1]={v:'Prepared :- '+new Date().toLocaleString(),s:{i:true,color:'666666'}};merges.push('B3:K3');
   rows.push(blank11());rows[3][1]={v:'Quantity Takeoff register',s:metaStyle};merges.push('B4:K4');
   rows.push(blank11());rows[4][1]={v:'Negative measurements represent deductions.',s:{i:true,color:'666666'}};merges.push('B5:K5');
   var head=blank11();['T','D','S','Unit','Description'].forEach(function(v,i){head[i+1]={v:v,s:headerStyle};head[i+6]={v:v,s:headerStyle};});rows.push(head);
   groups.forEach(function(g){
    var first=g[0].r,groupTitle=blank11();groupTitle[1]={v:(first.itemNo||'')+' — '+(first.desc||''),s:{b:true,sz:12,color:'244062',fill:'D9E2F3',border:'medium',wrap:true}};merges.push('B'+(rows.length+1)+':K'+(rows.length+1));rows.push(groupTitle);
    var sum=g.reduce(function(s,x){return s+Number(x.r.qty||0);},0);
    // two measurement entries per sheet row, laid out in the original paired blocks.
    for(var gi=0;gi<g.length;gi+=2){
     var row=blank11();
     [0,1].forEach(function(side){
      var x=g[gi+side];if(!x)return;var r=x.r,base=side?6:1;
      var count=r.N!=null&&r.N!==''?r.N:(r.direct!=null&&r.direct!==''?r.direct:1);
      var dim=r.L!=null&&r.L!==''?r.L:(r.W!=null&&r.W!==''?r.W:(r.H!=null&&r.H!==''?r.H:''));
      var calc=r.qty;
      row[base]={v:count,s:bodyStyle};
      row[base+1]={v:dim,s:bodyStyle};
      row[base+2]={v:Number(calc),s:{border:'thin',fmt:'#,##0.0000',color:Number(calc)<0?'C00000':'000000'}};
      row[base+3]={v:r.unit||r.boqUnit||'',s:bodyStyle};
      row[base+4]={v:(r.deduction?'DEDUCTION — ':'')+(r.note||r.desc||''),s:{border:'thin',v:'center',wrap:true}};
     });
     rows.push(row);
    }
    var sub=blank11();sub[1]={v:'TOTAL — '+(first.itemNo||''),s:{b:true,color:'244062',fill:'E2F0D9',border:'medium'}};merges.push('B'+(rows.length+1)+':D'+(rows.length+1));sub[4]={v:first.unit||first.boqUnit||'',s:{b:true,color:'244062',fill:'E2F0D9',border:'medium'}};sub[5]={v:first.desc||'',s:{b:true,color:'244062',fill:'E2F0D9',border:'medium',wrap:true}};sub[10]={v:sum,s:{b:true,color:'244062',fill:'E2F0D9',fmt:'#,##0.0000',border:'medium'}};rows.push(sub);
   });
   rows.push(blank11());rows[rows.length-1][1]={v:'Note: Measurements are grouped in BoQ order. T/D/S fields follow the uploaded Take Off Sheet layout; calculated quantities are shown in the S column. Subtotals are provided for each BoQ item.',s:{i:true,color:'666666',wrap:true}};merges.push('B'+rows.length+':K'+rows.length);
   var data=window.CBXlsx.build({sheets:[{name:'Take Off Sheet',cols:[3.8,8,12,18,12,38,8,12,18,12,38],rows:rows,merges:merges,heights:{1:32,2:23,3:19,4:28},landscape:true,hideGrid:true,printTitles:[6,6]}]});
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
 build();showPending();
}
window.CPQTO={hooks:hooks,open:open,totals:totals,totalFor:totalFor,recordsFor:recordsFor,itemKey:itemKey,modeForUnit:modeForUnit,unitsCompatible:unitsCompatible};
})();