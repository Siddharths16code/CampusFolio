import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import './admin.css';
import ProfileEditor from './ProfileEditor';
import ProfileAvatar from './ProfileAvatar';

export default function AdminDashboard({profile,departments,courses,onLogout,onCatalogChanged,onProfileUpdated}){
 const [users,setUsers]=useState([]),[assignments,setAssignments]=useState([]),[audit,setAudit]=useState([]);
 const [tab,setTab]=useState('requests'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [deptName,setDeptName]=useState(''),[courseName,setCourseName]=useState(''),[department,setDepartment]=useState('');
 const [faculty,setFaculty]=useState(''),[course,setCourse]=useState('');
 const deptNameFor=id=>departments.find(d=>d.id===id)?.name||'—';
 const courseNameFor=id=>courses.find(c=>c.id===id)?.name||'—';
 async function reload(){
  const [u,a,l]=await Promise.all([supabase.rpc('admin_users'),supabase.rpc('admin_assignments'),supabase.from('admin_audit_log').select('id,admin_id,action,target_id,details,created_at').order('created_at',{ascending:false}).limit(50)]);
  const error=u.error||a.error||l.error;
  if(error){setMessage(error.message);return;}
  setUsers(u.data||[]);setAssignments(a.data||[]);setAudit(l.data||[]);
 }
 useEffect(()=>{reload()},[]);
 async function run(fn,success){setBusy(true);setMessage('');try{const {error}=await fn();if(error)throw error;setMessage(success);await reload();return true;}catch(e){setMessage('Error: '+e.message);return false;}finally{setBusy(false)}}
 const pending=users.filter(u=>!u.verified_by_admin&&u.role!=='student');
 const facultyUsers=users.filter(u=>u.role==='faculty'&&u.verified_by_admin);
 const currentFaculty=facultyUsers.find(u=>u.user_id===faculty);
 const facultyCourses=courses.filter(c=>c.department_id===currentFaculty?.department_id);
 const mapped=assignments.some(a=>a.faculty_id===faculty&&a.course_id===course);
 const stats=useMemo(()=>({users:users.length,pending:pending.length,faculty:facultyUsers.length,assignments:assignments.length}),[users,assignments]);
 return <><header><div className="brand">Campus<span>Folio</span> <small>Admin</small></div><div className="topright">
 <ProfileAvatar
   profile={profile}
   className="avatar admin-avatar"
 />
 <span>{profile.full_name}</span><button onClick={onLogout}>Log out</button></div></header>
 <main className="admin-main"><h1>University Administration</h1><p className="muted">Approve staff accounts, manage departments and courses, and assign faculty coordinators. All actions are checked on the database server.</p>
 <div className="admin-stats"><div><b>{stats.users}</b><small>Accounts</small></div><div><b>{stats.pending}</b><small>Pending staff</small></div><div><b>{stats.faculty}</b><small>Approved faculty</small></div><div><b>{stats.assignments}</b><small>Course mappings</small></div></div>
 <nav className="admin-tabs" aria-label="Admin sections">{[['profile','My Profile'],['requests','Approval requests'],['users','All accounts'],['mapping','Faculty mapping'],['catalog','Departments & courses'],['audit','Audit log']].map(([key,label])=><button key={key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}<button onClick={reload} disabled={busy}>Refresh</button></nav>
 {message&&<p className="notice" role="status">{message}</p>}
 {tab==='profile'&&<ProfileEditor profile={profile} departments={departments} courses={courses} onSaved={onProfileUpdated}/>}
 {tab==='requests'&&<section className="panel"><h2>Pending staff approvals ({pending.length})</h2><p className="muted">Verify a staff member's identity and department outside this app before approving.</p><div className="tablewrap"><table><thead><tr><th>Name</th><th>Email</th><th>Requested role</th><th>Department</th><th>Action</th></tr></thead><tbody>{pending.map(u=><tr key={u.user_id}><td>{u.full_name}</td><td>{u.email}</td><td>{u.role}</td><td>{deptNameFor(u.department_id)}</td><td><button disabled={busy} onClick={()=>{if(window.confirm(`Approve ${u.full_name} as ${u.role}? Confirm their university identity first.`))run(()=>supabase.rpc('admin_set_approval',{p_user:u.user_id,p_approved:true}),'Account approved')}}>Approve</button><button disabled={busy} onClick={()=>{if(window.confirm(`Reject / keep disabled ${u.full_name}?`))run(()=>supabase.rpc('admin_set_approval',{p_user:u.user_id,p_approved:false}),'Account kept unapproved')}}>Reject</button></td></tr>)}{pending.length===0&&<tr><td colSpan="5">No pending staff requests</td></tr>}</tbody></table></div></section>}
 {tab==='users'&&<section className="panel"><h2>Accounts ({users.length})</h2><div className="tablewrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Course</th><th>Approved</th><th>Action</th></tr></thead><tbody>{users.map(u=><tr key={u.user_id}><td>{u.full_name}<small>{u.roll_no||''}</small></td><td>{u.email}</td><td>{u.role}</td><td>{deptNameFor(u.department_id)}</td><td>{courseNameFor(u.course_id)}</td><td>{u.verified_by_admin?'Yes':'No'}</td><td>{u.role==='admin'?'Protected':<button disabled={busy} onClick={()=>{if(window.confirm(`${u.verified_by_admin?'Revoke':'Approve'} ${u.full_name}?`))run(()=>supabase.rpc('admin_set_approval',{p_user:u.user_id,p_approved:!u.verified_by_admin}),'Account updated')}}>{u.verified_by_admin?'Revoke':'Approve'}</button>}</td></tr>)}</tbody></table></div></section>}
 {tab==='mapping'&&<section className="panel"><h2>Faculty → Course mapping</h2><div className="admin-form"><label>Approved faculty<select value={faculty} onChange={e=>{setFaculty(e.target.value);setCourse('')}}><option value="">Select faculty</option>{facultyUsers.map(u=><option value={u.user_id} key={u.user_id}>{u.full_name} — {deptNameFor(u.department_id)}</option>)}</select></label><label>Course in faculty department<select value={course} onChange={e=>setCourse(e.target.value)}><option value="">Select course</option>{facultyCourses.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><button disabled={busy||!faculty||!course} onClick={()=>run(()=>supabase.rpc('admin_set_faculty_course',{p_faculty:faculty,p_course:course,p_assigned:!mapped}),mapped?'Mapping removed':'Mapping saved')}>{mapped?'Remove mapping':'Assign course'}</button></div><h3>Current assignments</h3><div className="tablewrap"><table><thead><tr><th>Faculty</th><th>Course</th><th>Department</th></tr></thead><tbody>{assignments.map(a=><tr key={a.faculty_id+a.course_id}><td>{users.find(u=>u.user_id===a.faculty_id)?.full_name||'Unknown'}</td><td>{courseNameFor(a.course_id)}</td><td>{deptNameFor(courses.find(c=>c.id===a.course_id)?.department_id)}</td></tr>)}{!assignments.length&&<tr><td colSpan="3">No assignments</td></tr>}</tbody></table></div></section>}
 {tab==='catalog'&&<section className="panel"><h2>Departments and courses</h2><form className="admin-form" onSubmit={e=>{e.preventDefault();run(()=>supabase.rpc('admin_add_department',{p_name:deptName}),'Department created').then(ok=>{if(ok){setDeptName('');onCatalogChanged()}})}}><label>New department name<input required minLength={3} maxLength={120} value={deptName} onChange={e=>setDeptName(e.target.value)}/></label><button disabled={busy}>Add department</button></form><form className="admin-form" onSubmit={e=>{e.preventDefault();run(()=>supabase.rpc('admin_add_course',{p_department:department,p_name:courseName}),'Course created').then(ok=>{if(ok){setCourseName('');onCatalogChanged()}})}}><label>Department<select required value={department} onChange={e=>setDepartment(e.target.value)}><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>New course name<input required minLength={2} maxLength={120} value={courseName} onChange={e=>setCourseName(e.target.value)}/></label><button disabled={busy}>Add course</button></form><p className="muted">Existing catalog entries cannot be deleted here, to avoid breaking historical records.</p><div className="tablewrap"><table><thead><tr><th>Department</th><th>Courses</th></tr></thead><tbody>{departments.map(d=><tr key={d.id}><td>{d.name}</td><td>{courses.filter(c=>c.department_id===d.id).map(c=>c.name).join(', ')||'—'}</td></tr>)}</tbody></table></div></section>}
 {tab==='audit'&&<section className="panel"><h2>Recent administrator actions</h2><div className="tablewrap"><table><thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString()}</td><td>{a.action}</td><td>{a.target_id||'—'}</td><td><code>{JSON.stringify(a.details)}</code></td></tr>)}{!audit.length&&<tr><td colSpan="4">No actions yet</td></tr>}</tbody></table></div></section>}
 </main><footer>CampusFolio V11 · Development build · Not an official university service</footer></>;
}
