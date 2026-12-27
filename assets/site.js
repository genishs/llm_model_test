/* 공개 페이지의 동작. 꺼져 있어도 글·링크·메뉴는 모두 쓸 수 있다. */
(function(){
var d=document,r=d.documentElement,q=function(s,e){return[].slice.call((e||d).querySelectorAll(s))};
r.classList.add('js');
/* #주소가 접힌 곳 안을 가리키면 펴고 그 자리로 */
function reveal(){var h;try{h=decodeURIComponent(location.hash.slice(1))}catch(e){return}var e=h&&d.getElementById(h);if(!e)return;for(var p=e,n=0;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open){p.open=true;n=1}if(n||!reveal.done)e.scrollIntoView()}
q('a[href*="#"]').forEach(function(a){a.addEventListener('click',function(){if(a.hash&&a.hash===location.hash)setTimeout(reveal)})});
addEventListener('hashchange',reveal);
q('.foldall button').forEach(function(b){b.addEventListener('click',function(){q('.fold',b.closest('.folds')).forEach(function(f){f.open=b.value==='1'})})});
var pr=[];addEventListener('beforeprint',function(){pr=q('.fold:not([open])');pr.forEach(function(f){f.open=true})});addEventListener('afterprint',function(){pr.forEach(function(f){f.open=false})});
/* 표: 화면에 들어가면 머리글이 따라오고, 넘치면 표만 옆으로 밀린다 */
function fit(){q('.tw').forEach(function(w){var t=w.firstElementChild;if(!w.clientWidth)return;w.classList.remove('fit','over');var o=t.offsetWidth>w.clientWidth+1;w.classList.add(o?'over':'fit');
if(o){w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label','옆으로 밀어 보는 표')}else['tabindex','role','aria-label'].forEach(function(k){w.removeAttribute(k)})})}
fit();var T;addEventListener('resize',function(){clearTimeout(T);T=setTimeout(fit,120)});q('.fold').forEach(function(f){f.addEventListener('toggle',fit)});
/* 좁은 메뉴 줄: 지금 항목이 보이게 */
q('.r1 ul,.r2 ul').forEach(function(u){var a=q('[aria-current]',u)[0];if(a&&u.scrollWidth>u.clientWidth)u.scrollLeft=a.offsetLeft-u.clientWidth/2+a.offsetWidth/2});
/* 옆 목차: 지금 읽는 곳 */
var L=q('.toc a'),H=L.map(function(a){try{return d.getElementById(decodeURIComponent(a.hash.slice(1)))}catch(e){return null}}),B=-2,bx=d.querySelector('.toc');
function spy(){var c=-1,best=-1e9;H.forEach(function(h,i){if(!h||!h.getClientRects().length&&!h.offsetParent)return;var y=h.getBoundingClientRect().top;if(y<170&&y>=best){best=y;c=i}});
if(c===B)return;B=c;L.forEach(function(a,i){a.classList.toggle('on',i===c);if(i===c)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
q('.toc li').forEach(function(l){l.classList.toggle('in',c>=0&&l.contains(L[c]))});
if(c>=0&&innerWidth>=1200){var a=L[c],t=a.getBoundingClientRect().top-bx.getBoundingClientRect().top;if(t<30||t>bx.clientHeight-60)bx.scrollTop+=t-bx.clientHeight/2}}
if(L.length){var k;addEventListener('scroll',function(){if(!k){k=1;requestAnimationFrame(function(){k=0;spy()})}},{passive:true});spy();L.forEach(function(a){a.addEventListener('click',function(){if(innerWidth<1200)bx.open=false})})}
/* 전시관: 게임 고르기(#tetris 처럼 주소로도) */
var pk=d.querySelector('.pick'),g=d.querySelector('.gg');
if(pk&&g){pk.hidden=false;var st=d.createElement('style');d.head.appendChild(st);
var pick=function(v){q('button',pk).forEach(function(b){b.setAttribute('aria-pressed',b.value===v)});st.textContent=v==='all'?'':'.pick~.gg:not(.pick~h2~.gg) [data-g]:not([data-g="'+v+'"]){display:none}'};
q('button',pk).forEach(function(b){b.addEventListener('click',function(){pick(b.value)})});
var byHash=function(){var h=location.hash.slice(1);if(q('button',pk).some(function(b){return b.value===h}))pick(h);else if(/^m-/.test(h)&&!byHash.s)pick('all');byHash.s=1};
pick(innerWidth<=700?'tetris':'all');byHash();addEventListener('hashchange',byHash)}
if(location.hash)reveal();reveal.done=1;
})();
