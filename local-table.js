'use strict';
// Pair one guest at a time. No signalling, STUN or relay servers.
window.LocalTable=(()=>{
  const encode=new TextEncoder(),decode=new TextDecoder();
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const base=b=>btoa(Array.from(new Uint8Array(b),x=>String.fromCharCode(x)).join(''));
  async function zip(data,unpack=false){
    const codec=unpack?new DecompressionStream('gzip'):new CompressionStream('gzip');
    return new Response(new Blob([data]).stream().pipeThrough(codec)).arrayBuffer();
  }
  function channel(pc,dc){
    const handlers={},parts=[],queue=[];
    let size=0,closed=false;
    function emit(k,data){for(const f of handlers[k]||[])f(data)}
    function flush(){
      while(queue.length&&dc.readyState==='open'&&dc.bufferedAmount<256000)dc.send(queue.shift());
    }
    const c={peer:crypto.randomUUID(),get open(){return dc.readyState==='open'&&!closed},
      on(k,f){(handlers[k]??=[]).push(f)},off(k,f){handlers[k]=handlers[k].filter(x=>x!==f)},
      send(m){
        const b=encode.encode(JSON.stringify(m));
        for(let i=0;i<b.length;i+=12000)queue.push(b.slice(i,i+12000));
        queue.push(new Uint8Array([0]));flush();
      },
      close(){if(closed)return;closed=true;pc.close();emit('close')}
    };
    dc.binaryType='arraybuffer';dc.bufferedAmountLowThreshold=64000;dc.onbufferedamountlow=flush;
    dc.onclose=dc.onerror=c.close;
    dc.onmessage=e=>{
      if(!(e.data instanceof ArrayBuffer)||(size+=e.data.byteLength)>8000000)return c.close();
      if(e.data.byteLength!==1||new Uint8Array(e.data)[0]!==0){parts.push(e.data);return}
      const all=new Uint8Array(size-1);let pos=0;
      for(const part of parts){all.set(new Uint8Array(part),pos);pos+=part.byteLength}
      parts.length=size=0;
      let msg;try{msg=JSON.parse(decode.decode(all))}catch{return c.close()}
      emit('data',msg);
    };
    return c;
  }
  function draw(code){
    const qr=qrcode(0,'M');qr.addData(code);qr.make();
    const n=qr.getModuleCount(),canvas=$('#lanQR');canvas.width=canvas.height=(n+8)*6;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='black';
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*6,(i+4)*6,6,6);
  }
  const alg={name:'ECDH',namedCurve:'P-256'};
  async function create(){
    const keys=await crypto.subtle.generateKey(alg,false,['deriveKey']);
    const pub=await crypto.subtle.exportKey('jwk',keys.publicKey);
    async function shared(other){
      const publicKey=await crypto.subtle.importKey('jwk',other,alg,false,[]);
      return crypto.subtle.deriveKey({name:'ECDH',public:publicKey},keys.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }
    const connections=new Set();
    let attempt,media,scanID=0;
    function stop(){
      scanID++;media?.getTracks().forEach(t=>t.stop());media=null;
    }
    function cancel(){
      stop();const old=attempt;attempt=null;old?.pc.close();clearTimeout(old?.timer);
    }
    function pair(host,connected,back){
      cancel();
      const pc=new RTCPeerConnection({iceServers:[]}),job=attempt={pc};
      let outbound='',busy=false;
      const action=(k,t,cls='full')=>btn('mp:lan:'+k,t,cls);
      function page(text,show=false,scan=false){
        if(job!==attempt)return;
        modal('Local Wi-Fi',`<p>${esc(text)}</p>
          ${show?'<canvas id="lanQR" aria-label="Pairing QR code"></canvas>'+action('copy','Copy pairing text','flat full'):''}
          ${scan?action('scan',host?'Scan guest reply':'Scan host QR','primary full')+
          '<details><summary>Paste pairing text instead</summary><textarea id="lanText" autocapitalize="off" spellcheck="false"></textarea>'+action('paste','Use pairing text')+'</details>':''}
          <small id="lanHint">Keep both phones on the same Wi-Fi or hotspot.</small>
          ${action('back','Cancel','flat full')}`,'lanPanel');
        if(show)draw(outbound);
      }
      function fail(){
        if(attempt!==job)return;
        stop();clearTimeout(job.timer);pc.onconnectionstatechange=null;pc.close();
        modal('Could not pair',`<p>Use the same Wi-Fi, allow local network access and try fresh codes on both phones. Some guest networks block connections between devices.</p>${action('retry','Try again','primary full')}${action('back','Back')}`,'lanPanel');
      }
      function wait(){job.timer=setTimeout(fail,35000)}
      function bind(dc){
        const c=channel(pc,dc);
        dc.onopen=()=>{
          if(attempt!==job)return c.close();
          clearTimeout(job.timer);attempt=null;stop();connections.add(c);
          c.on('close',()=>connections.delete(c));connected(c);
        };
        pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'){c.close();fail()}};
      }
      async function local(desc){
        await pc.setLocalDescription(desc);
        if(pc.iceGatheringState!=='complete')await new Promise(ok=>{
          pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')ok()};
          setTimeout(ok,4500);
        });
        const sdp=pc.localDescription.sdp;
        if(!sdp.includes('a=candidate:'))throw Error('No local route');
        outbound=(host?'SP1O':'SP1A')+base(await zip(sdp));
        page(host?'1 · Ask one guest to scan this code. Then scan the reply on their phone.':'2 · Show this reply to the host. Keep it open until connected.',true,host);
      }
      async function use(raw){
        if(job!==attempt||busy)return;
        const code=raw.trim();
        if(!code.startsWith(host?'SP1A':'SP1O')||code.length>12000)return toast('Use the other phone’s pairing code.');
        busy=true;stop();page('Connecting…');
        try{
          const sdp=decode.decode(await zip(bytes(code.slice(4)),true));
          await pc.setRemoteDescription({type:host?'answer':'offer',sdp});
          if(host)wait();else await local(await pc.createAnswer());
        }catch{fail()}
      }
      async function scan(){
        stop();const token=scanID;
        modal('Scan '+(host?'guest reply':'host QR'),'<video id="lanCam" autoplay muted playsinline></video><small>Centre the entire square in view.</small>'+action('return','Back'),'lanPanel');
        const video=$('#lanCam'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
        try{
          const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
          if(token!==scanID)return stream.getTracks().forEach(t=>t.stop());
          video.srcObject=media=stream;await video.play();
          function frame(){
            if(token!==scanID)return;
            const w=video.videoWidth,h=video.videoHeight,n=Math.min(w,h);
            if(n){
              canvas.width=canvas.height=Math.min(920,n);
              ctx.drawImage(video,(w-n)/2,(h-n)/2,n,n,0,0,canvas.width,canvas.height);
              const hit=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'});
              if(hit?.data.startsWith(host?'SP1A':'SP1O'))return use(hit.data);
            }
            setTimeout(frame,150);
          }
          frame();
        }catch{if(token===scanID){job.handle('return');toast('Allow camera access or paste pairing text.')}}
      }
      job.handle=k=>{
        if(k==='scan')scan();
        if(k==='return'){stop();page(host?'Scan the reply on the guest’s phone.':'Scan the host’s code.',host,true)}
        if(k==='paste')use($('#lanText').value);
        if(k==='copy')navigator.clipboard.writeText(outbound).then(()=>toast('Copied')).catch(()=>prompt('Copy pairing text',outbound));
        if(k==='back'){cancel();back()}
        if(k==='retry')pair(host,connected,back);
      };
      if(host){
        page('Preparing a local invitation…');
        bind(pc.createDataChannel('table'));pc.createOffer().then(local).catch(fail);
      }else{
        pc.ondatachannel=e=>bind(e.channel);
        page('Ask the host to choose Pair player. Scan their QR here, then show them your reply.',false,true);
      }
    }
    return {pub,pair,cancel,get pairing(){return !!attempt},handle:k=>attempt?.handle(k),
      destroy(){cancel();for(const c of connections)c.close()},
      async seal(other,value){
        const iv=crypto.getRandomValues(new Uint8Array(12));
        return {iv:base(iv),body:base(await crypto.subtle.encrypt({name:'AES-GCM',iv},await shared(other),encode.encode(JSON.stringify(value))))};
      },
      async unseal(other,m){
        return JSON.parse(decode.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(m.iv)},await shared(other),bytes(m.body))));
      }
    };
  }
  return {create};
})();
