import {useRef,useState} from 'react';
import {Button,Notice} from './Controls.jsx';

export function RecordActions({request,endpoint,id,kind,label,description,onChange,rename}){
 const dialog=useRef(null),trigger=useRef(null);
 const [busy,setBusy]=useState(false),[mode,setMode]=useState('delete'),[value,setValue]=useState(label),[notice,setNotice]=useState(null);
 function open(next,event){trigger.current=event.currentTarget;setMode(next);setValue(next==='rename'?label:'');setNotice(null);dialog.current?.showModal();}
 async function submit(event){event.preventDefault();if(busy)return;setBusy(true);setNotice(null);
  try{
   if(mode==='rename')await request('/resume-rename',new URLSearchParams({id:String(id),name:value.trim()}));
   else await request(endpoint,new URLSearchParams({id:String(id),kind:kind||'',confirmation:'DELETE'}));
   dialog.current?.close();
   await onChange?.();
  }catch(e){setNotice({error:true,message:e.message});}
  finally{setBusy(false);}
 }
 return <div className="record-actions">{rename&&<button type="button" className="text-link" onClick={event=>open('rename',event)}>Rename</button>}<button type="button" className="delete-link" onClick={event=>open('delete',event)}>Delete<span className="sr-only"> {label}</span></button>
 <dialog className="record-dialog" ref={dialog} aria-label={mode==='rename'?'Rename resume':'Confirm deletion'} onClose={()=>trigger.current?.focus()} onCancel={e=>{if(busy)e.preventDefault()}}>
 <form className="form-stack" onSubmit={submit}><h2>{mode==='rename'?'Rename resume':'Delete '+label+'?'}</h2><p>{mode==='rename'?'Choose a new name for this saved document.':description||'This saved item will be permanently removed.'}</p>
 <label>{mode==='rename'?'Resume name':'Type DELETE to confirm'}<input autoFocus value={value} maxLength={mode==='rename'?120:6} required onChange={e=>setValue(e.target.value)}/></label>
 <Notice notice={notice}/><div className="record-dialog-actions"><Button variant="secondary" type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</Button><Button type="submit" disabled={busy||(mode==='delete'?value!=='DELETE':!value.trim())}>{busy?'Working…':mode==='rename'?'Save name':'Delete permanently'}</Button></div></form></dialog></div>;
}
export function DataExport({request}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
 async function download(){if(busy)return;setBusy(true);setNotice(null);
  try{const data=await request('/career-export');if(!data||typeof data!=='object'||!Array.isArray(data.resumes))throw new Error('The export was incomplete. Try again.');
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='qualivern-personal-data.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice({message:'Data export prepared. Keep the file private.'});
  }catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}
 }
 return <section className="service-section"><div className="card-head"><div><h2>Download your data</h2><p>Export your account details, saved documents, jobs, reports, career records and analysis cache as JSON. Passwords and session credentials are excluded.</p></div></div><Button icon="download" onClick={download} disabled={busy}>{busy?'Preparing export…':'Download personal data'}</Button><p className="method-note">Your export contains private information. Store it securely.</p><Notice notice={notice}/></section>;
}
