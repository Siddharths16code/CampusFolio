import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import ExcelJS from 'exceljs';
import {jsPDF} from 'jspdf';
import './attendance.css';

const STATUS={
  submitted_to_pc:'Pending with PC',pending_chairperson:'Pending with Chairperson',
  chairperson_verified:'Chairperson verified',chairperson_returned:'Returned by Chairperson',
  chairperson_rejected:'Rejected by Chairperson',returned_to_student_by_pc:'Returned by PC',
  rejected_by_pc:'Rejected by PC',forwarded_to_faculty:'Forwarded to faculty'
};
const fmtTime=v=>v?String(v).slice(0,5):'—';
const fileTypes=['application/pdf','image/jpeg','image/png','image/webp'];

export default function AttendanceDashboard({profile,onNotice=()=>{}}){
 const [mode,setMode]=useState(profile.role==='student'?'student':profile.role==='chairperson'?'chairperson':'loading');
 const [rows,setRows]=useState([]),[terms,setTerms]=useState([]),[placement,setPlacement]=useState(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [statusFilter,setStatusFilter]=useState('all'),[courseFilter,setCourseFilter]=useState('all');
 const [yearFilter,setYearFilter]=useState('all'),[semesterFilter,setSemesterFilter]=useState('all');
 const [academicFilter,setAcademicFilter]=useState('all'),[eventFilter,setEventFilter]=useState('');
 const [form,setForm]=useState({event_name:'',event_date:'',starts_at:'',ends_at:'',venue:'',description:''});
 const [evidence,setEvidence]=useState(null),[resubmitTarget,setResubmitTarget]=useState(null);
 const [search,setSearch]=useState(''),[matches,setMatches]=useState([]),[roster,setRoster]=useState([]);
 const [history,setHistory]=useState([]),[historyTitle,setHistoryTitle]=useState('');
 const [dswForm,setDswForm]=useState({event_name:'',event_date:'',starts_at:'',ends_at:'',venue:'',details:''});

 const notify=(s)=>{setMessage(s);onNotice(s)};
 const loadRows=useCallback(async()=>{
   const {data,error}=await supabase.rpc('attendance_dashboard_rows');
   if(error)throw error;
   setRows(data||[]);
 },[]);
 useEffect(()=>{
   let live=true;
   async function init(){
     try{
       if(profile.role==='student'){if(live)setMode('student');}
       else if(profile.role==='chairperson'){if(live)setMode('chairperson');}
       else {
         const [d,p]=await Promise.all([
           supabase.from('attendance_role_assignments').select('id').eq('user_id',profile.user_id).eq('role','dsw_dean'),
           supabase.from('course_program_coordinators').select('course_id').eq('coordinator_id',profile.user_id)
         ]);
         if(d.error)throw d.error;if(p.error)throw p.error;
         if(live)setMode((d.data||[]).length?'dsw':(p.data||[]).length?'pc':'faculty');
       }
       if(profile.role==='student'){
         const {data,error}=await supabase.from('attendance_student_placements').select('*').eq('student_id',profile.user_id).maybeSingle();
         if(error)throw error;
         if(data){
           const t=await supabase.from('attendance_academic_terms').select('*').eq('id',data.term_id).eq('is_active',true).maybeSingle();
           if(t.error)throw t.error;setPlacement({...data,term:t.data});
         }
       }
       await loadRows();
     }catch(e){if(live)notify(e.message);}
   }
   init();
   return()=>{live=false};
 },[profile.user_id,profile.role,loadRows]);
 const reload=async()=>{setBusy(true);try{await loadRows();notify('Attendance records refreshed.')}catch(e){notify(e.message)}finally{setBusy(false)}};

 const visibleRows=useMemo(()=>rows.filter(r=>
   (statusFilter==='all'||r.request_status===statusFilter)&&
   (courseFilter==='all'||r.course_id===courseFilter)&&
   (yearFilter==='all'||String(r.year_number)===yearFilter)&&
   (semesterFilter==='all'||String(r.semester_number)===semesterFilter)&&
   (academicFilter==='all'||r.academic_year_label===academicFilter)&&
   (!eventFilter||r.event_name.toLowerCase().includes(eventFilter.toLowerCase())||r.event_date.includes(eventFilter))
 ),[rows,statusFilter,courseFilter,yearFilter,semesterFilter,academicFilter,eventFilter]);
 const exportRows=visibleRows.filter(r=>r.request_status==='forwarded_to_faculty'||(['chairperson','pc'].includes(mode)&&r.request_status==='chairperson_verified'));
async function exportExcel(){
   const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Verified Attendance List');
   const headers=['Student Name','Roll Number','Department','Course','Academic Year','Year','Semester','Event','Event Date','Start Time','End Time','Venue','Status'];
   ws.columns=headers.map(h=>({header:h,key:h,width:22}));
   exportRows.forEach(r=>ws.addRow([r.student_name,r.roll_no,r.department_name,r.course_name,r.academic_year_label,r.year_number,r.semester_number,r.event_name,r.event_date,fmtTime(r.starts_at),fmtTime(r.ends_at),r.venue||'',STATUS[r.request_status]]));
   ws.getRow(1).font={bold:true};ws.views=[{state:'frozen',ySplit:1}];
   const blob=new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='campusfolio-verified-attendance.xlsx';a.click();URL.revokeObjectURL(url);
 }
 function exportPdf(){
   const doc=new jsPDF({orientation:'landscape'});doc.setFontSize(14);doc.text('CampusFolio - Verified Participation List',14,14);
   doc.setFontSize(8);let y=23;
   const heads=['Student','Roll No.','Course','Year/Sem','Event','Date','Status'];
   doc.text(heads.join(' | '),14,y);y+=7;
   exportRows.forEach(r=>{if(y>190){doc.addPage();y=15}const line=[r.student_name,r.roll_no,r.course_name, r.year_number+'/'+r.semester_number,r.event_name,r.event_date,STATUS[r.request_status]].join(' | ');doc.text(doc.splitTextToSize(line,265),14,y);y+=7;});
   doc.save('campusfolio-verified-attendance.pdf');
 }
 async function uploadProof(){
   if(!evidence)throw Error('Please attach event proof.');
   if(!fileTypes.includes(evidence.type))throw Error('Only PDF, JPG, PNG or WebP files are allowed.');
   if(evidence.size>8*1024*1024)throw Error('Proof file must be 8 MB or smaller.');
   const path=profile.user_id+'/'+crypto.randomUUID();
   const {error}=await supabase.storage.from('attendance-evidence').upload(path,evidence,{contentType:evidence.type,upsert:false});
   if(error)throw error;
   return path;
 }
 async function submitStudent(e){
   e.preventDefault();setBusy(true);let uploadedPath=null;
   try{
     if(!placement?.term)throw Error('Your academic year/course placement is not configured. Contact the department administrator.');
     const path=await uploadProof();uploadedPath=path;
     const {error}=await supabase.rpc('attendance_submit_student_request',{
       p_term:placement.term_id,p_event_name:form.event_name,p_event_date:form.event_date,
       p_starts_at:form.starts_at||null,p_ends_at:form.ends_at||null,p_venue:form.venue,
       p_description:form.description,p_evidence_path:path,p_file_name:evidence.name,
       p_mime_type:evidence.type,p_file_size:evidence.size
     });
     if(error)throw error;uploadedPath=null;
     setForm({event_name:'',event_date:'',starts_at:'',ends_at:'',venue:'',description:''});setEvidence(null);
     await loadRows();notify('Request submitted to your Program Coordinator.');
   }catch(err){if(uploadedPath)await supabase.storage.from('attendance-evidence').remove([uploadedPath]);notify(err.message)}finally{setBusy(false)}
 }
 async function resubmitStudent(requestId){
   setBusy(true);let uploadedPath=null;
   try{
     if(!placement?.term)throw Error('Academic placement not configured.');
     const path=await uploadProof();uploadedPath=path;
     const {error}=await supabase.rpc('attendance_student_resubmit',{
       p_request:requestId,p_event_name:form.event_name,p_event_date:form.event_date,
       p_starts_at:form.starts_at||null,p_ends_at:form.ends_at||null,p_venue:form.venue,
       p_description:form.description,p_evidence_path:path,p_file_name:evidence.name,
       p_mime_type:evidence.type,p_file_size:evidence.size
     });
     if(error)throw error;uploadedPath=null;setResubmitTarget(null);setForm({event_name:'',event_date:'',starts_at:'',ends_at:'',venue:'',description:''});setEvidence(null);await loadRows();notify('Corrected request resubmitted to your Program Coordinator.');
   }catch(err){if(uploadedPath)await supabase.storage.from('attendance-evidence').remove([uploadedPath]);notify(err.message)}finally{setBusy(false)}
 }
 async function viewHistory(requestId,eventName){
   const {data,error}=await supabase.from('attendance_reviews').select('reviewer_role,decision,remark,created_at').eq('request_id',requestId).order('created_at',{ascending:true});
   if(error){notify(error.message);return}
   setHistory(data||[]);setHistoryTitle(eventName||'Request review history');
 }
 async function viewEvidence(requestId){
   const {data,error}=await supabase.from('attendance_request_evidence').select('storage_path,file_name').eq('request_id',requestId);
   if(error){notify(error.message);return}
   if(!data?.length){notify('No supporting proof attached.');return}
   for(const item of data){
     const signed=await supabase.storage.from('attendance-evidence').createSignedUrl(item.storage_path,60);
     if(signed.error){notify(signed.error.message);return}
     window.open(signed.data.signedUrl,'_blank','noopener,noreferrer');
   }
 }
 async function searchStudents(value){
   setSearch(value);if(value.trim().length<2){setMatches([]);return}
   const {data,error}=await supabase.rpc('attendance_dsw_search_students',{p_query:value});
   if(error){notify(error.message);return}setMatches(data||[]);
 }
 function addRosterStudent(s){if(!roster.some(x=>x.student_id===s.student_id))setRoster(v=>[...v,s]);setSearch('');setMatches([])}
 async function createDswEvent(e){
   e.preventDefault();setBusy(true);
   try{
     if(!roster.length)throw Error('Add at least one student to the roster.');
     const {data,error}=await supabase.rpc('attendance_dsw_create_and_submit_event',{
       p_event_name:dswForm.event_name,p_event_date:dswForm.event_date,
       p_starts_at:dswForm.starts_at||null,p_ends_at:dswForm.ends_at||null,
       p_venue:dswForm.venue,p_details:dswForm.details,
       p_student_ids:roster.map(s=>s.student_id)
     });
     if(error)throw error;setRoster([]);setDswForm({event_name:'',event_date:'',starts_at:'',ends_at:'',venue:'',details:''});
     await loadRows();notify('DSW event and participant roster submitted to the relevant Chairpersons.');
   }catch(err){notify(err.message)}finally{setBusy(false)}
 }
 async function action(rpc,args,success){
   setBusy(true);
   try{const {data,error}=await supabase.rpc(rpc,args);if(error)throw error;await loadRows();notify(typeof data==='number'?success+' ('+data+' new faculty mappings).':success);}
   catch(e){notify(e.message)}finally{setBusy(false)}
 }
 const courses=[...new Map(rows.map(r=>[r.course_id,{id:r.course_id,name:r.course_name}])).values()];
 const academicYears=[...new Set(rows.map(r=>r.academic_year_label))];
 const years=[...new Set(rows.map(r=>String(r.year_number)))].sort();
 const semesters=[...new Set(rows.map(r=>String(r.semester_number)))].sort();
 const studentRequests=rows.filter(r=>r.student_id===profile.user_id);
 const pageTitle=mode==='student'?'My Attendance Requests':mode==='dsw'?'DSW Event & Attendance':mode==='chairperson'?'Chairperson Attendance Review':mode==='pc'?'Program Coordinator Attendance':'Faculty Verified Lists';

 return <section className="attendance">
   <div className="attendance-heading"><div><p className="attendance-kicker">CAMPUSFOLIO V12</p><h2>{pageTitle}</h2><p className="attendance-muted">Academic participation requests and verified student lists</p></div><button onClick={reload} disabled={busy}>Refresh</button></div>
   {message&&<p className="attendance-message" role="status">{message}</p>}

   {mode==='student'&&<div className="attendance-grid">
     <form className="attendance-panel" onSubmit={resubmitTarget?e=>{e.preventDefault();resubmitStudent(resubmitTarget)}:submitStudent}>
       <h3>{resubmitTarget?'Correct and resubmit request':'Submit an event request'}</h3>
       {placement?.term?<p className="attendance-muted">{placement.term.academic_year_label} · Year {placement.term.year_number} · Semester {placement.term.semester_number}</p>:<p className="attendance-warning">Your course/year/semester placement is not configured yet.</p>}
       <label>Event name<input required minLength="2" maxLength="180" value={form.event_name} onChange={e=>setForm({...form,event_name:e.target.value})}/></label>
       <label>Event date<input type="date" required value={form.event_date} onChange={e=>setForm({...form,event_date:e.target.value})}/></label>
       <div className="attendance-two"><label>Start time<input type="time" value={form.starts_at} onChange={e=>setForm({...form,starts_at:e.target.value})}/></label><label>End time<input type="time" value={form.ends_at} onChange={e=>setForm({...form,ends_at:e.target.value})}/></label></div>
       <label>Venue<input value={form.venue} onChange={e=>setForm({...form,venue:e.target.value})}/></label>
       <label>Event details<textarea rows="3" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
       <label>Supporting proof (PDF/JPG/PNG/WebP, max 8 MB)<input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={e=>setEvidence(e.target.files?.[0]||null)}/></label>
       <button className="attendance-primary" disabled={busy||!placement?.term}>{busy?'Submitting…':resubmitTarget?'Resubmit to Program Coordinator':'Submit to Program Coordinator'}</button>
     </form>
     <div className="attendance-panel"><h3>Request history</h3><RequestTable rows={studentRequests} mode={mode} action={()=>{}} onViewProof={viewEvidence} onViewHistory={viewHistory} onEdit={r=>{setResubmitTarget(r.request_id);setForm({event_name:r.event_name,event_date:r.event_date,starts_at:r.starts_at||'',ends_at:r.ends_at||'',venue:r.venue||'',description:r.description||''});setEvidence(null);notify('Attach updated proof before resubmitting.')}}/></div>
   </div>}

   {mode==='dsw'&&<div className="attendance-grid">
     <form className="attendance-panel" onSubmit={createDswEvent}>
       <h3>Create university-wide event</h3>
       <p className="attendance-muted">Add participants from any department. The roster is automatically grouped by course, year and semester for the relevant Chairpersons.</p>
       <label>Event name<input required minLength="2" maxLength="180" value={dswForm.event_name} onChange={e=>setDswForm({...dswForm,event_name:e.target.value})}/></label>
       <label>Event date<input type="date" required value={dswForm.event_date} onChange={e=>setDswForm({...dswForm,event_date:e.target.value})}/></label>
       <div className="attendance-two"><label>Start time<input type="time" value={dswForm.starts_at} onChange={e=>setDswForm({...dswForm,starts_at:e.target.value})}/></label><label>End time<input type="time" value={dswForm.ends_at} onChange={e=>setDswForm({...dswForm,ends_at:e.target.value})}/></label></div>
       <label>Venue<input value={dswForm.venue} onChange={e=>setDswForm({...dswForm,venue:e.target.value})}/></label>
       <label>Details<textarea rows="2" value={dswForm.details} onChange={e=>setDswForm({...dswForm,details:e.target.value})}/></label>
       <label>Find students by name or roll number<input value={search} onChange={e=>searchStudents(e.target.value)} placeholder="Enter at least 2 characters"/></label>
       {matches.length>0&&<div className="attendance-search-results">{matches.map(s=><button type="button" key={s.student_id} onClick={()=>addRosterStudent(s)}>{s.student_name} · {s.roll_no} · {s.course_name} · Y{s.year_number}/S{s.semester_number}</button>)}</div>}
       <div className="attendance-roster"><b>Selected participants ({roster.length})</b>{roster.map(s=><div key={s.student_id}><span>{s.student_name} · {s.roll_no} <small>{s.course_name} · Y{s.year_number}/S{s.semester_number}</small></span><button type="button" onClick={()=>setRoster(v=>v.filter(x=>x.student_id!==s.student_id))}>Remove</button></div>)}</div>
       <button className="attendance-primary" disabled={busy||!roster.length}>{busy?'Submitting…':'Submit roster to Chairpersons'}</button>
     </form>
     <div className="attendance-panel"><h3>Submitted DSW rosters</h3><RequestTable rows={rows} mode={mode} action={()=>{}} onViewProof={viewEvidence} onViewHistory={viewHistory}/></div>
   </div>}

   {['pc','chairperson','faculty'].includes(mode)&&<div className="attendance-panel">
     <div className="attendance-filters">
       <label>Course<select value={courseFilter} onChange={e=>setCourseFilter(e.target.value)}><option value="all">All courses</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
       <label>Academic year<select value={academicFilter} onChange={e=>setAcademicFilter(e.target.value)}><option value="all">All</option>{academicYears.map(y=><option key={y}>{y}</option>)}</select></label>
       <label>Year<select value={yearFilter} onChange={e=>setYearFilter(e.target.value)}><option value="all">All</option>{years.map(y=><option key={y}>{y}</option>)}</select></label>
       <label>Semester<select value={semesterFilter} onChange={e=>setSemesterFilter(e.target.value)}><option value="all">All</option>{semesters.map(s=><option key={s}>{s}</option>)}</select></label>
       <label>Event / date<input value={eventFilter} onChange={e=>setEventFilter(e.target.value)} placeholder="Search event or YYYY-MM-DD"/></label>
       {mode!=='faculty'&&<label>Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(STATUS).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>}
     </div>
     <div className="attendance-list-heading"><h3>{mode==='faculty'?'Verified student lists':mode==='pc'?'Course attendance requests':'Department attendance requests'}</h3><div><button onClick={exportExcel} disabled={!exportRows.length}>Excel</button><button onClick={exportPdf} disabled={!exportRows.length}>PDF</button></div></div>
     <RequestTable rows={visibleRows} mode={mode} busy={busy} action={action} onViewProof={viewEvidence} onViewHistory={viewHistory}/>
   </div>}
 {historyTitle&&<div className="attendance-history-backdrop" onClick={()=>setHistoryTitle('')}><section className="attendance-history" onClick={e=>e.stopPropagation()}><button className="attendance-history-close" onClick={()=>setHistoryTitle('')}>Close</button><h3>{historyTitle} — Review history</h3>{history.length?history.map((h,i)=><article key={i}><b>{h.reviewer_role.replaceAll('_',' ')} · {h.decision}</b><small>{new Date(h.created_at).toLocaleString()}</small><p>{h.remark||'No additional remark'}</p></article>):<p className="attendance-muted">No review actions recorded yet.</p>}</section></div>}
 </section>;
}

function RequestTable({rows,mode,busy=false,action,onEdit=()=>{},onViewProof=()=>{},onViewHistory=()=>{}}){
 if(!rows.length)return <p className="attendance-muted">No attendance records found for this view.</p>;
 return <div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Student</th><th>Course / Term</th><th>Event</th><th>Status</th><th>Latest remark</th>{(mode==='student'||(mode!=='faculty'&&mode!=='student'))&&<th>Action</th>}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.request_id+'-'+r.student_id+'-'+i}>
   <td>
  <b>{r.student_name}</b>
  <small>{r.roll_no}</small>
  <small>Year {r.year_number} · Semester {r.semester_number}</small>
</td>
<td>{r.course_name}<small>{r.academic_year_label}</small></td>
   <td><b>{r.event_name}</b><small>{r.event_date} · {fmtTime(r.starts_at)}–{fmtTime(r.ends_at)}</small></td>
   <td><span className={'attendance-status '+r.request_status}>{STATUS[r.request_status]||r.request_status}</span></td>
   <td>{r.latest_remark||'—'}<small>{r.latest_reviewer_role||''} {r.latest_decision||''}</small></td>
   {mode==='dsw'&&<td className="attendance-actions"><button disabled={busy} onClick={()=>onViewHistory(r.request_id,r.event_name)}>History</button></td>}{mode==='student'&&<td className="attendance-actions"><button disabled={busy} onClick={()=>onViewProof(r.request_id)}>View proof</button><button disabled={busy} onClick={()=>onViewHistory(r.request_id,r.event_name)}>History</button><button disabled={busy} onClick={()=>onViewHistory(r.request_id,r.event_name)}>History</button>{r.request_status==='returned_to_student_by_pc'&&<button disabled={busy} onClick={()=>onEdit(r)}>Edit and resubmit</button>}</td>}{mode!=='student'&&mode!=='faculty'&&<td className="attendance-actions"><button disabled={busy} onClick={()=>onViewProof(r.request_id)}>View proof</button>
     {mode==='pc'&&r.request_status==='submitted_to_pc'&&<><button disabled={busy} onClick={()=>action('attendance_pc_forward_to_chair',{p_request:r.request_id,p_remark:''},'Forwarded to Chairperson')}>Forward</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Remark for student');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:false,p_remark:remark},'Returned to student')}}>Return</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Reason for rejection');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:true,p_remark:remark},'Rejected')}}>Reject</button></>}
     {mode==='pc'&&r.request_status==='chairperson_returned'&&<><button disabled={busy} onClick={()=>action('attendance_pc_forward_to_chair',{p_request:r.request_id,p_remark:'Reviewed by PC and forwarded again'},'Re-forwarded to Chairperson')}>Re-forward</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Chairperson remark and instructions for student');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:false,p_remark:remark},'Returned to student')}}>Return to student</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Reason for rejection');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:true,p_remark:remark},'Rejected')}}>Reject</button></>}
     {mode==='pc'&&r.request_status==='chairperson_verified'&&<><button disabled={busy} onClick={()=>action('attendance_pc_dispatch_to_faculty',{p_request:r.request_id},'Forwarded to mapped faculty')}>Forward to faculty</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Remark for student');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:false,p_remark:remark},'Returned to student')}}>Return to student</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Reason for rejection');if(remark?.trim())action('attendance_pc_return_or_reject',{p_request:r.request_id,p_reject:true,p_remark:remark},'Rejected')}}>Reject</button></>}
     {mode==='chairperson'&&r.request_status==='pending_chairperson'&&<><button disabled={busy} onClick={()=>action('attendance_chairperson_decide',{p_request:r.request_id,p_decision:'verified',p_remark:''},'Request verified')}>Verify</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Remark to send back to PC');if(remark?.trim())action('attendance_chairperson_decide',{p_request:r.request_id,p_decision:'returned',p_remark:remark},'Returned to PC')}}>Return</button><button disabled={busy} onClick={()=>{const remark=window.prompt('Reason for rejection');if(remark?.trim())action('attendance_chairperson_decide',{p_request:r.request_id,p_decision:'rejected',p_remark:remark},'Rejected')}}>Reject</button></>}
   </td>}
 </tr>)}</tbody></table></div>;
}
