window.AKST=(function(){
  var cache={}, dirty={}, ver={}, escritos={}, ordens={}, modo='local', col=null, nome='', timer=null, ocupado=false, migrados=[];
  var CHAVES=['akira:ordem1:fichas','akira:ordem1:missoes','akira:ordem1:origens','akira:ordem2:fichas','akira:ordem2:missoes','akira:mudo'];
  function esc(s){ return String(s).replace(/[^a-zA-Z0-9]/g,'_'); }
  function chip(t,c,tip){ var e=document.getElementById('conta'); if(!e) return; e.textContent=t; e.className='conta '+(c||''); e.title=tip||''; }
  function lsGet(k){ try{ return window.localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ window.localStorage.setItem(k,v); return true; }catch(e){ chip('⚠ não foi possível salvar · exporte suas fichas','erro','O armazenamento deste navegador está cheio ou bloqueado.'); return false; } }
  function lsDel(k){ try{ window.localStorage.removeItem(k); }catch(e){} }
  function get(k){ if(modo==='nuvem') return (k in cache)?cache[k]:null; return lsGet(k); }
  function set(k,v){ if(modo!=='nuvem') return lsSet(k,v); cache[k]=v; dirty[k]=1; ver[k]=(ver[k]||0)+1; agenda(); return true; }
  function agenda(){ chip('☁ '+nome+' · salvando…','salvando','Salvando na sua conta'); clearTimeout(timer); timer=setTimeout(flush,1200); }
  async function grava(k){
    var v=cache[k], arr=null, ek=esc(k);
    try{ var p=JSON.parse(v); if(Array.isArray(p)&&p.every(function(x){ return x&&typeof x==='object'&&!Array.isArray(x)&&x.id!=null; })) arr=p; }catch(e){}
    if(arr){
      var ids=arr.map(function(x){ return String(x.id); }), antigos=ordens[k]||[];
      for(var i=0;i<arr.length;i++){ var did='i_'+ek+'_'+esc(ids[i]), js=JSON.stringify(arr[i]); if(escritos[did]!==js){ await col.doc(did).set({k:k,id:ids[i],v:js}); escritos[did]=js; } }
      for(var j=0;j<antigos.length;j++){ if(ids.indexOf(antigos[j])<0){ var dd='i_'+ek+'_'+esc(antigos[j]); await col.doc(dd).delete(); delete escritos[dd]; } }
      var oj=JSON.stringify(ids); if(escritos['o_'+ek]!==oj){ await col.doc('o_'+ek).set({k:k,ids:ids}); escritos['o_'+ek]=oj; }
      ordens[k]=ids;
      if(escritos['v_'+ek]!==undefined){ await col.doc('v_'+ek).delete(); delete escritos['v_'+ek]; }
    } else {
      var d2='v_'+ek, s=String(v); if(escritos[d2]!==s){ await col.doc(d2).set({k:k,v:s}); escritos[d2]=s; }
    }
  }
  async function flush(){
    if(ocupado){ timer=setTimeout(flush,600); return; }
    ocupado=true;
    try{
      var ks=Object.keys(dirty);
      for(var i=0;i<ks.length;i++){ var k=ks[i], v0=ver[k]; await grava(k); if(ver[k]===v0) delete dirty[k]; }
      if(Object.keys(dirty).length){ ocupado=false; return flush(); }
      migrados.forEach(lsDel); migrados=[];
      chip('☁ '+nome+' · salvo ✓','ok','Seus dados estão salvos na sua conta e são privados.');
    }catch(e){ chip('⚠ erro ao salvar na nuvem · tentando de novo','erro',String((e&&e.message)||e)); timer=setTimeout(flush,6000); }
    ocupado=false;
  }
  async function nuvem(C){
    var user=await C.use('user'), db=await C.use('db'); if(!user||!db) throw new Error('indisponivel');
    var id=await user.id(); if(!id) throw new Error('semid');
    var nm=''; try{ nm=String(((await user.me())||{}).name||'').trim(); }catch(e){}
    var c=db.collection('data/users/'+id), snap=await c.get();
    var it={}, od={}, sp={}, es={}, c2={}, ord={};
    snap.docs.forEach(function(s){
      var x=s.data(); if(!x||!x.k) return; var d=s.id;
      if(d.indexOf('i_')===0){ (it[x.k]=it[x.k]||{})[x.id]=x.v; es[d]=x.v; }
      else if(d.indexOf('o_')===0){ od[x.k]=x.ids||[]; es[d]=JSON.stringify(x.ids||[]); }
      else if(d.indexOf('v_')===0){ sp[x.k]=x.v; es[d]=x.v; }
    });
    Object.keys(sp).forEach(function(k){ c2[k]=sp[k]; });
    Object.keys(od).forEach(function(k){ var m=it[k]||{}, out=[]; od[k].forEach(function(i){ if(m[i]!=null){ try{ out.push(JSON.parse(m[i])); }catch(e){} } }); c2[k]=JSON.stringify(out); ord[k]=od[k].slice(); });
    await c.doc('probe').set({t:Date.now()});
    return {c:c,nome:nm||'Sua conta',cache:c2,escritos:es,ordens:ord};
  }
  function local(msg){ modo='local'; chip('💾 Modo local · '+msg,'local',window.claude?'Seus dados ficam só neste navegador. Para salvar na sua conta, entre no claude.ai e peça acesso de Colaborador ao dono do site.':'Seus dados ficam só neste navegador. Use Exportar fichas para guardar uma cópia.'); }
  function init(){
    return new Promise(function(res){
      var C=window.claude;
      if(!C||!C.use){ local('dados só neste navegador'); return res(); }
      var feito=false, t=setTimeout(function(){ if(feito) return; feito=true; local('conta indisponível agora'); res(); },9000);
      nuvem(C).then(function(r){
        if(feito) return; feito=true; clearTimeout(t);
        col=r.c; nome=r.nome; cache=r.cache; escritos=r.escritos; ordens=r.ordens; modo='nuvem';
        CHAVES.forEach(function(k){ var l=lsGet(k); if(!(k in cache)&&l!=null){ cache[k]=l; dirty[k]=1; ver[k]=1; migrados.push(k); } });
        chip('☁ '+nome+' · conectado','ok','Seus dados ficam na sua conta e são privados.');
        if(Object.keys(dirty).length) agenda();
        res();
      }).catch(function(e){
        if(feito) return; feito=true; clearTimeout(t);
        local(e&&(e.message==='indisponivel'||e.message==='semid')?'entre na sua conta do Claude para salvar na nuvem':'sem permissão para salvar na nuvem (peça acesso de Colaborador)'); res();
      });
    });
  }
  return {get:get,set:set,init:init,modo:function(){ return modo; },dbg:function(){ return {ordens:ordens,escritos:Object.keys(escritos),dirty:Object.keys(dirty),modo:modo}; }};
})();
window.akiraCrop=function(src,aspect,saida,cb){
  var modal=document.getElementById('crop'), cv=document.getElementById('crop-cv'), zoom=document.getElementById('crop-zoom'), cx=cv.getContext('2d');
  var W=aspect>=1.5?400:300, H=Math.round(W/aspect); cv.width=W; cv.height=H;
  function abre(url){
    var img=new Image();
    img.onload=function(){
      var base=Math.max(W/img.width,H/img.height), z=1, ox=0, oy=0, arr=null;
      function lim(){ var mx=(img.width*base*z-W)/2, my=(img.height*base*z-H)/2; ox=Math.max(-mx,Math.min(mx,ox)); oy=Math.max(-my,Math.min(my,oy)); }
      function desenha(c,w,h,k){ var s=base*z*k, dw=img.width*s, dh=img.height*s; c.fillStyle='#000'; c.fillRect(0,0,w,h); c.drawImage(img,(w-dw)/2+ox*k,(h-dh)/2+oy*k,dw,dh); }
      function pinta(){ lim(); desenha(cx,W,H,1); }
      zoom.value=100; zoom.oninput=function(){ z=zoom.value/100; pinta(); };
      cv.onpointerdown=function(e){ arr={x:e.clientX,y:e.clientY,ox:ox,oy:oy}; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove=function(e){ if(!arr) return; var f=W/cv.getBoundingClientRect().width; ox=arr.ox+(e.clientX-arr.x)*f; oy=arr.oy+(e.clientY-arr.y)*f; pinta(); };
      cv.onpointerup=cv.onpointercancel=function(){ arr=null; };
      document.getElementById('crop-ok').onclick=function(){
        var k=saida/W, oc=document.createElement('canvas'); oc.width=saida; oc.height=Math.round(H*k); lim(); desenha(oc.getContext('2d'),oc.width,oc.height,k);
        var sc=Math.min(1,700/Math.max(img.width,img.height)), so=document.createElement('canvas'); so.width=Math.round(img.width*sc); so.height=Math.round(img.height*sc); so.getContext('2d').drawImage(img,0,0,so.width,so.height);
        modal.hidden=true; cb(oc.toDataURL('image/jpeg',0.82),so.toDataURL('image/jpeg',0.7));
      };
      document.getElementById('crop-cancel').onclick=function(){ modal.hidden=true; };
      modal.hidden=false; pinta();
    };
    img.src=url;
  }
  if(typeof src==='string') abre(src);
  else if(src){ var rd=new FileReader(); rd.onload=function(){ abre(rd.result); }; rd.readAsDataURL(src); }
};

window.__bootO1=function(){
  var KF='akira:ordem1:fichas', KM='akira:ordem1:missoes';
  var fichas=[], missoes=[], fAtual=null, mAtual=null;
  var $=function(i){return document.getElementById(i)};
  var PER=[['Acrobacia','agi',0],['Adestramento','pre',1],['Artes','pre',1],['Atletismo','for',0],['Atualidades','int',0],['Ciências','int',1],['Crime','agi',1],['Diplomacia','pre',0],['Enganação','pre',0],['Fortitude','vig',0],['Furtividade','agi',0],['Iniciativa','agi',0],['Intimidação','pre',0],['Intuição','pre',0],['Investigação','int',0],['Luta','for',0],['Medicina','int',0],['Ocultismo','int',1],['Percepção','pre',0],['Pilotagem','agi',1],['Pontaria','agi',0],['Profissão','int',1],['Reflexos','agi',0],['Religião','pre',1],['Sobrevivência','int',0],['Tática','int',0],['Tecnologia','int',1],['Vontade','pre',0]];
  var tab=$('tab-pericias');
  PER.forEach(function(p){
    var k=p[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''), r=document.createElement('div');
    r.className='per';
    function el(t,c,x){ var e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; r.appendChild(e); return e; }
    var nm=el('span','nm',p[0]+(p[2]?'*':'')), sm=document.createElement('small'); sm.textContent=p[1].toUpperCase(); nm.appendChild(sm);
    var ot=document.createElement('small'); ot.className='otag'; ot.textContent='origem +5'; ot.hidden=true; nm.appendChild(ot);
    el('span','dd','');
    [['tr','_t',15],['ou','_o',0]].forEach(function(c){
      var i=document.createElement('input'); i.type='number'; i.className=c[0]; i.setAttribute('value','0');
      i.setAttribute('data-f','p_'+k+c[1]); i.setAttribute('aria-label',p[0]+(c[0]==='tr'?' treino':' outros'));
      if(c[2]){ i.min=0; i.max=c[2]; i.step=5; }
      r.appendChild(i);
    });
    el('span','bn','+0');
    
    tab.appendChild(r);
  });
  
  function valAttr(a){ return +document.querySelector('[data-f="'+a+'"]').value||0; }
  
  
  function atualizaPericias(){
    [].forEach.call(tab.children,function(r,i){
      var p=PER[i], a=valAttr(p[1]), po=periciasDaOrigem(fv('origem').value).indexOf(p[0])>=0, t=Math.max(+r.querySelector('.tr').value||0,po?5:0), b=t+(+r.querySelector('.ou').value||0);
      r.querySelector('.otag').hidden=!po;
      r.querySelector('.dd').textContent=(a>0?a:2)+'d20';
      r.querySelector('.bn').textContent=(b>=0?'+':'−')+Math.abs(b);
      r.classList.toggle('bloq',!!p[2]&&t===0);
      r.classList.toggle('trein',t>0);
    });
  }
  
  var campos=[].slice.call(document.querySelectorAll('[data-f]'));
  campos.forEach(function(c){ c.dataset.d0=c.defaultValue; });

  function ler(k){ try{ return JSON.parse(AKST.get(k))||[]; }catch(e){ return []; } }
  function gravar(){ try{ var a=AKST.set(KF,JSON.stringify(fichas)), b=AKST.set(KM,JSON.stringify(missoes)); return a&&b; }catch(e){ return false; } }
  function msg(id,t){ var a=$(id); a.textContent=t; setTimeout(function(){ a.textContent=''; },2500); }
  function item(lista,titulo,sub,ativa,fn,foto){
    var li=document.createElement('li'), b=document.createElement('button');
    b.type='button'; if(ativa) b.className='ativa'; b.textContent=titulo;
    var s=document.createElement('small'); s.textContent=sub; b.appendChild(s);
    if(foto!==undefined){
      var im; if(foto){ im=document.createElement('img'); im.src=foto; im.alt=''; } else { im=document.createElement('div'); im.textContent=lista.id==='lista-m'?'🗂️':'👤'; }
      im.className='thumb'; b.insertBefore(im,b.firstChild);
    }
    b.onclick=fn; li.appendChild(b); lista.appendChild(li);
  }

  /* navegação */
  $('ir-ordem1').onclick=function(){ $('tela-inicio').hidden=true; $('tela-app').hidden=false; $('rodape').hidden=false; $('decor').hidden=false; };
  $('trocar').onclick=function(){ $('tela-app').hidden=true; $('tela-inicio').hidden=false; $('rodape').hidden=true; $('decor').hidden=true; };
  function aba(m){
    $('painel-f').hidden=m; $('painel-m').hidden=!m;
    $('aba-f').className=m?'':'on'; $('aba-m').className=m?'on':'';
    if(m) desenharM();
  }
  $('aba-f').onclick=function(){ aba(false); };
  $('aba-m').onclick=function(){ aba(true); };

  /* fichas */
  function barras(){
    ['pv','san','pe'].forEach(function(k){
      var a=+document.querySelector('[data-f="'+k+'_atual"]').value||0;
      var m=+document.querySelector('[data-f="'+k+'_max"]').value||1;
      document.querySelector('[data-v="'+k+'"] i').style.width=Math.max(0,Math.min(100,a/m*100))+'%';
    });
  }
  function lerForm(){ var o={}; campos.forEach(function(c){ o[c.dataset.f]=c.value; }); return o; }
  function preencher(o){ campos.forEach(function(c){ c.value=(o&&o[c.dataset.f]!=null)?o[c.dataset.f]:c.dataset.d0; }); barras(); pontos(); marcaOrigem(); atualizaPericias(); marcaClasse(); atualizaCondicao(true); editando.habilidades=-1; editando.itens=-1; desenhaCaixas(); mostraFoto(); }
  function desenharF(){
    var l=$('lista-f'); l.innerHTML=''; $('vazio-f').hidden=fichas.length>0;
    fichas.forEach(function(f){
      item(l,f.dados.nome||'Sem nome',(f.dados.origem||'Sem origem')+' · '+(f.dados.classe||'Sem classe')+' · PV '+f.dados.pv_atual+'/'+f.dados.pv_max,f.id===fAtual,function(){ fAtual=f.id; preencher(f.dados); if(f.dados.criada===undefined) fv('criada').value='1'; if(f.dados.nex_pct===undefined){ var nn=+fv('nex_n').value||1; fv('nex_pct').value=nn===20?99:nn*5; } desenharF(); vista('f',true); },f.dados.foto||'');
    });
  }
  $('nova').onclick=function(){ fAtual=null; preencher(null); desenharF(); vista('f',true); };
  $('salvar-f').onclick=function(){
    var d=lerForm();
    if(!d.nome.trim()){ msg('aviso-f','Dê um nome ao personagem para salvar.'); return; }
    if(fAtual){ fichas.forEach(function(f){ if(f.id===fAtual){ f.dados=Object.assign({},f.dados,d); f.v=AKX.VERSAO; } }); }
    else { fAtual=Date.now().toString(36); fichas.push({id:fAtual,v:AKX.VERSAO,dados:d}); }
    msg('aviso-f',gravar()?'Ficha salva.':'Não foi possível salvar neste navegador.'); desenharF();
  };
  $('excluir-f').onclick=function(){
    if(!fAtual){ msg('aviso-f','Selecione uma ficha salva para excluir.'); return; }
    var id=fAtual;
    fichas=fichas.filter(function(f){ return f.id!==id; });
    missoes.forEach(function(m){ m.membros=m.membros.filter(function(x){ return x!==id; }); });
    fAtual=null; gravar(); preencher(null); desenharF(); vista('f',false);
  };
  campos.forEach(function(c){ c.addEventListener('input',function(){ barras(); pontos(); marcaOrigem(); atualizaPericias(); marcaClasse(); atualizaCondicao(false); desenhaCaixas(); mostraFoto(); agendaSalvar(); }); });

  /* missões */
  function fichaPorId(id){ return fichas.filter(function(f){ return f.id===id; })[0]; }
  function missaoAtual(){ return missoes.filter(function(m){ return m.id===mAtual; })[0]; }
  function desenharM(){
    var l=$('lista-m'); l.innerHTML=''; $('vazio-m').hidden=missoes.length>0;
    missoes.forEach(function(m){
      var n=m.membros.length;
      item(l,m.nome,n+(n===1?' agente':' agentes'),m.id===mAtual,function(){ mAtual=m.id; desenharM(); vista('m',true); },m.capa||'');
    });
    var m=missaoAtual();
    $('m-nome').value=m?m.nome:''; $('m-desc').value=m?m.desc:''; capaM=m?(m.capa||''):''; mostraCapa();
    $('m-agentes').hidden=!m; $('m-dica').hidden=!!m;
    if(!m) return;
    var ul=$('m-membros'); ul.innerHTML='';
    $('m-semagentes').hidden=m.membros.length>0;
    m.membros.forEach(function(id){
      var f=fichaPorId(id); if(!f) return;
      var li=document.createElement('li'), d=document.createElement('div'), b=document.createElement('button');
      d.textContent=f.dados.nome||'Sem nome';
      var s=document.createElement('small'); s.textContent=(f.dados.origem||f.dados.classe||'Sem origem')+' · PV '+f.dados.pv_atual+'/'+f.dados.pv_max+' · SAN '+f.dados.san_atual+'/'+f.dados.san_max; d.appendChild(s);
      b.type='button'; b.className='danger'; b.textContent='Remover';
      b.onclick=function(){ m.membros=m.membros.filter(function(x){ return x!==id; }); gravar(); desenharM(); };
      var im; if(f.dados.foto){ im=document.createElement('img'); im.src=f.dados.foto; im.alt=''; } else { im=document.createElement('div'); im.textContent='👤'; } im.className='mini-foto'; li.appendChild(im);
      li.appendChild(d); li.appendChild(b); ul.appendChild(li);
    });
    var sel=$('m-select'); sel.innerHTML='';
    var livres=fichas.filter(function(f){ return m.membros.indexOf(f.id)<0; });
    livres.forEach(function(f){ var o=document.createElement('option'); o.value=f.id; o.textContent=f.dados.nome||'Sem nome'; sel.appendChild(o); });
    if(!livres.length){ var o=document.createElement('option'); o.textContent=fichas.length?'Todas as fichas já estão aqui':'Crie uma ficha primeiro'; sel.appendChild(o); }
    $('m-add').disabled=!livres.length;
  }
  $('nova-m').onclick=function(){ mAtual=null; desenharM(); vista('m',true); };
  $('salvar-m').onclick=function(){
    var nome=$('m-nome').value.trim();
    if(!nome){ msg('aviso-m','Dê um nome à missão para salvar.'); return; }
    var m=missaoAtual();
    if(m){ m.nome=nome; m.desc=$('m-desc').value; m.capa=capaM; }
    else { mAtual=Date.now().toString(36); missoes.push({id:mAtual,nome:nome,desc:$('m-desc').value,membros:[],capa:capaM}); }
    msg('aviso-m',gravar()?'Missão salva.':'Não foi possível salvar neste navegador.'); desenharM();
  };
  $('excluir-m').onclick=function(){
    if(!mAtual){ msg('aviso-m','Selecione uma missão salva para excluir.'); return; }
    var id=mAtual; missoes=missoes.filter(function(m){ return m.id!==id; });
    mAtual=null; gravar(); desenharM(); vista('m',false);
  };
  $('m-add').onclick=function(){
    var m=missaoAtual(), id=$('m-select').value;
    if(m&&id){ m.membros.push(id); gravar(); desenharM(); }
  };

  /* início */
  var led=$('led'), carinhas=['>:D','^_^','x_x','>:(','$_$','<3','B)',':P'], ci=0;
  if(led && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){ setInterval(function(){ ci=(ci+1)%carinhas.length; led.textContent=carinhas[ci]; },1800); }
  function pontos(){
    var ks=['agi','for','int','pre','vig'], v={}, gasto=0, zeros=0;
    ks.forEach(function(k){ v[k]=+document.querySelector('[data-f="'+k+'"]').value; gasto+=v[k]-1; if(v[k]===0) zeros++; });
    var resta=4-gasto;
    $('pts').textContent=resta; $('pts').style.color=resta<0?'#ff4a4a':'';
    ks.forEach(function(k){
      var n=document.querySelector('[data-a="'+k+'"]');
      if(modo==='ficha'){ n.querySelector('.menos').disabled=!(v[k]>0); n.querySelector('.mais').disabled=!(v[k]<5); return; }
      n.querySelector('.menos').disabled=!(v[k]>0 && !(v[k]===1 && zeros>0));
      n.querySelector('.mais').disabled=!(v[k]<3 && resta>0);
    });
  }
  [].forEach.call(document.querySelectorAll('[data-a] button'),function(b){
    b.onclick=function(){
      var k=b.closest('[data-a]').dataset.a, inp=document.querySelector('[data-f="'+k+'"]');
      inp.value=+inp.value+(b.classList.contains('mais')?1:-1);
      inp.dispatchEvent(new Event('input'));
    };
  });
  var ets=['atributos','origem','info'], ei=0, abas=document.querySelectorAll('.etapas button');
  function etapa(i){
    ei=Math.max(0,Math.min(ets.length-1,i));
    ets.forEach(function(e,j){ $('et-'+e).hidden=j!==ei; });
    [].forEach.call(abas,function(b,j){ b.className=j===ei?'on':''; });
    $('et-ant').disabled=ei===0; $('et-prox').textContent=ei===ets.length-1?'Concluir ✓':'Avançar ▶';
  }
  [].forEach.call(abas,function(b,j){ b.onclick=function(){ etapa(j); }; });
  $('et-ant').onclick=function(){ etapa(ei-1); };
  $('et-prox').onclick=function(){ if(ei===ets.length-1) concluir(); else etapa(ei+1); };
  etapa(0);
  var ORIGENS=[
['Acadêmico','Estudioso, pesquisador ou professor cujos estudos esbarraram em temas misteriosos e chamaram a atenção da Ordem.','Ciências, Investigação','Saber é Poder','Em um teste que use Intelecto, gaste 2 PE para receber +5.'],
['Agente de Saúde','Profissional de saúde (enfermeiro, médico, psicólogo, socorrista...) que lidou muito bem com uma emergência paranormal.','Intuição, Medicina','Técnica Medicinal','Ao curar um personagem, soma o seu Intelecto ao total de PV recuperados.'],
['Amnésico','Perdeu quase toda a memória e só sabe o próprio nome. Pode ter sido vítima de um ritual, ou até ter sido cultista.','Duas perícias à escolha do mestre','Vislumbres do Passado','1x por sessão, faça um teste de Intelecto (DT 10) para reconhecer pessoas ou lugares. Se passar, recebe 1d4 PE temporários e, a critério do mestre, uma informação útil.'],
['Artista','Ator, músico, escritor, dançarino ou influenciador cujo trabalho pode ter sido inspirado por algo paranormal.','Artes, Enganação','Magnum Opus','Famoso por uma obra: 1x por missão, um personagem da cena reconhece você e recebe +5 em testes de Presença (e perícias baseadas nela) contra ele. O mestre pode dar bônus em outras situações de reconhecimento.'],
['Atleta','Competia em um esporte individual ou coletivo, como natação ou futebol. O desempenho pode ter vindo de influência paranormal.','Acrobacia, Atletismo','110%','Em testes de perícia com Força ou Agilidade (exceto Luta e Pontaria), gaste 2 PE para receber +5.'],
['Chef','Cozinheiro amador ou profissional que, sem saber como, acabou envolvido com o paranormal.','Fortitude, Profissão (cozinheiro)','Ingrediente Secreto','Em cenas de interlúdio, cozinhe um prato especial com a ação alimentar-se: você e quem fez a ação recebem o benefício de dois pratos (benefícios repetidos se acumulam).'],
['Criminoso','Vivia fora da lei, como batedor de carteiras ou membro de facção, até se envolver em um caso da Ordem.','Crime, Furtividade','O Crime Compensa','No fim de uma missão, escolha um item encontrado nela. Na missão seguinte, leve-o no inventário sem que conte no limite de itens da patente.'],
['Cultista Arrependido','Fez parte de um culto paranormal, talvez enganado, e hoje luta para se redimir e ganhar a confiança da Ordem.','Ocultismo, Religião','Traços do Outro Lado','Você tem um poder paranormal à sua escolha, mas começa o jogo com metade da Sanidade normal da sua classe.'],
['Desgarrado','Nunca viveu de acordo com as normas da sociedade: eremita, morador de rua ou alguém que largou a rotina.','Fortitude, Sobrevivência','Calejado','Recebe +1 PV para cada 5% de NEX.'],
['Engenheiro','Engenheiro profissional ou inventor de garagem. Algum dispositivo seu chamou a atenção da Ordem.','Profissão, Tecnologia','Ferramenta Favorita','Um item à sua escolha (exceto armas) conta como uma categoria abaixo. Exemplo: um item de categoria II conta como categoria I para você.'],
['Executivo','Trabalhava em escritório de uma grande empresa. A vida era normal até descobrir algo que não devia.','Diplomacia, Profissão','Processo Otimizado','Em um teste de perícia durante um teste estendido, ou ao revisar documentos (físicos ou digitais), pague 2 PE para receber +5.'],
['Investigador','Ex-investigador do governo, perito, policial federal ou detetive particular recrutado por suas habilidades.','Investigação, Percepção','Faro para Pistas','1x por cena, ao procurar pistas, gaste 1 PE para receber +5 no teste.'],
['Lutador','Pratica artes marciais ou esporte de luta, ou aprendeu a brigar em um bairro perigoso. Pode ter chegado à Ordem por um torneio secreto.','Luta, Reflexos','Mão Pesada','+2 nas rolagens de dano de ataques corpo a corpo.'],
['Teórico da Conspiração','Convicto de que a humanidade é manipulada por forças ocultas. Na Ordem, essa obsessão virou uma arma.','Investigação, Ocultismo','Eu Já Sabia','Você tem resistência a dano mental igual ao seu Intelecto.'],
['T.I.','Programador, engenheiro de software ou o “cara da T.I.”. Sua habilidade com sistemas chamou a atenção da Ordem.','Investigação, Tecnologia','Motor de Busca','A critério do mestre, com acesso à internet, gaste 2 PE para trocar um teste de perícia qualquer por um teste de Tecnologia.'],
['Trabalhador Rural','Vive no campo ou em áreas isoladas (fazendeiro, pescador, biólogo, veterinário) e já ouviu histórias de fantasmas que talvez sejam verdade.','Adestramento, Sobrevivência','Desbravador','Em testes de Adestramento ou Sobrevivência, gaste 2 PE para receber +5. Além disso, terreno difícil não reduz seu deslocamento.'],
['Trambiqueiro','Vivia de pequenos golpes e falcatruas, até aplicar o golpe na pessoa errada e parar na Ordem.','Crime, Enganação','Impostor','1x por cena, gaste 2 PE para trocar um teste de perícia qualquer por um teste de Enganação.'],
['Universitário','Estudante de faculdade que, por causa de uma descoberta (um livro amaldiçoado, quem sabe), foi convocado pela Ordem.','Atualidades, Investigação','Dedicação','Recebe +1 PE, mais 1 PE a cada NEX ímpar (15%, 25%...). Seu limite de PE por turno sobe em 1 (NEX 5%: limite 2; NEX 10%: 3; e assim por diante), sem afetar a DT dos seus efeitos.'],
['Vítima','Em algum momento da vida encontrou o paranormal, e a experiência foi traumática. Decidiu lutar para que outros não passem pelo mesmo.','Reflexos, Vontade','Cicatrizes Psicológicas','Recebe +1 de Sanidade para cada 5% de NEX.']
];
  ORIGENS.push(
['Magnata','Dono de muito dinheiro ou patrimônio: herdeiro de uma família ligada ao oculto, empresário que vendeu a firma ou alguém que ganhou na loteria com números amaldiçoados.','Diplomacia, Pilotagem','Patrocinador da Ordem','Seu limite de crédito é sempre considerado um nível acima do atual.','Livro base'],
['Mercenário','Soldado de aluguel, sozinho ou numa organização que vende serviços militares. Escoltas e assassinatos fizeram parte da rotina até o paranormal aparecer.','Iniciativa, Intimidação','Posição de Combate','No primeiro turno de cada cena de ação, gaste 2 PE para receber uma ação de movimento adicional.','Livro base'],
['Militar','Serviu numa força militar (exército, marinha) e treinou muito com armas de fogo. Obedecer ordens e partir em missões é rotina para você.','Pontaria, Tática','Para Bellum','+2 nas rolagens de dano com armas de fogo.','Livro base'],
['Operário','Pedreiro, industriário, operador de máquinas... Um emprego braçal deu a você uma visão pragmática do mundo, até o paranormal confrontar sua rotina.','Fortitude, Profissão','Ferramenta de Trabalho','Escolha uma arma simples ou tática que, a critério do mestre, serviria de ferramenta do seu ofício (como uma marreta para um pedreiro). Você sabe usá-la e recebe +1 em ataque, dano e margem de ameaça com ela.','Livro base'],
['Policial','Fez parte de uma força de segurança pública, civil ou militar. Numa patrulha ou chamado encontrou um caso paranormal e sobreviveu para contar.','Percepção, Pontaria','Patrulha','+2 em Defesa.','Livro base'],
['Religioso','Devoto ou sacerdote de uma fé, dedicado a ajudar pessoas com problemas espirituais. O contato com o paranormal levou você à Ordem.','Religião, Vontade','Acalentar','+5 em testes de Religião para acalmar. A pessoa acalmada recebe Sanidade igual a 1d6 + sua Presença.','Livro base'],
['Servidor Público','Tinha carreira num órgão do governo, lidando com burocracia, até descobrir que o prefeito era cultista ou que a câmara fazia rituais à noite.','Intuição, Vontade','Espírito Cívico','Ao fazer um teste para ajudar, gaste 1 PE para aumentar em +2 o bônus concedido.','Livro base'],
['Amigo dos Animais','Tem uma conexão muito forte com animais e vive ao lado de um bichano, aprendendo com a natureza perceptiva deles.','Adestramento, Percepção','Companheiro Animal','Você entende as intenções e sentimentos dos animais e usa Adestramento para mudar a atitude deles. Seu melhor amigo animal conta como aliado e dá +2 em uma perícia à sua escolha (aprovada pelo mestre). Em NEX 35% ele passa a dar o bônus de um tipo de aliado à escolha e em NEX 70% a habilidade desse tipo. Se ele morrer, você perde 10 de Sanidade permanentemente e fica perturbado até o fim da cena.','Sobrevivendo ao Horror'],
['Astronauta','Explorador espacial acostumado a responder pela vida dos colegas e por experimentos caríssimos. Na escuridão do espaço descobriu que não estamos sozinhos.','Ciências, Fortitude','Acostumado ao Extremo','Ao sofrer dano de fogo, frio ou mental, gaste 1 PE para reduzi-lo em 5. A cada novo uso na mesma cena, o custo sobe +1 PE.','Sobrevivendo ao Horror'],
['Chef do Outro Lado','Nunca foi bom na cozinha comum, mas descobriu um talento tabu: cozinhar e ingerir partes de entidades do Outro Lado.','Ocultismo, Profissão (cozinheiro)','Fome do Outro Lado','No início da missão, você pode pedir partes de criaturas como itens de categoria I (0,5 espaço); cada criatura Pequena ou maior derrotada rende 1 ingrediente. Numa ação de interlúdio, gaste 1 ingrediente e faça Profissão (cozinheiro) com DT 15 + ícone de dado (símbolo do livro; o mestre esconde o resultado até alguém comer). Se passar, o prato dá RD 10 contra o tipo de dano do elemento da criatura; se falhar, causa vulnerabilidade a ele, até o fim da próxima cena. Cada refeição custa 1 ponto permanente de Sanidade e, com a regra opcional de NEX e exposição, o NEX sobe 3% por parte diferente ingerida.','Sobrevivendo ao Horror'],
['Colegial','Aluno do colegial, com rotina de estudos, amizades e dramas da idade, até um encontro com o paranormal. Sua força vem dos amigos que faz no caminho.','Atualidades, Tecnologia','Poder da Amizade','Escolha um personagem como melhor amigo. Se estiver em alcance médio dele e puderem ao menos trocar olhares, você recebe +2 em todos os testes de perícia. Se ele morrer, seu total de PE cai −1 por 5% de NEX até o fim da missão. Você pode escolher outro melhor amigo no início da próxima missão.','Sobrevivendo ao Horror'],
['Cosplayer','Apaixonado pela arte do cosplay, dedicou a vida a criar a melhor fantasia possível. Diante do paranormal, colocou sua arte e sua resiliência a serviço da Ordem.','Artes, Vontade','Não É Fantasia, É Cosplay!','Você pode usar Artes no lugar de Enganação em testes de disfarce. Além disso, ao fazer um teste de perícia usando um cosplay relacionado a ele, recebe +2 (por exemplo, vestido de agente secreto, +2 para ser furtivo).','Sobrevivendo ao Horror'],
['Diplomata','Atuava onde habilidades sociais e políticas eram essenciais (representante comercial, partido, embaixada) até uma experiência paranormal revelar entidades com as quais não se negocia.','Atualidades, Diplomacia','Conexões','+2 em Diplomacia. Além disso, se puder contatar um NPC capaz de ajudar, gaste 10 minutos e 2 PE para substituir um teste de perícia ligada ao conhecimento desse NPC, feito até o fim da cena, por um teste de Diplomacia.','Sobrevivendo ao Horror'],
['Explorador','Interessado em história ou geografia, embarca em trilhas e expedições para enriquecer os estudos. As aventuras fortaleceram seu corpo, mas um encontro trágico com o paranormal marcou sua jornada.','Fortitude, Sobrevivência','Manual do Sobrevivente','Ao testar para resistir a armadilhas, clima, doenças, fome, sede, fumaça, sono, sufocamento ou veneno (inclusive de fontes paranormais), gaste 2 PE para receber +5. Em cenas de interlúdio, você trata condições de sono precárias como normais.','Sobrevivendo ao Horror'],
['Experimento','Foi cobaia de um experimento físico, voluntário ou forçado, científico ou paranormal, que deixou alterações permanentes no corpo (cheiro de químicos, cicatrizes, manchas, metamorfose) e um estigma que provoca reações negativas.','Atletismo, Fortitude','Mutação','Você recebe resistência a dano 2 e +2 em uma perícia à escolha originalmente baseada em Força, Agilidade ou Vigor. Em troca, sofre −1 dado (ícone de d20) em Diplomacia.','Sobrevivendo ao Horror'],
['Fanático por Criaturas','Obcecado pelo sobrenatural, virou “caçador de monstros” atrás das feras de documentários sensacionalistas. Talvez uma pesquisa tenha levado você a uma criatura paranormal, ou ela encontrou você primeiro.','Investigação, Ocultismo','Conhecimento Oculto','Você pode usar Ocultismo para identificar criatura a partir de uma imagem, rastros, indícios ou outras pistas que o mestre julgue suficientes. Se passar, descobre as características da criatura (como descrito na perícia), mas não sua identidade ou tipo específico. Ao passar, também recebe +2 em todos os testes contra ela até o fim da missão.','Sobrevivendo ao Horror'],
['Fotógrafo','Artista visual que captura momentos com câmeras e procura ângulos únicos. Não imaginava que encontraria o paranormal pela lente.','Artes, Percepção','Através da Lente','Ao testar Investigação ou Percepção (ou procurar pistas) olhando por uma câmera ou analisando fotos, gaste 2 PE para receber +5. Quem se move olhando por uma lente anda à metade do deslocamento.','Sobrevivendo ao Horror'],
['Inventor Paranormal','Curioso e criativo, já foi chamado de “cientista louco”. Seus experimentos tiveram contato com o paranormal, ou suas pesquisas chamaram atenção demais da Ordem.','Profissão (engenheiro), Vontade','Invenção Paranormal','Escolha um ritual de 1º círculo: você tem um invento paranormal, item de categoria 0 que ocupa 1 espaço e executa o efeito desse ritual. Para ativar, gaste uma ação padrão (ou a ação do ritual, a maior) e faça Profissão (engenheiro) com DT 15, +5 por ativação anterior na missão. Se passar, o item conjura o ritual na forma básica sem custo de PE; se falhar, enguiça. Em interlúdio, uma ação faz a manutenção, conserta o item e volta a DT a 15. Você troca o ritual do invento no início de cada missão.','Sobrevivendo ao Horror'],
['Jovem Místico','Tem uma profunda conexão com espiritualidade, crenças ou o universo, o que o faz viver de forma peculiar e o deixou mais suscetível a um encontro paranormal.','Ocultismo, Religião','A Culpa é das Estrelas','Escolha um número da sorte de 1 a 6. No início de cada cena, gaste 1 PE e role 1d6: se sair seu número, recebe +2 em testes de perícia até o fim da cena. Se não, na próxima vez que usar a habilidade você escolhe mais um número da sorte. Ao acertar, a quantidade de números volta a 1.','Sobrevivendo ao Horror'],
['Legista do Turno da Noite','Já viu muita coisa, mas à noite, com os colegas fora e a luz artificial deixando cantos sombrios no necrotério, descobriu que nem sempre a morte é o fim.','Ciências, Medicina','Luto Habitual','Você sofre só metade do dano mental ao presenciar cenas ligadas à rotina de um legista (uma morte, um cadáver, órgãos humanos), a critério do mestre. Além disso, em testes de Medicina para primeiros socorros ou necropsia, gaste 2 PE para receber +5.','Sobrevivendo ao Horror'],
['Mateiro','Conhece áreas rurais e selvagens: guia florestal, biólogo de campo ou entusiasta da vida selvagem. A natureza foi sua porta para o Outro Lado.','Percepção, Sobrevivência','Mapa Celeste','Desde que veja o céu, você sempre sabe os pontos cardeais e não se perde em lugares que já visitou. Ao testar Sobrevivência, gaste 2 PE para rolar de novo e ficar com o melhor resultado. Em interlúdio, trata condições de sono precárias como normais.','Sobrevivendo ao Horror'],
['Mergulhador','Aventureiro subaquático, por profissão ou hobby, que explora as maravilhas do mundo submerso. No dia em que olhou para o abismo, ele encarou de volta.','Atletismo, Fortitude','Fôlego de Nadador','Você recebe +5 PV e prende a respiração por um número de rodadas igual ao dobro do seu Vigor. Ao passar em Atletismo para nadar, avança o deslocamento normal (em vez da metade).','Sobrevivendo ao Horror'],
['Motorista','Caminhoneiro, motorista de aplicativo, motoboy, piloto de corrida ou de ambulância: vivia transportando cargas ou passageiros até cruzar com o Outro Lado.','Pilotagem, Reflexos','Mãos no Volante','Você não sofre penalidade em ataques por estar em veículo em movimento. Ao pilotar e fazer teste de Pilotagem ou de resistência, pode gastar 2 PE para receber +5.','Sobrevivendo ao Horror'],
['Nerd Entusiasta','Dedicou muito tempo a videogames, RPGs de mesa, ficção científica e outros temas nerds. A obsessão em pesquisar chamou a atenção de organizações paranormais.','Ciências, Tecnologia','O Inteligentão','O bônus da ação de interlúdio ler aumenta em +1 dado (de +1d6 para +2d6).','Sobrevivendo ao Horror'],
['Profetizado','Você sabe como vai morrer: por pesadelos, pensamentos intrusivos ou visões, tem uma premonição clara ou enigmática dos seus últimos momentos. O mestre pode definir essa “cena de morte” em segredo, ou vocês combinam. Será que dá para mudar o destino?','Vontade e mais uma à escolha, ligada à premonição','Luta ou Fuga','Você recebe +2 em Vontade. Quando surge uma referência à sua premonição (por exemplo, um objeto parecido com um gancho, para quem morreria num gancho de carne), a adrenalina aumenta seus instintos: além do bônus em Vontade, recebe +2 PE temporários até o fim da cena. Não vale provocar essas referências de propósito para ganhar o bônus.','Sobrevivendo ao Horror'],
['Psicólogo','Especializado no estudo e tratamento das questões mentais. Na prática, descobriu que algumas aflições têm origens sombrias e perigosas.','Intuição, Profissão (psicólogo)','Terapia','Você pode usar Profissão (psicólogo) como Diplomacia. Além disso, uma vez por rodada, quando você ou um aliado em alcance curto falha num teste de resistência contra efeito que causa dano mental, gaste 2 PE para fazer um teste de Profissão (psicólogo) e usar o resultado no lugar do teste falho.','Sobrevivendo ao Horror'],
['Repórter Investigativo','Sempre atrás de histórias significativas: investiga eventos, entrevista fontes e analisa dados. A profissão levou você ao encontro do indescritível.','Atualidades, Investigação','Encontrar a Verdade','Você pode usar Investigação no lugar de Diplomacia para persuadir e mudar atitude. Ao fazer um teste de Investigação, gaste 2 PE para receber +5.','Sobrevivendo ao Horror']
);
  lerOrigensP().forEach(function(o){ ORIGENS.push(o); });
  ORIGENS.sort(function(a,b){ return a[0].localeCompare(b[0],'pt-BR'); });
  var boxO=$('lista-origens');
  function desenhaOrigens(){
  boxO.innerHTML=''; boxO.appendChild(slotOrigem());
  ORIGENS.forEach(function(o){
    var d=document.createElement('details'); d.className='orig'; d.dataset.n=o[0]; d.dataset.t=o.join(' ').toLowerCase(); if(o[5]==='Própria') d.classList.add('propria');
    var s=document.createElement('summary'), t=document.createElement('span'), sm=document.createElement('small');
    t.textContent=o[0]; sm.textContent=o[2]; s.appendChild(t); s.appendChild(sm); d.appendChild(s);
    var c=document.createElement('div'); c.className='corpo';
    [['Descrição',o[1]],['Perícias treinadas',o[2]],['Habilidade: '+o[3],o[4]],['Fonte',o[5]||'Livro base']].forEach(function(r){
      var p=document.createElement('p'), b=document.createElement('b');
      b.textContent=r[0]+'. '; p.appendChild(b); p.appendChild(document.createTextNode(r[1])); c.appendChild(p);
    });
    var bt=document.createElement('button'); bt.type='button'; bt.className='solid';
    bt.onclick=function(){ var inp=document.querySelector('[data-f="origem"]'); inp.value=inp.value===o[0]?'':o[0]; inp.dispatchEvent(new Event('input')); };
    c.appendChild(bt);
    if(o[5]==='Própria'){ var ed=document.createElement('button'); ed.type='button'; ed.textContent='Editar origem'; ed.onclick=function(){ abreFormOrigem(o); }; c.appendChild(ed); }
    d.appendChild(c); boxO.appendChild(d);
  });
  filtraOrigens(); marcaOrigem();
  }
  desenhaOrigens();
  function sa(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
  function nomesPericias(txt){ var t=sa(txt); return PER.filter(function(p){ return t.indexOf(sa(p[0]))>=0; }).map(function(p){ return p[0]; }); }
  function periciasDaOrigem(nome){ var o=ORIGENS.filter(function(x){ return x[0]===nome; })[0]; return o?nomesPericias(o[2]):[]; }
  function lerOrigensP(){ try{ var a=JSON.parse(AKST.get('akira:ordem1:origens')); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function gravaOrigensP(a){ try{ AKST.set('akira:ordem1:origens',JSON.stringify(a)); }catch(e){} }
  function recarregaOrigens(){
    ORIGENS=ORIGENS.filter(function(o){ return o[5]!=='Própria'; });
    lerOrigensP().forEach(function(o){ ORIGENS.push(o); });
    ORIGENS.sort(function(a,b){ return a[0].localeCompare(b[0],'pt-BR'); });
    desenhaOrigens(); atualizaPericias(); desenhaCaixas();
  }
  function filtraOrigens(){
    var q=$('busca-origem').value.trim().toLowerCase(), n=0;
    [].forEach.call(boxO.children,function(d){ if(!d.dataset.t) return; var ok=!q||d.dataset.t.indexOf(q)>=0; d.hidden=!ok; if(ok) n++; });
    $('cont-origem').textContent=q?n+' de '+ORIGENS.length+' origens':ORIGENS.length+' origens';
  }
  $('busca-origem').oninput=filtraOrigens;
  function slotOrigem(){
    var d=document.createElement('div'), b=document.createElement('button');
    d.className='slot-origem'; b.type='button'; b.textContent='+ Criar origem própria';
    b.onclick=function(){ abreFormOrigem(null); };
    d.appendChild(b); return d;
  }
  var editandoO=null;
  ['fo-p1','fo-p2'].forEach(function(id){
    var s=$(id), o0=document.createElement('option'); o0.value=''; o0.textContent='— nenhuma —'; s.appendChild(o0);
    PER.forEach(function(p){ var o=document.createElement('option'); o.value=p[0]; o.textContent=p[0]; s.appendChild(o); });
  });
  function abreFormOrigem(o){
    editandoO=o; var f=$('form-origem'); f.hidden=false;
    $('fo-titulo').textContent=o?'Editar origem própria':'Nova origem própria';
    var ps=o?nomesPericias(o[2]):[];
    $('fo-nome').value=o?o[0]:''; $('fo-desc').value=o?o[1]:''; $('fo-hab').value=o?o[3]:''; $('fo-efeito').value=o?o[4]:'';
    $('fo-p1').value=ps[0]||''; $('fo-p2').value=ps[1]||'';
    $('fo-excluir').hidden=!o; $('fo-aviso').textContent='';
    f.scrollIntoView({block:'center'}); $('fo-nome').focus();
  }
  $('fo-cancelar').onclick=function(){ $('form-origem').hidden=true; editandoO=null; };
  $('fo-salvar').onclick=function(){
    var nome=$('fo-nome').value.trim();
    if(!nome){ $('fo-aviso').textContent='Dê um nome à origem.'; return; }
    var dup=ORIGENS.some(function(x){ return x[0].toLowerCase()===nome.toLowerCase() && x!==editandoO; });
    if(dup){ $('fo-aviso').textContent='Já existe uma origem com esse nome.'; return; }
    var ps=[$('fo-p1').value,$('fo-p2').value].filter(function(v,i,a){ return v&&a.indexOf(v)===i; });
    var nova=[nome,$('fo-desc').value.trim(),ps.join(', ')||'Nenhuma definida',$('fo-hab').value.trim()||'—',$('fo-efeito').value.trim(),'Própria'];
    var lista=lerOrigensP();
    if(editandoO){
      for(var i=0;i<lista.length;i++){ if(lista[i][0]===editandoO[0]){ lista[i]=nova; break; } }
      if(fv('origem').value===editandoO[0]) fv('origem').value=nome;
    } else lista.push(nova);
    gravaOrigensP(lista); $('form-origem').hidden=true; editandoO=null;
    recarregaOrigens(); fv('origem').dispatchEvent(new Event('input'));
  };
  $('fo-excluir').onclick=function(){
    if(!editandoO) return; var nome=editandoO[0];
    gravaOrigensP(lerOrigensP().filter(function(x){ return x[0]!==nome; }));
    if(fv('origem').value===nome) fv('origem').value='';
    $('form-origem').hidden=true; editandoO=null;
    recarregaOrigens(); fv('origem').dispatchEvent(new Event('input'));
  };
  function marcaOrigem(){
    var v=document.querySelector('[data-f="origem"]').value;
    $('origem-atual').textContent=v||'nenhuma';
    [].forEach.call(boxO.children,function(d){
      if(!d.dataset.n) return; var sel=d.dataset.n===v; d.classList.toggle('sel',sel);
      d.querySelector('button').textContent=sel?'Origem escolhida ✓ (clique para remover)':'Escolher esta origem';
    });
  }
  var CLS={Combatente:{pv:[20,4],pe:[2,2],san:[12,3]},Especialista:{pv:[16,3],pe:[3,3],san:[16,4]},Ocultista:{pv:[12,2],pe:[4,4],san:[20,5]}};
  function fv(k){ return document.querySelector('[data-f="'+k+'"]'); }
  function marcaClasse(){
    var v=fv('classe').value;
    [].forEach.call(document.querySelectorAll('.classes button'),function(b){ b.className=b.dataset.c===v?'on':''; });
  }
  function atualizaCondicao(carga){
    var cl=fv('classe').value, n=+fv('nex_n').value||1, vig=valAttr('vig'), pre=valAttr('pre'), org=fv('origem').value, c=CLS[cl], calc={}, notas=[];
    $('nivel-txt').textContent=n; $('nv-top').textContent=n; $('nv-mais').disabled=n>=20; $('nv-menos').disabled=n<=1;
    var nx=+fv('nex_pct').value||5; $('nx-top').textContent=nx+'%'; $('nx-mais').disabled=nx>=99; $('nx-menos').disabled=nx<=5;
    $('defesa').textContent=10+valAttr('agi')+(+fv('def_extra').value||0)+(org==='Policial'?2:0);
    if(org==='Policial') notas.push('Policial (Patrulha): +2 na Defesa');
    $('lim-pe').textContent=n+(org==='Universitário'?1:0);
    $('defesa-top').textContent=$('defesa').textContent; $('lim-top').textContent=$('lim-pe').textContent;
    $('resumo').textContent=(cl||'Sem classe')+' · Nível '+n+' · NEX '+(fv('nex_pct').value||0)+'% · '+(fv('patente').value||'Sem patente')+' · '+(org||'Sem origem');
    $('nome-topo').textContent=fv('nome').value||'Sem nome';
    $('sub-topo').textContent=[fv('idade').value?fv('idade').value+' anos':'',fv('jogador').value?'Jogador: '+fv('jogador').value:''].filter(Boolean).join(' · ');
    if(c){
      var sb=c.san[0];
      if(org==='Cultista Arrependido'){ sb=Math.floor(sb/2); notas.push('Cultista Arrependido: Sanidade inicial pela metade'); }
      calc.pv=c.pv[0]+vig+(n-1)*(c.pv[1]+vig);
      calc.pe=c.pe[0]+pre+(n-1)*(c.pe[1]+pre);
      calc.san=sb+(n-1)*c.san[1];
      if(org==='Desgarrado'){ calc.pv+=n; notas.push('Desgarrado (Calejado): +'+n+' PV'); }
      if(org==='Vítima'){ calc.san+=n; notas.push('Vítima (Cicatrizes Psicológicas): +'+n+' SAN'); }
      if(org==='Mergulhador'){ calc.pv+=5; notas.push('Mergulhador (Fôlego de Nadador): +5 PV'); }
      if(org==='Universitário'){ var bp=1+Math.floor((n-1)/2); calc.pe+=bp; notas.push('Universitário (Dedicação): +'+bp+' PE e +1 no limite de PE por turno'); }
    }
    $('info-cond').hidden=!!c;
    $('bonus-origem').textContent=notas.join(' · ');
    ['pv','san','pe'].forEach(function(k){
      var mx=fv(k+'_max'), at=fv(k+'_atual'), ex=0, novo=c?calc[k]+ex:(+mx.value||1);
      mx.readOnly=!!c; if(c) mx.value=novo;
      var ant=mx.dataset.pm!=null?+mx.dataset.pm:novo;
      if(!carga && novo>ant) at.value=Math.min(novo,(+at.value||0)+novo-ant);
      if((+at.value||0)>novo) at.value=novo;
      mx.dataset.pm=novo;
    });
    barras();
    $('estado').textContent=[(+fv('pv_atual').value<=0?'⚠ MORRENDO (PV em 0)':''),(+fv('san_atual').value<=0?'⚠ ENLOUQUECENDO (SAN em 0)':'')].filter(Boolean).join('   ');
  }
  [].forEach.call(document.querySelectorAll('.classes button'),function(b){
    b.onclick=function(){ var i=fv('classe'); i.value=i.value===b.dataset.c?'':b.dataset.c; i.dispatchEvent(new Event('input')); };
  });
  [].forEach.call(document.querySelectorAll('.vital .ctl'),function(ctl){
    var k=ctl.parentNode.dataset.v;
    [].forEach.call(ctl.querySelectorAll('button'),function(b){
      b.onclick=function(){
        var at=fv(k+'_atual'), mx=+fv(k+'_max').value||0, dl=b.classList.contains('neg')?-1:1;
        at.value=Math.max(0,Math.min(mx,(+at.value||0)+dl)); at.dispatchEvent(new Event('input'));
      };
    });
  });
  $('restaurar').onclick=function(){
    ['pv','san','pe'].forEach(function(k){ fv(k+'_atual').value=fv(k+'_max').value; });
    fv('pv_atual').dispatchEvent(new Event('input'));
  };
  function vista(t,det){
    var m=$('painel-'+t);
    var alvo=t==='f'?$('ficha'):m.querySelector('.sheet'); m.querySelector('aside').hidden=det; alvo.hidden=!det;
    if(t==='f'&&det){ etapa(0); setModo(fv('criada').value==='1'?'ficha':'criacao'); }
    window.scrollTo(0,0);
  }
  $('voltar-f').onclick=function(){ desenharF(); vista('f',false); };
  $('voltar-m').onclick=function(){ desenharM(); vista('m',false); };
  var modo='criacao';
  var HAB=[['n','Nome','text'],['c','Custo (PE)','text'],['d','Descrição','area']];
  var ITM=[['n','Nome','text'],['cat','Categoria','text'],['q','Qtd.','num'],['d','Descrição','area']];
  function lerJ(k){ try{ var a=JSON.parse(fv(k).value||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function gravaJ(k,a){ fv(k).value=JSON.stringify(a); agendaSalvar(); }
  function fixo(t,s,d){
    var c=document.createElement('div'), h=document.createElement('b'), sm=document.createElement('small'), p=document.createElement('p');
    c.className='cartao fixo'; h.textContent=t; sm.textContent=s; p.textContent=d;
    c.appendChild(h); c.appendChild(sm); c.appendChild(p); return c;
  }
  function cartoes(k,boxId,cps){
    var box=$(boxId), arr=lerJ(k); box.innerHTML='';
    if(k==='habilidades'){
      var o=ORIGENS.filter(function(x){ return x[0]===fv('origem').value; })[0];
      if(o) box.appendChild(fixo(o[3],'Origem: '+o[0],o[4]));
    }
    arr.forEach(function(it,idx){
      if(editando[k]!==idx){ box.appendChild(leitura(k,it,idx)); return; }
      var c=document.createElement('div'); c.className='cartao';
      cps.forEach(function(cp){
        var l=document.createElement('label'), s=document.createElement('span'), e=document.createElement(cp[2]==='area'?'textarea':'input');
        s.textContent=cp[1]; l.appendChild(s);
        if(cp[2]==='num'){ e.type='number'; e.min=0; }
        e.value=it[cp[0]]==null?'':it[cp[0]];
        e.oninput=function(){ it[cp[0]]=cp[2]==='num'?(+e.value||0):e.value; gravaJ(k,arr); };
        l.appendChild(e); c.appendChild(l);
      });
      var x=document.createElement('button'); x.type='button'; x.className='danger'; x.textContent='Remover';
      x.onclick=function(){ arr.splice(idx,1); editando[k]=-1; gravaJ(k,arr); desenhaCaixas(); };
      var ok=document.createElement('button'); ok.type='button'; ok.className='solid'; ok.textContent='Concluir'; ok.onclick=function(){ editando[k]=-1; desenhaCaixas(); };
      c.appendChild(ok); c.appendChild(x); box.appendChild(c);
    });
  }
  function desenhaCaixas(){ cartoes('habilidades','lista-hab',HAB); cartoes('itens','lista-itens',ITM); }
  $('add-hab').onclick=function(){ var a=lerJ('habilidades'); a.push({n:'',c:'',d:''}); editando.habilidades=a.length-1; gravaJ('habilidades',a); desenhaCaixas(); };
  $('add-item').onclick=function(){ var a=lerJ('itens'); a.push({n:'',cat:'',q:1,d:''}); editando.itens=a.length-1; gravaJ('itens',a); desenhaCaixas(); };
  var tf=$('tela-ficha');
  ['et-condicao','et-pericias','box-habilidades','box-itens','box-notas','acoes-ficha'].forEach(function(id){ tf.appendChild($(id)); });
  [].forEach.call(document.querySelectorAll('.caixa>h2'),function(h){ h.onclick=function(){ h.parentNode.classList.toggle('fechada'); }; });
  function setModo(m){
    modo=m; var f=m==='ficha';
    $('wizard').hidden=f; $('tela-ficha').hidden=!f;
    (f?$('slot-ficha'):$('et-atributos').querySelector('.atr-layout')).appendChild($('penta'));
    (f?$('slot-id'):$('et-info')).appendChild($('bloco-id'));
    $('et-ant').hidden=f; $('et-prox').hidden=f;
    pontos();
  }
  function concluir(){
    if(!fv('nome').value.trim()){ msg('aviso-c','Dê um nome ao personagem para concluir.'); return; }
    fv('criada').value='1'; $('salvar-f').click(); setModo('ficha'); window.scrollTo(0,0);
  }
  
  var tSalvar, ultimaFoto=null;
  function agendaSalvar(){
    if(modo!=='ficha'||!fAtual||!fv('nome').value.trim()) return;
    clearTimeout(tSalvar); tSalvar=setTimeout(function(){ $('salvar-f').onclick(); },700);
  }
  function mostraFoto(){
    var u=fv('foto').value;
    $('rm-foto').hidden=!u; $('re-foto').hidden=!u;
    if(u===ultimaFoto) return; ultimaFoto=u;
    [].forEach.call(document.querySelectorAll('.avatar'),function(a){
      a.innerHTML='';
      if(u){ var im=document.createElement('img'); im.src=u; im.alt='Foto do agente'; a.appendChild(im); }
      else { var s=document.createElement('span'); s.textContent='+ Foto'; a.appendChild(s); }
    });
  }
  function carregaFoto(file){
    if(!file||!/^image\//.test(file.type)) return;
    var rd=new FileReader();
    rd.onload=function(){
      var img=new Image();
      img.onload=function(){
        var s=Math.min(1,480/Math.max(img.width,img.height)), c=document.createElement('canvas');
        c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        fv('foto').value=c.toDataURL('image/jpeg',0.82);
        fv('foto').dispatchEvent(new Event('input'));
      };
      img.src=rd.result;
    };
    rd.readAsDataURL(file);
  }
  [].forEach.call(document.querySelectorAll('.avatar'),function(a){ a.onclick=function(){ $('arq-foto').click(); }; });
  $('arq-foto').onchange=function(){ var f=this.files[0]; this.value=''; window.akiraCrop(f,1,360,function(u,s){ fv('foto').value=u; fv('foto_src').value=s; fv('foto').dispatchEvent(new Event('input')); }); };
  $('rm-foto').onclick=function(){ fv('foto').value=''; fv('foto_src').value=''; fv('foto').dispatchEvent(new Event('input')); };
  $('re-foto').onclick=function(){ window.akiraCrop(fv('foto_src').value||fv('foto').value,1,360,function(u,s){ fv('foto').value=u; fv('foto_src').value=s; fv('foto').dispatchEvent(new Event('input')); }); };
  $('cancelar-cria').onclick=function(){ desenharF(); vista('f',false); };
  var capaM='', mudo=false, ctxA=null, tTick=0;
  try{ mudo=AKST.get('akira:mudo')==='1'; }catch(e){}
  function audio(){
    if(!ctxA){ try{ ctxA=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
    if(ctxA&&ctxA.state==='suspended') ctxA.resume();
    return ctxA;
  }
  function bip(f,dur,tipo,vol,atraso){
    if(mudo) return; var a=audio(); if(!a) return;
    var t=a.currentTime+(atraso||0), o=a.createOscillator(), g=a.createGain();
    o.type=tipo||'square'; o.frequency.setValueAtTime(f,t);
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol||0.03,t+0.005); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+dur+0.03);
  }
  var SONS={
    clique:function(){ bip(1040,.04,'square',.03); bip(1560,.03,'square',.018,.035); },
    aba:function(){ bip(620,.05,'triangle',.04); bip(930,.06,'triangle',.03,.05); },
    ok:function(){ [660,880,1320].forEach(function(f,i){ bip(f,.07,'square',.03,i*.06); }); },
    dano:function(){ bip(240,.12,'sawtooth',.04); bip(170,.16,'sawtooth',.035,.08); },
    cura:function(){ bip(520,.07,'triangle',.04); bip(780,.09,'triangle',.035,.07); },
    erro:function(){ bip(300,.1,'square',.03); bip(220,.14,'square',.03,.09); },
    tick:function(){ bip(1500,.018,'square',.015); },
    dado:function(){ for(var i=0;i<6;i++) bip(500+Math.random()*900,.03,'square',.025,i*.05); bip(1400,.12,'triangle',.04,.32); },
    nivel:function(){ [523,659,784,1047].forEach(function(f,i){ bip(f,.12,'square',.035,i*.09); }); },
    entrar:function(){ for(var i=0;i<5;i++) bip(300+i*160,.06,'sawtooth',.025,i*.05); }
  };
  function som(n){ (SONS[n]||SONS.clique)(); }
  window.akiraSom=som;
  $('btn-som').textContent=mudo?'🔇':'🔊';
  $('btn-som').onclick=function(){ mudo=!mudo; try{ AKST.set('akira:mudo',mudo?'1':'0'); }catch(e){} this.textContent=mudo?'🔇':'🔊'; if(!mudo) som('ok'); };
  document.addEventListener('click',function(e){
    var b=e.target.closest('button,summary,.caixa>h2'); if(!b||b.disabled||b.id==='btn-som'||b.id==='nv-mais'||b.id==='nv-menos'||b.id==='nx-mais'||b.id==='nx-menos'||b.id==='o2-nv-mais'||b.id==='o2-nv-menos') return;
    var cl=b.classList;
    if(b.id==='ir-ordem1'||b.id==='ir-ordem2') return som('entrar');
    if(b.closest('.dados')||(b.tagName==='BUTTON'&&b.textContent==='Rolar')) return som('dado');
    if(cl.contains('neg')) return som('dano');
    if(cl.contains('pos')) return som('cura');
    if(b.id==='salvar-f'||b.id==='salvar-m'||b.id==='et-prox') return som('ok');
    if(b.closest('.etapas')||b.tagName==='SUMMARY'||b.tagName==='H2') return som('aba');
    if(cl.contains('danger')) return som('erro');
    som('clique');
  });
  document.addEventListener('input',function(e){
    if(!e.isTrusted) return; var t=e.target;
    if(t.type==='range'||t.type==='number'){ var n=Date.now(); if(n-tTick>70){ tTick=n; som('tick'); } }
  });
  document.addEventListener('change',function(e){ if(e.isTrusted&&e.target.tagName==='SELECT') som('aba'); });
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    (function tear(){
      var d=document.createElement('div'); d.className='tear';
      d.style.top=(Math.random()*100)+'vh'; d.style.height=(2+Math.random()*6)+'px';
      document.body.appendChild(d); setTimeout(function(){ d.remove(); },90+Math.random()*120);
      setTimeout(tear,2500+Math.random()*5000);
    })();
  }
  function mudaNivel(d){
    var i=fv('nex_n'), at=+i.value||1, n=Math.max(1,Math.min(20,at+d)); if(n===at) return;
    i.value=n; i.dispatchEvent(new Event('input'));
    if(d>0){
      som('nivel'); var s=document.querySelector('.status'); s.classList.remove('subiu'); void s.offsetWidth; s.classList.add('subiu');
      msg('aviso-f','Nível '+n+'! PV, SAN e PE aumentaram.');
    } else som('aba');
  }
  $('nv-mais').onclick=function(){ mudaNivel(1); };
  $('nv-menos').onclick=function(){ mudaNivel(-1); };
  function redim(file,max,cb){
    if(!file||!/^image\//.test(file.type)) return;
    var rd=new FileReader();
    rd.onload=function(){
      var img=new Image();
      img.onload=function(){
        var s=Math.min(1,max/Math.max(img.width,img.height)), c=document.createElement('canvas');
        c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height); cb(c.toDataURL('image/jpeg',0.8));
      };
      img.src=rd.result;
    };
    rd.readAsDataURL(file);
  }
  function mostraCapa(){
    var c=$('m-capa'); c.style.backgroundImage=capaM?'url('+capaM+')':'none'; c.textContent=capaM?'':'Sem foto de capa';
    $('m-capa-rm').hidden=!capaM; $('m-capa-btn').textContent=capaM?'Trocar capa':'Adicionar capa';
  }
  $('m-capa-btn').onclick=function(){ $('arq-capa').click(); };
  $('m-capa').onclick=function(){ $('arq-capa').click(); };
  $('arq-capa').onchange=function(){
    var f=this.files[0]; this.value='';
    window.akiraCrop(f,16/9,800,function(u){ capaM=u; var m=missaoAtual(); if(m){ m.capa=u; gravar(); } mostraCapa(); });
  };
  $('m-capa-rm').onclick=function(){ capaM=''; var m=missaoAtual(); if(m){ m.capa=''; gravar(); } mostraCapa(); };
  var editando={habilidades:-1,itens:-1};
  function leitura(k,it,idx){
    var c=document.createElement('div'), h=document.createElement('b'), s=document.createElement('small'), p=document.createElement('p'), b=document.createElement('button');
    c.className='cartao fixo';
    h.textContent=it.n||'Sem nome';
    s.textContent=k==='habilidades'?(it.c?'Custo: '+it.c:'Habilidade'):('Categoria '+(it.cat||'—')+' · Qtd '+(it.q==null?1:it.q));
    p.textContent=it.d||'';
    b.type='button'; b.textContent='Editar'; b.onclick=function(){ editando[k]=idx; desenhaCaixas(); };
    c.appendChild(h); c.appendChild(s); if(it.d) c.appendChild(p); c.appendChild(b);
    return c;
  }
  function mudaNex(d){
    var i=fv('nex_pct'), v=+i.value||5, n=d>0?(v>=95?99:Math.floor(v/5)*5+5):(v>=99?95:Math.max(5,Math.ceil(v/5)*5-5));
    if(n===v) return;
    i.value=n; i.dispatchEvent(new Event('input'));
    if(d>0){ som('nivel'); msg('aviso-f','NEX '+n+'%'); } else som('aba');
  }
  $('nx-mais').onclick=function(){ mudaNex(1); };
  $('nx-menos').onclick=function(){ mudaNex(-1); };
  window.akiraO1={
    atual:function(){ var f=fichaPorId(fAtual); return f?{id:f.id,v:AKX.VERSAO,dados:Object.assign({},f.dados,lerForm())}:null; },
    recarregar:function(){ fichas=ler(KF); recarregaOrigens(); desenharF(); desenharM(); }
  };
  fichas=ler(KF); missoes=ler(KM);
  if(!fichas.length){ var antigas=ler('akira:fichas'); if(antigas.length){ fichas=antigas; gravar(); } }
  preencher(null); desenharF(); desenharM(); vista('f',false); vista('m',false);
};

window.__bootO2=function(){
  var $=function(i){return document.getElementById(i)};
  var som=window.akiraSom||function(){};
  var KEY='akira:ordem2:fichas', DADOS=[4,6,8,10,12];
  var ATR=[['fisico','FÍSICO','Força, resistência e corpo.'],['mente','MENTE','Raciocínio, percepção e conhecimento.'],['emocao','EMOÇÃO','Instinto, presença e controle emocional.']];
  var PER=[['acrobacia','Acrobacia','fisico'],['aptidao','Aptidão (Humanas)','mente'],['atletismo','Atletismo','fisico'],['crime','Crime','fisico'],['disciplina','Disciplina','emocao'],['enganacao','Enganação','emocao'],['furtividade','Furtividade','fisico'],['intimidar','Intimidar','emocao'],['intuicao','Intuição','emocao'],['luta','Luta','fisico'],['maquinas','Máquinas','mente'],['medicina','Medicina','mente'],['ocultismo','Ocultismo','mente'],['percepcao','Percepção','mente'],['persuasao','Persuasão','emocao'],['pesquisar','Pesquisar','mente'],['pontaria','Pontaria','fisico'],['sobrevivencia','Sobrevivência','mente'],['tecnologia','Tecnologia','mente'],['vigor','Vigor','fisico']];
  var PERFIS={
    Executor:{c:'#ff5a4a',f:'Age primeiro e insiste quando falha.',h:'Ímpeto',t:'Barra de 3 espaços. Cada falha em um teste preenche 1 espaço. Gaste espaços: 1 dá +d4 em um teste; 3 sobem um atributo um passo de dado até o fim da cena.'},
    Analista:{c:'#4aa8ff',f:'Observa, se prepara e age com precisão.',h:'Avaliação',t:'Com uma ação e 2 PD, observe um ser ou ambiente e receba 2d4 para testes ligados a ele (+2d4 em um teste ou +1d4 em dois). Acumula no máximo 2 dados.'},
    Vigilante:{c:'#6dff52',f:'Fica atento e reage rápido quando a cena muda.',h:'Prontidão',t:'No início de um conflito, gaste 3 PD para ganhar uma rodada em que você age antes dos demais personagens e NPCs.'}
  };
  var CAMPOS={habs:[['n','Nome','text'],['c','Custo (PD)','text'],['d','Descrição','area']],itens:[['n','Nome','text'],['q','Qtd.','num'],['d','Descrição','area']],rels:[['n','Pessoa','text'],['g','Grau','num'],['d','Como ela ajuda você','area']]};
  var SUB={habs:function(t){return t.c?'Custo: '+t.c:'Habilidade';},itens:function(t){return 'Qtd '+(t.q==null?1:t.q);},rels:function(t){return 'Grau '+(t.g||1);}};
  var NOVOS={habs:function(){return {n:'',c:'',d:''};},itens:function(){return {n:'',q:1,d:''};},rels:function(){return {n:'',g:1,d:''};}};
  var fichas=[], idAtual=null, f=null, modo='lista', passo=0, ed={habs:-1,itens:-1,rels:-1};

  function ler(){ try{ fichas=JSON.parse(AKST.get(KEY))||[]; }catch(e){ fichas=[]; } }
  function gravar(){ try{ AKST.set(KEY,JSON.stringify(fichas)); }catch(e){} }
  function grava(){ if(f&&f.criada&&idAtual) gravar(); }
  function aviso(id,t){ var a=$(id); a.textContent=t; setTimeout(function(){ a.textContent=''; },2500); }
  function el(tag,cls,txt){ var e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; }
  function btn(t,fn,cls){ var b=el('button',cls===undefined?'pbtn':cls,t); b.type='button'; b.onclick=fn; return b; }
  function nova(){ var s={}; PER.forEach(function(p){ s[p[0]]=4; }); return {nome:'',idade:'',jogador:'',foto:'',conceito:'',vocacao:'',vocdesc:'',perfil:'',nivel:1,attr:{fisico:4,mente:4,emocao:4},skills:s,recPV:0,recPD:0,pv:5,pd:5,impeto:[0,0,0],aval:[0,0],pront:0,habs:[],itens:[],rels:[],notas:'',criada:0}; }
  function idx(d){ return DADOS.indexOf(d); }
  function gAttr(){ return idx(f.attr.fisico)+idx(f.attr.mente)+idx(f.attr.emocao); }
  function tPer(){ return f.attr.mente+2*f.nivel; }
  function gPer(){ var t=0; PER.forEach(function(p){ t+=idx(f.skills[p[0]]); }); return t; }
  function tRec(){ return 4*f.nivel; }
  function pvMax(){ return f.attr.fisico+f.nivel+f.recPV; }
  function pdMax(){ return f.attr.emocao+f.nivel+f.recPD; }
  function vitais(ant){ var a=pvMax(), b=pdMax(); if(f.pv===ant[0]||f.pv>a) f.pv=a; if(f.pd===ant[1]||f.pd>b) f.pd=b; }
  function atualiza(){ render(); grava(); }

  function mudaAttr(k,dl){ var i=idx(f.attr[k])+dl; if(i<0||i>4) return; if(dl>0&&gAttr()>=5) return; var ant=[pvMax(),pdMax()]; f.attr[k]=DADOS[i]; vitais(ant); atualiza(); }
  function mudaPer(id,dl){ var i=idx(f.skills[id])+dl; if(i<0||i>4) return; if(dl>0&&gPer()>=tPer()) return; f.skills[id]=DADOS[i]; atualiza(); }
  function mudaRec(k,dl){ var key=k==='pv'?'recPV':'recPD'; if(dl<0&&f[key]<=0) return; if(dl>0&&f.recPV+f.recPD>=tRec()) return; var ant=[pvMax(),pdMax()]; f[key]+=dl; vitais(ant); atualiza(); }
  function mudaNivel(dl){ var n=Math.max(1,Math.min(20,f.nivel+dl)); if(n===f.nivel) return; var ant=[pvMax(),pdMax()]; f.nivel=n; vitais(ant); if(dl>0) som('nivel'); atualiza(); }

  function linha(rot,sub,txt,fn){ var d=el('div','lin-o2'), n=el('span',null,rot); if(sub) n.appendChild(el('small',null,sub)); d.appendChild(n); d.appendChild(btn('<',function(){ fn(-1); })); d.appendChild(el('span','dado',txt)); d.appendChild(btn('>',function(){ fn(1); })); return d; }
  function selo(t,ruim){ return el('p','selo'+(ruim?' ruim':''),t); }
  function blocoAttr(c){
    var r=5-gAttr(); c.appendChild(selo('Pontos de atributo restantes: '+r+' / 5 · cada passo de dado custa 1 ponto',r<0));
    ATR.forEach(function(a){ c.appendChild(linha(a[1],a[2],'d'+f.attr[a[0]],function(dl){ mudaAttr(a[0],dl); })); });
  }
  function blocoPer(c){
    var t=tPer(), r=t-gPer(); c.appendChild(selo('Pontos de perícia restantes: '+r+' / '+t+' (Mente d'+f.attr.mente+' + 2 × nível '+f.nivel+')',r<0));
    var g=el('div','grade-per');
    PER.forEach(function(p){ var a=ATR.filter(function(x){ return x[0]===p[2]; })[0]; g.appendChild(linha(p[1],a[1],'d'+f.skills[p[0]],function(dl){ mudaPer(p[0],dl); })); });
    c.appendChild(g);
  }
  function blocoRec(c){
    var t=tRec(), r=t-f.recPV-f.recPD; c.appendChild(selo('Pontos de recurso restantes: '+r+' / '+t+' (4 × nível '+f.nivel+')',r<0));
    c.appendChild(linha('PV máximo: '+pvMax(),'Físico d'+f.attr.fisico+' + nível '+f.nivel+' + recurso '+f.recPV,'+'+f.recPV,function(dl){ mudaRec('pv',dl); }));
    c.appendChild(linha('PD máximo: '+pdMax(),'Emoção d'+f.attr.emocao+' + nível '+f.nivel+' + recurso '+f.recPD,'+'+f.recPD,function(dl){ mudaRec('pd',dl); }));
  }
  function campo(c,rot,chave,area,tipo){
    var l=el('label'), s=el('span',null,rot), i=el(area?'textarea':'input'); if(tipo) i.type=tipo;
    i.value=f[chave]||''; i.oninput=function(){ f[chave]=i.value; grava(); }; l.appendChild(s); l.appendChild(i); c.appendChild(l);
  }
  function passoPerfil(c){
    var g=el('div','perfis');
    Object.keys(PERFIS).forEach(function(k){
      var p=PERFIS[k], d=el('div','pf'+(f.perfil===k?' on':'')); d.style.setProperty('--c',p.c); d.tabIndex=0; d.setAttribute('role','button');
      d.appendChild(el('h3',null,k.toUpperCase())); d.appendChild(el('p','fr',p.f)); d.appendChild(el('b',null,'Habilidade: '+p.h)); d.appendChild(el('p','tx',p.t));
      d.onclick=function(){ f.perfil=k; som('aba'); atualiza(); };
      d.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); d.click(); } };
      g.appendChild(d);
    });
    c.appendChild(g);
  }
  function preencheAvatar(a){
    a.innerHTML='';
    if(f.foto){ var im=el('img'); im.src=f.foto; im.alt='Foto do agente'; a.appendChild(im); } else a.appendChild(el('span',null,'+ Foto'));
  }
  function passoInfo(c){
    var ft=el('div','foto-cria'), a=el('button','avatar'); a.type='button'; a.onclick=function(){ $('o2-arq').click(); };
    preencheAvatar(a); ft.appendChild(a); ft.appendChild(el('span',null,'Foto do agente (opcional)')); c.appendChild(ft);
    var g=el('div','grid'); campo(g,'Nome do personagem','nome'); campo(g,'Idade','idade',false,'number'); campo(g,'Jogador','jogador'); c.appendChild(g);
  }
  var PASSOS=[
    function(c){ c.appendChild(el('p','vazio','Resuma em uma frase quem seu agente era antes do paranormal e o que ele faz como agente. A vocação é essa vida anterior.')); campo(c,'Conceito (uma frase)','conceito'); campo(c,'Vocação','vocacao'); campo(c,'Descrição da vocação','vocdesc',true); },
    passoPerfil,
    function(c){ blocoAttr(c); },
    function(c){ blocoPer(c); },
    function(c){ blocoRec(c); },
    passoInfo
  ];

  function desenhaLista(){
    var ul=$('o2-cards'); ul.innerHTML=''; $('o2-vazio').hidden=fichas.length>0;
    fichas.forEach(function(e){
      var d=e.d, li=el('li'), b=el('button'), im; b.type='button';
      if(d.foto){ im=el('img','thumb'); im.src=d.foto; im.alt=''; } else im=el('div','thumb','👤');
      b.appendChild(im); b.appendChild(document.createTextNode(d.nome||'Sem nome'));
      b.appendChild(el('small',null,(d.perfil||'Sem perfil')+' · Nível '+d.nivel+' · PV '+d.pv+'/'+(d.attr.fisico+d.nivel+d.recPV)+' · PD '+d.pd+'/'+(d.attr.emocao+d.nivel+d.recPD)));
      b.onclick=function(){ abre(e.id); }; li.appendChild(b); ul.appendChild(li);
    });
  }
  function desenhaCria(){
    var nav=$('o2-etapas'); nav.innerHTML='';
    ['Conceito','Perfil','Atributos','Perícias','Recursos','Informações'].forEach(function(n,i){ nav.appendChild(btn((i+1)+' · '+n.toUpperCase(),function(){ passo=i; render(); },i===passo?'on':'')); });
    var c=$('o2-passo'); c.innerHTML=''; PASSOS[passo](c);
    $('o2-ant').disabled=passo===0; $('o2-prox').textContent=passo===5?'Concluir ✓':'Avançar ▶';
  }
  function vital(rot,k,max){
    var v=el('div','vital'); v.innerHTML='<span class="rot"></span><div class="linha"><input type="number" min="0"><b>/</b><input type="number" readonly></div><div class="barra"><i></i></div><div class="ctl"></div>';
    v.querySelector('.rot').textContent=rot; var ins=v.querySelectorAll('input'); ins[0].value=f[k]; ins[1].value=max;
    v.querySelector('i').style.width=Math.max(0,Math.min(100,f[k]/max*100))+'%';
    ins[0].onchange=function(){ f[k]=Math.max(0,Math.min(max,+ins[0].value||0)); atualiza(); };
    var ct=v.querySelector('.ctl'); ct.appendChild(btn('−1 '+(k==='pv'?'Dano':'Gastar'),function(){ f[k]=Math.max(0,f[k]-1); atualiza(); },'neg'));
    ct.appendChild(btn('+1 '+(k==='pv'?'Curar':'Recuperar'),function(){ f[k]=Math.min(max,f[k]+1); atualiza(); },'pos'));
    return v;
  }
  function desenhaStatus(){
    var s=$('o2-status'); s.innerHTML='';
    s.appendChild(el('p','resumo',(f.perfil||'Sem perfil')+' · Nível '+f.nivel+(f.vocacao?' · '+f.vocacao:'')));
    var g=el('div','vitais'); g.style.gridTemplateColumns='repeat(2,1fr)'; g.appendChild(vital('Pontos de vida','pv',pvMax())); g.appendChild(vital('Pontos de determinação','pd',pdMax())); s.appendChild(g);
    var a=el('div','st-acoes'); a.appendChild(btn('Descanso',function(){ f.pv=pvMax(); f.pd=pdMax(); atualiza(); },'')); s.appendChild(a);
  }
  function desenhaPerfil(){
    var c=$('o2-c-pf'); c.innerHTML=''; var p=PERFIS[f.perfil];
    if(!p){ c.appendChild(selo('Nenhum perfil escolhido.')); return; }
    c.appendChild(el('h3',null,f.perfil.toUpperCase()+' · '+p.h)); c.appendChild(el('p',null,p.t));
    var tr=el('div','slots');
    if(f.perfil==='Vigilante'){ var b=btn(f.pront?'Prontidão usada':'Prontidão disponível',function(){ f.pront=f.pront?0:1; atualiza(); },'slot'+(f.pront?' on':'')); tr.appendChild(b); }
    else { var arr=f.perfil==='Executor'?f.impeto:f.aval; arr.forEach(function(v,i){ tr.appendChild(btn(f.perfil==='Executor'?'Ímpeto':'d4',function(){ arr[i]=v?0:1; atualiza(); },'slot'+(v?' on':''))); }); }
    c.appendChild(tr);
  }
  function leitura(k,it,i){
    var c=el('div','cartao fixo'); c.appendChild(el('b',null,it.n||'Sem nome')); c.appendChild(el('small',null,SUB[k](it))); if(it.d) c.appendChild(el('p',null,it.d));
    c.appendChild(btn('Editar',function(){ ed[k]=i; atualiza(); },'')); return c;
  }
  function formCartao(k,it,i){
    var c=el('div','cartao');
    CAMPOS[k].forEach(function(cp){
      var l=el('label'), e=el(cp[2]==='area'?'textarea':'input'); if(cp[2]==='num'){ e.type='number'; e.min=0; }
      e.value=it[cp[0]]==null?'':it[cp[0]]; e.oninput=function(){ it[cp[0]]=cp[2]==='num'?(+e.value||0):e.value; grava(); };
      l.appendChild(el('span',null,cp[1])); l.appendChild(e); c.appendChild(l);
    });
    c.appendChild(btn('Concluir',function(){ ed[k]=-1; atualiza(); },'solid'));
    c.appendChild(btn('Remover',function(){ f[k].splice(i,1); ed[k]=-1; atualiza(); },'danger')); return c;
  }
  function cartoes(k,box){ box.innerHTML=''; (f[k]||[]).forEach(function(it,i){ box.appendChild(ed[k]===i?formCartao(k,it,i):leitura(k,it,i)); }); }
  function desenhaFicha(){
    $('o2-nome').textContent=f.nome||'Sem nome';
    $('o2-sub').textContent=[f.perfil,f.vocacao,f.idade?f.idade+' anos':'',f.jogador?'Jogador: '+f.jogador:''].filter(Boolean).join(' · ');
    $('o2-nv').textContent=f.nivel; $('o2-nv-mais').disabled=f.nivel>=20; $('o2-nv-menos').disabled=f.nivel<=1;
    preencheAvatar($('o2-avatar')); $('o2-rmfoto').hidden=!f.foto; $('o2-refoto').hidden=!f.foto;
    desenhaStatus();
    var c=$('o2-c-attr'); c.innerHTML=''; blocoAttr(c);
    c=$('o2-c-per'); c.innerHTML=''; blocoPer(c);
    c=$('o2-c-rec'); c.innerHTML=''; blocoRec(c);
    desenhaPerfil();
    ['habs','itens','rels'].forEach(function(k){ cartoes(k,$('o2-l-'+k)); });
    $('o2-notas').value=f.notas||'';
  }
  function render(){
    var mp={lista:'o2-lista',cria:'o2-cria',ficha:'o2-ficha',mlista:'o2-m-lista',mdet:'o2-m-det'};
    Object.keys(mp).forEach(function(k){ $(mp[k]).hidden=modo!==k; });
    var emM=modo==='mlista'||modo==='mdet'; $('o2-aba-f').className=emM?'':'on'; $('o2-aba-m').className=emM?'on':'';
    if(modo==='lista') desenhaLista(); else if(modo==='cria') desenhaCria(); else if(modo==='ficha') desenhaFicha(); else if(modo==='mlista') desenhaMLista(); else desenhaMDet();
  }
  function abre(id){
    var e=fichas.filter(function(x){ return x.id===id; })[0]; if(!e) return;
    idAtual=id; f=e.d; ed={habs:-1,itens:-1,rels:-1}; passo=0; modo=f.criada?'ficha':'cria'; render(); window.scrollTo(0,0);
  }
  function concluir(){
    if(!f.nome.trim()){ aviso('o2-aviso-c','Dê um nome ao personagem para concluir.'); return; }
    if(!f.perfil){ aviso('o2-aviso-c','Escolha um perfil.'); passo=1; render(); return; }
    f.criada=1; if(!idAtual){ idAtual=Date.now().toString(36); fichas.push({id:idAtual,v:AKX.VERSAO,d:f}); }
    gravar(); modo='ficha'; render(); window.scrollTo(0,0); som('ok');
  }
  function redim(file,max,cb){
    if(!file||!/^image\//.test(file.type)) return;
    var rd=new FileReader();
    rd.onload=function(){ var img=new Image(); img.onload=function(){ var s=Math.min(1,max/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s); c.getContext('2d').drawImage(img,0,0,c.width,c.height); cb(c.toDataURL('image/jpeg',0.8)); }; img.src=rd.result; };
    rd.readAsDataURL(file);
  }

  var KM2='akira:ordem2:missoes', missoes=[], mId=null, capaM='';
  function lerM(){ try{ missoes=JSON.parse(AKST.get(KM2))||[]; }catch(e){ missoes=[]; } }
  function gravarM(){ AKST.set(KM2,JSON.stringify(missoes)); }
  function mAtual(){ return missoes.filter(function(x){ return x.id===mId; })[0]; }
  function fichaPorId(id){ return fichas.filter(function(x){ return x.id===id; })[0]; }
  function pintaCapa(){ var c=$('o2-capa'); c.style.backgroundImage=capaM?'url('+capaM+')':'none'; c.textContent=capaM?'':'Sem foto de capa'; $('o2-capa-rm').hidden=!capaM; $('o2-capa-btn').textContent=capaM?'Trocar capa':'Adicionar capa'; }
  function desenhaMLista(){
    var ul=$('o2-m-cards'); ul.innerHTML=''; $('o2-m-vazio').hidden=missoes.length>0;
    missoes.forEach(function(m){
      var li=el('li'), b=el('button'), im; b.type='button';
      if(m.capa){ im=el('img','thumb'); im.src=m.capa; im.alt=''; } else im=el('div','thumb','🗂️');
      b.appendChild(im); b.appendChild(document.createTextNode(m.nome)); var n=m.membros.length; b.appendChild(el('small',null,n+(n===1?' agente':' agentes')));
      b.onclick=function(){ mId=m.id; modo='mdet'; render(); window.scrollTo(0,0); }; li.appendChild(b); ul.appendChild(li);
    });
  }
  function desenhaMDet(){
    var m=mAtual(); $('o2-m-nome').value=m?m.nome:''; $('o2-m-desc').value=m?m.desc:''; capaM=m?(m.capa||''):''; pintaCapa();
    $('o2-m-ag').hidden=!m; $('o2-m-dica').hidden=!!m; if(!m) return;
    var ul=$('o2-m-membros'); ul.innerHTML=''; $('o2-m-sem').hidden=m.membros.length>0;
    m.membros.forEach(function(id){
      var e=fichaPorId(id); if(!e) return; var d=e.d, li=el('li'), im;
      if(d.foto){ im=el('img','mini-foto'); im.src=d.foto; im.alt=''; } else im=el('div','mini-foto','👤');
      var dv=el('div',null,d.nome||'Sem nome'); dv.appendChild(el('small',null,(d.perfil||'Sem perfil')+' · Nível '+d.nivel+' · PV '+d.pv+'/'+(d.attr.fisico+d.nivel+d.recPV)+' · PD '+d.pd+'/'+(d.attr.emocao+d.nivel+d.recPD)));
      li.appendChild(im); li.appendChild(dv);
      li.appendChild(btn('Remover',function(){ m.membros=m.membros.filter(function(x){ return x!==id; }); gravarM(); render(); },'danger')); ul.appendChild(li);
    });
    var sel=$('o2-m-sel'); sel.innerHTML='';
    var livres=fichas.filter(function(e){ return m.membros.indexOf(e.id)<0&&e.d.criada; });
    livres.forEach(function(e){ var o=el('option',null,e.d.nome||'Sem nome'); o.value=e.id; sel.appendChild(o); });
    if(!livres.length) sel.appendChild(el('option',null,fichas.length?'Todos os agentes já estão aqui':'Crie um agente primeiro'));
    $('o2-m-add').disabled=!livres.length;
  }
  window.akiraO2={
    nova:nova,
    atual:function(){ return f&&idAtual?{id:idAtual,v:AKX.VERSAO,d:f}:null; },
    recarregar:function(){ ler(); lerM(); if(!$('tela-o2').hidden) render(); }
  };
  $('o2-aba-f').onclick=function(){ modo='lista'; render(); };
  $('o2-aba-m').onclick=function(){ modo='mlista'; render(); };
  $('o2-m-nova').onclick=function(){ mId=null; modo='mdet'; render(); };
  $('o2-m-voltar').onclick=function(){ modo='mlista'; render(); };
  $('o2-m-salvar').onclick=function(){
    var nome=$('o2-m-nome').value.trim(); if(!nome){ aviso('o2-m-aviso','Dê um nome à missão para salvar.'); return; }
    var m=mAtual();
    if(m){ m.nome=nome; m.desc=$('o2-m-desc').value; m.capa=capaM; }
    else { mId=Date.now().toString(36); missoes.push({id:mId,nome:nome,desc:$('o2-m-desc').value,capa:capaM,membros:[]}); }
    gravarM(); render(); aviso('o2-m-aviso','Missão salva.');
  };
  $('o2-m-excluir').onclick=function(){ if(!mId){ aviso('o2-m-aviso','Selecione uma missão salva para excluir.'); return; } missoes=missoes.filter(function(x){ return x.id!==mId; }); mId=null; gravarM(); modo='mlista'; render(); };
  $('o2-m-add').onclick=function(){ var m=mAtual(), id=$('o2-m-sel').value; if(m&&id){ m.membros.push(id); gravarM(); render(); } };
  $('o2-capa-btn').onclick=function(){ $('o2-arq-capa').click(); };
  $('o2-capa').onclick=function(){ $('o2-arq-capa').click(); };
  $('o2-arq-capa').onchange=function(){ var file=this.files[0]; this.value=''; window.akiraCrop(file,16/9,800,function(u){ capaM=u; var m=mAtual(); if(m){ m.capa=u; gravarM(); } pintaCapa(); }); };
  $('o2-capa-rm').onclick=function(){ capaM=''; var m=mAtual(); if(m){ m.capa=''; gravarM(); } pintaCapa(); };
  $('o2-refoto').onclick=function(){ window.akiraCrop(f.fotoSrc||f.foto,1,360,function(u,s){ f.foto=u; f.fotoSrc=s; atualiza(); }); };
  $('ir-ordem2').onclick=function(){ $('tela-inicio').hidden=true; $('tela-o2').hidden=false; $('rodape').hidden=false; $('decor').hidden=false; ler(); lerM(); modo='lista'; render(); };
  $('o2-trocar').onclick=function(){ $('tela-o2').hidden=true; $('tela-inicio').hidden=false; $('rodape').hidden=true; $('decor').hidden=true; };
  $('o2-novo').onclick=function(){ idAtual=null; f=nova(); ed={habs:-1,itens:-1,rels:-1}; passo=0; modo='cria'; render(); };
  $('o2-cancelar').onclick=function(){ modo='lista'; render(); };
  $('o2-voltar').onclick=function(){ modo='lista'; render(); };
  $('o2-ant').onclick=function(){ if(passo>0){ passo--; render(); } };
  $('o2-prox').onclick=function(){ if(passo<5){ passo++; render(); } else concluir(); };
  $('o2-nv-mais').onclick=function(){ mudaNivel(1); };
  $('o2-nv-menos').onclick=function(){ mudaNivel(-1); };
  $('o2-avatar').onclick=function(){ $('o2-arq').click(); };
  $('o2-arq').onchange=function(){ var file=this.files[0]; this.value=''; window.akiraCrop(file,1,360,function(u,s){ f.foto=u; f.fotoSrc=s; atualiza(); }); };
  $('o2-rmfoto').onclick=function(){ f.foto=''; f.fotoSrc=''; atualiza(); };
  $('o2-notas').oninput=function(){ if(f){ f.notas=this.value; grava(); } };
  $('o2-excluir').onclick=function(){ fichas=fichas.filter(function(x){ return x.id!==idAtual; }); gravar(); lerM(); missoes.forEach(function(m){ m.membros=m.membros.filter(function(x){ return x!==idAtual; }); }); gravarM(); idAtual=null; modo='lista'; render(); };
  [].forEach.call(document.querySelectorAll('.o2add'),function(b){ b.onclick=function(){ var k=b.dataset.k; (f[k]=f[k]||[]).push(NOVOS[k]()); ed[k]=f[k].length-1; atualiza(); }; });
};

/* ============================================================
   CANAL DE ATUALIZAÇÃO DAS FICHAS
   Toda ficha salva ou exportada leva um número de versão.

   QUANDO UMA ATUALIZAÇÃO DO SITE MUDAR O FORMATO DA FICHA:
   1) aumente VERSAO em 1;
   2) registre em MIGRACOES, na versão ANTIGA, como converter os dados.

   Exemplo (da versão 1 para a 2, renomeando o campo "patente"):
     VERSAO = 2;
     MIGRACOES = {
       1: { ordem1: function(d){ d.posto = d.patente; delete d.patente; return d; } }
     };

   As fichas já salvas são convertidas sozinhas ao abrir o site, e
   arquivos .json antigos são convertidos ao importar.
   Nunca apague migrações antigas.
   ============================================================ */
window.AKX=(function(){
  var VERSAO=1;
  var MIGRACOES={};

  var FORMATO='akira-fichas', KORIG='akira:ordem1:origens';
  var SIS={ordem1:{chave:'akira:ordem1:fichas',campo:'dados',nome:'Ordem 1'},ordem2:{chave:'akira:ordem2:fichas',campo:'d',nome:'Ordem 2'}};
  var DADOS=[4,6,8,10,12];
  var $=function(i){ return document.getElementById(i); };
  function obj(x){ return !!x&&typeof x==='object'&&!Array.isArray(x); }
  function clone(x){ return JSON.parse(JSON.stringify(x)); }
  function lista(k){ try{ var a=JSON.parse(AKST.get(k)); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function foto(v){ return typeof v==='string'&&/^data:image\//.test(v)?v:''; }
  function objetos(a){ return Array.isArray(a)?a.filter(obj):[]; }
  function novoId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
  function estavel(x){
    if(Array.isArray(x)) return '['+x.map(estavel).join(',')+']';
    if(obj(x)) return '{'+Object.keys(x).sort().map(function(k){ return JSON.stringify(k)+':'+estavel(x[k]); }).join(',')+'}';
    return JSON.stringify(x);
  }
  function atualizar(sis,dados,de){
    var d=clone(dados);
    for(var v=de;v<VERSAO;v++){ var m=MIGRACOES[v]; if(m&&m[sis]) d=m[sis](d)||d; }
    return d;
  }

  /* converte, ao abrir o site, o que já está salvo */
  function migrarSalvos(){
    Object.keys(SIS).forEach(function(sis){
      var c=SIS[sis], a=lista(c.chave), mudou=false;
      a.forEach(function(r){
        var de=(r&&r.v)||1; if(!r||!obj(r[c.campo])||de>=VERSAO) return;
        try{ r[c.campo]=atualizar(sis,r[c.campo],de); r.v=VERSAO; mudou=true; }catch(e){ console.error('Ficha não atualizada',r.id,e); }
      });
      if(mudou) AKST.set(c.chave,JSON.stringify(a));
    });
  }

  /* garante que dados vindos de um arquivo não quebrem o site */
  function limpar(sis,d){
    var o={};
    if(sis==='ordem1'){
      Object.keys(d).forEach(function(k){ var v=d[k]; if(v!=null) o[k]=typeof v==='object'?JSON.stringify(v):String(v); });
      o.foto=foto(o.foto); o.foto_src=foto(o.foto_src);
      ['habilidades','itens'].forEach(function(k){ var a=[]; try{ a=objetos(JSON.parse(o[k]||'[]')); }catch(e){} o[k]=JSON.stringify(a); });
      if(o.criada===undefined) o.criada='1';
      return o;
    }
    var base=window.akiraO2.nova();
    o=Object.assign({},base,d);
    ['nome','idade','jogador','conceito','vocacao','vocdesc','notas'].forEach(function(k){ o[k]=o[k]==null?'':String(o[k]); });
    o.foto=foto(o.foto); if(o.fotoSrc!==undefined) o.fotoSrc=foto(o.fotoSrc);
    if(['Executor','Analista','Vigilante'].indexOf(o.perfil)<0) o.perfil='';
    ['attr','skills'].forEach(function(g){
      var src=obj(d[g])?d[g]:{}, out=Object.assign({},base[g]);
      Object.keys(out).forEach(function(k){ if(DADOS.indexOf(+src[k])>=0) out[k]=+src[k]; });
      o[g]=out;
    });
    o.nivel=Math.max(1,Math.min(20,Math.round(+o.nivel)||1));
    ['recPV','recPD','pv','pd','pront'].forEach(function(k){ o[k]=Math.max(0,+o[k]||0); });
    ['impeto','aval'].forEach(function(k){ o[k]=base[k].map(function(_,i){ return o[k]&&o[k][i]?1:0; }); });
    ['habs','itens','rels'].forEach(function(k){ o[k]=objetos(o[k]); });
    o.criada=1;
    return o;
  }

  /* ---------- exportar ---------- */
  function pacote(sis,registros){
    var c=SIS[sis], p={formato:FORMATO,versao:VERSAO,sistema:sis,exportadoEm:new Date().toISOString(),
      fichas:registros.map(function(r){ return {id:r.id,dados:r[c.campo]}; })};
    if(sis==='ordem1'){
      var usadas=registros.map(function(r){ return r.dados.origem; });
      p.origens=lista(KORIG).filter(function(o){ return usadas.indexOf(o[0])>=0; });
    }
    return p;
  }
  var tAviso;
  function aviso(t,ruim){
    var a=$('transf-aviso'); a.textContent=t; a.className=ruim?'ruim':''; a.hidden=false;
    clearTimeout(tAviso); tAviso=setTimeout(function(){ a.hidden=true; },6000);
  }
  var downloads=null;
  if(window.claude&&window.claude.use){ try{ downloads=window.claude.use('downloads').catch(function(){ return null; }); }catch(e){} }

  /* devolve 'ok', 'cancelado' ou 'indisponivel' */
  function baixar(nome,texto){
    if(window.claude&&window.claude.use){
      /* dentro do Claude o download só funciona pela permissão "downloads" */
      var espera=new Promise(function(r){ setTimeout(function(){ r(null); },4000); });
      return Promise.race([downloads||Promise.resolve(null),espera]).then(function(dl){
        if(!dl) return 'indisponivel';
        return dl.save({filename:nome,data:texto}).then(function(){ return 'ok'; },function(e){ return e&&e.code==='declined'?'cancelado':'indisponivel'; });
      });
    }
    var url=URL.createObjectURL(new Blob([texto],{type:'application/json'})), a=document.createElement('a');
    a.href=url; a.download=nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); },10000);
    return Promise.resolve('ok');
  }
  function apelido(t){ return String(t||'ficha').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'ficha'; }
  function exportar(sis,registros,separado){
    if(!registros.length){ aviso('Não há fichas para exportar.',true); return; }
    var c=SIS[sis], usados={};
    function arquivo(regs){
      var quem=regs.length===1?apelido(regs[0][c.campo].nome):regs.length+'-fichas';
      var base='akira-'+sis+'-'+quem, nome=base, n=1;
      while(usados[nome]) nome=base+'-'+(++n);
      usados[nome]=1;
      return {nome:nome+'.json',texto:JSON.stringify(pacote(sis,regs),null,2)};
    }
    var fila=separado?registros.map(function(r){ return arquivo([r]); }):[arquivo(registros)], i=0;
    (function proximo(){
      if(i>=fila.length){ aviso(fila.length===1?'Arquivo '+fila[0].nome+' exportado ✓':fila.length+' arquivos exportados ✓'); return; }
      baixar(fila[i].nome,fila[i].texto).then(function(r){
        if(r==='ok'){ i++; setTimeout(proximo,fila.length>1?400:0); }
        else if(r==='cancelado') aviso('Exportação cancelada'+(i?' depois de '+i+' arquivo(s)':'')+'.',true);
        else { var junto=fila.length>1?arquivo(registros):fila[i]; copiar(junto.nome,junto.texto); }
      });
    })();
  }

  /* ---------- escolher quais fichas exportar ---------- */
  function escolher(sis){
    var c=SIS[sis], regs=lista(c.chave).filter(function(r){ return r&&obj(r[c.campo]); });
    if(!regs.length){ aviso('Não há fichas para exportar.',true); return; }
    var box=$('sel-lista'), todas=$('sel-todas'); box.innerHTML='';
    var caixas=regs.map(function(r){
      var d=r[c.campo], l=document.createElement('label'), i=document.createElement('input'), s=document.createElement('span'), sm=document.createElement('small');
      i.type='checkbox'; s.textContent=d.nome||'Sem nome';
      sm.textContent=sis==='ordem1'?(d.classe||'Sem classe')+' · '+(d.origem||'Sem origem'):(d.perfil||'Sem perfil')+' · Nível '+d.nivel;
      s.appendChild(sm); l.appendChild(i); l.appendChild(s); box.appendChild(l); return i;
    });
    function conta(){
      var n=caixas.filter(function(x){ return x.checked; }).length;
      $('sel-ok').disabled=!n; $('sel-ok').textContent=n?'Exportar ('+n+')':'Exportar';
      todas.checked=n===caixas.length; todas.indeterminate=n>0&&n<caixas.length;
    }
    caixas.forEach(function(x){ x.onchange=conta; });
    todas.onchange=function(){ caixas.forEach(function(x){ x.checked=todas.checked; }); conta(); };
    $('sel-separado').checked=false;
    $('sel-ok').onclick=function(){
      $('sel').hidden=true;
      exportar(sis,regs.filter(function(_,i){ return caixas[i].checked; }),$('sel-separado').checked);
    };
    conta(); $('sel').hidden=false;
  }

  /* ---------- importar ---------- */
  function importar(texto){
    var p;
    try{ p=JSON.parse(String(texto).replace(/^\uFEFF/,'')); }catch(e){ throw new Error('Este conteúdo não é um JSON válido.'); }
    if(!obj(p)||p.formato!==FORMATO||!SIS.hasOwnProperty(p.sistema)||!Array.isArray(p.fichas)) throw new Error('Este arquivo não é uma ficha do A.K.I.R.A.');
    var de=Number(p.versao);
    if(!(de>=1)) throw new Error('Arquivo sem número de versão válido.');
    if(de>VERSAO) throw new Error('Esta ficha veio de uma versão mais nova do site. Atualize a página e tente de novo.');
    var sis=p.sistema, c=SIS[sis];
    /* converte tudo antes de gravar: se uma ficha falhar, nada muda */
    var entradas=p.fichas.map(function(x){
      if(!obj(x)||!obj(x.dados)) throw new Error('O arquivo tem uma ficha danificada.');
      return {id:/^[a-zA-Z0-9_-]{1,40}$/.test(x.id)?String(x.id):novoId(),dados:limpar(sis,atualizar(sis,x.dados,de))};
    });

    /* origens próprias (Ordem 1) */
    if(sis==='ordem1'&&Array.isArray(p.origens)){
      var origens=lista(KORIG), mudou=false;
      p.origens.forEach(function(o){
        if(!Array.isArray(o)||!o[0]) return;
        var n=[0,1,2,3,4].map(function(i){ return String(o[i]==null?'':o[i]); }).concat('Própria');
        var antigo=n[0], k=1;
        var achar=function(){ return origens.filter(function(y){ return String(y[0]).toLowerCase()===n[0].toLowerCase(); })[0]; };
        var igual=achar();
        while(igual&&estavel(igual.slice(1,5))!==estavel(n.slice(1,5))){ k++; n[0]=antigo+' (importada'+(k>2?' '+(k-1):'')+')'; igual=achar(); }
        if(n[0]!==antigo) entradas.forEach(function(e){ if(e.dados.origem===antigo) e.dados.origem=n[0]; });
        if(!igual){ origens.push(n); mudou=true; }
      });
      if(mudou) AKST.set(KORIG,JSON.stringify(origens));
    }

    var salvas=lista(c.chave), novas=0, repetidas=0;
    var existentes=salvas.map(function(r){ return estavel(limpar(sis,r[c.campo])); });
    entradas.forEach(function(e){
      var marca=estavel(e.dados);
      if(existentes.indexOf(marca)>=0){ repetidas++; return; }
      var id=e.id; if(salvas.some(function(r){ return r.id===id; })) id=novoId();
      var r={id:id,v:VERSAO}; r[c.campo]=e.dados; salvas.push(r); existentes.push(marca); novas++;
    });
    if(novas&&!AKST.set(c.chave,JSON.stringify(salvas))) throw new Error('Não há espaço neste navegador para importar estas fichas.');
    (sis==='ordem1'?window.akiraO1:window.akiraO2).recarregar();
    return c.nome+': '+novas+(novas===1?' ficha importada':' fichas importadas')+(repetidas?' · '+repetidas+' já existia(m)':'')+'.';
  }

  /* ---------- janela e botões ---------- */
  function janela(titulo,texto,conteudo,rotulo,acao,comArquivo){
    $('transf-titulo').textContent=titulo; $('transf-texto').textContent=texto;
    $('transf-json').value=conteudo; $('transf-json').readOnly=!comArquivo;
    $('transf-ok').textContent=rotulo; $('transf-ok').onclick=acao;
    $('transf-arquivo').hidden=!comArquivo; $('transf').hidden=false;
  }
  function copiar(nome,texto){
    janela('Copiar ficha','O download não está disponível aqui. Copie o texto e salve num arquivo chamado '+nome+', ou cole direto em "Importar fichas".',texto,'Copiar',function(){
      var t=$('transf-json'); t.select();
      var manual=function(){ aviso(document.execCommand('copy')?'Copiado ✓':'Selecione o texto e copie manualmente.'); };
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(function(){ aviso('Copiado ✓'); },manual); else manual();
    },false);
  }
  function tentar(texto){
    try{ var r=importar(texto); $('transf').hidden=true; aviso(r); }catch(e){ aviso(e.message,true); }
  }
  function ligar(){
    [].forEach.call(document.querySelectorAll('[data-exp]'),function(b){
      b.onclick=function(){ escolher(b.dataset.exp); };
    });
    [].forEach.call(document.querySelectorAll('[data-exp-atual]'),function(b){
      b.onclick=function(){ var sis=b.dataset.expAtual, r=(sis==='ordem1'?window.akiraO1:window.akiraO2).atual(); exportar(sis,r?[r]:[]); };
    });
    [].forEach.call(document.querySelectorAll('[data-imp]'),function(b){
      b.onclick=function(){ janela('Importar fichas','Escolha um arquivo .json ou cole o conteúdo abaixo. Suas fichas atuais não são apagadas.','','Importar texto colado',function(){ tentar($('transf-json').value); },true); };
    });
    $('sel-fechar').onclick=function(){ $('sel').hidden=true; };
    $('transf-arquivo').onclick=function(){ $('transf-arq').click(); };
    $('transf-fechar').onclick=function(){ $('transf').hidden=true; };
    $('transf-arq').onchange=function(){
      var file=this.files[0]; this.value=''; if(!file) return;
      var rd=new FileReader(); rd.onload=function(){ tentar(rd.result); };
      rd.onerror=function(){ aviso('Não foi possível ler o arquivo.',true); };
      rd.readAsText(file);
    };
  }
  return {VERSAO:VERSAO,migrarSalvos:migrarSalvos,ligar:ligar};
})();

(function(){
  function sobe(){ try{ window.AKX.migrarSalvos(); }catch(e){ console.error(e); } try{ window.__bootO1(); window.__bootO2(); window.AKX.ligar(); }catch(e){ console.error(e); } var c=document.getElementById('carregando'); if(c) c.hidden=true; }
  window.AKST.init().then(sobe,sobe);
})();
