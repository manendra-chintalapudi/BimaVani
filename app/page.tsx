"use client";
import { useEffect, useRef, useState } from "react";
import { AudioLines, BookOpen, Check, ChevronDown, CircleHelp, Clock3, Copy, FileText,
  Files, Globe2, ArrowUp, Library, LockKeyhole, Mic, PanelLeft, Paperclip, Plus,
  Search, ShieldCheck, SquarePen, Trash2, X, ExternalLink, MessageCircle, ChevronRight,
  Scale, Cloud, Volume2, Square } from "lucide-react";
import { attachmentError } from "./attachments";
import { api, Orb, Voice } from "./voice";

type Doc={pages?:string[];id:string;name:string;skipped:number[];url?:string};
type Source={name:string;page?:number;text:string;url?:string;id:number};
type Message={text:string;user?:boolean;docs?:string[];sources?:Source[];missing?:string[];lang?:string;local?:boolean};
type Chat={id:number;docs:Doc[];messages:Message[];draft:string};
const languages:Record<string,string>={"en-IN":"English","te-IN":"తెలుగు","hi-IN":"हिन्दी","ta-IN":"தமிழ்","kn-IN":"ಕನ್ನಡ","ml-IN":"മലയാളം","bn-IN":"বাংলা","mr-IN":"मराठी","gu-IN":"ગુજરાતી","pa-IN":"ਪੰਜਾਬੀ","od-IN":"ଓଡ଼ିଆ"};
const suggestions=[
  [FileText,"Explain my policy","Summarize my health policy, including benefits, limits, and exclusions."],
  [Scale,"Compare plans","Compare the attached plans on benefits, exclusions, waiting periods and costs."],
  [Clock3,"Waiting periods","What waiting periods apply, including for pre-existing diseases?"],
  [ShieldCheck,"What’s covered?","Which treatments and hospital expenses are covered, and what limits apply?"]
] as const;
const fresh=(id:number):Chat=>({id,docs:[],messages:[],draft:""});
const title=(c:Chat)=>c.messages[0]?.text||c.docs[0]?.name||c.draft||"New chat";
const errorText=(e:unknown)=>e instanceof Error?e.message:"Something went wrong. Please retry.";

function Answer({message,canSpeak}:{message:Message;canSpeak:boolean}){
  const [copied,copy]=useState(false);
  const [playing,play]=useState(false);
  const [error,fail]=useState("");
  const audio=useRef<HTMLAudioElement|null>(null);
  const sequence=useRef(0);
  function stop(){
    sequence.current++;
    if(audio.current){audio.current.pause();URL.revokeObjectURL(audio.current.src);audio.current=null}
    play(false);
  }
  useEffect(()=>()=>stop(),[]);
  async function read(){
    if(playing){stop();return}
    const id=++sequence.current;play(true);fail("");
    try{
      const blob=await api("speak",{text:message.text.replace(/\[\d+\]/g,"").slice(0,2500),language:message.lang});
      if(id!==sequence.current)return;
      const a=new Audio(URL.createObjectURL(blob));audio.current=a;
      a.onended=stop;a.onerror=stop;await a.play();
    }catch(e){fail(errorText(e));stop()}
  }
  return <article className="answer">
    <div className="answerName"><i className="mini"/> BimaVani</div>
    <p lang={message.lang}>{message.text}</p>
    {!!message.missing?.length && <small>No matching passage found in {message.missing.join(", ")}</small>}
    {message.sources?.map((s,i)=><details key={s.id} open={!!message.local&&i===0}>
      <summary><ChevronRight size={15}/><span>[{s.id}] {s.name}</span>{s.page&&<b>p. {s.page}</b>}</summary>
      <p>{s.text}</p>
      {s.url && <a href={s.url+"#page="+(s.page||1)} target="_blank" rel="noreferrer">Open insurer PDF <ExternalLink size={13}/></a>}
    </details>)}
    <div className="answerTools"><button aria-label="Copy answer" onClick={async()=>{try{await navigator.clipboard.writeText(message.text);copy(true);setTimeout(()=>copy(false),1600)}catch{fail("Select the text to copy it.")}}}>{copied?<Check/>:<Copy/>}</button>
      {canSpeak&&!message.local&&<button aria-label={playing?"Stop reading":"Read aloud"} onClick={read}>{playing?<Square/>:<Volume2/>}</button>}
      {error&&<small className="error">{error}</small>}
    </div>
  </article>
}

export default function Home(){
  const [chats,setChats]=useState<Chat[]>([fresh(1)]);
  const [active,activate]=useState(1);
  const [catalog,setCatalog]=useState<Doc[]>([]);
  const [hosted,setHosted]=useState(false);
  const [ready,configure]=useState(false);
  const [local,setLocal]=useState(false);
  const [busy,wait]=useState("");
  const [error,fail]=useState("");
  const [lang,language]=useState("en-IN");
  const [menu,showMenu]=useState(false);
  const [modal,open]=useState("");
  const [filter,search]=useState("");
  const chat=chats.find(c=>c.id===active)!;
  const {messages,docs,draft}=chat;
  const picker=useRef<HTMLInputElement>(null);
  const input=useRef<HTMLTextAreaElement>(null);
  const feed=useRef<HTMLDivElement>(null);
  const ai=ready&&!local;
  const voice=["voice","dictate"].includes(modal);
  const empty=!messages.length;
  function patch(change:Partial<Chat>){setChats(prev=>prev.map(c=>c.id===active?{...c,...change}:c))}
  function dialog(name=""){open(name);search("");fail("");if(window.innerWidth<=800)showMenu(false)}
  function focus(){requestAnimationFrame(()=>input.current?.focus())}
  useEffect(()=>{
    api("config").then(c=>{setCatalog(c.library);configure(c.ready);setHosted(!!c.hosted)}).catch(()=>fail("Could not connect to BimaVani. Refresh the page to try again."));
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){open("");if(window.innerWidth<=800)showMenu(false)}};
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[]);
  useEffect(()=>{
    const latest = feed.current?.querySelector("article:last-of-type");
    if (latest) latest.scrollIntoView({block:busy?"end":"start"});
  },[messages.length,active,busy]);
  function select(id:number){dialog();activate(id);focus()}
  function start(){
    if(busy)return;
    const blank=chats.find(c=>!c.messages.length&&!c.draft&&!c.docs.length);
    if(blank){select(blank.id);return}
    const id=Date.now();setChats([fresh(id),...chats]);select(id);
  }
  function dispose(d:Doc){if(!hosted&&!d.url)void api("upload/"+d.id,undefined,"DELETE").catch(()=>{})}
  function removeChat(c:Chat){
    if(!confirm("Delete this chat and its uploaded documents?"))return;
    c.docs.forEach(dispose);
    const next=chats.filter(x=>x.id!==c.id);
    if(!next.length)next.push(fresh(Date.now()));
    setChats(next);if(c.id===active)select(next[0].id);
  }
  function toggle(d:Doc){
    if(docs.some(x=>x.id===d.id)){dispose(d);patch({docs:docs.filter(x=>x.id!==d.id)})}
    else if(docs.length>=4){fail("Choose up to four documents per chat.");return}
    else patch({docs:[...docs,d]});
    fail("");
  }
  async function attach(files:File[]){
    const accepted:Doc[]=[], errors:string[]=[];
    wait("Reading documents…");fail("");
    for(const file of files){
      if(docs.length+accepted.length>=4){errors.push("Choose up to four documents per chat.");break}
      const error=hosted&&file.size>4194304?"Choose a file up to 4 MB.":hosted&&/\.doc$/i.test(file.name)?"Save legacy Word files as DOCX first.":attachmentError(file);
      if(error){errors.push(error);continue}
      try{
        const form=new FormData();form.append("file",file);
        accepted.push(await api("upload",form));
      }catch(e){errors.push(file.name+" — "+errorText(e))}
    }
    patch({docs:[...docs,...accepted]});fail(errors.join(" "));wait("");focus();
  }
  async function ask(text:string){
    const question=text.trim()||(docs.length?"Summarize the attached documents, benefits, exclusions and waiting periods.":"");
    if(!question||busy)return "";
    if(hosted&&!ai&&!docs.length){patch({draft:question});dialog("library");return ""}
    fail("");wait(ai?"Checking your question…":"Searching documents…");
    const user={text:question,user:true,docs:docs.map(d=>d.name)};
    patch({draft:"",messages:[...messages,user]});
    try{
      const r=await api("chat",{question,documents:docs.filter(d=>!d.pages).map(d=>d.id),attachments:docs.filter(d=>d.pages).map(({name,pages})=>({name,pages})),language:lang,local:!ai,
        history:messages.slice(-8).map(m=>(m.user?"User: ":"Assistant: ")+m.text)});
      patch({messages:[...messages,user,{...r,lang,text:r.answer}]});
      return r.answer as string;
    }catch(e){patch({messages,draft:question});fail(errorText(e));throw e}
    finally{wait("");if(!voice)focus()}
  }
  function startVoice(mode:string){
    if(!ai){dialog("privacy");return}
    dialog(mode);
  }
  const compose=<div className="composeWrap">
    {error&&!modal&&<div className="error" role="alert">{error}</div>}
    <form className="compose" onSubmit={e=>{e.preventDefault();void ask(draft).catch(()=>{})}}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)void attach([...e.dataTransfer.files])}}>
      {!!docs.length&&<div className="selected">{docs.map(d=><div key={d.id} className="doc">
        <FileText size={17}/><span title={d.name}>{d.name}</span>
        <button type="button" aria-label={"Remove "+d.name} disabled={!!busy} onClick={()=>toggle(d)}><X size={15}/></button>
      </div>)}</div>}
      {docs.some(d=>d.skipped.length>0)&&<details className="warning"><summary>Some pages contain little readable text</summary>
        {docs.filter(d=>d.skipped.length>0).map(d=><small key={d.id}>{d.name} · Check pages {d.skipped.join(", ")} in the original.</small>)}</details>}
      <textarea ref={input} rows={1} disabled={!!busy} maxLength={2500} aria-label="Message BimaVani"
        placeholder={docs.length?"Ask about your documents…":"Ask about health insurance…"} value={draft}
        onChange={e=>patch({draft:e.target.value})} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/>
      <div className="tools">
        <input hidden type="file" multiple ref={picker} accept={hosted?".pdf,.docx,.txt":".pdf,.doc,.docx,.txt"} onChange={e=>{void attach(Array.from(e.target.files||[]));e.target.value=""}}/>
        <button type="button" className="attach" disabled={!!busy} title={hosted?"PDF, DOCX or TXT · 4 MB each":"PDF, DOCX, DOC or TXT · 25 MB each"} onClick={()=>picker.current?.click()}><Paperclip/>Attach</button>
        <button type="button" className="browse" disabled={!!busy} onClick={()=>dialog("library")}><BookOpen/>Policies</button>
        <div className="space"/>
        <button type="button" title="Dictate" aria-label="Dictate" disabled={!!busy} onClick={()=>startVoice("dictate")}><Mic/></button>
        <button type="button" className="primary" title="Start voice chat" aria-label="Start voice chat" disabled={!!busy} onClick={()=>startVoice("voice")}><AudioLines/></button>
        {(draft.trim()||docs.length>0)&&<button type="submit" className="send" aria-label="Send message" disabled={!!busy}><ArrowUp/></button>}
      </div>
    </form>
    {empty&&<div className="suggestions">{suggestions.map(([Icon,label,prompt])=>
      <button key={label} disabled={!!busy} onClick={()=>{patch({draft:prompt});if(!docs.length && (label==="Compare plans" || (hosted&&!ai)))dialog("library");else focus()}}><Icon/>{label}</button>)}</div>}
  </div>;
  return <main className={menu?"shell toggled":"shell"}>
    {menu&&<button className="scrim" aria-label="Close sidebar" onClick={()=>showMenu(false)}/>}
    <aside>
      <div className="brand"><i className="mini"/>BimaVani<button aria-label="Collapse sidebar" onClick={()=>showMenu(!menu)}><PanelLeft/></button></div>
      <button className="new" disabled={!!busy} onClick={start}><SquarePen/>New chat</button>
      <button disabled={!!busy} onClick={()=>dialog("search")}><Search/>Search chats</button>
      <button disabled={!!busy} onClick={()=>dialog("library")}><Library/>Policy library<span className="count">{catalog.length}</span></button>
      <div className="recent">Recent chats</div>
      <div className="history">
        {chats.filter(c=>c.messages.length>0||c.docs.length>0).map(c=><div className={c.id===active?"current":""} key={c.id}>
          <button disabled={!!busy} onClick={()=>select(c.id)}><MessageCircle/><span>{title(c)}</span></button>
          <button className="delete" aria-label="Delete chat" disabled={!!busy} onClick={()=>removeChat(c)}><Trash2/></button>
        </div>)}
        {!chats.some(c=>c.messages.length||c.docs.length)&&<small>Your chats will appear here during this session.</small>}
      </div>
      <button onClick={()=>dialog("privacy")}><LockKeyhole/>Privacy &amp; data</button>
      <button onClick={()=>dialog("help")}><CircleHelp/>Help</button>
    </aside>
    <section className="workspace">
      <header>
        <button className="expand" aria-label="Open sidebar" onClick={()=>showMenu(!menu)}><PanelLeft/></button>
        <strong className="mobileBrand">BimaVani</strong>
        <span className="chatTitle">{empty?"New chat":title(chat)}</span>
        <div className="space"/>
        <button className="mode" disabled={!!busy} onClick={()=>dialog("privacy")}>{ai?<Cloud/>:<LockKeyhole/>}{ai?"Sarvam AI":hosted?"Policy search":"Local search"}</button>
        <label className="lang"><Globe2/><select aria-label="Language" value={lang} disabled={!!busy} onChange={e=>language(e.target.value)}>
          {Object.entries(languages).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select><ChevronDown/></label>
        <button className="mobileNew" aria-label="New chat" disabled={!!busy} onClick={start}><SquarePen/></button>
      </header>
      {empty?<section className="welcome"><Orb/><h1>How can I help with your policy?</h1>{compose}{busy&&<small role="status">{busy}</small>}</section>:
        <><section className="thread" aria-live="polite"><div className="feed" ref={feed} key={active}>
          {messages.map((m,i)=>m.user?<article className="question" key={i}>{m.docs?.map((d,j)=><small key={j}><FileText size={14}/>{d}</small>)}<p>{m.text}</p></article>:
            <Answer key={i} message={m} canSpeak={ai&&!voice}/>)}
          {busy&&<p className="pending" role="status">{busy}</p>}
        </div></section>{compose}</>}
      <footer>{hosted?"Files are processed on the server. Remove personal details before uploading.":ai?"Sarvam AI receives your questions and selected excerpts.":"Local search · Files stay on this device."} <button onClick={()=>dialog("privacy")}>Privacy</button></footer>
    </section>
    {voice&&<Voice lang={lang} dictation={modal==="dictate"} ask={ask} close={text=>{open("");if(text)patch({draft:(draft+" "+text).trim().slice(0,2500)});focus()}}/>}
    {modal&&!voice&&<div className="backdrop" onClick={()=>dialog()}><section className="popup" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
      <div className="popupTitle"><h2>{{library:"Policy library",search:"Search chats",privacy:"Privacy & data",help:"Using BimaVani"}[modal]}</h2><button aria-label="Close" onClick={()=>dialog()}><X/></button></div>
      {modal==="library"||modal==="search"?<>
        {modal==="library"&&<p>{hosted?"These are fictional policies for testing. Attach your own redacted sample to search its wording.":"Choose up to four documents. These sample policies may differ from your issued schedule."}</p>}
        <input className="search" type="search" autoFocus value={filter} onChange={e=>search(e.target.value)} placeholder={modal==="library"?"Search by insurer or policy…":"Find a message…"}/>
        <div className="results">{modal==="library"?catalog.filter(d=>filter.toLowerCase().split(/\s+/).every(w=>d.name.toLowerCase().includes(w))).map(d=>
          <button key={d.id} aria-pressed={docs.some(x=>x.id===d.id)} onClick={()=>toggle(d)}><FileText/><span>{d.name.replace(/\.pdf$/i,"")}</span>{docs.some(x=>x.id===d.id)?<Check/>:<Plus/>}</button>):
          chats.filter(c=>[title(c),...c.messages.map(m=>m.text)].join(" ").toLowerCase().includes(filter.toLowerCase())).map(c=><button key={c.id} onClick={()=>select(c.id)}><MessageCircle/>{title(c)}</button>)}</div>
        {error&&<div className="error">{error}</div>}
        {modal==="library"&&<button className="done" onClick={()=>{dialog();focus()}}>Done · {docs.length} selected</button>}
      </>:modal==="privacy"?<>
        {hosted?<p>This demo processes uploads and questions on Vercel. Extracted text stays in the tab and is sent with each question. Use redacted sample documents only. Refresh to clear this tab.</p>:<p>Chats last until you refresh or close this tab. Uploaded text stays in local server memory for up to an hour after last use. Remove an attachment or delete its chat to release it sooner.</p>}
        <p>AI mode sends questions, recent conversation, selected document names and excerpts to Sarvam AI. Voice mode also sends recordings and answer text. Redact personal identifiers before sharing.</p>
        {ready?<label className="toggle"><input type="checkbox" checked={local} disabled={!!busy} onChange={e=>setLocal(e.target.checked)}/>Search only, with AI and voice off</label>:<p className="notice">{hosted?"Document search is active. AI answers and voice require a server-side Sarvam key.":"Local search is on. Restart the server and enter your Sarvam key at the hidden prompt to enable AI answers and voice."}</p>}
      </>:<>
        <p>Attach a searchable PDF, Word file or UTF-8 text file up to {hosted?"4":"25"} MB, or pick policies from the library. For comparisons, select two or more documents. Open a numbered passage to check the source.</p>
        <p>Use the mic for editable dictation or the waveform for a spoken conversation. Select your language at the top. Local search matches words in the document’s original language.</p>
        <p>Always verify figures, exclusions and dates against the issued schedule and endorsements. BimaVani cannot decide a claim.</p>
      </>}
    </section></div>}
  </main>
}
