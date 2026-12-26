{
const $=s=>document.querySelector(s),ab=$('#ab'),CH='tom-abertura-dia';const logo=()=>$('.v:not([hidden]) header .mk');let an=[],vez=0,mem='';
const hoje=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
const le=()=>{try{return localStorage.getItem(CH)||mem}catch(e){return mem}},gr=v=>{mem=v;try{v?localStorage.setItem(CH,v):localStorage.removeItem(CH)}catch(e){}};
const fim=()=>{vez++;an.forEach(a=>a.cancel());an=[];ab.hidden=true;document.querySelectorAll('.mk').forEach(l=>l.style.visibility='')};
const mv=(e,k,o)=>{const a=e.animate(k,{fill:'both',easing:'cubic-bezier(.2,.8,.2,1)',...o});an.push(a);return a};
async function abre(longa){
  fim();const eu=++vez;gr(hoje());
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  ab.hidden=false;ab.style.pointerEvents='';const g=$('#ab .gp'),l1=$('#ab .l1'),jo=$('#ab .jo');g.style.visibility='hidden';
  await Promise.race([document.fonts.load('900 60px Figtree','Tôm'),new Promise(r=>setTimeout(r,700))]);
  if(eu!==vez)return;g.style.visibility='';
  const v=longa?1:.62,q=x=>x*v,L=[...$('#ab .l2').children],T=$('#ab .lt'),M=$('#ab .lm'),E=$('#ab .le');
  const G=g.getBoundingClientRect(),t=T.getBoundingClientRect(),m=M.getBoundingClientRect(),sp=$('#ab .sp').getBoundingClientRect().width,fs=parseFloat(getComputedStyle(g).fontSize);
  // entrada
  const sobe=[{transform:'translateY(.5em)',opacity:0},{transform:'none',opacity:1}];
  [T,jo,M,E].forEach((e,i)=>mv(e,sobe,{duration:q(420),delay:q(60+i*55),composite:'replace'}));L.forEach((e,i)=>mv(e,sobe,{duration:q(420),delay:q(300+i*28)}));
  const I=q(1350);
  // abrevia: "organizando", o espaco e o "e" somem; o "m" encosta no pote
  const some=(e,d)=>mv(e,[{transform:'none',opacity:1},{transform:'translate(-.5em,-.45em) scale(.3)',opacity:0}],{duration:q(330),delay:I+d,easing:'cubic-bezier(.5,0,.8,.4)',composite:'replace',fill:'forwards'});
  [...L].reverse().forEach((e,i)=>some(e,q(i*20)));some(E,q(170));
  mv(M,[{transform:'none'},{transform:`translateX(${-sp}px)`}],{duration:q(480),delay:I+q(230),easing:'cubic-bezier(.3,1.5,.5,1)',fill:'forwards'});
  const pt=$('#ab .pt');mv(pt,[{transform:'translateY(-1.1em)',opacity:0},{opacity:1,offset:.4},{transform:'none',opacity:1}],{duration:q(420),delay:I+q(640),easing:'cubic-bezier(.3,1.4,.5,1)'});
  const w=m.right-sp-t.left+pt.offsetWidth,esc=Math.min(1.45,innerWidth*.72/w),X0=t.left-G.left,meio=`translate(${innerWidth/2-w*esc/2-G.left-X0*esc}px,${innerHeight*.44-(l1.offsetHeight*.52)*esc-G.top}px) scale(${esc})`;
  mv(g,[{transform:'none'},{transform:meio}],{duration:q(560),delay:I+q(260),easing:'cubic-bezier(.3,1.3,.5,1)',fill:'forwards'});
  // o pote enche
  mv($('#ab .ag'),[{transform:'translateY(150px)'},{transform:'none'}],{duration:q(850),delay:I+q(420)});
  mv($('#ab .on'),[{transform:'translateX(-140px)'},{transform:'translateX(140px)'}],{duration:q(1700),delay:I+q(420),easing:'ease-out'});
  mv($('#ab .su'),[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:q(450),delay:I+q(950)});
  // pousa no logo do topo, e o app aparece por baixo
  const S=I+q(2650),D=longa?620:480,l=logo(),r=l&&l.getBoundingClientRect();let ult;
  if(r&&r.width&&r.bottom>0){const k=parseFloat(getComputedStyle(l).fontSize)/fs,jl=l.querySelector('.jo').getBoundingClientRect(),j=jo.getBoundingClientRect();
    l.style.visibility='hidden';const jx=jo.offsetLeft??0;
    // alinha pela posicao do pote, medida sem as animacoes
    const base=medeJ(g,jo);mv(g,[{transform:meio},{transform:`translate(${jl.left-G.left-base.x*k}px,${jl.top-G.top-base.y*k}px) scale(${k})`}],{duration:D,delay:S,easing:'cubic-bezier(.6,0,.2,1)',fill:'forwards'});mv(g,[{color:'#fff'},{color:'#fff',offset:.5},{color:'#14305c',offset:.68},{color:'#14305c'}],{duration:D,delay:S,easing:'linear',fill:'forwards'})}
  else mv(g,[{opacity:1},{opacity:0}],{duration:D*.5,delay:S,fill:'forwards'});
  mv($('#ab .su'),[{opacity:1},{opacity:0}],{duration:180,delay:S-60,fill:'forwards'});
  ult=mv($('#ab .fu'),[{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 0 100% 0)'}],{duration:D,delay:S,easing:'cubic-bezier(.6,0,.2,1)',fill:'forwards'});
  setTimeout(()=>{if(eu===vez)ab.style.pointerEvents='none'},S);
  ult.finished.then(()=>{if(eu===vez)fim()}).catch(()=>{});
}
let bj;function medeJ(g,jo){return bj}
// posicao natural do pote dentro do nome (medida antes de animar)
const mede=()=>{const g=$('#ab .gp').getBoundingClientRect(),j=$('#ab .jo').getBoundingClientRect();bj={x:j.left-g.left,y:j.top-g.top}};
const _a=abre;abre=async longa=>{fim();gr(hoje());if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const eu=vez;ab.hidden=false;await Promise.race([document.fonts.load('900 60px Figtree','Tôm'),new Promise(r=>setTimeout(r,700))]);if(eu!==vez)return;mede();return _a(longa)};
// roda uma vez, ao abrir o link, em qualquer pagina de chegada
// uma vez por dia em cada aparelho
const SEMPRE=false,talvez=()=>{if(SEMPRE||le()!==hoje())abre(true)};
ab.addEventListener('click',fim);addEventListener('keydown',e=>{if(!ab.hidden){if(e.key==='Escape'||e.key==='Enter'||e.key===' ')e.preventDefault();fim()}});
// a troca de tela que o proprio app faz ao abrir nao pula a abertura
const h0=location.hash;addEventListener('hashchange',()=>{if(!ab.hidden&&location.hash!==h0)fim()});
talvez();
}
