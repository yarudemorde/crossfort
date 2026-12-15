/* Presentation geometry only: never scale a DOM ancestor of pointer/effect coordinates. */
(function(g){
  'use strict';
  function layout(width,height,mode,insets){
    insets=insets||{top:0,bottom:0};
    width=Math.max(1,Number(width)||1);height=Math.max(1,Number(height)||1);
    var fluid=width>=601&&mode!=='mobile';
    var safeWidth=width-(insets.left||0)-(insets.right||0);
    var safeHeight=height-(insets.top||0)-(insets.bottom||0);
    var dialogWidth=mode==='pc'?Math.min(width,1180):width;
    return {fluid:fluid,width:width,height:height,
      dialogScale:fluid?Math.max(.25,Math.min((dialogWidth-16)/570,(safeHeight-12)/818)):1,
      landscapeScale:Math.max(.28,Math.min(safeWidth/1150,safeHeight/730)),
      menuScale:fluid?Math.max(1,Math.min(width/1100,height/900)):1};
  }
  var api={layout:layout};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(!g.document)return;
  var root=document.documentElement,queued=false,last='',probe=document.createElement('div');
  probe.setAttribute('aria-hidden','true');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';document.body.appendChild(probe);
  var rotation=document.getElementById('battleRotation');
  var exitRotation=document.getElementById('cancelBattleRotation');
  var inputSurfaces=['gameScreen','appShell','detailOverlay','infoModal','pickerModal','resultModal'];
  var blocked=new Set(),pendingStart=null,previousFocus=null;
  function isLandscape(){return g.innerWidth>=g.innerHeight;}
  function syncRotation(){
    if(!rotation)return;
    var active=document.body.classList.contains('battleActive');
    var landscape=isLandscape();
    var shown=!landscape&&(active||!!pendingStart);
    if(shown){
      if(rotation.hidden)previousFocus=document.activeElement;
      rotation.hidden=false;
      exitRotation.hidden=!pendingStart;
      inputSurfaces.forEach(function(id){
        var el=document.getElementById(id);
        if(el&&!el.inert){el.inert=true;blocked.add(el);}
      });
      if(!rotation.contains(document.activeElement))(pendingStart?exitRotation:rotation).focus({preventScroll:true});
    }else if(!rotation.hidden){
      rotation.hidden=true;
      blocked.forEach(function(el){el.inert=false;});blocked.clear();
      if(previousFocus&&previousFocus.isConnected)previousFocus.focus({preventScroll:true});
      previousFocus=null;
    }
    if(landscape&&pendingStart){
      var start=pendingStart;pendingStart=null;start();
    }
  }
  api.isLandscape=isLandscape;
  api.deferBattleStart=function(start){
    if(!rotation||isLandscape())return false;
    pendingStart=start;syncRotation();return true;
  };
  if(exitRotation)exitRotation.addEventListener('click',function(){
    pendingStart=null;syncRotation();
  });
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
    var result=layout(g.innerWidth,height,root.getAttribute('data-view-mode'),{
      top:parseFloat(inset.paddingTop)||0,bottom:parseFloat(inset.paddingBottom)||0,
      left:parseFloat(inset.paddingLeft)||0,right:parseFloat(inset.paddingRight)||0
    });
    syncRotation();
    var key=JSON.stringify(result);if(key===last){syncFullscreen();return;}last=key;
    if(g.cancelHandDrag)g.cancelHandDrag(true);
    root.setAttribute('data-fluid-layout',String(result.fluid));
    root.style.setProperty('--viewport-height',result.height+'px');
    root.style.setProperty('--b',result.dialogScale+'px');root.style.setProperty('--battle-scale',result.landscapeScale+'px');root.style.setProperty('--m',result.menuScale+'px');
    // Re-measure the hand and long names after CSS has applied. Rectangles remain viewport pixels.
    requestAnimationFrame(function(){if(g.state&&g.renderHand&&document.body.classList.contains('battleActive'))g.renderHand();g.dispatchEvent(new Event('crossfort:layout'));});
    syncFullscreen();
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(update);}}
  api.refresh=schedule;g.CFViewport=api;
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-view-mode']});
  new MutationObserver(syncRotation).observe(document.body,{attributes:true,attributeFilter:['class']});
  g.addEventListener('resize',schedule);
  if(g.screen&&g.screen.orientation&&g.screen.orientation.addEventListener)g.screen.orientation.addEventListener('change',schedule);
  if(g.visualViewport)g.visualViewport.addEventListener('resize',schedule);
  ['fullscreenchange','webkitfullscreenchange'].forEach(function(name){document.addEventListener(name,function(){syncFullscreen();schedule();});});
  update();
})(typeof window==='undefined'?globalThis:window);
