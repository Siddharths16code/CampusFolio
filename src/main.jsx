// import React,{useEffect,useState,useMemo} from 'react';
// import{createRoot}from'react-dom/client';
// import{BookOpen,LogOut,Plus,CheckCircle,Download,ShieldCheck,CalendarDays}from'lucide-react';
// import{jsPDF}from'jspdf';
// import ExcelJS from 'exceljs';
// import{supabase,configured}from'./supabase';
// import './style.css';
// import AdminDashboard from './AdminDashboard';
// import ProfileEditor from './ProfileEditor';
// import ProfileAvatar from './ProfileAvatar';
// import UniversityBrand from './UniversityBrand';
// import AttendanceDashboard from './AttendanceDashboard';

// const TYPES=['Technical Workshop','Hackathon','Technical Competition','Quiz','Seminar / Talk','Cultural','Sports','Research','Community Service','Other'];
// const LEVELS=['Department','University','District','State','National','International','Other'];
// const ROLES=['Participant','Winner','Runner-up','Organizer','Volunteer','Speaker','Team Leader','Other'];
// const RESULTS=['Participated','Winner','Runner-up','Finalist','Shortlisted','Organized','Other'];
// const fieldSpec=[['activity_type','Activity type',TYPES,true],['event_name','Event name',null,true],['event_date','Event date','date',true],['event_time','Event time','time'],['venue','Venue'],['organizer','Organized by'],['team_name','Team name'],['project_title','Project title'],['result','Result',RESULTS],['poc_name','Event coordinator'],['poc_contact','Coordinator contact'],['level','Level',LEVELS],['student_role','Student role',ROLES],['participants','Other participants (name + roll number)'],['missed_classes','Any class missed?',['No','Yes']],['permission_status','Permission',['Granted','Not granted','Pending','Not required']],['attendance_status','Attendance',['Not applicable','Pending','Approved by authorized faculty','Not approved']],['proof_type','Proof type',['Certificate','Photograph','Official email','Participation letter','Other']],['headline','Activity headline',null,true],['report','Brief report','textarea',true],['suggestions','Suggestions / complaint','textarea']];
// const statusLabel={uploading:'Upload incomplete',pending:'Pending',approved:'Verified',rejected:'Rejected',changes_requested:'Changes requested'};
// function App(){
//  const[fileError,setFileError]=useState(''),[submitters,setSubmitters]=useState({}),[photoFiles,setPhotoFiles]=useState([]),[proofFiles,setProofFiles]=useState([]),[evidence,setEvidence]=useState([]),[evidenceBusy,setEvidenceBusy]=useState(false);const[editing,setEditing]=useState(null);const[session,setSession]=useState(null),[profile,setProfile]=useState(null),[departments,setDepartments]=useState([]),[courses,setCourses]=useState([]),[entries,setEntries]=useState([]),[reviews,setReviews]=useState([]),[assignments,setAssignments]=useState([]),[auth,setAuth]=useState({role:'student'}),[signup,setSignup]=useState(false),[form,setForm]=useState({}),[page,setPage]=useState('dashboard'),[selected,setSelected]=useState(null),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
//  const say=(s)=>setNotice(s);
//  useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[]);
//  useEffect(()=>{if(!supabase)return;Promise.all([supabase.from('departments').select('*').order('name'),supabase.from('courses').select('*').order('name')]).then(([d,c])=>{if(d.error||c.error)say(d.error?.message||c.error?.message);setDepartments(d.data||[]);setCourses(c.data||[])})},[]);
//  useEffect(()=>{if(!session){setProfile(null);setEntries([]);return;}supabase.from('profiles').select('*').eq('user_id',session.user.id).single().then(({data,error})=>{setProfile(data||null);if(error)say(error.message)})},[session?.user?.id]);
//  const refresh=async()=>{if(!profile)return;const e=profile.role==='editor'?await supabase.rpc('editorial_verified_feed'):await supabase.from('activities').select('*').order('created_at',{ascending:false});if(e.error){say(e.error.message);return}setEntries(e.data||[]);if(['faculty','chairperson'].includes(profile.role)){const d=await supabase.rpc('reviewer_activity_submitters');if(d.error)say('Submitter details: '+d.error.message);else setSubmitters(Object.fromEntries((d.data||[]).map(x=>[x.activity_id,x])))}else setSubmitters({});const ids=profile.role==='editor'?[]:(e.data||[]).map(x=>x.id);if(ids.length){const r=await supabase.from('activity_reviews').select('*').in('activity_id',ids).order('created_at',{ascending:false});setReviews(r.data||[])}else setReviews([]);if(profile.role==='faculty'){const a=await supabase.from('coordinator_assignments').select('course_id').eq('faculty_id',profile.user_id);setAssignments(a.data||[]);}};
//  useEffect(()=>{refresh()},[profile?.user_id]);
//  const courseOptions=courses.filter(c=>c.department_id===auth.department_id);
//  const visible=entries.filter(e=>(profile?.role!=='faculty'||assignments.some(a=>a.course_id===e.course_id))&&(profile?.role==='student'||e.status!=='uploading'));
//  const verified=visible.filter(e=>e.status==='approved');
//  const exportColumns=[['student_name','Student name'],['roll_no','Roll number'],['department_name','Department'],['course_name','Course'],['headline','Headline'],['event_name','Event name'],['event_date','Event date'],['event_time','Event time'],['activity_type','Activity type'],['venue','Venue'],['organizer','Organizer'],['team_name','Team name'],['project_title','Project title'],['result','Result'],['level','Level'],['student_role','Student role'],['participants','Other participants'],['missed_classes','Classes missed'],['permission_status','Permission status'],['attendance_status','Attendance status'],['proof_type','Proof type'],['report','Report'],['status','Verification status'],['created_at','Submitted at'],['photo_count','Photos attached'],['proof_count','Proofs attached']];
//  const exportRows=rows=>rows.map(r=>{const u=submitters[r.id]||{};return Object.fromEntries(exportColumns.map(([key,label])=>[label,key==='student_name'?u.student_name||'—':key==='roll_no'?u.roll_no||'—':key==='department_name'?u.department_name||departments.find(d=>d.id===r.department_id)?.name||'—':key==='course_name'?u.course_name||courses.find(c=>c.id===r.course_id)?.name||'—':key==='photo_count'?r.photo_count??0:key==='proof_count'?r.proof_count??0:r[key]??'']))});
//  const exportXlsx = async (rows, name) => {
//   try {
//     const data = exportRows(rows);
//     const workbook = new ExcelJS.Workbook();
//     const worksheet = workbook.addWorksheet('Activities');

//     const headers = exportColumns.map(([, label]) => label);

//     worksheet.columns = headers.map(header => ({
//       header,
//       key: header,
//       width: 24
//     }));

//     data.forEach(record => {
//       worksheet.addRow(
//         headers.map(header => {
//           const value = record[header];
//           if (value === null || value === undefined) return '';
//           if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(value)) {
//             return { text: value };
//           }
//           return value;
//         })
//       );
//     });

//     worksheet.getRow(1).font = { bold: true };
//     worksheet.getRow(1).alignment = { vertical: 'middle' };

//     worksheet.views = [{ state: 'frozen', ySplit: 1 }];

//     const buffer = await workbook.xlsx.writeBuffer();

//     const blob = new Blob(
//       [buffer],
//       {
//         type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
//       }
//     );

//     const url = URL.createObjectURL(blob);
//     const link = document.createElement('a');

//     link.href = url;
//     link.download = `${name}.xlsx`;

//     document.body.appendChild(link);
//     link.click();
//     link.remove();

//     setTimeout(() => URL.revokeObjectURL(url), 1000);

//   } catch (error) {
//     console.error('Excel export failed:', error);
//     say('Excel export failed: ' + error.message);
//   }
// };
//  const exportPdf=(rows,name)=>{const d=new jsPDF();let y=18;const line=(label,value)=>{const lines=d.splitTextToSize(`${label}: ${String(value??'—')}`,180);if(y+lines.length*5>276){d.addPage();y=18}d.text(lines,14,y);y+=lines.length*5+2};d.setFontSize(14);d.text('CampusFolio - Activity Report',14,y);y+=12;d.setFontSize(9);exportRows(rows).forEach((r,i)=>{if(y>245){d.addPage();y=18}line('Record',i+1);Object.entries(r).forEach(([k,v])=>line(k,v));y+=8});d.save(name+'.pdf')};
//  async function authenticate(ev){ev.preventDefault();setBusy(true);say('');try{if(signup){if(!auth.department_id)throw Error('Select a department');if(auth.role==='student'&&(!auth.course_id||!auth.roll_no))throw Error('Course and roll number are required');const{error}=await supabase.auth.signUp({email:auth.email,password:auth.password,options:{data:{role:auth.role,full_name:auth.full_name,department_id:auth.department_id,course_id:auth.role==='student'||auth.role==='faculty'?auth.course_id:null,roll_no:auth.roll_no}}});if(error)throw error;say('Registration submitted. Confirm your email if required. Faculty, HOD and editorial roles need administrator approval.');setSignup(false)}else{const{error}=await supabase.auth.signInWithPassword({email:auth.email,password:auth.password});if(error)throw error}}catch(e){say(e.message)}finally{setBusy(false)}}

//  const FILE_LIMIT=8*1024*1024; // Supabase bucket maximum, per file
//  const TOTAL_LIMIT=8*1024*1024; // deliberate user-facing combined limit
//  const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
//  const PROOF_TYPES=[...PHOTO_TYPES,'application/pdf'];
//  const selectedBytes=files=>files.reduce((n,f)=>n+f.size,0);
//  function validateFiles(files,kind){const max=kind==='photo'?10:5,allowed=kind==='photo'?PHOTO_TYPES:PROOF_TYPES;
//   if(files.length>max)throw Error(`Maximum ${max} ${kind} files per activity`);
//   for(const file of files){if(!allowed.includes(file.type))throw Error(`${file.name}: only JPG, PNG, WebP${kind==='proof'?', PDF':''} allowed`);if(file.size>FILE_LIMIT)throw Error(`${file.name}: maximum 8 MB per file`)}
//  }
//  function validateSelection(photos=photoFiles,proofs=proofFiles){validateFiles(photos,'photo');validateFiles(proofs,'proof');const bytes=selectedBytes([...photos,...proofs]);if(bytes>TOTAL_LIMIT)throw Error(`Selected files total ${(bytes/1048576).toFixed(2)} MB. Maximum 8 MB COMBINED per submission. Reduce/compress files before submitting.`);return bytes}
//  async function uploadEvidence(activityId){validateSelection();const files=[...photoFiles.map(file=>({file,kind:'photo'})),...proofFiles.map(file=>({file,kind:'proof'}))];let completed=0;
//   for(const {file,kind} of files){const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[file.type];const path=`${activityId}/${profile.user_id}/${crypto.randomUUID()}.${ext}`;
//    const up=await supabase.storage.from('activity-evidence').upload(path,file,{contentType:file.type,upsert:false});if(up.error)throw Error(`Uploaded ${completed}/${files.length}. ${file.name}: ${up.error.message}`);
//    const record=await supabase.from('activity_evidence').insert({activity_id:activityId,uploaded_by:profile.user_id,storage_path:path,file_name:file.name,kind,mime_type:file.type,file_size:file.size});
//    if(record.error){await supabase.storage.from('activity-evidence').remove([path]);throw Error(`Uploaded ${completed}/${files.length}. ${file.name}: ${record.error.message}`)}completed++;
//   }setPhotoFiles([]);setProofFiles([]);return completed;
//  }
//  async function finalize(activityId){const {error}=await supabase.rpc('finalize_activity_upload',{p_id:activityId});if(error)throw error}
//  async function loadEvidence(activityId){
//    setEvidence([]);setEvidenceBusy(true);
//    try{const {data,error}=await supabase.from('activity_evidence').select('*').eq('activity_id',activityId).order('created_at');if(error)throw error;setEvidence(data||[])}catch(e){say('Evidence: '+e.message)}finally{setEvidenceBusy(false)}
//  }
//  async function openEvidence(item){
//    const {data,error}=await supabase.storage.from('activity-evidence').createSignedUrl(item.storage_path,60);
//    if(error){say(error.message);return}window.open(data.signedUrl,'_blank','noopener,noreferrer');
//  }
//  async function removeEvidence(item){
//    if(!window.confirm('Remove this attachment?'))return;
//    const {error}=await supabase.from('activity_evidence').delete().eq('id',item.id);
//    if(error){say(error.message);return}
//    const r=await supabase.storage.from('activity-evidence').remove([item.storage_path]);
//    if(r.error)say('Metadata removed, but storage cleanup failed: '+r.error.message);
//    await loadEvidence(item.activity_id);
//  }
//  function onPick(event,kind){try{const files=Array.from(event.target.files||[]);validateSelection(kind==='photo'?files:photoFiles,kind==='proof'?files:proofFiles);(kind==='photo'?setPhotoFiles:setProofFiles)(files);setFileError('');say('')}catch(e){event.target.value='';(kind==='photo'?setPhotoFiles:setProofFiles)([]);setFileError(e.message);say(e.message)}}
//  function pickers(){return <section className="evidence-picker"><h3>Photographs and supporting proof</h3><p className="muted">Photos: up to 10 JPG/PNG/WebP. Proofs: up to 5 JPG/PNG/WebP/PDF. Maximum 8 MB per file AND 8 MB total combined per submission. Oversized selections are blocked before saving. Private storage; no public URLs.</p><label>Event photographs<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>onPick(e,'photo')}/></label><p>{photoFiles.length} photographs selected</p><label>Certificates / proof documents<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={e=>onPick(e,'proof')}/></label><p>{proofFiles.length} proof files selected</p><strong>Selected: {(selectedBytes([...photoFiles,...proofFiles])/1048576).toFixed(2)} MB / 8 MB total</strong>{fileError&&<p className='warning' role='alert'>{fileError} — choose valid files before submitting.</p>}</section>}
//  async function submit(ev){if(editing)return resubmit(ev);ev.preventDefault();setBusy(true);say('');try{if(fileError)throw Error(fileError);validateSelection();if(profile?.role!=='student'||!profile?.verified_by_admin)throw Error('Only approved students can submit');if(form.activity_type==='Other'&&!form.activity_type_other?.trim())throw Error('Specify activity type');
//  const payload={...form,submitted_by:profile.user_id,department_id:profile.department_id,course_id:profile.course_id,status:'uploading',expected_photos:photoFiles.length,expected_proofs:proofFiles.length,final_by_chairperson:false};
//  const {data:created,error}=await supabase.from('activities').insert(payload).select('id').single();if(error)throw error;
//  try{const n=await uploadEvidence(created.id);await finalize(created.id);setForm({});setEditing(null);setPage('dashboard');say(`Activity submitted successfully with ${n} attachment(s)`)}catch(err){setPage('dashboard');say(`Upload incomplete. Activity NOT sent to faculty. Open your Upload incomplete record to retry. ${err.message}`)}await refresh();
//  }catch(e){say(e.message)}finally{setBusy(false)}}
//  async function resubmit(ev){ev.preventDefault();if(!editing)return;setBusy(true);say('');try{if(fileError)throw Error(fileError);validateSelection();const payload={...form};for(const k of ['id','status','submitted_by','department_id','course_id','created_at','updated_at','final_by_chairperson'])delete payload[k];payload.new_photos=photoFiles.length;payload.new_proofs=proofFiles.length;
//  const {error}=await supabase.rpc('resubmit_activity',{p_id:editing.id,p_changes:payload});if(error)throw error;
//  try{const n=await uploadEvidence(editing.id);await finalize(editing.id);setEditing(null);setForm({});setPage('dashboard');say(`Corrections submitted with ${n} new attachment(s)`)}catch(err){setPage('dashboard');say(`Corrections saved but upload incomplete. NOT sent to faculty. Open Upload incomplete record to retry. ${err.message}`)}await refresh();
//  }catch(e){say(e.message)}finally{setBusy(false)}}
//  async function retryUpload(item){try{if(fileError)throw Error(fileError);validateSelection();const {data,error}=await supabase.from('activity_evidence').select('kind').eq('activity_id',item.id);if(error)throw error;const oldPhotos=(data||[]).filter(x=>x.kind==='photo').length,oldProofs=(data||[]).filter(x=>x.kind==='proof').length;
//  if(photoFiles.length!==item.expected_photos-oldPhotos||proofFiles.length!==item.expected_proofs-oldProofs)throw Error(`Please select exactly ${item.expected_photos-oldPhotos} remaining photos and ${item.expected_proofs-oldProofs} remaining proofs. Previously uploaded files are preserved.`);
//  setBusy(true);await uploadEvidence(item.id);await finalize(item.id);setSelected(null);say('All attachments uploaded. Activity sent to faculty.');await refresh();
//  }catch(e){say('Upload incomplete: '+e.message)}finally{setBusy(false)}}
//  async function decide(item,decision){const remark=window.prompt(decision==='approved'?'Verification note (optional)':'Reason (required)','');if(remark===null)return;if(decision!=='approved'&&!remark.trim()){say('Reason required');return}setBusy(true);const{error}=await supabase.rpc('review_activity',{p_id:item.id,p_decision:decision,p_remark:remark});setBusy(false);if(error){say(error.message);return}setSelected(null);say('Review saved');await refresh()}
//  if(!configured)return <main className="setup"><BookOpen size={42}/><h1>CampusFolio</h1><h2>Backend configuration required</h2><p>Copy <code>.env.example</code> to <code>.env</code>, add your Supabase project URL and publishable key, then restart Vite. Read README.md first.</p></main>;
//  if(!session)return <main className="auth"><section className="intro"><UniversityBrand variant="landing"/><div className="landing-product"><span className="landing-eyebrow">STUDENT ACHIEVEMENT & ACTIVITY PORTAL</span><h1>Campus<span>Folio</span></h1><h2>Every contribution deserves recognition.</h2><p>Documenting skills, celebrating achievements, and preserving verified student contributions.</p><div className="landing-chips"><span>Activity records</span><span>Faculty verification</span><span>Department publications</span></div></div></section><form className="panel" onSubmit={authenticate}><h2>{signup?'Create account':'Welcome back'}</h2><label>Portal<select value={auth.role} onChange={e=>setAuth({...auth,role:e.target.value,course_id:''})}>{['student','faculty','chairperson','editor'].map(r=><option key={r} value={r}>{r==='chairperson'?'HOD / Chairperson':r[0].toUpperCase()+r.slice(1)}</option>)}</select></label>{signup&&<><label>Full name<input required value={auth.full_name||''} onChange={e=>setAuth({...auth,full_name:e.target.value})}/></label><label>Department<select required value={auth.department_id||''} onChange={e=>setAuth({...auth,department_id:e.target.value,course_id:''})}><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>{['student','faculty'].includes(auth.role)&&<label>Course<select required={auth.role==='student'} value={auth.course_id||''} onChange={e=>setAuth({...auth,course_id:e.target.value})}><option value="">Select course</option>{courseOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}{auth.role==='student'&&<label>Roll number<input required value={auth.roll_no||''} onChange={e=>setAuth({...auth,roll_no:e.target.value})}/></label>}{auth.role!=='student'&&<p className="muted">This role must be approved by a university administrator.</p>}</>}<label>Email<input type="email" required value={auth.email||''} onChange={e=>setAuth({...auth,email:e.target.value})}/></label><label>Password<input type="password" minLength={8} required value={auth.password||''} onChange={e=>setAuth({...auth,password:e.target.value})}/></label>{notice&&<p className="notice">{notice}</p>}<button disabled={busy} className="primary">{busy?'Please wait...':signup?'Register':'Log in'}</button><button type="button" className="link" onClick={()=>{setSignup(!signup);say('')}}>{signup?'Already registered? Log in':'New here? Sign up'}</button></form></main>;
//  if(!profile)return <main className="setup"><h2>Loading profile...</h2>{notice&&<p>{notice}</p>}<button onClick={()=>supabase.auth.signOut()}>Log out</button></main>;
//  if(profile.role==='admin')return profile.verified_by_admin?<AdminDashboard profile={profile} departments={departments} courses={courses} onLogout={()=>supabase.auth.signOut()} onProfileUpdated={setProfile} onCatalogChanged={async()=>{const [d,c]=await Promise.all([supabase.from('departments').select('*').order('name'),supabase.from('courses').select('*').order('name')]);if(!d.error)setDepartments(d.data||[]);if(!c.error)setCourses(c.data||[])}}/>:<main className='setup'><h2>Administrator approval required</h2><button onClick={()=>supabase.auth.signOut()}>Log out</button></main>;
//  const student=profile.role==='student',reviewer=['faculty','chairperson'].includes(profile.role),editor=profile.role==='editor';
//  return <><header><div className="brand"><UniversityBrand variant="header"/><span className="header-product">Campus<span>Folio</span></span></div><div className="topright"><span>{profile.full_name} · {profile.role}</span><button onClick={()=>supabase.auth.signOut()}><LogOut size={16}/> Log out</button></div></header><div className="layout"><aside><div className="person"><ProfileAvatar profile={profile}/><b>{profile.full_name}</b><small>{profile.role.toUpperCase()}</small></div><button className={page==='profile'?'active':''} onClick={()=>setPage('profile')}>My Profile</button><button className={page==='dashboard'?'active':''} onClick={()=>setPage('dashboard')}>Dashboard</button>{student&&<button className={page==='new'?'active':''} onClick={()=>setPage('new')}><Plus size={16}/> Add activity</button>}{editor&&<button className={page==='magazine'?'active':''} onClick={()=>setPage('magazine')}>Magazine Studio</button>}{['student','faculty','chairperson'].includes(profile.role)&&<button className={page==='attendance'?'active':''} onClick={()=>setPage('attendance')}><CalendarDays size={16}/> Attendance Management</button>}</aside><main className="content"><h1>{page==='attendance'?'Attendance Management':page==='profile'?'My Profile':page==='new'?'Add activity':page==='magazine'?'Magazine Studio':student?'Student Dashboard':profile.role==='chairperson'?'HOD / Chairperson Dashboard':editor?'Editorial Dashboard':'Faculty Dashboard'}</h1>{notice&&<p className="notice">{notice}</p>}{!profile.verified_by_admin&&<div className="warning">Your account is awaiting administrator approval. Protected records and actions are unavailable until approval.</div>}{page==='attendance'?<AttendanceDashboard profile={profile}/>:page==='profile'?<ProfileEditor profile={profile} departments={departments} courses={courses} onSaved={setProfile}/>:page==='new'&&student?<form className="panel activity" onSubmit={submit}><h2>{editing?'Correct and resubmit activity':'Activity details'}</h2>{editing&&<p className='warning'>You are correcting a returned activity. Previous reviews remain in the audit history.</p>}<div className="fields">{fieldSpec.map(([key,label,kind,required])=><label key={key}>{label}{required?' *':''}{Array.isArray(kind)?<><select required={required} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}><option value="">Select {label.toLowerCase()}</option>{kind.map(k=><option key={k}>{k}</option>)}</select>{form[key]==='Other'&&<input required={key==='activity_type'} placeholder={`Specify ${label.toLowerCase()}`} value={form[key+'_other']||''} onChange={e=>setForm({...form,[key+'_other']:e.target.value})}/>}</>:kind==='textarea'?<textarea required={required} rows={4} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<input required={required} type={kind==='date'||kind==='time'?kind:'text'} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}</div>{pickers()}<p className="muted">Only attach material you are authorized to share. Team confirmations and editorial photo consent are not implemented yet.</p><button disabled={busy||!!fileError||!profile.verified_by_admin} className="primary">{editing?'Resubmit corrections':'Submit for review'}</button>{editing&&<button type='button' onClick={()=>{setEditing(null);setForm({});setPage('dashboard')}}>Cancel editing</button>}</form>:page==='magazine'&&editor?<section className="panel"><h2>Verified activity collection</h2><p>{verified.length} verified activities are available for editorial preparation.</p><button onClick={()=>exportPdf(verified,'editorial-verified-activities')}>Download verified activity draft PDF</button><p className="muted">This is an activity report, not a designed magazine. Editorial layouts, AI text generation, photo placement and publishing approval are not implemented yet.</p></section>:<><div className="stats"><div><small>Total records</small><strong>{visible.length}</strong></div><div><small>Pending</small><strong>{visible.filter(x=>x.status==='pending').length}</strong></div><div><small>Verified</small><strong>{verified.length}</strong></div></div>{student&&<section className="panel"><h2><CalendarDays size={19}/> Verified contribution calendar</h2><div className="heatmap">{Array.from({length:182},(_,i)=>{const d=new Date();d.setDate(d.getDate()-181+i);const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return <span key={date} title={date} className={verified.some(x=>x.event_date===date)?'hit':''}/>})}</div><button className="primary" onClick={()=>setPage('new')}>+ Add your activity records</button></section>}{!student&&<section className="panel"><h2>Exports</h2><div className="actions"><button onClick={()=>exportXlsx(visible,'all-visible-activities')}><Download size={16}/> All Excel</button><button onClick={()=>exportXlsx(verified,'verified-activities')}><Download size={16}/> Verified Excel</button><button onClick={()=>exportPdf(verified,'verified-activities')}><Download size={16}/> Verified PDF</button><button onClick={()=>exportXlsx(visible.filter(x=>x.status!=='approved'),'unverified-activities')}><Download size={16}/> Unverified Excel</button></div></section>}<section className="panel"><div className="sectionhead"><h2>{student?'My activities':'Submission inbox'}</h2><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option>{student&&<option value='uploading'>Upload incomplete</option>}{['pending','approved','changes_requested','rejected'].map(s=><option value={s} key={s}>{statusLabel[s]}</option>)}</select></div><div className="tablewrap"><table><thead><tr><th>Activity</th><th>Date</th><th>Course</th><th>Status</th><th>Remark / Action</th></tr></thead><tbody>{visible.filter(e=>filter==='all'||e.status===filter).map(e=><tr key={e.id}><td><b>{e.headline}</b><small>{e.event_name}</small>{submitters[e.id]&&<small>Student: {submitters[e.id].student_name} · Roll: {submitters[e.id].roll_no}</small>}</td><td>{e.event_date}</td><td>{courses.find(c=>c.id===e.course_id)?.name||'—'}</td><td><span className={'pill '+e.status}>{statusLabel[e.status]}</span></td><td>{student?<div className='student-review-cell'><div className='review-actions'><button onClick={()=>{setPhotoFiles([]);setProofFiles([]);setSelected(e);loadEvidence(e.id)}}>View proofs</button>{e.status==='changes_requested'&&<button onClick={()=>{setEditing(e);setForm(Object.fromEntries(fieldSpec.map(([k])=>[k,e[k]??'']).concat([['activity_type_other',e.activity_type_other??'']])));setPage('new')}}>Edit and resubmit</button>}</div>{reviews.find(r=>r.activity_id===e.id)?.remark?.trim()&&<div className='teacher-remark'><strong>Teacher's remark</strong><p>{reviews.find(r=>r.activity_id===e.id)?.remark}</p></div>}</div>:<button onClick={()=>{setPhotoFiles([]);setProofFiles([]);setSelected(e);loadEvidence(e.id)}}>View details</button>}</td></tr>)}{!visible.length&&<tr><td colSpan="5">No records found.</td></tr>}</tbody></table></div></section></>}{selected&&<div className="overlay" onClick={()=>setSelected(null)}><section className="drawer" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setSelected(null)}>✕</button><h2>{selected.headline}</h2>{submitters[selected.id]&&<section className='submitter-info'><h3>Submitted by</h3><p><b>Name:</b> {submitters[selected.id].student_name} · <b>Roll:</b> {submitters[selected.id].roll_no}</p><p><b>Course:</b> {submitters[selected.id].course_name} · <b>Department:</b> {submitters[selected.id].department_name}</p></section>}<p>{selected.event_name} · {selected.event_date}</p><section className='evidence-list'><h3>Attached evidence</h3>{profile.role==='student'&&selected.status==='uploading'&&<div className='evidence-add'><p><b>Upload incomplete:</b> This activity is NOT visible to faculty until all expected files are attached. Select only the missing files.</p>{pickers()}<button disabled={busy||!!fileError} onClick={()=>retryUpload(selected)}>Upload remaining & submit</button></div>}{evidenceBusy?<p>Loading attachments...</p>:evidence.length===0?<p>No evidence attached. {selected.status==='uploading'?'Upload incomplete; faculty cannot review yet.':''}</p>:evidence.map(file=><div key={file.id} className='evidence-row'><span>{file.kind==='photo'?'📷':'📄'} {file.file_name}</span><button onClick={()=>openEvidence(file)}>Open securely</button>{profile.role==='student'&&selected.status==='changes_requested'&&file.uploaded_by===profile.user_id&&<button onClick={()=>removeEvidence(file)}>Remove</button>}</div>)}</section><dl>{fieldSpec.map(([k,label])=><React.Fragment key={k}><dt>{label}</dt><dd>{selected[k]||'—'}</dd></React.Fragment>)}</dl>{reviewer&&<div className="actions"><button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'approved')}><CheckCircle size={16}/> Approve</button><button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'changes_requested')}>Request changes</button><button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'rejected')}>Reject</button></div>}</section></div>}</main></div><footer>CampusFolio V11 · Development build · Not an official university service</footer></>;
// }
// createRoot(document.getElementById('root')).render(<App/>);



import React,{useEffect,useState,useMemo} from 'react';
import{createRoot}from'react-dom/client';
import{BookOpen,LogOut,Plus,CheckCircle,Download,ShieldCheck,CalendarDays}from'lucide-react';
import{jsPDF}from'jspdf';
import ExcelJS from 'exceljs';
import{supabase,configured}from'./supabase';
import './style.css';
import AdminDashboard from './AdminDashboard';
import ProfileEditor from './ProfileEditor';
import ProfileAvatar from './ProfileAvatar';
import UniversityBrand from './UniversityBrand';
import AttendanceDashboard from './AttendanceDashboard';

const TYPES=['Technical Workshop','Hackathon','Technical Competition','Quiz','Seminar / Talk','Cultural','Sports','Research','Community Service','Other'];
const LEVELS=['Department','University','District','State','National','International','Other'];
const ROLES=['Participant','Winner','Runner-up','Organizer','Volunteer','Speaker','Team Leader','Other'];
const RESULTS=['Participated','Winner','Runner-up','Finalist','Shortlisted','Organized','Other'];
const fieldSpec=[['activity_type','Activity type',TYPES,true],['event_name','Event name',null,true],['event_date','Event date','date',true],['event_time','Event time','time'],['venue','Venue'],['organizer','Organized by'],['team_name','Team name'],['project_title','Project title'],['result','Result',RESULTS],['poc_name','Event coordinator'],['poc_contact','Coordinator contact'],['level','Level',LEVELS],['student_role','Student role',ROLES],['participants','Other participants (name + roll number)'],['missed_classes','Any class missed?',['No','Yes']],['permission_status','Permission',['Granted','Not granted','Pending','Not required']],['attendance_status','Attendance',['Not applicable','Pending','Approved by authorized faculty','Not approved']],['proof_type','Proof type',['Certificate','Photograph','Official email','Participation letter','Other']],['headline','Activity headline',null,true],['report','Brief report','textarea',true],['suggestions','Suggestions / complaint','textarea']];
const statusLabel={uploading:'Upload incomplete',pending:'Pending',approved:'Verified',rejected:'Rejected',changes_requested:'Changes requested'};

function App(){
 const[fileError,setFileError]=useState(''),[submitters,setSubmitters]=useState({}),[photoFiles,setPhotoFiles]=useState([]),[proofFiles,setProofFiles]=useState([]),[evidence,setEvidence]=useState([]),[evidenceBusy,setEvidenceBusy]=useState(false);
 const[editing,setEditing]=useState(null);
 const[session,setSession]=useState(null),[profile,setProfile]=useState(null),[departments,setDepartments]=useState([]),[courses,setCourses]=useState([]),[entries,setEntries]=useState([]),[reviews,setReviews]=useState([]),[assignments,setAssignments]=useState([]),[auth,setAuth]=useState({role:'student'}),[signup,setSignup]=useState(false),[form,setForm]=useState({}),[page,setPage]=useState('dashboard'),[selected,setSelected]=useState(null),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');

 const[magazineMonth,setMagazineMonth]=useState(new Date().toISOString().slice(0,7));

 const say=(s)=>setNotice(s);

 useEffect(()=>{
  if(!supabase)return;
  supabase.auth.getSession().then(({data})=>setSession(data.session));
  const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));
  return()=>subscription.unsubscribe()
 },[]);

 useEffect(()=>{
  if(!supabase)return;
  Promise.all([
   supabase.from('departments').select('*').order('name'),
   supabase.from('courses').select('*').order('name')
  ]).then(([d,c])=>{
   if(d.error||c.error)say(d.error?.message||c.error?.message);
   setDepartments(d.data||[]);
   setCourses(c.data||[])
  })
 },[]);

 useEffect(()=>{
  if(!session){setProfile(null);setEntries([]);return;}
  supabase.from('profiles').select('*').eq('user_id',session.user.id).single().then(({data,error})=>{
   setProfile(data||null);
   if(error)say(error.message)
  })
 },[session?.user?.id]);

 const refresh=async()=>{
  if(!profile)return;
  const e=profile.role==='editor'
   ?await supabase.rpc('editorial_verified_feed')
   :await supabase.from('activities').select('*').order('created_at',{ascending:false});

  if(e.error){say(e.error.message);return}
  setEntries(e.data||[]);

  if(['faculty','chairperson'].includes(profile.role)){
   const d=await supabase.rpc('reviewer_activity_submitters');
   if(d.error)say('Submitter details: '+d.error.message);
   else setSubmitters(Object.fromEntries((d.data||[]).map(x=>[x.activity_id,x])))
  }else setSubmitters({});

  const ids=profile.role==='editor'?[]:(e.data||[]).map(x=>x.id);
  if(ids.length){
   const r=await supabase.from('activity_reviews').select('*').in('activity_id',ids).order('created_at',{ascending:false});
   setReviews(r.data||[])
  }else setReviews([]);

  if(profile.role==='faculty'){
   const a=await supabase.from('coordinator_assignments').select('course_id').eq('faculty_id',profile.user_id);
   setAssignments(a.data||[]);
  }
 };

 useEffect(()=>{refresh()},[profile?.user_id]);

 const courseOptions=courses.filter(c=>c.department_id===auth.department_id);

 const visible=entries.filter(e=>
  (profile?.role!=='faculty'||assignments.some(a=>a.course_id===e.course_id))&&
  (profile?.role==='student'||e.status!=='uploading')
 );

 const verified=visible.filter(e=>e.status==='approved');

 // Monthly magazine data
 const magazineEntries=verified.filter(e=>
  String(e.event_date||'').startsWith(magazineMonth)
 );

 // Group verified activities by department
 const magazineDepartments=departments.map(dept=>({
  ...dept,
  activities:magazineEntries.filter(e=>
   courses.some(c=>c.id===e.course_id&&c.department_id===dept.id)
  )
 })).filter(dept=>dept.activities.length>0);

 const exportColumns=[['student_name','Student name'],['roll_no','Roll number'],['department_name','Department'],['course_name','Course'],['headline','Headline'],['event_name','Event name'],['event_date','Event date'],['event_time','Event time'],['activity_type','Activity type'],['venue','Venue'],['organizer','Organizer'],['team_name','Team name'],['project_title','Project title'],['result','Result'],['level','Level'],['student_role','Student role'],['participants','Other participants'],['missed_classes','Classes missed'],['permission_status','Permission status'],['attendance_status','Attendance status'],['proof_type','Proof type'],['report','Report'],['status','Verification status'],['created_at','Submitted at'],['photo_count','Photos attached'],['proof_count','Proofs attached']];

 const exportRows=rows=>rows.map(r=>{
  const u=submitters[r.id]||{};
  return Object.fromEntries(exportColumns.map(([key,label])=>[
   label,
   key==='student_name'?u.student_name||'—':
   key==='roll_no'?u.roll_no||'—':
   key==='department_name'?u.department_name||departments.find(d=>d.id===r.department_id)?.name||'—':
   key==='course_name'?u.course_name||courses.find(c=>c.id===r.course_id)?.name||'—':
   key==='photo_count'?r.photo_count??0:
   key==='proof_count'?r.proof_count??0:
   r[key]??''
  ]))
 });

 const exportXlsx=async(rows,name)=>{
  try{
   const data=exportRows(rows);
   const workbook=new ExcelJS.Workbook();
   const worksheet=workbook.addWorksheet('Activities');
   const headers=exportColumns.map(([,label])=>label);

   worksheet.columns=headers.map(header=>({header,key:header,width:24}));

   data.forEach(record=>{
    worksheet.addRow(headers.map(header=>{
     const value=record[header];
     if(value===null||value===undefined)return '';
     if(typeof value==='string'&&/^[\s]*[=+\-@]/.test(value)){
      return{text:value};
     }
     return value;
    }))
   });

   worksheet.getRow(1).font={bold:true};
   worksheet.getRow(1).alignment={vertical:'middle'};
   worksheet.views=[{state:'frozen',ySplit:1}];

   const buffer=await workbook.xlsx.writeBuffer();
   const blob=new Blob([buffer],{
    type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
   });

   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;
   link.download=`${name}.xlsx`;
   document.body.appendChild(link);
   link.click();
   link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);

  }catch(error){
   console.error('Excel export failed:',error);
   say('Excel export failed: '+error.message);
  }
 };

 const exportPdf=(rows,name)=>{
  const d=new jsPDF();
  let y=18;

  const line=(label,value)=>{
   const lines=d.splitTextToSize(`${label}: ${String(value??'—')}`,180);
   if(y+lines.length*5>276){d.addPage();y=18}
   d.text(lines,14,y);
   y+=lines.length*5+2;
  };

  d.setFontSize(14);
  d.text('CampusFolio - Activity Report',14,y);
  y+=12;
  d.setFontSize(9);

  exportRows(rows).forEach((r,i)=>{
   if(y>245){d.addPage();y=18}
   line('Record',i+1);
   Object.entries(r).forEach(([k,v])=>line(k,v));
   y+=8;
  });

  d.save(name+'.pdf');
 };

 // Generate a department-wise monthly magazine PDF
 const generateMagazinePdf=()=>{
  if(!magazineEntries.length){
   say('No verified activities found for the selected month.');
   return;
  }

  try{
   const doc=new jsPDF();
   const pageWidth=doc.internal.pageSize.getWidth();
   const pageHeight=doc.internal.pageSize.getHeight();
   const monthLabel=new Date(`${magazineMonth}-01T00:00:00`).toLocaleDateString('en-IN',{
    month:'long',
    year:'numeric'
   });

   let y=25;

   const addPageTitle=(title)=>{
    doc.setFont('helvetica','bold');
    doc.setFontSize(16);
    doc.text(title,14,20);
    doc.setFont('helvetica','normal');
    doc.setFontSize(10);
    y=32;
   };

   const ensureSpace=(height=12)=>{
    if(y+height>pageHeight-20){
     doc.addPage();
     y=20;
    }
   };

   // Cover page
   doc.setFont('helvetica','bold');
   doc.setFontSize(25);
   doc.text('CampusFolio',pageWidth/2,65,{align:'center'});

   doc.setFontSize(18);
   doc.text('SDCS Monthly Magazine',pageWidth/2,88,{align:'center'});

   doc.setFont('helvetica','normal');
   doc.setFontSize(15);
   doc.text(monthLabel,pageWidth/2,105,{align:'center'});

   doc.setFontSize(11);
   doc.text('Skill Department of Computer Science',pageWidth/2,135,{align:'center'});
   doc.text('Swami Vivekanand Subharti University',pageWidth/2,143,{align:'center'});
   doc.text('Dudhola, Palwal, Haryana',pageWidth/2,151,{align:'center'});

   doc.setFontSize(10);
   doc.text(`${magazineEntries.length} verified contributions`,pageWidth/2,180,{align:'center'});

   doc.setFontSize(9);
   doc.text('Prepared from verified CampusFolio activity records',pageWidth/2,260,{align:'center'});

   // Department-wise content
   magazineDepartments.forEach(dept=>{
    doc.addPage();
    addPageTitle(dept.name);

    dept.activities.forEach((activity,index)=>{
     const courseName=courses.find(c=>c.id===activity.course_id)?.name||'';
     const title=activity.headline||activity.event_name||'Activity';
     const details=[
      `Event: ${activity.event_name||'—'}`,
      `Date: ${activity.event_date||'—'}`,
      `Type: ${activity.activity_type||'—'}`,
      `Course: ${courseName||'—'}`,
      `Venue: ${activity.venue||'—'}`,
      `Organized by: ${activity.organizer||'—'}`
     ];

     const report=activity.report||'No report was provided.';
     const titleLines=doc.splitTextToSize(`${index+1}. ${title}`,180);
     const reportLines=doc.splitTextToSize(report,180);
     const detailHeight=details.length*6;
     const totalHeight=titleLines.length*6+detailHeight+reportLines.length*5+18;

     ensureSpace(Math.min(totalHeight,80));

     doc.setFont('helvetica','bold');
     doc.setFontSize(12);
     doc.text(titleLines,14,y);
     y+=titleLines.length*6+2;

     doc.setFont('helvetica','normal');
     doc.setFontSize(9);

     details.forEach(detail=>{
      ensureSpace(8);
      doc.text(detail,16,y);
      y+=6;
     });

     y+=2;
     doc.setFont('helvetica','bold');
     doc.text('Activity Report',16,y);
     y+=6;

     doc.setFont('helvetica','normal');
     const currentLines=doc.splitTextToSize(report,178);

     currentLines.forEach(line=>{
      ensureSpace(6);
      doc.text(line,16,y);
      y+=5;
     });

     y+=10;
    });
   });

   // Page numbers
   const totalPages=doc.internal.getNumberOfPages();
   for(let i=1;i<=totalPages;i++){
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica','normal');
    doc.text(
     `CampusFolio SDCS Magazine | ${monthLabel} | Page ${i} of ${totalPages}`,
     pageWidth/2,
     pageHeight-8,
     {align:'center'}
    );
   }

   doc.save(`SDCS-Magazine-${magazineMonth}.pdf`);
   say('Monthly magazine PDF generated successfully.');

  }catch(error){
   console.error('Magazine PDF generation failed:',error);
   say('Magazine PDF generation failed: '+error.message);
  }
 };

 async function authenticate(ev){
  ev.preventDefault();
  setBusy(true);
  say('');
  try{
   if(signup){
    if(!auth.department_id)throw Error('Select a department');
    if(auth.role==='student'&&(!auth.course_id||!auth.roll_no||!auth.year_number||!auth.semester_number))throw Error('Course, roll number, current year and semester are required');
    const{error}=await supabase.auth.signUp({
     email:auth.email,
     password:auth.password,
     options:{data:{
      role:auth.role,
      full_name:auth.full_name,
      department_id:auth.department_id,
      course_id:auth.role==='student'||auth.role==='faculty'?auth.course_id:null,
      roll_no:auth.roll_no,
      year_number:auth.role==='student'?Number(auth.year_number):null,
      semester_number:auth.role==='student'?Number(auth.semester_number):null
     }}
    });

    if(error)throw error;
    say('Registration submitted. Confirm your email if required. Faculty, HOD and editorial roles need administrator approval.');
    setSignup(false);
   }else{
    const{error}=await supabase.auth.signInWithPassword({email:auth.email,password:auth.password});
    if(error)throw error;
   }
  }catch(e){
   say(e.message)
  }finally{
   setBusy(false)
  }
 }

 const FILE_LIMIT=8*1024*1024;
 const TOTAL_LIMIT=8*1024*1024;
 const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
 const PROOF_TYPES=[...PHOTO_TYPES,'application/pdf'];
 const selectedBytes=files=>files.reduce((n,f)=>n+f.size,0);

 function validateFiles(files,kind){
  const max=kind==='photo'?10:5;
  const allowed=kind==='photo'?PHOTO_TYPES:PROOF_TYPES;

  if(files.length>max)throw Error(`Maximum ${max} ${kind} files per activity`);

  for(const file of files){
   if(!allowed.includes(file.type))throw Error(`${file.name}: only JPG, PNG, WebP${kind==='proof'?', PDF':''} allowed`);
   if(file.size>FILE_LIMIT)throw Error(`${file.name}: maximum 8 MB per file`);
  }
 }

 function validateSelection(photos=photoFiles,proofs=proofFiles){
  validateFiles(photos,'photo');
  validateFiles(proofs,'proof');
  const bytes=selectedBytes([...photos,...proofs]);

  if(bytes>TOTAL_LIMIT)throw Error(`Selected files total ${(bytes/1048576).toFixed(2)} MB. Maximum 8 MB COMBINED per submission. Reduce/compress files before submitting.`);
  return bytes;
 }

 async function uploadEvidence(activityId){
  validateSelection();
  const files=[
   ...photoFiles.map(file=>({file,kind:'photo'})),
   ...proofFiles.map(file=>({file,kind:'proof'}))
  ];
  let completed=0;

  for(const{file,kind}of files){
   const ext=({
    'image/jpeg':'jpg',
    'image/png':'png',
    'image/webp':'webp',
    'application/pdf':'pdf'
   })[file.type];

   const path=`${activityId}/${profile.user_id}/${crypto.randomUUID()}.${ext}`;
   const up=await supabase.storage.from('activity-evidence').upload(path,file,{
    contentType:file.type,
    upsert:false
   });

   if(up.error)throw Error(`Uploaded ${completed}/${files.length}. ${file.name}: ${up.error.message}`);

   const record=await supabase.from('activity_evidence').insert({
    activity_id:activityId,
    uploaded_by:profile.user_id,
    storage_path:path,
    file_name:file.name,
    kind,
    mime_type:file.type,
    file_size:file.size
   });

   if(record.error){
    await supabase.storage.from('activity-evidence').remove([path]);
    throw Error(`Uploaded ${completed}/${files.length}. ${file.name}: ${record.error.message}`);
   }
   completed++;
  }

  setPhotoFiles([]);
  setProofFiles([]);
  return completed;
 }

 async function finalize(activityId){
  const{error}=await supabase.rpc('finalize_activity_upload',{p_id:activityId});
  if(error)throw error;
 }

 async function loadEvidence(activityId){
  setEvidence([]);
  setEvidenceBusy(true);
  try{
   const{data,error}=await supabase.from('activity_evidence').select('*').eq('activity_id',activityId).order('created_at');
   if(error)throw error;
   setEvidence(data||[]);
  }catch(e){
   say('Evidence: '+e.message);
  }finally{
   setEvidenceBusy(false);
  }
 }

 async function openEvidence(item){
  const{data,error}=await supabase.storage.from('activity-evidence').createSignedUrl(item.storage_path,60);
  if(error){say(error.message);return}
  window.open(data.signedUrl,'_blank','noopener,noreferrer');
 }

 async function removeEvidence(item){
  if(!window.confirm('Remove this attachment?'))return;

  const{error}=await supabase.from('activity_evidence').delete().eq('id',item.id);
  if(error){say(error.message);return}

  const r=await supabase.storage.from('activity-evidence').remove([item.storage_path]);
  if(r.error)say('Metadata removed, but storage cleanup failed: '+r.error.message);

  await loadEvidence(item.activity_id);
 }

 function onPick(event,kind){
  try{
   const files=Array.from(event.target.files||[]);
   validateSelection(kind==='photo'?files:photoFiles,kind==='proof'?files:proofFiles);
   (kind==='photo'?setPhotoFiles:setProofFiles)(files);
   setFileError('');
   say('');
  }catch(e){
   event.target.value='';
   (kind==='photo'?setPhotoFiles:setProofFiles)([]);
   setFileError(e.message);
   say(e.message);
  }
 }

 function pickers(){
  return <section className="evidence-picker">
   <h3>Photographs and supporting proof</h3>
   <p className="muted">Photos: up to 10 JPG/PNG/WebP. Proofs: up to 5 JPG/PNG/WebP/PDF. Maximum 8 MB per file AND 8 MB total combined per submission. Oversized selections are blocked before saving. Private storage; no public URLs.</p>
   <label>Event photographs<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>onPick(e,'photo')}/></label>
   <p>{photoFiles.length} photographs selected</p>
   <label>Certificates / proof documents<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={e=>onPick(e,'proof')}/></label>
   <p>{proofFiles.length} proof files selected</p>
   <strong>Selected: {(selectedBytes([...photoFiles,...proofFiles])/1048576).toFixed(2)} MB / 8 MB total</strong>
   {fileError&&<p className='warning' role='alert'>{fileError} — choose valid files before submitting.</p>}
  </section>
 }

 async function submit(ev){
  if(editing)return resubmit(ev);
  ev.preventDefault();
  setBusy(true);
  say('');

  try{
   if(fileError)throw Error(fileError);
   validateSelection();
   if(profile?.role!=='student'||!profile?.verified_by_admin)throw Error('Only approved students can submit');
   if(form.activity_type==='Other'&&!form.activity_type_other?.trim())throw Error('Specify activity type');

   const payload={
    ...form,
    submitted_by:profile.user_id,
    department_id:profile.department_id,
    course_id:profile.course_id,
    status:'uploading',
    expected_photos:photoFiles.length,
    expected_proofs:proofFiles.length,
    final_by_chairperson:false
   };

   const{data:created,error}=await supabase.from('activities').insert(payload).select('id').single();
   if(error)throw error;

   try{
    const n=await uploadEvidence(created.id);
    await finalize(created.id);
    setForm({});
    setEditing(null);
    setPage('dashboard');
    say(`Activity submitted successfully with ${n} attachment(s)`);
   }catch(err){
    setPage('dashboard');
    say(`Upload incomplete. Activity NOT sent to faculty. Open your Upload incomplete record to retry. ${err.message}`);
   }
   await refresh();

  }catch(e){
   say(e.message);
  }finally{
   setBusy(false);
  }
 }

 async function resubmit(ev){
  ev.preventDefault();
  if(!editing)return;
  setBusy(true);
  say('');

  try{
   if(fileError)throw Error(fileError);
   validateSelection();

   const payload={...form};
   for(const k of ['id','status','submitted_by','department_id','course_id','created_at','updated_at','final_by_chairperson'])delete payload[k];

   payload.new_photos=photoFiles.length;
   payload.new_proofs=proofFiles.length;

   const{error}=await supabase.rpc('resubmit_activity',{
    p_id:editing.id,
    p_changes:payload
   });
   if(error)throw error;

   try{
    const n=await uploadEvidence(editing.id);
    await finalize(editing.id);
    setEditing(null);
    setForm({});
    setPage('dashboard');
    say(`Corrections submitted with ${n} new attachment(s)`);
   }catch(err){
    setPage('dashboard');
    say(`Corrections saved but upload incomplete. NOT sent to faculty. Open Upload incomplete record to retry. ${err.message}`);
   }

   await refresh();

  }catch(e){
   say(e.message);
  }finally{
   setBusy(false);
  }
 }

 async function retryUpload(item){
  try{
   if(fileError)throw Error(fileError);
   validateSelection();

   const{data,error}=await supabase.from('activity_evidence').select('kind').eq('activity_id',item.id);
   if(error)throw error;

   const oldPhotos=(data||[]).filter(x=>x.kind==='photo').length;
   const oldProofs=(data||[]).filter(x=>x.kind==='proof').length;

   if(photoFiles.length!==item.expected_photos-oldPhotos||proofFiles.length!==item.expected_proofs-oldProofs){
    throw Error(`Please select exactly ${item.expected_photos-oldPhotos} remaining photos and ${item.expected_proofs-oldProofs} remaining proofs. Previously uploaded files are preserved.`);
   }

   setBusy(true);
   await uploadEvidence(item.id);
   await finalize(item.id);
   setSelected(null);
   say('All attachments uploaded. Activity sent to faculty.');
   await refresh();

  }catch(e){
   say('Upload incomplete: '+e.message);
  }finally{
   setBusy(false);
  }
 }

 async function decide(item,decision){
  const remark=window.prompt(decision==='approved'?'Verification note (optional)':'Reason (required)','');
  if(remark===null)return;
  if(decision!=='approved'&&!remark.trim()){say('Reason required');return}

  setBusy(true);
  const{error}=await supabase.rpc('review_activity',{
   p_id:item.id,
   p_decision:decision,
   p_remark:remark
  });
  setBusy(false);

  if(error){say(error.message);return}
  setSelected(null);
  say('Review saved');
  await refresh();
 }

 if(!configured)return <main className="setup">
  <BookOpen size={42}/>
  <h1>CampusFolio</h1>
  <h2>Backend configuration required</h2>
  <p>Copy <code>.env.example</code> to <code>.env</code>, add your Supabase project URL and publishable key, then restart Vite. Read README.md first.</p>
 </main>;

 if(!session)return <main className="auth">
  <section className="intro">
   <UniversityBrand variant="landing"/>
   <div className="landing-product">
    <span className="landing-eyebrow">STUDENT ACHIEVEMENT & ACTIVITY PORTAL</span>
    <h1>Campus<span>Folio</span></h1>
    <h2>Every contribution deserves recognition.</h2>
    <p>Documenting skills, celebrating achievements, and preserving verified student contributions.</p>
    <div className="landing-chips">
     <span>Activity records</span>
     <span>Faculty verification</span>
     <span>Department publications</span>
    </div>
   </div>
  </section>

  <form className="panel" onSubmit={authenticate}>
   <h2>{signup?'Create account':'Welcome back'}</h2>
   <label>Portal
    <select value={auth.role} onChange={e=>setAuth({...auth,role:e.target.value,course_id:''})}>
     {['student','faculty','chairperson','editor'].map(r=><option key={r} value={r}>{r==='chairperson'?'HOD / Chairperson':r[0].toUpperCase()+r.slice(1)}</option>)}
    </select>
   </label>

   {signup&&<>
    <label>Full name<input required value={auth.full_name||''} onChange={e=>setAuth({...auth,full_name:e.target.value})}/></label>
    <label>Department
     <select required value={auth.department_id||''} onChange={e=>setAuth({...auth,department_id:e.target.value,course_id:''})}>
      <option value="">Select department</option>
      {departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
     </select>
    </label>

    {['student','faculty'].includes(auth.role)&&<label>Course
     <select required={auth.role==='student'} value={auth.course_id||''} onChange={e=>setAuth({...auth,course_id:e.target.value})}>
      <option value="">Select course</option>
      {courseOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
     </select>
    </label>}


    {auth.role==='student'&&<>
 <label>Roll number
  <input required value={auth.roll_no||''} onChange={e=>setAuth({...auth,roll_no:e.target.value})}/>
 </label>

 <label>Current Year
  <select required value={auth.year_number||''} onChange={e=>setAuth({...auth,year_number:e.target.value})}>
   <option value="">Select current year</option>
   {[1,2,3,4].map(y=><option key={y} value={y}>{`Year ${y}`}</option>)}
  </select>
 </label>

 <label>Current Semester
  <select required value={auth.semester_number||''} onChange={e=>setAuth({...auth,semester_number:e.target.value})}>
   <option value="">Select current semester</option>
   {[1,2,3,4,5,6,7,8].map(s=><option key={s} value={s}>{`Semester ${s}`}</option>)}
  </select>
 </label>
</>}    {auth.role!=='student'&&<p className="muted">This role must be approved by a university administrator.</p>}
   </>}

   <label>Email<input type="email" required value={auth.email||''} onChange={e=>setAuth({...auth,email:e.target.value})}/></label>
   <label>Password<input type="password" minLength={8} required value={auth.password||''} onChange={e=>setAuth({...auth,password:e.target.value})}/></label>
   {notice&&<p className="notice">{notice}</p>}
   <button disabled={busy} className="primary">{busy?'Please wait...':signup?'Register':'Log in'}</button>
   <button type="button" className="link" onClick={()=>{setSignup(!signup);say('')}}>{signup?'Already registered? Log in':'New here? Sign up'}</button>
  </form>
 </main>;

 if(!profile)return <main className="setup">
  <h2>Loading profile...</h2>
  {notice&&<p>{notice}</p>}
  <button onClick={()=>supabase.auth.signOut()}>Log out</button>
 </main>;

 if(profile.role==='admin')return profile.verified_by_admin
  ?<AdminDashboard profile={profile} departments={departments} courses={courses} onLogout={()=>supabase.auth.signOut()} onProfileUpdated={setProfile} onCatalogChanged={async()=>{
   const[d,c]=await Promise.all([
    supabase.from('departments').select('*').order('name'),
    supabase.from('courses').select('*').order('name')
   ]);
   if(!d.error)setDepartments(d.data||[]);
   if(!c.error)setCourses(c.data||[]);
  }}/>
  :<main className='setup'><h2>Administrator approval required</h2><button onClick={()=>supabase.auth.signOut()}>Log out</button></main>;

 const student=profile.role==='student';
 const reviewer=['faculty','chairperson'].includes(profile.role);
 const editor=profile.role==='editor';

 return <>
  <header>
   <div className="brand">
    <UniversityBrand variant="header"/>
    <span className="header-product">Campus<span>Folio</span></span>
   </div>
   <div className="topright">
    <span>{profile.full_name} · {profile.role}</span>
    <button onClick={()=>supabase.auth.signOut()}><LogOut size={16}/> Log out</button>
   </div>
  </header>

  <div className="layout">
   <aside>
    <div className="person">
     <ProfileAvatar profile={profile}/>
     <b>{profile.full_name}</b>
     <small>{profile.role.toUpperCase()}</small>
    </div>

    <button className={page==='profile'?'active':''} onClick={()=>setPage('profile')}>My Profile</button>
    <button className={page==='dashboard'?'active':''} onClick={()=>setPage('dashboard')}>Dashboard</button>

    {student&&<button className={page==='new'?'active':''} onClick={()=>setPage('new')}>
     <Plus size={16}/> Add activity
    </button>}

    {editor&&<button className={page==='magazine'?'active':''} onClick={()=>setPage('magazine')}>Magazine Studio</button>}

    {['student','faculty','chairperson'].includes(profile.role)&&<button className={page==='attendance'?'active':''} onClick={()=>setPage('attendance')}>
     <CalendarDays size={16}/> Attendance Management
    </button>}
   </aside>

   <main className="content">
    <h1>{page==='attendance'?'Attendance Management':page==='profile'?'My Profile':page==='new'?'Add activity':page==='magazine'?'Magazine Studio':student?'Student Dashboard':profile.role==='chairperson'?'HOD / Chairperson Dashboard':editor?'Editorial Dashboard':'Faculty Dashboard'}</h1>

    {notice&&<p className="notice">{notice}</p>}

    {!profile.verified_by_admin&&<div className="warning">Your account is awaiting administrator approval. Protected records and actions are unavailable until approval.</div>}

    {page==='attendance'
     ?<AttendanceDashboard profile={profile}/>
     :page==='profile'
     ?<ProfileEditor profile={profile} departments={departments} courses={courses} onSaved={setProfile}/>
     :page==='new'&&student
     ?<form className="panel activity" onSubmit={submit}>
       <h2>{editing?'Correct and resubmit activity':'Activity details'}</h2>
       {editing&&<p className='warning'>You are correcting a returned activity. Previous reviews remain in the audit history.</p>}

       <div className="fields">
        {fieldSpec.map(([key,label,kind,required])=><label key={key}>
         {label}{required?' *':''}
         {Array.isArray(kind)
          ?<>
            <select required={required} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}>
             <option value="">Select {label.toLowerCase()}</option>
             {kind.map(k=><option key={k}>{k}</option>)}
            </select>
            {form[key]==='Other'&&<input required={key==='activity_type'} placeholder={`Specify ${label.toLowerCase()}`} value={form[key+'_other']||''} onChange={e=>setForm({...form,[key+'_other']:e.target.value})}/>}
           </>
          :kind==='textarea'
          ?<textarea required={required} rows={4} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/>
          :<input required={required} type={kind==='date'||kind==='time'?kind:'text'} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/>
         }
        </label>)}
       </div>

       {pickers()}
       <p className="muted">Only attach material you are authorized to share. Team confirmations and editorial photo consent are not implemented yet.</p>
       <button disabled={busy||!!fileError||!profile.verified_by_admin} className="primary">{editing?'Resubmit corrections':'Submit for review'}</button>
       {editing&&<button type='button' onClick={()=>{setEditing(null);setForm({});setPage('dashboard')}}>Cancel editing</button>}
      </form>

     :page==='magazine'&&editor
     ?<section className="panel magazine-studio">
       <h2>SDCS Monthly Magazine Studio</h2>
       <p className="muted">Prepare a month-wise magazine using approved activity records grouped by department.</p>

       <label>
        Select magazine month
        <input type="month" value={magazineMonth} onChange={e=>setMagazineMonth(e.target.value)}/>
       </label>

       <div className="stats">
        <div><small>Selected month</small><strong>{magazineMonth}</strong></div>
        <div><small>Verified contributions</small><strong>{magazineEntries.length}</strong></div>
        <div><small>Departments with content</small><strong>{magazineDepartments.length}</strong></div>
       </div>

       {magazineDepartments.length===0
        ?<p className="muted">No verified activities found for this month.</p>
        :magazineDepartments.map(dept=><section className="panel" key={dept.id}>
          <h3>{dept.name}</h3>
          <p>{dept.activities.length} verified contributions</p>
          {dept.activities.map(activity=><article key={activity.id} className="magazine-entry">
           <h4>{activity.headline||activity.event_name||'Activity'}</h4>
           <p><b>Event:</b> {activity.event_name||'—'}</p>
           <p><b>Date:</b> {activity.event_date||'—'}</p>
           <p><b>Type:</b> {activity.activity_type||'—'}</p>
           <p>{activity.report||'No report provided.'}</p>
          </article>)}
         </section>)
       }

       <button className="primary" disabled={!magazineEntries.length} onClick={generateMagazinePdf}>
        <Download size={16}/> Generate monthly magazine PDF
       </button>

       <p className="muted">Current version: month-wise verified activity collection and PDF export. Automatic monthly scheduling, AI-generated editorial articles, editor-in-chief approval, photo placement and permanent publishing/archive workflow are not implemented yet.</p>
      </section>

     :<>
      <div className="stats">
       <div><small>Total records</small><strong>{visible.length}</strong></div>
       <div><small>Pending</small><strong>{visible.filter(x=>x.status==='pending').length}</strong></div>
       <div><small>Verified</small><strong>{verified.length}</strong></div>
      </div>

      {student&&<section className="panel">
       <h2><CalendarDays size={19}/> Verified contribution calendar</h2>
       <div className="heatmap">
        {Array.from({length:182},(_,i)=>{
         const d=new Date();
         d.setDate(d.getDate()-181+i);
         const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
         return <span key={date} title={date} className={verified.some(x=>x.event_date===date)?'hit':''}/>
        })}
       </div>
       <button className="primary" onClick={()=>setPage('new')}>+ Add your activity records</button>
      </section>}

      {!student&&<section className="panel">
       <h2>Exports</h2>
       <div className="actions">
        <button onClick={()=>exportXlsx(visible,'all-visible-activities')}><Download size={16}/> All Excel</button>
        <button onClick={()=>exportXlsx(verified,'verified-activities')}><Download size={16}/> Verified Excel</button>
        <button onClick={()=>exportPdf(verified,'verified-activities')}><Download size={16}/> Verified PDF</button>
        <button onClick={()=>exportXlsx(visible.filter(x=>x.status!=='approved'),'unverified-activities')}><Download size={16}/> Unverified Excel</button>
       </div>
      </section>}

      <section className="panel">
       <div className="sectionhead">
        <h2>{student?'My activities':'Submission inbox'}</h2>
        <select value={filter} onChange={e=>setFilter(e.target.value)}>
         <option value="all">All</option>
         {student&&<option value='uploading'>Upload incomplete</option>}
         {['pending','approved','changes_requested','rejected'].map(s=><option value={s} key={s}>{statusLabel[s]}</option>)}
        </select>
       </div>

       <div className="tablewrap">
        <table>
         <thead><tr><th>Activity</th><th>Date</th><th>Course</th><th>Status</th><th>Remark / Action</th></tr></thead>
         <tbody>
          {visible.filter(e=>filter==='all'||e.status===filter).map(e=><tr key={e.id}>
           <td>
            <b>{e.headline}</b>
            <small>{e.event_name}</small>
            {submitters[e.id]&&<small>Student: {submitters[e.id].student_name} · Roll: {submitters[e.id].roll_no}</small>}
           </td>
           <td>{e.event_date}</td>
           <td>{courses.find(c=>c.id===e.course_id)?.name||'—'}</td>
           <td><span className={'pill '+e.status}>{statusLabel[e.status]}</span></td>
           <td>
            {student
             ?<div className='student-review-cell'>
               <div className='review-actions'>
                <button onClick={()=>{setPhotoFiles([]);setProofFiles([]);setSelected(e);loadEvidence(e.id)}}>View proofs</button>
                {e.status==='changes_requested'&&<button onClick={()=>{
                 setEditing(e);
                 setForm(Object.fromEntries(fieldSpec.map(([k])=>[k,e[k]??'']).concat([['activity_type_other',e.activity_type_other??'']])));
                 setPage('new');
                }}>Edit and resubmit</button>}
               </div>
               {reviews.find(r=>r.activity_id===e.id)?.remark?.trim()&&<div className='teacher-remark'>
                <strong>Teacher's remark</strong>
                <p>{reviews.find(r=>r.activity_id===e.id)?.remark}</p>
               </div>}
              </div>
             :<button onClick={()=>{setPhotoFiles([]);setProofFiles([]);setSelected(e);loadEvidence(e.id)}}>View details</button>
            }
           </td>
          </tr>)}
          {!visible.length&&<tr><td colSpan="5">No records found.</td></tr>}
         </tbody>
        </table>
       </div>
      </section>
     </>}

    {selected&&<div className="overlay" onClick={()=>setSelected(null)}>
     <section className="drawer" onClick={e=>e.stopPropagation()}>
      <button className="close" onClick={()=>setSelected(null)}>✕</button>
      <h2>{selected.headline}</h2>

      {submitters[selected.id]&&<section className='submitter-info'>
       <h3>Submitted by</h3>
       <p><b>Name:</b> {submitters[selected.id].student_name} · <b>Roll:</b> {submitters[selected.id].roll_no}</p>
       <p><b>Course:</b> {submitters[selected.id].course_name} · <b>Department:</b> {submitters[selected.id].department_name}</p>
      </section>}

      <p>{selected.event_name} · {selected.event_date}</p>

      <section className='evidence-list'>
       <h3>Attached evidence</h3>

       {profile.role==='student'&&selected.status==='uploading'&&<div className='evidence-add'>
        <p><b>Upload incomplete:</b> This activity is NOT visible to faculty until all expected files are attached. Select only the missing files.</p>
        {pickers()}
        <button disabled={busy||!!fileError} onClick={()=>retryUpload(selected)}>Upload remaining & submit</button>
       </div>}

       {evidenceBusy
        ?<p>Loading attachments...</p>
        :evidence.length===0
        ?<p>No evidence attached. {selected.status==='uploading'?'Upload incomplete; faculty cannot review yet.':''}</p>
        :evidence.map(file=><div key={file.id} className='evidence-row'>
          <span>{file.kind==='photo'?'📷':'📄'} {file.file_name}</span>
          <button onClick={()=>openEvidence(file)}>Open securely</button>
          {profile.role==='student'&&selected.status==='changes_requested'&&file.uploaded_by===profile.user_id&&<button onClick={()=>removeEvidence(file)}>Remove</button>}
         </div>)
       }
      </section>

      <dl>
       {fieldSpec.map(([k,label])=><React.Fragment key={k}>
        <dt>{label}</dt>
        <dd>{selected[k]||'—'}</dd>
       </React.Fragment>)}
      </dl>

      {reviewer&&<div className="actions">
       <button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'approved')}><CheckCircle size={16}/> Approve</button>
       <button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'changes_requested')}>Request changes</button>
       <button disabled={busy||selected.status==='uploading'||selected.final_by_chairperson&&profile.role!=='chairperson'} onClick={()=>decide(selected,'rejected')}>Reject</button>
      </div>}
     </section>
    </div>}
   </main>
  </div>

  <footer>CampusFolio V12 · Preview build · Not an official university service</footer>
 </>;
}

createRoot(document.getElementById('root')).render(<App/>);
