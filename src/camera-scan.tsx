import React,{useEffect,useRef,useState} from 'react';
import {Camera} from 'lucide-react';
import {t} from './i18n';

type Detector = {detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
export default function CameraScan({onScan}:{onScan:(serial:string)=>void}){
  const [open,setOpen]=useState(false),[error,setError]=useState('');
  const video=useRef<HTMLVideoElement>(null);
  const receive=useRef(onScan);receive.current=onScan;
  useEffect(()=>{
    if(!open)return;
    let stopped=false,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>;
    let previous='';
    const stop=()=>stream?.getTracks().forEach(track=>track.stop());
    async function start(){
      try{
        const Constructor=(window as Window&{BarcodeDetector?:new()=>Detector}).BarcodeDetector;
        if(!Constructor||!navigator.mediaDevices?.getUserMedia)throw Error('Camera scanning is unavailable here. Enter the serial or use a barcode reader.');
        const detector=new Constructor();
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(stopped||!video.current){stop();return;}
        video.current.srcObject=stream;await video.current.play();
        async function read(){
          if(stopped||!video.current)return;
          try{
            const [code]=await detector.detect(video.current);
            if(stopped)return;
            if(code?.rawValue&&code.rawValue!==previous)receive.current(code.rawValue);
            previous=code?.rawValue||'';
            timer=setTimeout(read,300);
          }catch{if(!stopped){stop();setOpen(false);setError('Camera could not read the code. Enter the serial or use a barcode reader.');}}
        }
        void read();
      }catch(err){stop();if(!stopped){setOpen(false);setError(err instanceof Error&&err.message.startsWith('Camera scanning')?err.message:'Could not open the camera. Check camera access or enter the serial.');}}
    }
    void start();
    return()=>{stopped=true;clearTimeout(timer);stop();};
  },[open]);
  return <div className="camera-scan"><button type="button" aria-expanded={open} onClick={()=>{setError('');setOpen(!open);}}><Camera size={16}/>{t(open?'Close camera':'Scan with camera')}</button>
    {open&&<video ref={video} muted playsInline aria-label={t('Scan with camera')}/>}
    {error&&<small role="status">{t(error)}</small>}</div>;
}
