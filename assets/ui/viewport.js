/* Presentation geometry only: never scale a DOM ancestor of pointer/effect coordinates. */
(function(g){
  'use strict';
  function layout(width,height,mode,insets){
    insets=insets||{top:0,bottom:0};
    width=Math.max(1,Number(width)||1);height=Math.max(1,Number(height)||1);
    var fluid=width>=601&&mode!=='mobile',battleWidth=mode==='pc'?Math.min(width,1180):width;
    return {fluid:fluid,width:width,height:height,battleWidth:battleWidth,
      battleScale:fluid?Math.max(.25,Math.min((battleWidth-16)/570,(height-insets.top-insets.bottom-12)/818)):1,
      menuScale:fluid?Math.max(1,Math.min(width/1100,height/900)):1};
  }
  var api={layout:layout};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(!g.document)return;
  var root=document.documentElement,queued=false,last='',probe=document.createElement('div');
  probe.setAttribute('aria-hidden','true');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';document.body.appendChild(probe);
  function fullscreenElement(){return document.fullscreenElement||document.webkitFullscreenElement;}
  function syncFullscreen(){
    var button=document.getElementById('fullscreenButton'),status=document.getElementById('fullscreenStatus');if(!button)return;
    var active=!!fullscreenElement(),supported=!!(root.requestFullscreen||root.webkitRequestFullscreen);
    button.textContent=active?'全画面表示を解除':'全画面表示';button.setAttribute('aria-pressed',String(active));button.disabled=!supported;
    if(!supported&&status)status.textContent='このブラウザでは全画面表示を利用できません。ブラウザの表示設定をご利用ください。';
  }
  api.toggleFullscreen=async function(){
    var status=document.getElementById('fullscreenStatus');if(status)status.textContent='';
    try{
      if(fullscreenElement()){var exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)await exit.call(document);}
      else {var enter=root.requestFullscreen||root.webkitRequestFullscreen;if(enter)await enter.call(root);}
    }catch(error){if(status)status.textContent='全画面表示に切り替えられませんでした。ブラウザの表示設定をご確認ください。';}
    syncFullscreen();schedule();
  };
  function update(){
    queued=false;var inset=getComputedStyle(probe),v=g.visualViewport;
    var height=v&&v.scale===1?Math.min(g.innerHeight,v.height):g.innerHeight;
    var result=layout(g.innerWidth,height,root.getAttribute('data-view-mode'),{top:parseFloat(inset.paddingTop)||0,bottom:parseFloat(inset.paddingBottom)||0});
    var key=JSON.stringify(result);if(key===last){syncFullscreen();return;}last=key;
    if(g.cancelHandDrag)g.cancelHandDrag(true);
    root.setAttribute('data-fluid-layout',String(result.fluid));
    root.style.setProperty('--viewport-height',result.height+'px');root.style.setProperty('--battle-width',result.battleWidth+'px');
    root.style.setProperty('--b',result.battleScale+'px');root.style.setProperty('--m',result.menuScale+'px');
    // Re-measure the hand and long names after CSS has applied. Rectangles remain viewport pixels.
    requestAnimationFrame(function(){if(g.state&&g.renderHand&&document.body.classList.contains('battleActive'))g.renderHand();g.dispatchEvent(new Event('crossfort:layout'));});
    syncFullscreen();
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(update);}}
  api.refresh=schedule;g.CFViewport=api;
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-view-mode']});
  g.addEventListener('resize',schedule);if(g.visualViewport)g.visualViewport.addEventListener('resize',schedule);
  ['fullscreenchange','webkitfullscreenchange'].forEach(function(name){document.addEventListener(name,function(){syncFullscreen();schedule();});});
  update();
})(typeof window==='undefined'?globalThis:window);
