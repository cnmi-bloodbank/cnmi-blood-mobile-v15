(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const norm=v=>String(v??'').trim().toLowerCase().replace(/[^a-z0-9ก-๙]/g,'');
  const mem=new Map();
  let activeAdvanceRegistration=null;
  let advanceIdentityVerified=false;
  let verifiedAdvanceIdentityKey='';
  let advanceDocumentRead=false;
  let advanceDocumentIdentityKey='';
  let advanceIdentityCheck={status:'pending',message:'',method:'',documentRead:false,canManualConfirm:false};
  let currentRegistrationHistorySource='manual';
  const pick=(raw,names)=>{const n={};Object.keys(raw||{}).forEach(k=>n[norm(k)]=raw[k]);for(const name of names){const direct=raw?.[name];if(direct!==undefined&&direct!==null&&String(direct).trim()!=='')return direct;const v=n[norm(name)];if(v!==undefined&&v!==null&&String(v).trim()!=='')return v;}return '';};
  const donorIdText=v=>String(v??'').trim().replace(/\.0+$/,'');
  const idCardText=v=>{if(v===null||v===undefined||v==='')return '';if(typeof v==='number'&&Number.isFinite(v))return String(Math.trunc(v));const s=String(v).trim();if(/^\d+(?:\.0+)?$/.test(s))return s.replace(/\.0+$/,'');return s.replace(/\D/g,'');};
  const phoneText=v=>{if(v===null||v===undefined||v==='')return '';if(typeof v==='number'&&Number.isFinite(v)){const d=String(Math.trunc(v));return ((d.length===8||d.length===9)&&!d.startsWith('0'))?'0'+d:d;}return String(v).trim();};
  const genderCode=v=>{const g=String(v??'').trim().toLowerCase();if(g==='ชาย'||g==='male'||g==='m'||g==='1')return'M';if(g==='หญิง'||g==='female'||g==='f'||g==='2')return'F';return'';};
  function excelDate(value,includeTime=false){if(value===null||value===undefined||value==='')return '';if(typeof value==='number'&&Number.isFinite(value)){const whole=Math.floor(value),ms=Math.round((value-whole)*86400000),d=new Date(Date.UTC(1899,11,30)+whole*86400000+ms),dd=String(d.getUTCDate()).padStart(2,'0'),mm=String(d.getUTCMonth()+1).padStart(2,'0'),yy=d.getUTCFullYear()+543;if(!includeTime)return `${dd}-${mm}-${yy}`;return `${dd}/${mm}/${yy} ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`;}return String(value).trim();}
  function valueToYmd(v){
    if(v===null||v===undefined||v==='')return '';
    if(typeof v==='number'&&Number.isFinite(v)){const whole=Math.floor(v),d=new Date(Date.UTC(1899,11,30)+whole*86400000);return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;}
    const s=String(v).trim();let m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);if(m){let y=Number(m[3]);if(y>2400)y-=543;const mm=Number(m[2]),dd=Number(m[1]);if(y>=1900&&mm>=1&&mm<=12&&dd>=1&&dd<=31)return `${y}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;}
    m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m){let y=Number(m[1]);if(y>2400)y-=543;return `${y}-${String(Number(m[2])).padStart(2,'0')}-${String(Number(m[3])).padStart(2,'0')}`;}
    const t=Date.parse(s);if(Number.isFinite(t)){const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}return '';
  }
  const dateRank=v=>{const y=valueToYmd(v);return y?Number(y.replaceAll('-','')):0;};
  function thaiDateFromYmd(v){const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${Number(m[3])}/${Number(m[2])}/${Number(m[1])+543}`:'';}
  const cleanArea=(v,type)=>{let s=String(v||'').trim();if(type==='subdistrict')s=s.replace(/^(?:ตำบล|ต\.|แขวง)\s*/,'');if(type==='district')s=s.replace(/^(?:อำเภอ|อ\.|เขต)\s*/,'');if(type==='province')s=s.replace(/^(?:จังหวัด|จ\.)\s*/,'');return s.trim();};
  const joinAddress=p=>{const sub=cleanArea(p.subdistrict,'subdistrict'),dis=cleanArea(p.district,'district'),pro=cleanArea(p.province,'province'),bkk=pro==='กรุงเทพมหานคร';return [p.addressLine,sub?`${bkk?'แขวง':'ต.'}${sub}`:'',dis?`${bkk?'เขต':'อ.'}${dis}`:'',pro?`${bkk?'':'จ.'}${pro}`:'',p.postalCode].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();};
  const dedupe=(rows,keyFn)=>{const s=new Set();return rows.filter(x=>{const k=keyFn(x);if(s.has(k))return false;s.add(k);return true;});};
  function matrixToObjects(matrix){const rows=Array.isArray(matrix)?matrix:[];const hi=rows.findIndex(r=>{const k=(r||[]).map(norm);return k.includes('donorid')&&(k.includes('idcard')||k.includes('note')||k.includes('deferreason')||k.includes('bagnumber'));});if(hi<0)throw new Error('หาแถวหัวตาราง Donor_ID ไม่พบ');const h=(rows[hi]||[]).map(v=>String(v??'').trim());return rows.slice(hi+1).filter(r=>(r||[]).some(v=>String(v??'').trim()!=='')).map(r=>Object.fromEntries(h.map((x,i)=>[x||`COL_${i+1}`,r?.[i]??''])));}
  function classify(rows){if(!rows.length)return '';const k=new Set(Object.keys(rows[0]||{}).map(norm));if(k.has('donorid')&&k.has('idcard'))return'donors';if(k.has('donorid')&&k.has('deferreason'))return'defers';if(k.has('donorid')&&k.has('note'))return'notes';if(k.has('donorid')&&k.has('bagnumber'))return'sero';return'';}
  function parseCsvMatrix(text){const rows=[];let row=[],cell='',q=false;const src=String(text||'').replace(/^\uFEFF/,'');for(let i=0;i<src.length;i++){const ch=src[i],next=src[i+1];if(ch==='"'&&q&&next==='"'){cell+='"';i++;}else if(ch==='"')q=!q;else if(ch===','&&!q){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!q){if(ch==='\r'&&next==='\n')i++;row.push(cell);cell='';if(row.some(v=>String(v).trim()!==''))rows.push(row);row=[];}else cell+=ch;}row.push(cell);if(row.some(v=>String(v).trim()!==''))rows.push(row);return rows;}
  async function readReportFile(file){let matrix;if(/\.xlsx?$/i.test(file.name)){if(!window.XLSX)throw new Error('ตัวอ่าน Excel ยังไม่พร้อม');const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false}),ws=wb.Sheets[wb.SheetNames[0]];matrix=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true});}else matrix=parseCsvMatrix(await file.text());const rows=matrixToObjects(matrix),type=classify(rows);if(!type)throw new Error(`ไม่รู้จักรูปแบบรายงาน: ${file.name}`);return{type,rows,name:file.name};}
  function baseProfile(raw,idCard){const p={idCard,prefix:String(pick(raw,['Prefix','คำนำหน้า'])).trim(),fname:String(pick(raw,['Name','FirstName','ชื่อ'])).trim(),lname:String(pick(raw,['Lastname','LastName','นามสกุล'])).trim(),birth:excelDate(pick(raw,['DOB','BirthDate','วันเกิด'])),gender:genderCode(pick(raw,['Sex','Gender','เพศ'])),addressLine:String(pick(raw,['Address','ที่อยู่'])).trim(),subdistrict:cleanArea(pick(raw,['Tambol','Subdistrict','ตำบล']),'subdistrict'),district:cleanArea(pick(raw,['Amper','District','อำเภอ']),'district'),province:cleanArea(pick(raw,['Province','จังหวัด']),'province'),postalCode:String(pick(raw,['Post','PostalCode','Zip','รหัสไปรษณีย์'])).trim(),phone:phoneText(pick(raw,['Tel','Phone','Telephone','โทรศัพท์'])),email:String(pick(raw,['email','Email','E-mail','อีเมล'])).trim(),occupation:String(pick(raw,['Occupation','อาชีพ'])).trim(),bloodGroupHistory:String(pick(raw,['BloodGroup','Blood Group','หมู่เลือด'])).trim(),donorIds:[],donorIdsAll:[],donationHistory:[],alerts:{notes:[],defers:[],seroNat:[]},_latestRank:0,updatedAt:new Date().toISOString()};p.address=joinAddress(p);return p;}
  async function buildProfiles(files){
    const parsed=await Promise.all(files.map(readReportFile)),g={};
    parsed.forEach(x=>{if(g[x.type])throw new Error(`พบรายงานชนิด ${x.type} ซ้ำ`);g[x.type]=x;});
    const missing=['donors','notes','defers','sero'].filter(k=>!g[k]);if(missing.length)throw new Error(`ไฟล์ยังไม่ครบ 4 ชุด: ขาด ${missing.join(', ')}`);
    const links=new Map(),profiles=new Map();let invalid=0,sourceFromDate='',sourceThroughDate='';
    for(const raw of g.donors.rows){
      const donorId=donorIdText(pick(raw,['Donor_ID','Donor_id','DonorID'])),id=idCardText(pick(raw,['IDCard','ID_Card','ID Card','เลขบัตรประชาชน']));
      if(!/^\d{13}$/.test(id)){invalid++;continue;}
      if(donorId){if(!links.has(donorId))links.set(donorId,new Set());links.get(donorId).add(id);}
      let p=profiles.get(id);if(!p){p=baseProfile(raw,id);profiles.set(id,p);}
      const rawDate=pick(raw,['DonateDate','DonationDate','วันที่บริจาค']),ymd=valueToYmd(rawDate),rank=dateRank(rawDate);
      if(ymd){if(!sourceFromDate||ymd<sourceFromDate)sourceFromDate=ymd;if(!sourceThroughDate||ymd>sourceThroughDate)sourceThroughDate=ymd;}
      if(rank>=(p._latestRank||0)){const latest=baseProfile(raw,id);latest.donorIds=p.donorIds;latest.donorIdsAll=p.donorIdsAll;latest.donationHistory=p.donationHistory;latest.alerts=p.alerts;latest._latestRank=rank;p=latest;profiles.set(id,p);}
      if(donorId&&!p.donorIds.includes(donorId))p.donorIds.push(donorId);
      if(donorId&&!p.donorIdsAll.includes(donorId))p.donorIdsAll.push(donorId);
      p.donationHistory.push({date:excelDate(rawDate,true),ymd:ymd||'',component:String(pick(raw,['BloodComponent','Component','ส่วนประกอบ'])).trim(),unitNo:String(pick(raw,['Unit No','UnitNo','Bagnumber','BagNumber'])).trim(),donorId:donorId,donationNo:String(pick(raw,['ครั้งที่บริจาค','Donation No','DonationNo'])).trim(),group:String(pick(raw,['BloodGroup','Blood Group','หมู่เลือด'])).trim(),_rank:rank});
    }

    // เก็บ Donor_ID ที่ mapping ชัดเจนเท่านั้น เพื่อไม่ผูกคนผิดเมื่อ LIS มี Donor_ID ซ้ำ/ชนกัน
    for(const p of profiles.values()){p.donorIdsAll=[...new Set((p.donorIdsAll||p.donorIds||[]).filter(Boolean))];p.donorIds=(p.donorIds||[]).filter(d=>links.get(d)?.size===1);}

    const noteRows=g.notes.rows.map(raw=>({raw,id:donorIdText(pick(raw,['Donor_ID','Donor_id','DonorID']))})).filter(x=>x.id);
    const deferRows=g.defers.rows.map(raw=>({raw,id:donorIdText(pick(raw,['Donor_ID','Donor_id','DonorID']))})).filter(x=>x.id);
    const seroRows=g.sero.rows.map(raw=>({raw,id:donorIdText(pick(raw,['Donor_id','Donor_ID','DonorID']))})).filter(x=>x.id);
    const alertIds=[...new Set([...noteRows,...deferRows,...seroRows].map(x=>x.id))];

    // ถ้ารายงานรอบใหม่เป็นช่วงวันสั้น ๆ ให้ใช้ Donor_ID mapping จากฐานเดิม เพื่อยังเชื่อม Note/Defer/Sero-NAT ของคนเก่าได้
    const needResolve=alertIds.filter(id=>!links.has(id)||links.get(id).size!==1);
    if(needResolve.length&&window.cnmiSupabaseApi?.resolveDonorIds){
      const resolved=await window.cnmiSupabaseApi.resolveDonorIds(needResolve);
      Object.entries(resolved||{}).forEach(([donorId,idCard])=>{if(/^\d{13}$/.test(String(idCard||''))){links.set(String(donorId),new Set([String(idCard)]));}});
      const oldCards=[...new Set(Object.values(resolved||{}).map(String).filter(x=>/^\d{13}$/.test(x)&&!profiles.has(x)))];
      if(oldCards.length){
        const oldMap=await window.cnmiSupabaseApi.getDonorHistories(oldCards);
        Object.entries(oldMap||{}).forEach(([id,p])=>{if(p){const clone=typeof structuredClone==='function'?structuredClone(p):JSON.parse(JSON.stringify(p));clone.alerts=clone.alerts||{};clone.alerts.defers=[];profiles.set(id,clone);}});
      }
    }

    // Active Defer เป็นสถานะปัจจุบันของรายงานรอบล่าสุด: คนที่ถูกแตะในรอบนี้เริ่มจาก defer ว่างแล้วค่อยเติมรายการปัจจุบัน
    for(const p of profiles.values()){p.alerts=p.alerts||{notes:[],defers:[],seroNat:[]};p.alerts.notes=p.alerts.notes||[];p.alerts.defers=[];p.alerts.seroNat=p.alerts.seroNat||[];}

    const unmatched=new Set(),attach=(donorId,kind,item)=>{const cards=links.get(donorId);if(!cards||cards.size!==1){unmatched.add(donorId);return;}const idCard=[...cards][0];let p=profiles.get(idCard);if(!p){unmatched.add(donorId);return;}p.alerts=p.alerts||{notes:[],defers:[],seroNat:[]};p.alerts[kind]=p.alerts[kind]||[];if(!p.donorIds)p.donorIds=[];if(!p.donorIds.includes(donorId))p.donorIds.push(donorId);p.alerts[kind].push(item);};
    for(const x of noteRows)attach(x.id,'notes',{date:excelDate(pick(x.raw,['Note Date','NoteDate']),true),note:String(pick(x.raw,['Note','Donor Note'])).trim(),status:String(pick(x.raw,['DonorStatus','Donor Status'])).trim()});
    for(const x of deferRows)attach(x.id,'defers',{date:excelDate(pick(x.raw,['Defer Date','DeferDate']),true),reason:String(pick(x.raw,['DeferReason','Defer Reason'])).trim(),until:excelDate(pick(x.raw,['วันสิ้นสุด Defer','Defer End','DeferEnd']))||String(pick(x.raw,['วันสิ้นสุด Defer','Defer End','DeferEnd'])).trim(),status:String(pick(x.raw,['DonorStatus','Donor Status'])).trim()});
    for(const x of seroRows)attach(x.id,'seroNat',{flag:true});

    let n=0,d=0,s=0;for(const p of profiles.values()){p.donationHistory=dedupe(p.donationHistory||[],x=>`${x.date}|${x.unitNo}|${x.component}`).sort((a,b)=>(b._rank||0)-(a._rank||0));p.donationHistory.forEach(x=>delete x._rank);p.alerts.notes=dedupe(p.alerts.notes||[],x=>`${x.date}|${x.note}|${x.status}`);p.alerts.defers=dedupe(p.alerts.defers||[],x=>`${x.date}|${x.reason}|${x.until}|${x.status}`);p.alerts.seroNat=(p.alerts.seroNat||[]).length?[{flag:true}]:[];delete p._latestRank;if(p.alerts.notes.length)n++;if(p.alerts.defers.length)d++;if(p.alerts.seroNat.length)s++;}
    return {profiles:[...profiles.values()],summary:{importedAt:new Date().toISOString(),donorProfiles:profiles.size,sourceDonorRows:g.donors.rows.length,donorWithNote:n,donorWithDefer:d,donorWithSeroNat:s,invalidIdCardRows:invalid,unmatchedAlertDonorIds:unmatched.size,sourceFromDate,sourceThroughDate,sourceFromDateThai:thaiDateFromYmd(sourceFromDate),sourceThroughDateThai:thaiDateFromYmd(sourceThroughDate)}};
  }
  function setText(id,text,cls){const n=$(id);if(!n)return;n.textContent=text;if(cls)n.className=cls;}
  const centralLockIds=['prefix','fname','lname','birth_date','gender','address','subdistrict','district','province','postal_code','phone','donor_id','donation_no','occupation_type','occupation_detail'];
  function setCentralProfileLock(profile=null,lock=false){
    const valueMap={prefix:profile?.prefix,fname:profile?.fname,lname:profile?.lname,birth_date:profile?.birth,gender:profile?.gender,address:profile?.addressLine||profile?.address,subdistrict:profile?.subdistrict,district:profile?.district,province:profile?.province,postal_code:profile?.postalCode,phone:profile?.phone,donor_id:(profile?.donorIds||[])[0]||'',donation_no:(profile?.donationHistory||[])[0]?.donationNo||'',occupation_type:profile?.occupation,occupation_detail:profile?.occupation};
    centralLockIds.forEach(id=>{
      const el=$(id);if(!el)return;
      const should=!!lock&&String(valueMap[id]??'').trim()!=='';
      el.classList.toggle('cnmi-central-locked',should);
      if(should){el.setAttribute('aria-readonly','true');el.title='ข้อมูลจาก AI-LIS ใช้เป็นข้อมูลหลัก ไม่แก้จากหน้าออกหน่วย';}
      else{el.removeAttribute('aria-readonly');if(el.title==='ข้อมูลจาก AI-LIS ใช้เป็นข้อมูลหลัก ไม่แก้จากหน้าออกหน่วย')el.removeAttribute('title');}
      if(el.tagName==='SELECT'){el.style.pointerEvents=should?'none':'';el.tabIndex=should?-1:0;}
      else if('readOnly' in el)el.readOnly=should;
    });
  }
  function clearPanel(){setCentralProfileLock(null,false);const p=$('donor-history-panel');if(p){p.hidden=true;p.replaceChildren();}}
  function currentAdvanceIdentityKey(){
    const kind=window.getRegisterIdentityType?.()||'thai';
    return kind==='passport'?String($('passport_number')?.value||'').toUpperCase().replace(/[^A-Z0-9]/g,''):String($('id_card')?.value||'').replace(/\D/g,'');
  }
  const compactPersonName=v=>String(v||'').trim().toLowerCase().replace(/^(?:นางสาว|น\.ส\.?|นาย|นาง|ด\.ช\.?|ด\.ญ\.?|เด็กชาย|เด็กหญิง)\s*/,'').replace(/[^a-z0-9ก-๙]/g,'');
  function resetAdvanceIdentityCheck(){advanceIdentityVerified=false;verifiedAdvanceIdentityKey='';advanceDocumentRead=false;advanceDocumentIdentityKey='';advanceIdentityCheck={status:'pending',message:'',method:'',documentRead:false,canManualConfirm:false};}
  function isAdvanceIdentityVerified(){return !!activeAdvanceRegistration&&advanceIdentityVerified&&!!verifiedAdvanceIdentityKey&&currentAdvanceIdentityKey()===verifiedAdvanceIdentityKey;}
  function getAdvanceIdentityVerification(){return {...advanceIdentityCheck,verified:isAdvanceIdentityVerified()};}
  function invalidateAdvanceIdentityVerification(){
    if(!activeAdvanceRegistration)return;
    resetAdvanceIdentityCheck();
    window.updateAdvanceRegisterBanner?.(activeAdvanceRegistration);
  }
  function compareAdvanceDemographics(actualProfile){
    const a=activeAdvanceRegistration;if(!a)return {ok:true,message:''};
    if((a.identityType||'thai')==='passport')return {ok:true,message:'Passport จริงยืนยันแล้ว'};
    const ef=compactPersonName(a.fname),el=compactPersonName(a.lname),eb=valueToYmd(a.birth);
    if(!ef||!el||!eb)return {ok:false,pending:true,message:'รายชื่อแจ้งล่วงหน้าขาดชื่อ/นามสกุล/วันเกิด จึงยังใช้ประวัติกาชาดไม่ได้'};
    const af=compactPersonName(actualProfile?.fname||actualProfile?.firstName),al=compactPersonName(actualProfile?.lname||actualProfile?.lastName),ab=valueToYmd(actualProfile?.birthDate||actualProfile?.birth);
    if(!af||!al||!ab)return {ok:false,pending:true,message:'อ่านบัตรจริงแล้ว แต่ยังอ่านชื่อ/นามสกุล/วันเกิดอัตโนมัติไม่ครบ'};
    const dif=[];if(ef!==af)dif.push('ชื่อ');if(el!==al)dif.push('นามสกุล');if(eb!==ab)dif.push('วันเกิด');
    if(dif.length)return {ok:false,mismatch:true,message:`${dif.join(' / ')} จากบัตรจริงไม่ตรงกับรายชื่อที่เลือก`};
    return {ok:true,message:'ชื่อ + นามสกุล + วันเกิดตรงกับรายชื่อที่เลือก'};
  }
  function markAdvanceIdentityVerified({method='manual',actualProfile=null}={}){
    if(!activeAdvanceRegistration)return true;
    const kind=window.getRegisterIdentityType?.()||'thai',key=currentAdvanceIdentityKey();
    if(kind==='thai'&&!/^\d{13}$/.test(key))return false;
    if(kind==='passport'&&key.length<5)return false;
    if(method==='staff-confirm'){
      if(!advanceDocumentRead||!advanceDocumentIdentityKey||advanceDocumentIdentityKey!==key){
        advanceIdentityCheck={status:'pending',message:'กรุณาอ่านบัตรจริงก่อนยืนยันด้วยตา',method,documentRead:false,canManualConfirm:false};
        window.updateAdvanceRegisterBanner?.(activeAdvanceRegistration);return false;
      }
      advanceIdentityVerified=true;verifiedAdvanceIdentityKey=key;
      advanceIdentityCheck={status:'verified',message:'เจ้าหน้าที่ตรวจชื่อ + นามสกุล + วันเกิดกับบัตรจริงแล้ว',method,documentRead:true,canManualConfirm:false};
    }else{
      advanceDocumentRead=true;advanceDocumentIdentityKey=key;
      const cmp=compareAdvanceDemographics(actualProfile);
      if(cmp.ok){
        advanceIdentityVerified=true;verifiedAdvanceIdentityKey=key;
        advanceIdentityCheck={status:'verified',message:cmp.message||'',method,documentRead:true,canManualConfirm:false};
      }else{
        advanceIdentityVerified=false;verifiedAdvanceIdentityKey='';
        advanceIdentityCheck={status:cmp.mismatch?'mismatch':'pending',message:cmp.message||'',method,documentRead:true,canManualConfirm:true};
      }
    }
    activeAdvanceRegistration={...activeAdvanceRegistration,identityVerified:isAdvanceIdentityVerified(),verifiedIdentityKey:isAdvanceIdentityVerified()?key:'',verifyMethod:method,identityCheckStatus:advanceIdentityCheck.status};
    window.updateAdvanceRegisterBanner?.(activeAdvanceRegistration);
    return isAdvanceIdentityVerified();
  }

  const line=(text,cls='')=>{const d=document.createElement('div');d.className=cls;d.textContent=text;return d;};
  function listBox(title,items,formatter,cls,max=5){const box=document.createElement('div');box.className=`preload-alert ${cls}`;box.appendChild(line(title,'fw-bold'));const ul=document.createElement('ul');ul.className='mb-0 mt-1 ps-4';items.slice(0,max).forEach(x=>{const li=document.createElement('li');li.textContent=formatter(x);ul.appendChild(li);});if(items.length>max){const li=document.createElement('li');li.textContent=`ดูเพิ่มเติมได้ในประวัติทั้งหมด (${items.length.toLocaleString()} รายการ)`;li.className='text-muted';ul.appendChild(li);}box.appendChild(ul);return box;}
  function donationOrdinal(hist){const rows=Array.isArray(hist)?hist:[];const first=rows.find(x=>String(x?.donationNo||'').trim());if(!first)return '';return String(first.donationNo).trim().replace(/\.0+$/,'');}
  const bagKey=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const ymdFromItem=x=>String(x?.ymd||'').trim()||valueToYmd(x?.date||'');
  function combinedHistory(hist,mobile){
    const ai=(Array.isArray(hist)?hist:[]).map(x=>({...x,source:'AI-LIS'}));
    const used=new Set();
    const out=[];
    for(const m of (Array.isArray(mobile)?mobile:[])){
      const mb=bagKey(m.bag),my=ymdFromItem(m);
      let ix=-1;
      if(mb) ix=ai.findIndex((h,i)=>!used.has(i)&&bagKey(h.unitNo)===mb);
      if(ix<0&&my&&String(m.status||'').includes('ผ่าน')){
        const candidates=ai.map((h,i)=>({h,i})).filter(z=>!used.has(z.i)&&ymdFromItem(z.h)===my);
        if(candidates.length===1) ix=candidates[0].i;
      }
      if(ix>=0){
        used.add(ix);const h=ai[ix];
        out.push({...h,source:'Mobile + AI-LIS',dn:m.dn||'',location:m.location||'',status:m.status||'',bag:m.bag||h.unitNo||'',date:h.date||m.date||'',ymd:h.ymd||m.ymd||'',donorId:h.donorId||m.donorId||'',donationNo:h.donationNo||m.donationNo||''});
      }else out.push({date:m.date||m.ymd||'',ymd:m.ymd||valueToYmd(m.date),component:m.component||'',unitNo:m.bag||'',bag:m.bag||'',donationNo:m.donationNo||'',donorId:m.donorId||'',group:m.group||'',dn:m.dn||'',location:m.location||'',status:m.status||'',source:m.source==='mobile+lis'?'Mobile + AI-LIS':'Blood Mobile'});
    }
    ai.forEach((h,i)=>{if(!used.has(i))out.push(h);});
    return out.sort((a,b)=>String(ymdFromItem(b)).localeCompare(String(ymdFromItem(a)))||String(b.date||'').localeCompare(String(a.date||'')));
  }
  function historyTable(items){
    const box=document.createElement('div');box.className='preload-alert preload-history';
    const head=document.createElement('div');head.className='d-flex flex-wrap justify-content-between align-items-center gap-2';
    const title=document.createElement('div');title.className='fw-bold';title.textContent=`ประวัติย้อนหลังทั้งหมด (${items.length.toLocaleString()} รายการ)`;head.appendChild(title);
    const btn=document.createElement('button');btn.type='button';btn.className='btn btn-outline-primary btn-sm';btn.textContent=items.length>5?`ดูทั้งหมด ${items.length.toLocaleString()} รายการ`:'แสดงทั้งหมด';head.appendChild(btn);box.appendChild(head);
    const wrap=document.createElement('div');wrap.className='table-responsive mt-2';box.appendChild(wrap);
    const render=all=>{
      const rows=all?items:items.slice(0,5);
      const tbl=document.createElement('table');tbl.className='table table-sm table-bordered align-middle mb-0';
      tbl.innerHTML='<thead><tr><th style="white-space:nowrap">วันที่</th><th style="white-space:nowrap">ครั้งที่</th><th>รายการ</th><th style="white-space:nowrap">Unit / Bag</th><th>ออกหน่วย</th><th style="white-space:nowrap">แหล่งข้อมูล</th></tr></thead>';
      const tb=document.createElement('tbody');
      rows.forEach(x=>{
        const tr=document.createElement('tr');
        const unit=String(x.unitNo||x.bag||'').trim();
        const cant=/บริจาคไม่ได้|ไม่ได้บริจาค/i.test(unit);
        const cols=[x.date||'-',x.donationNo?String(x.donationNo).replace(/\.0+$/,''):'-',x.component||x.status||'-',cant?'บริจาคไม่ได้':(unit||'-'),[x.dn?`DN ${x.dn}`:'',x.location||''].filter(Boolean).join(' · ')||'-',x.source||'-'];
        cols.forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===3&&cant)td.className='text-danger fw-bold';tr.appendChild(td);});tb.appendChild(tr);
      });
      tbl.appendChild(tb);wrap.replaceChildren(tbl);
      btn.textContent=all?'ย่อประวัติ':'ดูทั้งหมด '+items.length.toLocaleString()+' รายการ';btn.dataset.expanded=all?'1':'0';
    };
    btn.addEventListener('click',()=>render(btn.dataset.expanded!=='1'));
    render(items.length<=5);
    if(items.length<=5)btn.hidden=true;
    return box;
  }
  function advanceToProfile(a){
    if(!a)return null;
    const last=Number.isInteger(Number(a.lastDonationNo))?Number(a.lastDonationNo):null;
    // เลขประชาชนในไฟล์กาชาดเป็น reference only; profile ที่ใช้จริงต้องอิงเลขจากบัตรจริงหลังยืนยัน
    const realKey=isAdvanceIdentityVerified()?currentAdvanceIdentityKey():'';
    const isPass=(a.identityType||'thai')==='passport';
    return {identityType:isPass?'passport':'thai',identityKey:realKey,idCard:isPass?'':realKey,passportNumber:isPass?realKey:'',nationality:'',prefix:a.prefix||'',fname:a.fname||'',lname:a.lname||'',birth:a.birth||'',gender:'',address:'',addressLine:'',subdistrict:'',district:'',province:'',postalCode:'',phone:a.phone||'',occupation:'',photoData:'',photoUpdatedAt:'',bloodGroupHistory:a.bloodGroup||'',donorIds:[],donorIdsAll:[],donationHistory:[],mobileVisits:[],alerts:{notes:[],defers:[],seroNat:[]},advanceRegistration:a,advanceLastDonationNo:last,historySource:'advance-list'};
  }
  function advanceSourceBox(p){
    const a=p?.advanceRegistration;if(!a)return null;
    const central=(p?.donationHistory?.length||0)||(p?.mobileVisits?.length||0);
    if(central)return null;
    const parts=[];
    if(String(a.donorId||'').trim())parts.push(`Donor ID <strong>${escapeHtml(String(a.donorId))}</strong>`);
    if(Number.isInteger(Number(a.lastDonationNo)))parts.push(`เดิม <strong>${Number(a.lastDonationNo)} ครั้ง</strong>`);
    if(!parts.length)return null;
    const box=document.createElement('div');box.className='preload-alert preload-note py-2';
    box.innerHTML=`📋 ${parts.join(' · ')}`;return box;
  }
  function donorReactionBox(p){
    const rows=Array.isArray(p?.donorReactions)?p.donorReactions:[];
    if(!rows.length)return null;
    const box=document.createElement('div');box.className='preload-alert preload-danger';
    const latest=rows[0]||{};
    const date=latest.reactionDate?` · ล่าสุด ${escapeHtml(String(latest.reactionDate))}`:'';
    const type=latest.reactionType?` · ${escapeHtml(String(latest.reactionType))}`:'';
    const sev=latest.severity?` · ระดับ ${escapeHtml(String(latest.severity))}`:'';
    box.innerHTML=`<strong>⚠ เคยมี Donor Reaction ${rows.length} ครั้ง</strong>${date}${type}${sev}<div class="small mt-1">กรุณาเปิดดูประวัติ Reaction และตรวจสอบข้อมูลก่อนดำเนินการต่อ</div>`;
    return box;
  }
  function renderProfile(p){
    clearPanel();const panel=$('donor-history-panel');if(!panel||!p)return;panel.hidden=false;
    const hist=Array.isArray(p.donationHistory)?p.donationHistory:[],mobile=Array.isArray(p.mobileVisits)?p.mobileVisits:[],a=p.alerts||{},ordinal=donationOrdinal(hist);
    const advanceBox=advanceSourceBox(p);if(advanceBox)panel.appendChild(advanceBox);
    const reactionBox=donorReactionBox(p);if(reactionBox)panel.appendChild(reactionBox);
    const advanceOnly=p.historySource==='advance-list'&&!hist.length&&!mobile.length;if(advanceOnly)return;
    const ids=[...new Set([...(p.donorIdsAll||[]),...(p.donorIds||[]),...mobile.map(x=>x?.donorId||'')].filter(Boolean))];
    // คำเตือนต้องอยู่ก่อนประวัติ เพื่อไม่ให้ถูกกลบด้วยรายการย้อนหลัง
    if((a.defers||[]).length)panel.appendChild(listBox(`ติด Defer ปัจจุบัน (${a.defers.length}) — กรุณาตรวจสอบก่อนดำเนินการ`,a.defers,x=>`${x.reason||'ไม่ระบุเหตุผล'}${x.until?` · ถึง ${x.until}`:''}`,'preload-danger',4));
    if((a.seroNat||[]).length)panel.appendChild(listBox('Sero + NAT ผิดปกติ',a.seroNat,()=>`ให้ติดต่อห้องบริจาคโลหิตในเวลาทำการ เพื่อดูข้อมูลในระบบ LIS ของโรงพยาบาล`,'preload-danger',1));
    if((a.notes||[]).length)panel.appendChild(listBox(`Donor Note (${a.notes.length})`,a.notes,x=>`${x.note||'ไม่มีข้อความ'}${x.date?` · ${x.date}`:''}`,'preload-note',5));
    const summary=document.createElement('div');summary.className='preload-alert preload-history';
    const title=document.createElement('div');title.className='preload-history-title';title.textContent=(p.historySource==='advance-list'&&!hist.length&&!mobile.length)?'พบรายชื่อผู้บริจาคแจ้งล่วงหน้า':'พบประวัติผู้บริจาคเดิม';summary.appendChild(title);
    const stack=document.createElement('div');stack.className='preload-photo-row';
    const summaryStack=document.createElement('div');summaryStack.className='preload-summary-stack';
    if(String(p.photoData||'').trim()){const img=document.createElement('img');img.className='preload-photo-thumb';img.src=String(p.photoData||'');img.alt='รูปผู้บริจาค';stack.appendChild(img);}
    const grid=document.createElement('div');grid.className='row g-2 mt-1';
    const advanceNo=Number.isInteger(Number(p.advanceRegistration?.lastDonationNo))?Number(p.advanceRegistration.lastDonationNo):null;
    const cards=[['ครั้งก่อนมาวันนี้',ordinal?`ครั้งที่ ${ordinal}`:(advanceNo!==null?`${advanceNo} ครั้ง (กาชาด)`:'ไม่พบค่า')],['ประวัติ AI-LIS ที่นำเข้า',`${hist.length.toLocaleString()} รายการ`],['ประวัติ Blood Mobile',`${mobile.length.toLocaleString()} Visit`],['หมู่เลือดอ้างอิง',p.bloodGroupHistory||'-']];
    cards.forEach(([k,v])=>{const c=document.createElement('div');c.className='col-6 col-lg-3';c.innerHTML=`<div class="border rounded p-2 h-100"><div class="small text-muted">${k}</div><div class="fw-bold">${v}</div></div>`;grid.appendChild(c);});summaryStack.appendChild(grid);
    if(ids.length){const d=document.createElement('div');d.className='small mt-2';d.innerHTML=`<strong>Donor ID:</strong> ${ids.map(x=>escapeHtml(String(x))).join(', ')}`;summaryStack.appendChild(d);}stack.appendChild(summaryStack);summary.appendChild(stack);panel.appendChild(summary);
    const all=combinedHistory(hist,mobile);if(all.length)panel.appendChild(historyTable(all));
  }
  async function findDonor(id){const clean=String(id||'').replace(/\D/g,'');if(!/^\d{13}$/.test(clean))return null;const key='thai:'+clean;if(mem.has(key))return mem.get(key);const p=await window.cnmiSupabaseApi.getDonorHistory(clean);if(p){p.identityType='thai';p.identityKey=clean;mem.set(key,p);}return p;}
  async function findDonorPassport(passport){const pass=String(passport||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!pass)return null;const key='passport:'+pass;if(mem.has(key))return mem.get(key);const p=await window.cnmiSupabaseApi.getDonorByPassport(pass);if(p)mem.set(key,p);return p;}
  async function findMany(ids){const keys=[...new Set((ids||[]).map(x=>String(x||'').trim()).filter(x=>/^\d{13}$/.test(x)||/^LEGACY:[0-9a-f]{32}$/i.test(x)))];const result={};const thai=keys.filter(x=>/^\d{13}$/.test(x));const missingThai=thai.filter(x=>!mem.has('thai:'+x));if(missingThai.length){const got=await window.cnmiSupabaseApi.getDonorHistories(missingThai);Object.entries(got||{}).forEach(([k,v])=>mem.set('thai:'+k,v));}thai.forEach(k=>{if(mem.has('thai:'+k))result[k]=mem.get('thai:'+k);});const other=keys.filter(x=>/^LEGACY:/i.test(x));if(other.length){try{const r=await window.cnmiSupabaseApi.call('getDonorsByIds',{data:JSON.stringify({ids:other})});for(const d of (r?.donors||[]))result[d.identityKey||d.idCard]=d;}catch{}}return result;}
  async function upsertBasic(){return;}
  function currentLocalYmd(){const d=new Date(),off=d.getTimezoneOffset()*60000;return new Date(d.getTime()-off).toISOString().slice(0,10);}
  function registrationSuggestion(p){
    const hist=Array.isArray(p?.donationHistory)?p.donationHistory:[],mobile=Array.isArray(p?.mobileVisits)?p.mobileVisits:[];
    const today=currentLocalYmd();
    const todayMobile=mobile.find(x=>ymdFromItem(x)===today&&(x.donorId||x.donationNo));
    const histDonor=hist.find(x=>String(x?.donorId||'').trim())?.donorId||'';
    const mobileDonor=mobile.find(x=>String(x?.donorId||'').trim())?.donorId||'';
    const advanceDonor=String(p?.advanceRegistration?.donorId||'').trim();
    // CNMI เป็นสาขากาชาด: ถ้ามี Donor ID ที่เช็กไว้ล่วงหน้าให้เตรียมใช้ได้
    // แต่ถ้าอ่านบัตรจริงแล้วพบ AI-LIS/Blood Mobile ระบบของเราจะใช้ค่าที่พบจริงก่อนเสมอ
    const donorId=(todayMobile?.donorId||histDonor||mobileDonor||p?.donorIds?.[0]||p?.donorIdsAll?.[0]||advanceDonor||'');
    if(todayMobile?.donationNo){const current=Number(String(todayMobile.donationNo).replace(/\.0+$/,''));return {donorId:String(donorId||''),lastDonationNo:String(Number.isInteger(current)&&current>0?current-1:0),historySource:'blood-mobile'};}
    const histNums=hist.map(x=>Number(String(x?.donationNo||'').replace(/\.0+$/,''))).filter(n=>Number.isInteger(n)&&n>0);
    if(histNums.length)return {donorId:String(donorId||''),lastDonationNo:String(Math.max(...histNums)),historySource:'ai-lis'};
    const mobileNums=mobile.map(x=>Number(String(x?.donationNo||'').replace(/\.0+$/,''))).filter(n=>Number.isInteger(n)&&n>0);
    if(mobileNums.length)return {donorId:String(donorId||''),lastDonationNo:String(Math.max(...mobileNums)),historySource:'blood-mobile'};
    const advanceNo=Number(p?.advanceRegistration?.lastDonationNo);
    if(Number.isInteger(advanceNo)&&advanceNo>=0)return {donorId:String(donorId||''),lastDonationNo:String(advanceNo),historySource:'advance-list'};
    return {donorId:String(donorId||''),lastDonationNo:'0',historySource:'manual'};
  }
  function applyAdvanceRegistration(a,{force=false}={}){
    if(!a)return null;
    setCentralProfileLock(null,false);
    activeAdvanceRegistration=a;resetAdvanceIdentityCheck();
    const p=advanceToProfile(a);
    const set=(id,v)=>{const el=$(id);if(!el||v===undefined||v===null||String(v).trim()==='')return;if(force||!String(el.value||'').trim())el.value=String(v).trim();};
    if(a.identityType==='passport'){window.setRegisterIdentityType?.('passport',{clear:false});const id=$('passport_number');if(id)id.value='';}else{window.setRegisterIdentityType?.('thai',{clear:false});const id=$('id_card');if(id)id.value='';}
    set('prefix',a.prefix);set('fname',a.fname);set('lname',a.lname);set('birth_date',a.birth);set('phone',a.phone);
    const sug=registrationSuggestion(p);currentRegistrationHistorySource=sug.historySource;
    const donorEl=$('donor_id'),noEl=$('donation_no');
    if(donorEl){donorEl.value=sug.donorId||'';donorEl.dataset.userEdited='0';}
    if(noEl){noEl.value=sug.lastDonationNo||'0';noEl.dataset.userEdited='0';window.updateDonationNoHint?.();}
    renderProfile(p);
    const redCrossDonor=String(a.donorId||'').trim();
    const redCrossNo=Number.isInteger(Number(a.lastDonationNo))?Number(a.lastDonationNo):null;
    const rc=[redCrossDonor?'Donor ID กาชาด '+redCrossDonor:'',redCrossNo!==null?'เคยบริจาค '+redCrossNo+' ครั้ง':''].filter(Boolean).join(' · ');
    setText('preload-register-status','เลือกจากรายชื่อแล้ว · อ่านบัตรจริงเพื่อยืนยัน','register-status-line text-warning fw-bold');
    window.updateAdvanceRegisterBanner?.(a);
    return p;
  }

  async function lookupFromRegister({fill=true}={}){
    const kind=window.getRegisterIdentityType?.()||'thai';
    let p=null,identityValue='',advance=null;
    const selectedBefore=activeAdvanceRegistration;
    const selectedIsVerified=!selectedBefore||isAdvanceIdentityVerified();
    if(kind==='passport'){
      identityValue=String($('passport_number')?.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
      if(identityValue.length<5){clearPanel();if(!selectedBefore){activeAdvanceRegistration=null;resetAdvanceIdentityCheck();currentRegistrationHistorySource='manual';window.updateAdvanceRegisterBanner?.(null);}window.resetDonorPhotoForIdentityChange?.();setText('preload-register-status',selectedBefore?'รายชื่อแจ้งล่วงหน้ายังรอยืนยัน Passport จริง':'','register-status-line text-muted');return null;}
      p=await findDonorPassport(identityValue);
      advance=selectedBefore||null;
    }else{
      identityValue=String($('id_card')?.value||'').replace(/\D/g,'');
      if(!/^\d{13}$/.test(identityValue)){clearPanel();if(!selectedBefore){activeAdvanceRegistration=null;resetAdvanceIdentityCheck();currentRegistrationHistorySource='manual';window.updateAdvanceRegisterBanner?.(null);}window.resetDonorPhotoForIdentityChange?.();setText('preload-register-status',selectedBefore?'รายชื่อแจ้งล่วงหน้ายังรออ่านบัตรจริง':'','register-status-line text-muted');return null;}
      // v15.6.70: ค้น AI-LIS/Blood Mobile ด้วยเลขจากบัตรจริงเสมอ และไม่ auto-link รายชื่อด้วยเลขประชาชนจากกาชาด
      p=await findDonor(identityValue);
      advance=selectedBefore||null;
    }
    const hadCentral=!!p;
    activeAdvanceRegistration=advance||null;
    if(p){p={...p,advanceRegistration:advance||null};}
    else if(advance&&selectedIsVerified){p=advanceToProfile(advance);}
    if(!p){
      clearPanel();currentRegistrationHistorySource='manual';if(!window.cnmiDonorPhotoState?.dirty)window.resetDonorPhotoForIdentityChange?.();
      const donorEl=$('donor_id'),noEl=$('donation_no');
      if(advance){const ap=advanceToProfile(advance),sug=registrationSuggestion(ap);if(donorEl&&donorEl.dataset.userEdited!=='1')donorEl.value=sug.donorId||'';if(noEl&&noEl.dataset.userEdited!=='1'){noEl.value=sug.lastDonationNo||'0';window.updateDonationNoHint?.();}}
      else{if(donorEl&&donorEl.dataset.userEdited!=='1')donorEl.value='';if(noEl&&noEl.dataset.userEdited!=='1'){noEl.value='0';window.updateDonationNoHint?.();}}
      const msg=advance&&!selectedIsVerified?'รออ่านบัตรจริงเพื่อยืนยัน':(kind==='passport'?'ไม่พบประวัติ Passport':'ไม่พบประวัติเดิม');
      setText('preload-register-status',msg,'register-status-line text-secondary');window.updateAdvanceRegisterBanner?.(advance);return null;
    }
    p.donorReactions=[];
    if(hadCentral||!activeAdvanceRegistration||isAdvanceIdentityVerified()){
      try{const rx=await window.cnmiSupabaseApi.call('getDonorReactions',{data:JSON.stringify({identityKey:p.identityKey||identityValue,limit:20})});if(rx?.status==='success'&&Array.isArray(rx.reactions))p.donorReactions=rx.reactions;}catch(err){console.warn('load donor reactions failed',err);}
    }
    const sug=registrationSuggestion(p);currentRegistrationHistorySource=sug.historySource||'manual';
    if(fill){
      const map={prefix:p.prefix,fname:p.fname,lname:p.lname,birth_date:p.birth,gender:genderCode(p.gender),address:p.addressLine||p.address,subdistrict:cleanArea(p.subdistrict,'subdistrict'),district:cleanArea(p.district,'district'),province:cleanArea(p.province,'province'),postal_code:p.postalCode,phone:p.phone,nationality:p.nationality};
      const centralWins=hadCentral&&currentRegistrationHistorySource==='ai-lis';
      Object.entries(map).forEach(([id0,v])=>{const n=$(id0);if(n&&v&&(centralWins||!n.value))n.value=v;});
      try{window.setOccupationUiFromStored?.(p.occupation||'',centralWins);}catch{}
      const donorEl=$('donor_id'),noEl=$('donation_no');
      if(donorEl&&donorEl.dataset.userEdited!=='1'){donorEl.value=sug.donorId||'';donorEl.dataset.userEdited='0';}
      if(noEl&&noEl.dataset.userEdited!=='1'){noEl.value=sug.lastDonationNo||'0';noEl.dataset.userEdited='0';window.updateDonationNoHint?.();}
    }
    window.setDonorPhotoPreview?.(p.photoData||'',{setOriginal:true,loadedForIdCard:p.identityKey||identityValue,preserveDirty:true});
    renderProfile(p);setCentralProfileLock(p,currentRegistrationHistorySource==='ai-lis');
    const alerts=(p.alerts?.notes?.length||0)+(p.alerts?.defers?.length||0)+(p.alerts?.seroNat?.length||0)+(p.donorReactions?.length||0);
    const sourceLabel=currentRegistrationHistorySource==='ai-lis'?'AI-LIS':currentRegistrationHistorySource==='blood-mobile'?'Blood Mobile':currentRegistrationHistorySource==='advance-list'?'รายชื่อแจ้งล่วงหน้า':'ข้อมูลที่กรอก';
    let message=alerts?`พบประวัติ · มีรายการเตือน ${alerts} รายการ · ใช้จำนวนครั้งจาก ${sourceLabel}`:`พบข้อมูลแล้ว · ใช้จำนวนครั้งจาก ${sourceLabel}`;
    if(activeAdvanceRegistration&&!isAdvanceIdentityVerified())message='รออ่านบัตรจริงเพื่อยืนยัน';
    setText('preload-register-status',message,alerts?'register-status-line text-danger fw-bold':(currentRegistrationHistorySource==='advance-list'?'register-status-line text-warning fw-bold':'register-status-line text-success fw-bold'));
    window.updateAdvanceRegisterBanner?.(activeAdvanceRegistration);
    return p;
  }

  async function refreshSummary(){const s=await window.cnmiSupabaseApi.getHistorySummary();const box=$('preload-summary'),coverage=$('preload-coverage');if(!box)return s;if(!s){box.textContent='ยังไม่มีฐานประวัติ 4 Reports ใน Supabase';box.className='fw-bold text-danger';if(coverage)coverage.textContent='';return null;}const x=s.summary||{};box.textContent=`ฐานกลางอัปเดต ${s.completed_at?new Date(s.completed_at).toLocaleString('th-TH'):''} · ผู้บริจาค ${Number(x.donorProfiles||0).toLocaleString()} คน · Note ${Number(x.donorWithNote||0).toLocaleString()} · Defer ${Number(x.donorWithDefer||0).toLocaleString()} · Sero/NAT ${Number(x.donorWithSeroNat||0).toLocaleString()}`;box.className='fw-bold text-success';if(coverage){if(x.sourceThroughDate){const from=x.sourceFromDateThai||thaiDateFromYmd(x.sourceFromDate),to=x.sourceThroughDateThai||thaiDateFromYmd(x.sourceThroughDate);coverage.innerHTML=`<strong>ข้อมูลรายชื่อผู้บริจาครอบล่าสุด:</strong> ${from&&from!==to?escapeHtml(from)+' – ':''}${escapeHtml(to)} <span class="text-muted">(อ้างอิงวันที่บริจาคล่าสุดในไฟล์รายชื่อ)</span><br><strong>รอบถัดไป:</strong> แนะนำ Export รายงานทั้ง 4 ไฟล์โดยเริ่มซ้ำจากวันที่ <strong>${escapeHtml(to)}</strong> เพื่อกันข้อมูลตกหล่น ระบบจะรวมรายการเดิมให้โดยไม่เพิ่มซ้ำ`;coverage.className='alert alert-info py-2 px-3 mb-3';}else{coverage.textContent='ยังอ่านวันที่ล่าสุดจากไฟล์รายชื่อผู้บริจาคไม่ได้ กรุณาตรวจช่วงวันที่ใน AI-LIS ก่อน Export รอบถัดไป';coverage.className='alert alert-warning py-2 px-3 mb-3';}}return s;}
  window.cnmiPreload={findDonor,findDonorPassport,findMany,upsertBasic,getSummary:refreshSummary,hasData:async()=>!!(await window.cnmiSupabaseApi.getHistorySummary()),refreshSummary,lookupFromRegister,renderProfile,clearPanel,applyAdvanceRegistration,getActiveAdvanceRegistration:()=>activeAdvanceRegistration,getRegistrationHistorySource:()=>currentRegistrationHistorySource,isAdvanceIdentityVerified,getAdvanceIdentityVerification,markAdvanceIdentityVerified,invalidateAdvanceIdentityVerification,confirmAdvanceIdentityForLookup:async()=>{if(!markAdvanceIdentityVerified({method:'staff-confirm'}))return alert('กรุณาอ่านบัตรจริงก่อน แล้วตรวจชื่อ + นามสกุล + วันเกิดบนบัตรให้ตรงกับรายชื่อที่เลือก');await lookupFromRegister({fill:true});},continueWithoutAdvanceRegistration:async()=>{const a=activeAdvanceRegistration;const same=(x,y)=>String(x||'').trim()===String(y||'').trim();if(a){[['prefix',a.prefix],['fname',a.fname],['lname',a.lname],['birth_date',a.birth],['phone',a.phone]].forEach(([id,v])=>{const el=$(id);if(el&&same(el.value,v))el.value='';});}activeAdvanceRegistration=null;resetAdvanceIdentityCheck();currentRegistrationHistorySource='manual';setCentralProfileLock(null,false);window.updateAdvanceRegisterBanner?.(null);await lookupFromRegister({fill:true});},clearAdvanceRegistration:()=>{activeAdvanceRegistration=null;resetAdvanceIdentityCheck();currentRegistrationHistorySource='manual';setCentralProfileLock(null,false);window.updateAdvanceRegisterBanner?.(null);}};
  window.importOnlinePreload=async()=>{const files=[...($('preload-report-files')?.files||[])];if(files.length!==4)return alert('กรุณาเลือกไฟล์รายงาน 4 ไฟล์พร้อมกัน');const btn=$('preload-import-btn');try{if(btn){btn.disabled=true;btn.textContent='กำลังอ่าน Excel...';}setText('preload-import-status','กำลังอ่านและรวมรายงาน 4 ชุด...','small fw-bold text-primary mt-2');const built=await buildProfiles(files);setText('preload-import-status',`เตรียม ${built.profiles.length.toLocaleString()} คนแล้ว · กำลังส่งขึ้น Supabase...`,'small fw-bold text-primary mt-2');await window.cnmiSupabaseApi.importSnapshot(built.profiles,built.summary,(phase,done,total)=>setText('preload-import-status',`${phase==='donors'?'อัปเดตผู้บริจาค':'อัปโหลดประวัติ'} ${done.toLocaleString()}/${total.toLocaleString()}`,'small fw-bold text-primary mt-2'));mem.clear();const current=await refreshSummary();const s=current?.summary||built.summary;alert(`อัปเดตฐานกลางสำเร็จ (เพิ่ม/ปรับปรุงจากฐานเดิม)
ผู้บริจาคในฐานรวม ${Number(s.donorProfiles||0).toLocaleString()} คน
Donor Note ${Number(s.donorWithNote||0).toLocaleString()} คน
Active Defer ${Number(s.donorWithDefer||0).toLocaleString()} คน
Sero/NAT ${Number(s.donorWithSeroNat||0).toLocaleString()} คน
${built.summary.sourceThroughDateThai?`ข้อมูลรายชื่อผู้บริจาคถึง ${built.summary.sourceThroughDateThai}\n`:''}รอบนี้จับคู่คำเตือนไม่ได้ ${Number(built.summary.unmatchedAlertDonorIds||0).toLocaleString()} Donor_ID`);}catch(err){console.error(err);setText('preload-import-status',`นำเข้าไม่สำเร็จ: ${err.message||err}`,'small fw-bold text-danger mt-2');alert(`นำเข้าไม่สำเร็จ\n${err.message||err}`);}finally{if(btn){btn.disabled=false;btn.textContent='อัปเดตฐานกลาง 4 Reports';}}};
  window.clearOnlinePreload=()=>alert('v15 ไม่ล้างฐานกลางจากหน้าเว็บ เพื่อป้องกันการลบข้อมูลผิดพลาด\nให้นำเข้า 4 Reports ชุดใหม่แทน ชุดใหม่จะถูกตั้งเป็น Active อัตโนมัติ');
  function csvEscape(v){const t=String(v??'');return /[",\n\r]/.test(t)?`"${t.replaceAll('"','""')}"`:t;}function downloadCsv(text,filename){const blob=new Blob(['\uFEFF'+text],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}function localYmd(){const d=new Date(),off=d.getTimezoneOffset()*60000;return new Date(d.getTime()-off).toISOString().slice(0,10);}
  window.exportOnlineLisCsv=async(manualOnly=false)=>{try{
    const date=$('lis-export-date')?.value||$('table-date')?.value||localYmd(),rows=await getVisitDataFast(date,true);
    if(!Array.isArray(rows))throw new Error(rows?.message||'โหลดข้อมูลไม่สำเร็จ');
    if(!rows.length)return alert('ไม่มีข้อมูลของวันที่เลือก');
    const needsManual=r=>r.collectionStatus==='failed'||r.labSubmission==='not_sent'||(r.collectionStatus==='undercollected'&&r.labSubmission!=='sent');
    const dnKey=r=>String(r.dn||'').trim();
    const bagKey=r=>{const b=String(r.bag||'').trim().toUpperCase();return b==='-'?'':b;};
    const heldDn=new Set(rows.filter(needsManual).map(dnKey).filter(Boolean));
    const heldBag=new Set(rows.filter(needsManual).map(bagKey).filter(Boolean));
    const hold=r=>needsManual(r)||heldDn.has(dnKey(r))||heldBag.has(bagKey(r));
    const held=rows.filter(hold);
    const selected=manualOnly?held:rows;
    if(!selected.length)return alert('ไม่มีรายการเจาะไม่ได้ / ไม่ส่งตรวจ');
    if(!manualOnly&&held.length&&!confirm('ส่งออกผู้บริจาคครบ '+selected.length+' ราย (รวมเคสเจาะไม่ได้ / ไม่ส่งตรวจ หรือ DN/เลขถุงเกี่ยวข้อง '+held.length+' ราย)\nต้องใช้ LIS Assistant v2.23 ขึ้นไป และตรวจสอบเคสพิเศษก่อนบันทึก AI-LIS\nส่งออกต่อหรือไม่?'))return;
    const orderedRows=[...selected].sort((a,b)=>{
      const x=String(a.dn??'').trim(),y=String(b.dn??'').trim();
      const nx=/^[0-9]+$/.test(x),ny=/^[0-9]+$/.test(y);
      if(nx!==ny)return nx?-1:1;
      if(nx){const xx=x.replace(/^0+/,''),yy=y.replace(/^0+/,'');return xx.length-yy.length || (xx<yy?-1:xx>yy?1:0);}
      return x.localeCompare(y);
    });
    const profiles=await findMany(orderedRows.map(r=>r.identityKey||r.dbIdCard||r.idCard));
    const prof=r=>profiles[r.identityKey||r.dbIdCard||r.idCard]||{};
    const cols=[
      ['DN',r=>r.dn],['Identity_Type',r=>r.identityType==='passport'?'PASSPORT':'THAI'],['ID_Card',r=>r.identityType==='passport'?'':r.idCard],['Passport_Number',r=>r.passportNumber||''],['Nationality',r=>r.nationality||''],
      ['Prefix',r=>(prof(r).prefix||r.prefix||'')],['FirstName',r=>(prof(r).fname||r.fname||'')],['LastName',r=>(prof(r).lname||r.lname||'')],['Birthdate',r=>(prof(r).birth||r.birth||'')],['Gender',r=>genderCode(prof(r).gender||r.gender||'')],
      ['Address',r=>(prof(r).addressLine||r.addressLine||prof(r).address||r.address||'')],['Subdistrict',r=>cleanArea(prof(r).subdistrict||r.subdistrict||'','subdistrict')],['District',r=>cleanArea(prof(r).district||r.district||'','district')],['Province',r=>cleanArea(prof(r).province||r.province||'','province')],['Postal_Code',r=>(prof(r).postalCode||r.postalCode||'')],
      ['Occupation',r=>(r.occupation||prof(r).occupation||'')],['Phone',r=>(prof(r).phone||r.phone||'')],['Email',r=>(prof(r).email||'')],['Weight',r=>r.weight],['BP',r=>r.bp],['Pulse',r=>r.pulse],['Temperature',r=>r.temp],['Hb',r=>r.hb],['Blood_Group',r=>r.group],['Bag_Number',r=>r.bag==='-'?'':r.bag],['Bag_Lot',r=>r.bagLot||''],['Donor_Type',r=>r.type],['Screening_Status',r=>r.status],['Collection_Status',r=>r.collectionStatus||''],['Lab_Submission',r=>r.labSubmission||''],['Manual_Review',r=>hold(r)?'1':'0'],['Export_Scope',r=>manualOnly?'manual_review':'all_donors_v223'],['Reason',r=>r.reason],['Save_Time',r=>r.saveTime],['C1',r=>r.c1],['C2',r=>r.c2],['E1',r=>r.e1],['E2',r=>r.e2],['Donor_ID',r=>r.donorId||''],['Donation_No',r=>r.donationNo||''],['Visit_Date',r=>date],['Location',r=>r.location||''],['Last_Donation_No',r=>{const raw=String(r.donationNo??'').trim();if(!raw)return'';const n=Number(raw);return Number.isFinite(n)?Math.max(0,n-1):'';}]
    ];
    downloadCsv(cols.map(c=>csvEscape(c[0])).join(',')+'\r\n'+orderedRows.map(r=>cols.map(c=>csvEscape(c[1](r)??'')).join(',')).join('\r\n'),manualOnly?`CNMI-MANUAL-REVIEW-${date}.csv`:`CNMI-LIS-${date}.csv`);
  }catch(err){console.error(err);alert(`ส่งออก LIS CSV ไม่สำเร็จ\n${err.message||err}`);}};
  let debounce=null;document.addEventListener('DOMContentLoaded',()=>{const identityChanged=()=>{clearTimeout(debounce);if(activeAdvanceRegistration)invalidateAdvanceIdentityVerification();clearPanel();window.resetDonorPhotoForIdentityChange?.();const donorEl=$('donor_id'),noEl=$('donation_no');if(donorEl&&donorEl.dataset.userEdited!=='1')donorEl.value='';if(noEl&&noEl.dataset.userEdited!=='1'){noEl.value='0';window.updateDonationNoHint?.();}try{const occ=$('occupation_type');if(occ&&occ.dataset.userEdited!=='1')window.setOccupationUiFromStored?.('',true);}catch{}debounce=setTimeout(()=>lookupFromRegister({fill:true}).catch(console.warn),180);};$('id_card')?.addEventListener('input',identityChanged);$('passport_number')?.addEventListener('input',identityChanged);$('id_card')?.addEventListener('blur',()=>lookupFromRegister({fill:true}).catch(console.warn));$('passport_number')?.addEventListener('blur',()=>lookupFromRegister({fill:true}).catch(console.warn));setTimeout(()=>refreshSummary().catch(()=>{}),500);});
})();
