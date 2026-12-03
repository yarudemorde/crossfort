/* Presentation-only screen controller. No card rules or persisted game data. */
(function(g){
  'use strict';
  if(new URL(g.location.href).searchParams.get('lanAuthority')==='1'&&g.parent!==g)return;
  var menus=['homeScreen','battleMenuScreen','cpuSetupScreen','startScreen','deckLibraryScreen','deckEditorScreen','catalogScreen','season1Screen','seasonDeckScreen','seasonOutcomeScreen','lanScreen'];
  var all=menus.concat(['gameScreen','seasonStoryScreen']),nodes={},history=[],scrolls=new Map(),current=null,from=null,to=null,direction='forward',busy=false,pending=null,finishMotion=null,intent=null,ready=false;
  var shell=document.createElement('div');shell.id='appShell';
  shell.innerHTML='<div id="appBackdrop" aria-hidden="true"></div><main id="appContent"></main><div id="appBattleVeil" aria-hidden="true"></div>';
  document.body.appendChild(shell);var content=document.getElementById('appContent'),nav=document.getElementById('homeNav'),veil=document.getElementById('appBattleVeil');
  var initial=all.find(function(id){var el=document.getElementById(id);return el&&getComputedStyle(el).display!=='none';})||'homeScreen';
  // A dedicated full-screen scene takes precedence over an initial home fallback.
  ['gameScreen','seasonStoryScreen','lanScreen'].forEach(function(id){var el=document.getElementById(id);if(el&&getComputedStyle(el).display!=='none')initial=id;});
  all.forEach(function(id){var el=document.getElementById(id);if(!el)return;nodes[id]=el;if(menus.indexOf(id)>=0){content.appendChild(el);el.classList.add('appPage');el.setAttribute('tabindex','-1');}});
  shell.appendChild(nav);
  function reduced(){return g.matchMedia&&g.matchMedia('(prefers-reduced-motion: reduce)').matches;}
  function top(){return g.scrollY||document.documentElement.scrollTop||0;}
  function setTop(y){g.scrollTo(0,Math.max(0,y||0));}
  function display(id){return id==='gameScreen'?'grid':id==='seasonStoryScreen'||id==='startScreen'?'flex':'block';}
  function category(id){if(id==='homeScreen')return 'home';if(id==='deckLibraryScreen'||id==='deckEditorScreen')return 'deck';if(id==='catalogScreen')return 'catalog';return 'battle';}
  function updateChrome(id){
    var menu = menus.indexOf(id) >= 0;
    var showNav = menu && id !== 'catalogScreen';
    document.body.classList.toggle('appMenuMode', menu);
    document.body.classList.toggle('appSceneMode', !menu);
    document.body.classList.toggle('appNavVisible', showNav);
    content.hidden = !menu;
    nav.hidden = !showNav;
    nav.style.display = '';
    nav.querySelectorAll('[data-app-nav]').forEach(function(button){var selected=button.getAttribute('data-app-nav')===category(id);button.classList.toggle('active',selected);if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  }
  function flush(){if(!pending)return;var next=pending;pending=null;queueMicrotask(function(){open(next.id,next.prepare,next.options);});}
  function open(id,prepare,options){
    options=Object.assign({},options||{});if(!nodes[id])return false;
    if(!options.direction&&intent)options.direction=intent;intent=null;var key=options.key||id;
    if(busy){
      if(options.passive){pending=null;if(finishMotion)finishMotion(false);}
      else{pending=current&&current.key===key?null:{id:id,prepare:prepare,options:options};return false;}
    }
    var previous=current,prior=previous&&nodes[previous.id];
    if(previous&&previous.key===key&&!options.refresh){if(options.passive&&prepare)prepare({restore:true,direction:'none'});return true;}
    if(g.CFLan&&g.CFLan.beforeNavigate&&!g.CFLan.beforeNavigate(id,options))return false;
    var found=history.findIndex(function(entry){return entry.key===key;}),back=options.direction==='back'||found>=0;
    direction=options.direction||intent||(back?'back':'forward');intent=null;
    var restore=scrolls.has(key),oldTop=top(),oldRect=prior&&prior.getBoundingClientRect();
    if(previous)scrolls.set(previous.key,oldTop);
    if(previous&&previous.id!==id){if(g.closeSeasonDetails)g.closeSeasonDetails();if(g.cancelSeasonCount)g.cancelSeasonCount();}
    // Render first. A failed preparation leaves the visible screen and history intact.
    if(prepare&&prepare({restore:restore,direction:direction})===false)return false;
    if(previous&&previous.key!==key){if(found>=0)history=history.slice(0,found);else history.push(previous);if(history.length>40)history.shift();}
    if(previous&&previous.id!==id){
      if(previous.id==='gameScreen'){
        if(g.cancelHandDrag)g.cancelHandDrag(true);if(g.clearEffectCues)g.clearEffectCues();
        if(id!=='gameScreen'&&g.state&&g.state.matchMode!=='lan'&&!g.state.gameOver){g.cancelBattleRequests(g.state);g.state.generation=++g.battleGenerationCounter;g.state.gameOver=true;g.state.animating=false;}
      }
      document.querySelectorAll('.modal.show,.detailOverlay.show').forEach(function(node){node.classList.remove('show');});
    }
    from=previous&&previous.id;to=id;current={id:id,key:key};
    var target=nodes[id],isMenu=menus.indexOf(id)>=0,animate=ready&&!reduced(),duration=id==='gameScreen'?220:160;
    var oldStyle=prior&&prior.getAttribute('style'),outgoing=animate&&prior&&prior!==target&&menus.indexOf(previous.id)>=0&&isMenu;
    all.forEach(function(other){var node=nodes[other];if(!node)return;node.style.display=other===id?display(id):'none';node.setAttribute('aria-hidden',other===id?'false':'true');node.inert=other!==id;});
    var controls=document.getElementById('controls');if(controls)controls.style.display=id==='gameScreen'?'block':'none';
    target.inert=false;updateChrome(id);setTop(restore?scrolls.get(key):0);
    content.setAttribute('data-current-screen',id);content.setAttribute('data-direction',direction);
    if(!animate){busy=false;to=null;flush();return true;}
    var motions=[],timer,done=false;
    busy=true;content.setAttribute('data-transitioning','true');
    if(outgoing){Object.assign(prior.style,{display:display(previous.id),position:'fixed',left:oldRect.left+'px',top:oldRect.top+'px',width:oldRect.width+'px',height:oldRect.height+'px',maxHeight:'none',margin:'0',overflow:'hidden',zIndex:'2',pointerEvents:'none'});prior.inert=true;
      motions.push(prior.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX('+(direction==='nav'?0:direction==='back'?10:-10)+'px)'}],{duration:duration,easing:'ease-out',fill:'both'}));}
    if(id==='gameScreen'){
      veil.style.display='block';motions.push(veil.animate([{opacity:1},{opacity:0}],{duration:duration,easing:'ease-out',fill:'both'}));
      // Layout-sensitive hand measurements happen after the first board frame.
      requestAnimationFrame(function(){if(current&&current.id==='gameScreen'&&g.renderHand)g.renderHand();});
    }else motions.push(target.animate([{opacity:0,transform:'translateX('+(direction==='nav'||id==='seasonStoryScreen'?0:direction==='back'?-10:10)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:duration,easing:'cubic-bezier(.2,.65,.3,1)',fill:'both'}));
    var complete=function(runQueue){
      if(done)return;done=true;clearTimeout(timer);motions.forEach(function(a){a.onfinish=a.oncancel=null;a.cancel();});
      if(outgoing){if(oldStyle==null)prior.removeAttribute('style');else prior.setAttribute('style',oldStyle);prior.style.display='none';prior.inert=true;}
      veil.style.display='none';busy=false;to=null;if(finishMotion===complete)finishMotion=null;content.removeAttribute('data-transitioning');
      if(runQueue!==false){if(isMenu&&!document.querySelector('.modal.show,.detailOverlay.show,dialog[open]'))target.focus({preventScroll:true});flush();}
    };
    finishMotion=complete;motions[motions.length-1].onfinish=function(){complete(true);};timer=setTimeout(function(){complete(true);},duration+80);
    return true;
  }
  function navigation(name){
    if(name==='shop'){g.showComingSoon('ショップ');return;}
    var routes={home:g.showHome,deck:g.showDeckLibrary,battle:g.showBattleMenu,catalog:g.showCatalog};
    if(routes[name]){intent='nav';routes[name]({direction:'nav',navigation:true});}
  }
  document.addEventListener('click',function(event){var el=event.target.closest&&event.target.closest('.backHome,.battleMenuBack,.deckManagerBack,.catalogBack,.eventBack,#lanHome');if(el)intent='back';},true);
  var images=['assets/home/crossfort-castle.webp','assets/season1/event-fortress.webp','assets/home/battle-cool.webp','assets/home/deck-cool.webp','assets/home/catalog-cool.webp','assets/home/mission-cool.webp','assets/home/match-player.webp','assets/home/match-cpu.webp','assets/home/match-custom.webp'];
  var preload=images.map(function(src){var image=new Image();image.src=src;return image.decode?image.decode().catch(function(){}):Promise.resolve();});
  g.CFAppUI={ready:false,open:open,nav:navigation,whenImagesReady:Promise.all(preload),snapshot:function(){return {current:current&&current.id,from:from,to:to,direction:direction,busy:busy,history:history.map(function(h){return h.key;}),scrolls:Array.from(scrolls.entries())};}};
  open(initial,null,{passive:true});ready=true;g.CFAppUI.ready=true;
})(window);
