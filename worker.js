const CODE_RE = /^\d{6}$/;
const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"}});
function randomCode(){const a=new Uint32Array(1);crypto.getRandomValues(a);return String(a[0]%1000000).padStart(6,'0')}
function randomToken(){return crypto.randomUUID()+crypto.randomUUID()}
export default {
 async fetch(request, env){
  const url=new URL(request.url); if(request.method==='OPTIONS')return json({ok:true});
  if(url.pathname==='/api/health')return json({ok:true,service:'ARENA 3v3 multiplayer'});
  if(request.method==='POST'&&url.pathname==='/api/rooms'){
   let body={};try{body=await request.json()}catch{}
   const mode=body.mode==='1v1'?'1v1':'br_duo';
   for(let i=0;i<12;i++){
    const code=randomCode(),id=env.ROOMS.idFromName(code),stub=env.ROOMS.get(id),token=randomToken();
    const r=await stub.fetch('https://room.internal/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code,mode,token})});
    if(r.status===201){const data=await r.json();return json({code,token,mode,role:'host',...data},201)}
   }
   return json({error:'Não foi possível gerar uma sala. Tente novamente.'},503)
  }
  const join=url.pathname.match(/^\/api\/rooms\/(\d{6})\/join$/);
  if(request.method==='POST'&&join){const code=join[1],stub=env.ROOMS.get(env.ROOMS.idFromName(code)),token=randomToken();const r=await stub.fetch('https://room.internal/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token})});const data=await r.json();return json(data,r.status)}
  const ws=url.pathname.match(/^\/ws\/(\d{6})$/);
  if(ws&&request.headers.get('Upgrade')==='websocket'){const code=ws[1],token=url.searchParams.get('token')||'',stub=env.ROOMS.get(env.ROOMS.idFromName(code));return stub.fetch('https://room.internal/connect?token='+encodeURIComponent(token),request)}
  return json({error:'Rota não encontrada.'},404)
 }
};
export class GameRoom {
 constructor(state,env){this.state=state;this.env=env;this.sessions=new Map();this.data=null;this.ready=new Map();}
 async load(){if(!this.data)this.data=await this.state.storage.get('room')||null;return this.data}
 async fetch(request){const url=new URL(request.url);const room=await this.load();
  if(url.pathname==='/create'&&request.method==='POST'){
   if(room)return json({error:'Código já utilizado.'},409);const b=await request.json();this.data={code:b.code,mode:b.mode,created:Date.now(),players:[{role:'host',token:b.token,ready:false}]};await this.state.storage.put('room',this.data);await this.state.storage.setAlarm(Date.now()+4*60*60*1000);return json({ok:true},201)
  }
  if(url.pathname==='/join'&&request.method==='POST'){
   if(!room)return json({error:'Sala não encontrada ou expirada.'},404);if(room.players.length>=2)return json({error:'Sala cheia.'},409);const b=await request.json();room.players.push({role:'guest',token:b.token,ready:false});await this.state.storage.put('room',room);this.broadcastState();return json({code:room.code,token:b.token,mode:room.mode,role:'guest'},200)
  }
  if(url.pathname==='/connect'&&request.headers.get('Upgrade')==='websocket'){
   if(!room)return json({error:'Sala não encontrada.'},404);const token=url.searchParams.get('token');const player=room.players.find(p=>p.token===token);if(!player)return json({error:'Token inválido.'},403);const pair=new WebSocketPair();const [client,server]=Object.values(pair);server.accept();this.sessions.set(token,{ws:server,role:player.role});server.send(JSON.stringify({type:'room_state',mode:room.mode,players:room.players.map(({role,ready})=>({role,ready}))}));server.addEventListener('message',e=>this.onMessage(token,e.data));server.addEventListener('close',()=>{this.sessions.delete(token);this.onDisconnect(token)});server.addEventListener('error',()=>{this.sessions.delete(token);this.onDisconnect(token)});return new Response(null,{status:101,webSocket:client})
  }
  return json({error:'Rota inválida.'},404)
 }
 async onMessage(token,raw){let m;try{m=JSON.parse(raw)}catch{return}const room=await this.load();if(!room)return;const p=room.players.find(x=>x.token===token);if(!p)return;
  if(m.type==='ready'){p.ready=!!m.ready;await this.state.storage.put('room',room);this.broadcastState();return}
  if(m.type==='set_mode'&&p.role==='host'){room.mode=m.mode==='1v1'?'1v1':'br_duo';await this.state.storage.put('room',room);this.broadcastState();return}
  if(m.type==='start'&&p.role==='host'&&room.players.length===2&&room.players.every(x=>x.ready)){this.broadcast({type:'game_start',mode:room.mode,players:room.players.map(x=>x.role)});return}
  // Canal de mensagens reservado para os próximos pacotes de estado/inputs do jogo.
  if(['input','state','event','ping'].includes(m.type))this.broadcast({type:m.type,from:p.role,data:m.data||null,at:Date.now()},token)
 }
 broadcast(message,except){const s=JSON.stringify(message);for(const [token,v] of this.sessions){if(token===except)continue;try{v.ws.send(s)}catch{this.sessions.delete(token)}}}
 async broadcastState(){const room=await this.load();if(!room)return;this.broadcast({type:'room_state',mode:room.mode,players:room.players.map(({role,ready})=>({role,ready}))})}
 async onDisconnect(token){const room=await this.load();if(!room)return;const p=room.players.find(x=>x.token===token);if(p){p.ready=false;await this.state.storage.put('room',room);this.broadcastState()}}
 async alarm(){for(const s of this.sessions.values()){try{s.ws.close(1000,'Sala expirada')}catch{}}this.sessions.clear();await this.state.storage.delete('room');this.data=null}
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8'}})}
