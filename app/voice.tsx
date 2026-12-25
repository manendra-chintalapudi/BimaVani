"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Square, X, Volume2 } from "lucide-react";

export async function api(path: string, body?: object, method = body ? "POST" : "GET") {
  const form = body instanceof FormData;
  const payload = form ? body : JSON.stringify(body);
  if(typeof payload==="string" && new Blob([payload]).size > 4300000)
    throw new Error("Too much text to send. Remove a document or split it into smaller parts.");
  const response = await fetch("/api/"+path, {method, headers: {"X-BimaVani":"1", ...(!form && body ? {"Content-Type":"application/json"} : {})},
    body: payload});
  if (!response.ok) {
    const data = await response.json().catch(()=>({}));
    throw new Error(typeof data.detail === "string" ? data.detail : "Request failed. Check the file or message and try again.");
  }
  return response.headers.get("content-type")?.startsWith("audio") ? response.blob() : response.json();
}

export function Orb() {
  return <div className="orb" aria-hidden="true"><i/><b/><span/></div>;
}

export function Voice({lang, dictation, close, ask}: {
  lang:string; dictation:boolean; close:(text?:string)=>void; ask:(text:string)=>Promise<string>;
}) {
  const [phase,setPhase] = useState("Starting microphone…");
  const [words,setWords] = useState("");
  const [answer,setAnswer] = useState("");
  const [paused,pause] = useState(false);
  const [problem,setProblem] = useState("");
  const finish = useRef<()=>void>(()=>{});
  const pauseRef = useRef(false);
  const latest = useRef({close,ask});
  latest.current = {close,ask};

  useEffect(()=>{
    let alive = true, recorder: MediaRecorder | undefined, ctx:AudioContext | undefined;
    let stream: MediaStream | undefined, playback:HTMLAudioElement | undefined, timer:number|undefined;
    function release(){
      window.clearInterval(timer);
      if (recorder?.state==="recording") recorder.stop();
      stream?.getTracks().forEach(t=>t.stop());
      if(ctx && ctx.state!=="closed") void ctx.close();
      if(playback){ playback.pause(); URL.revokeObjectURL(playback.src); }
    }
    function failed(error:unknown){
      if(!alive)return;
      release();
      setProblem(error instanceof Error ? error.message : "Could not process speech.");
      setPhase("Voice paused");
    }
    async function listen(){
      if(!alive || pauseRef.current)return;
      setProblem("");
      try {
        if(!navigator.mediaDevices || !window.MediaRecorder) throw new Error("Use a browser with microphone support on localhost or HTTPS.");
        stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
        if(!alive){stream.getTracks().forEach(t=>t.stop());return;}
        ctx=new AudioContext();
        await ctx.resume();
        if(!alive)return;
        const meter=ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(meter);
        const input = new Uint8Array(meter.fftSize);
        const chunks:Blob[]=[];
        const mic=new MediaRecorder(stream);
        recorder=mic;
        mic.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        mic.onstop=async()=>{
          if(!alive)return;
          window.clearInterval(timer);
          stream?.getTracks().forEach(t=>t.stop());
          if(ctx && ctx.state!=="closed")void ctx.close();
          try {
            setPhase("Transcribing…");
            const form=new FormData();
            form.append("file",new Blob(chunks,{type:mic.mimeType}),"voice");
            form.append("lang",lang);
            const {text}=await api("transcribe",form);
            if(!alive)return;
            if(dictation){ latest.current.close(text);return; }
            setWords(text);setAnswer("");setPhase("Thinking…");
            const reply=await latest.current.ask(text);
            if(!alive)return;
            setAnswer(reply);setPhase("Preparing audio…");
            const audio = await api("speak",{language:lang,text:reply.replace(/\[\d+\]/g,"").slice(0,2500)});
            if(!alive)return;
            playback=new Audio(URL.createObjectURL(audio));
            playback.onended=()=>{URL.revokeObjectURL(playback!.src); if(alive)void listen()};
            playback.onerror=()=>failed(new Error("Could not play audio."));
            setPhase("Speaking");
            await playback.play();
          }catch(e){failed(e)}
        };
        mic.start();
        setPhase("Listening");
        let started=Date.now(), last=0, voiced=0;
        finish.current=()=>{if(mic.state==="recording")mic.stop()};
        timer=window.setInterval(()=>{
          meter.getByteTimeDomainData(input);
          const loud = input.reduce((sum,n)=>sum+(n-128)**2,0)/input.length > 15;
          const now=Date.now();
          if(loud){last=now;voiced++}
          if(now-started>27000 || (voiced>=3 && now-last>1450)) finish.current();
        },100);
      }catch(e){failed(e)}
    }
    if(!paused)void listen();
    return ()=>{alive=false;release()};
  },[paused,dictation,lang]);
  const speaking = phase==="Speaking";
  return <section className="voice" role="dialog" aria-label={dictation?"Dictation":"Voice chat"} aria-modal="true" onKeyDown={e=>{if(e.key==="Escape")close()}}>
    <div className="voiceHeader"><strong>BimaVani</strong><span>{dictation?"Dictation":"Voice chat"} · {lang}</span></div>
    <div className={"stage "+(paused || problem?"still":"")}>
      <Orb/><h1 aria-live="polite">{paused?"Microphone off":phase}</h1>
      {problem ? <p className="error">{problem}</p> :
        <div className="transcript">{words && <small>{words}</small>}<p>{answer || (dictation?"Your words will appear in the composer.":"Speak naturally. Pause when you’ve finished your question.")}</p></div>}
    </div>
    <div className="voiceTools">
      <button autoFocus aria-label={paused?"Resume microphone":"Mute microphone"} onClick={()=>{pauseRef.current=!paused;pause(!paused)}}>{paused?<MicOff/>:<Mic/>}</button>
      {!paused && !problem && <button className="finish" disabled={phase!=="Listening"&&!speaking} onClick={()=>{if(speaking){pauseRef.current=true;pause(true)}else finish.current()}}>
        {speaking?<Volume2 size={18}/>:<Square size={15} fill="currentColor"/>}{speaking?"Stop audio":phase==="Listening"?"Finish turn":phase}</button>}
      <button className="end" aria-label="End voice" onClick={()=>close()}><X/></button>
    </div>
    <small className="voiceNote">Audio is sent to Sarvam AI. Each turn lasts up to 27 seconds.</small>
  </section>
}
