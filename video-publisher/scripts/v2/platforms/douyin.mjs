const douyinTitle = pkg.platformTitle.douyin;
const douyinDescription = pkg.douyinDescription;
const douyinTopics = pkg.douyinTopics;
const douyinCustomCover = pkg.cover?.uploadCustomCover === true;
const douyinCoverAssets = [
  { slot: 'portrait', ratio: '3:4', path: String(pkg.cover?.vertical3x4Path || '') },
  { slot: 'landscape', ratio: '4:3', path: String(pkg.cover?.horizontal4x3Path || '') },
];

async function inspectDouyin() {
  const state = await js(String.raw`((expectedTitle, expectedDescription, requestedTopics) => {
    const compact = value => String(value || '').replace(/\s+/g, ' ').trim()
    const visible = el => {
      if (!el) return false
      const r=el.getBoundingClientRect(),s=getComputedStyle(el)
      return r.width>4&&r.height>4&&s.display!=='none'&&s.visibility!=='hidden'
    }
    const text = compact(document.body.innerText || '')
    const titleInput = [...document.querySelectorAll('input')].find(el => (el.placeholder || '').includes('作品标题'))
    const title = String(titleInput?.value || '').trim()
    const editables = [...document.querySelectorAll('[contenteditable="true"], [contenteditable=""]')]
      .filter(visible)
      .map(el => {
        let context=''; let parent=el.parentElement
        for(let i=0;parent&&i<5;i+=1){context+=' '+compact(parent.innerText||parent.textContent||'');parent=parent.parentElement}
        const r=el.getBoundingClientRect(); return {el,context,area:r.width*r.height,cls:String(el.className||'')}
      })
      .sort((a,b)=>Number(/作品描述|#添加话题|@好友/.test(b.context))-Number(/作品描述|#添加话题|@好友/.test(a.context))||b.area-a.area)
    const editor = editables[0]?.el || null
    const editorText = compact(editor?.innerText || editor?.textContent || '').replace(/\u200b/g,'').trim()
    const scope = editor || document
    const normalizeTopic=value=>String(value||'').replace(/^#/,'').replace(/\s+/g,'').toLowerCase()
    const entityNames = [...scope.querySelectorAll('[data-mention="#"], [data-mention="activity"]')]
      .map(el=>normalizeTopic(compact(el.innerText||el.textContent||'')))
      .filter(Boolean)
    const escapeRegExp=value=>String(value).replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
    const tokenCounts=Object.fromEntries(requestedTopics.map(tag=>[tag,entityNames.filter(name=>name===normalizeTopic(tag)).length]))
    const selected = requestedTopics.filter(tag=>tokenCounts[tag]===1)
    const duplicates = requestedTopics.filter(tag=>tokenCounts[tag]>1)
    const requestedNormalized = requestedTopics.map(normalizeTopic)
    const unexpected = [...new Set(entityNames.filter(name=>!requestedNormalized.includes(name)))]
    const clone = editor?.cloneNode(true)
    clone?.querySelectorAll('[data-mention], [data-fake-text], [class*="mention"], [class*="topic"], [class*="hash"]').forEach(el=>el.remove())
    let proseRaw=String(clone?.innerText||clone?.textContent||'').replace(/\u200b/g,' ')
    const plainNormalized=proseRaw.replace(/\s+/g,'').toLowerCase()
    const plainResidue=requestedTopics.filter(tag=>plainNormalized.includes('#'+normalizeTopic(tag)))
    for(const tag of requestedTopics){for(const form of [...new Set([String(tag),String(tag).replace(/\s+/g,'')])])proseRaw=proseRaw.replace(new RegExp('(?:^|\\s)#'+escapeRegExp(form)+'(?=$|\\s)','gi'),' ')}
    const prose = compact(proseRaw)
    const expectedProse = compact(expectedDescription)
    const uploadSucceeded = /上传成功|重新上传/.test(text) && /作品描述|基础信息/.test(text)
    const uploading = /上传过程中|取消上传|上传剩余时间|已上传：|上传速度|当前速度/.test(text) && !/上传成功/.test(text)
    const uploadFailed = /上传失败|网络错误|重新上传失败/.test(text)
    const loginRequired = /扫码登录|请登录|登录后|安全验证|验证码/.test(text) && !/创作中心|内容管理/.test(text)
    const resumeDialog = /你还有上次未发布的视频|是否继续编辑/.test(text)
    const identityEmpty = !title && !editorText
    const knownMisroutedInput = title === String(expectedTitle + expectedDescription).slice(0, 30)
    const identityMatches = title === expectedTitle || editorText.includes(expectedProse) || identityEmpty || knownMisroutedInput
    const toutiaoLabel = [...document.querySelectorAll('div,span')]
      .map(el=>({el,text:compact(el.innerText||el.textContent||''),r:el.getBoundingClientRect()}))
      .filter(item=>item.text==='今日头条'&&item.r.width>20&&item.r.height>12)
      .sort((a,b)=>(a.r.width*a.r.height)-(b.r.width*b.r.height))[0]?.el
    let syncRow=toutiaoLabel
    while(syncRow&&!syncRow.querySelector('[role="switch"],input[type="checkbox"],[class*="semi-switch"]'))syncRow=syncRow.parentElement
    const sync=syncRow?.querySelector('input[role="switch"],input[type="checkbox"],[role="switch"],[class*="semi-switch"]')
    const syncOn=Boolean(sync&&(sync.checked===true||sync.getAttribute('aria-checked')==='true'||/checked|active|open|\bon\b/i.test(String(sync.className||''))))
    const syncRadios=[...document.querySelectorAll('label')].map(el=>({text:compact(el.innerText||el.textContent||''),input:el.querySelector('input.radio-native-p6VBGt,input[type="checkbox"]')})).filter(item=>/^(不同时发布|同时发布到)/.test(item.text))
    const noSyncChecked=Boolean(syncRadios.find(item=>item.text.startsWith('不同时发布'))?.input?.checked)
    const simultaneousChecked=Boolean(syncRadios.find(item=>item.text.startsWith('同时发布到'))?.input?.checked)
    const publishSettingsVisible=/发布设置|谁可以看|保存权限/.test(text)
    const topicControlReady=[...document.querySelectorAll('button,[role="button"],div,span')]
      .some(el=>visible(el)&&compact(el.innerText||el.textContent||'')==='#添加话题')
    const earlyMutationReady=visible(titleInput)&&visible(editor)&&topicControlReady&&(syncRadios.length>0||publishSettingsVisible)&&(uploading||uploadSucceeded)
    const coverUrls = {}
    for (const [slot,re] of [['landscape',/横封面\s*4\s*:\s*3|横封面4:3/],['portrait',/竖封面\s*3\s*:\s*4|竖封面3:4/]]) {
      const card=[...document.querySelectorAll('.coverControl-CjlzqC')].find(el=>re.test(compact(el.innerText||el.textContent||'')))
      const urls=[...(card?.querySelectorAll('img')||[])].map(img=>img.src).filter(src=>/blob:|douyinpic|pstatp|tos-cn|creator-media/.test(src))
      for(const el of [card,...(card?[...card.querySelectorAll('*')]:[])]){const bg=el?getComputedStyle(el).backgroundImage:'';const match=bg.match(/^url\(["']?(.*?)["']?\)$/);if(match&&/blob:|douyinpic|pstatp|tos-cn|creator-media/.test(match[1]))urls.push(match[1])}
      coverUrls[slot]=[...new Set(urls)]
    }
    const dialogs=[...document.querySelectorAll('[role="dialog"],.semi-modal,[class*="modal-mask"],[class*="dialog-mask"]')]
      .map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {text:compact(el.innerText||el.textContent||'').slice(0,500),cls:String(el.className||''),w:r.width,h:r.height,display:s.display,visibility:s.visibility,opacity:s.opacity}})
      .filter(item=>item.w>20&&item.h>20&&item.display!=='none'&&item.visibility!=='hidden'&&!/animate-hide|leave-active/.test(item.cls))
    return {text:text.slice(0,2800),title,editorText,prose,selected,plainResidue,duplicates,unexpected,tokenCounts,uploadSucceeded,uploading,uploadFailed,loginRequired,resumeDialog,identityMatches,identityEmpty,knownMisroutedInput,syncOn,syncFound:Boolean(sync),syncRadiosFound:syncRadios.length>0,publishSettingsVisible,noSyncChecked,simultaneousChecked,topicControlReady,earlyMutationReady,titleInputReady:visible(titleInput),editorReady:visible(editor),settingsReady:syncRadios.length>0||publishSettingsVisible,coverUrls,dialogs}
  })(${JSON.stringify(douyinTitle)}, ${JSON.stringify(douyinDescription)}, ${JSON.stringify(douyinTopics)})`);
  const buttons = await inspectFinalButtons(/^发布$/);
  const finalButton = buttons.find(button=>button.buttonish) || buttons[0] || null;
  const receipt = expectedReceipts.cover || null;
  const expectedBySlot = Object.fromEntries(douyinCoverAssets.map(asset=>[asset.slot,asset]));
  const coverReceiptOk = douyinCustomCover && receipt && ['portrait','landscape'].every(slot => {
    const item=receipt.slots?.[slot]; const expected=expectedBySlot[slot];
    return item?.assetPath===expected.path && item?.ratio===expected.ratio && item?.afterUrl && (state.coverUrls[slot]||[]).includes(item.afterUrl);
  }) && receipt.slots.portrait.afterUrl!==receipt.slots.landscape.afterUrl;
  const defaultCoverOk = !douyinCustomCover && ['portrait','landscape'].some(slot=>(state.coverUrls[slot]||[]).length>0 || /选择封面|设置封面/.test(state.text));
  return {
    gates: {
      authenticated: state.loginRequired ? failedGate({loginRequired:true}) : okGate({url:PLATFORM_URLS.douyin}),
      draftIdentity: state.identityMatches ? okGate({empty:state.identityEmpty,title:state.title,recovery:state.knownMisroutedInput?'known_title_body_input_misroute':null}) : failedGate({foreign:true,title:state.title,editorText:state.editorText}),
      video: state.uploadSucceeded && !state.uploading && !state.uploadFailed ? okGate({stable:true}) : failedGate({uploaded:state.uploadSucceeded,uploading:state.uploading,failed:state.uploadFailed,resumeDialog:state.resumeDialog}),
      title: state.title===douyinTitle ? okGate({expected:douyinTitle,actual:state.title}) : failedGate({expected:douyinTitle,actual:state.title}),
      description: state.prose===compactText(douyinDescription) ? okGate({expected:douyinDescription,actual:state.prose}) : failedGate({expected:douyinDescription,actual:state.prose,editorText:state.editorText}),
      tags: state.selected.length===douyinTopics.length&&!state.plainResidue.length&&!state.duplicates.length&&!state.unexpected.length ? okGate({requested:douyinTopics,selected:state.selected,tokenCounts:state.tokenCounts}) : failedGate({requested:douyinTopics,selected:state.selected,plainResidue:state.plainResidue,duplicates:state.duplicates,unexpected:state.unexpected,tokenCounts:state.tokenCounts,editorText:state.editorText}),
      settings: (state.noSyncChecked||(!state.syncRadiosFound&&state.publishSettingsVisible))&&!state.syncOn&&!state.simultaneousChecked ? okGate({simultaneousPublish:false,toutiaoSync:false,syncControlsAbsent:!state.syncRadiosFound}) : failedGate({simultaneousPublish:state.simultaneousChecked,noSyncChecked:state.noSyncChecked,toutiaoSync:state.syncOn,syncFound:state.syncFound}),
      cover: coverReceiptOk||defaultCoverOk ? okGate({custom:douyinCustomCover,urls:state.coverUrls,receipt}) : failedGate({custom:douyinCustomCover,urls:state.coverUrls,receipt,reason:douyinCustomCover&&!receipt?'custom cover receipt missing':'cover not verified'}),
      noBlockingDialog: state.dialogs.length===0 ? okGate({active:[]}) : failedGate({active:state.dialogs}),
      finalButton: finalButton&&!finalButton.disabled ? okGate(finalButton) : failedGate({buttons}),
    },
    evidence:{
      pageSample:state.text,
      earlyMutation:{
        ready:state.earlyMutationReady,
        uploading:state.uploading,
        uploadComplete:state.uploadSucceeded&&!state.uploading&&!state.uploadFailed,
        titleReady:state.titleInputReady,
        editorReady:state.editorReady,
        topicControlReady:state.topicControlReady,
        settingsReady:state.settingsReady,
      },
    },
  };
}

async function discardDouyinResumeDialog(before) {
  if (!before.gates.video.evidence?.resumeDialog) return { ok: true, skipped: true };
  const point=await js(String.raw`(() => {const c=v=>String(v||'').replace(/\s+/g,' ').trim();const item=[...document.querySelectorAll('button,[role="button"],div,span')].map(el=>({el,text:c(el.innerText||el.textContent||''),r:el.getBoundingClientRect()})).filter(x=>x.text==='放弃'&&x.r.width>12&&x.r.height>=8&&x.r.width<160&&x.r.height<70).sort((a,b)=>a.r.width*a.r.height-b.r.width*b.r.height)[0];if(!item)return null;const r=item.r;return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  if (!point) return { ok: false, reason: 'douyin discard button missing' };
  try {
    await click([point.x,point.y],{label:'discard stale douyin upload'});
  } catch (error) {
    return { ok: false, reason: String(error?.message || error) };
  }
  await wait(1.5);
  return { ok: true, changed: true };
}

async function exposeDouyinVideoInput() {
  return await js(String.raw`(() => { const input=[...document.querySelectorAll('input[type=file]')].find(el=>/video|\.mp4|\.mov|\.mkv|\.flv/i.test(el.accept||'')); if(!input)return {ok:false,reason:'douyin video input missing'}; input.value=''; input.id='vp2-douyin-video'; return {ok:true,selector:'#vp2-douyin-video'} })()`);
}

async function waitDouyinEarlyMutationReady(mode) {
  let current = await inspectDouyin();
  for (let attempt=0; attempt<30; attempt+=1) {
    if (current.gates.video.ok) {
      return {...current,actions:{upload:{mode,stage:'complete',earlyMutationReady:false}}};
    }
    const video=current.gates.video.evidence||{};
    if (video.failed===true&&!video.uploading) {
      return {...current,actions:{upload:{mode,stage:'explicit_failure',earlyMutationReady:false}},blocker:typedBlocker('PLATFORM_REJECTED_ASSET','抖音在上传启动阶段明确显示失败',{retryable:true,evidence:video})};
    }
    if (video.uploading===true&&current.evidence?.earlyMutation?.ready===true) {
      return {...current,actions:{upload:{mode,stage:'editable_uploading',earlyMutationReady:true}}};
    }
    await wait(1);
    current=await inspectDouyin();
  }
  const video=current.gates.video.evidence||{};
  const early=current.evidence?.earlyMutation||{};
  const blocker=video.uploading===true
    ? typedBlocker('SELECTOR_DRIFT','抖音视频已开始上传，但提前填写所需编辑控件没有在等待窗口内全部出现',{retryable:true,evidence:{video,early}})
    : typedBlocker('UPLOAD_NOT_STARTED','抖音文件注入后没有出现上传进度或已完成证据',{retryable:true,evidence:{video,early}});
  return {...current,actions:{upload:{mode,stage:'not_editable',earlyMutationReady:false}},blocker};
}

async function startDouyinUpload() {
  let before=await inspectDouyin();
  if(before.gates.video.ok)return {...before,actions:{upload:{mode:'already_ready',stage:'complete',earlyMutationReady:false}}};
  if(!before.gates.draftIdentity.ok)return {...before,blocker:typedBlocker('FOREIGN_DRAFT','抖音当前编辑器属于其他视频草稿',{evidence:before.gates.draftIdentity.evidence})};
  if(before.gates.video.evidence?.uploading===true)return await waitDouyinEarlyMutationReady('resume_existing');
  const discarded=await discardDouyinResumeDialog(before);
  if(!discarded.ok)return {...before,blocker:typedBlocker('SELECTOR_DRIFT',discarded.reason)};
  if(discarded.changed)before=await inspectDouyin();
  const exposed=await exposeDouyinVideoInput();
  if(!exposed.ok)return {...before,blocker:typedBlocker('SELECTOR_DRIFT',exposed.reason)};
  try {
    await uploadFile(exposed.selector,videoPath);
  } catch (error) {
    return {...before,blocker:typedBlocker('UPLOAD_NOT_STARTED',String(error?.message||error),{retryable:true})};
  }
  return await waitDouyinEarlyMutationReady('injected');
}

async function waitExistingDouyinUpload() {
  let stableSince=0;
  for(let i=0;i<180;i+=1){
    await wait(5);
    const current=await inspectDouyin();
    const video=current.gates.video.evidence||{};
    if(current.gates.video.ok){
      if(!stableSince)stableSince=Date.now();
      if(Date.now()-stableSince>=10000)return {...current,actions:{upload:{mode:'resume_existing'}}};
    }else stableSince=0;
    if(video.failed===true&&!video.uploading){
      return {...current,actions:{upload:{mode:'resume_existing',result:'explicit_failure'}},blocker:typedBlocker('PLATFORM_REJECTED_ASSET','抖音恢复中的视频明确显示上传失败',{retryable:true,evidence:video})};
    }
  }
  const after=await inspectDouyin();
  return {...after,actions:{upload:{mode:'resume_existing'}},blocker:typedBlocker('UPLOAD_STALLED','抖音恢复中的视频没有在等待窗口内稳定完成',{retryable:true,evidence:after.gates.video.evidence})};
}

async function uploadDouyin() {
  let before=await inspectDouyin();
  if(before.gates.video.ok)return {...before,actions:{upload:{mode:'already_ready'}}};
  if(!before.gates.draftIdentity.ok)return {...before,blocker:typedBlocker('FOREIGN_DRAFT','抖音当前编辑器属于其他视频草稿',{evidence:before.gates.draftIdentity.evidence})};
  if(before.gates.video.evidence?.uploading===true)return await waitExistingDouyinUpload();
  const discarded=await discardDouyinResumeDialog(before);
  if(!discarded.ok)return {...before,blocker:typedBlocker('SELECTOR_DRIFT',discarded.reason)};
  if(discarded.changed)before=await inspectDouyin();
  const attempts=[];
  for(let attempt=1;attempt<=2;attempt+=1){
    const exposed=await exposeDouyinVideoInput();
    if(!exposed.ok)return {...before,blocker:typedBlocker('SELECTOR_DRIFT',exposed.reason)};
    try{await uploadFile(exposed.selector,videoPath);}catch(error){return {...before,blocker:typedBlocker('UPLOAD_NOT_STARTED',String(error?.message||error),{retryable:true,evidence:{attempt}})};}
    let stableSince=0;
    let activityObserved=false;
    let current=before;
    for(let i=0;i<180;i+=1){
      await wait(5);
      current=await inspectDouyin();
      const video=current.gates.video.evidence||{};
      if(video.uploading||video.failed!==true)activityObserved=true;
      if(current.gates.video.ok){
        if(!stableSince)stableSince=Date.now();
        if(Date.now()-stableSince>=10000)return {...current,actions:{upload:{mode:'injected'},uploadAttempts:attempts.concat({attempt,result:'ready'})}};
      }else stableSince=0;
      if(video.failed===true&&!video.uploading&&(activityObserved||i>=5)){
        attempts.push({attempt,result:'explicit_failure',evidence:video});
        break;
      }
    }
    const after=await inspectDouyin();
    if(after.gates.video.ok)return {...after,actions:{upload:{mode:'injected'},uploadAttempts:attempts.concat({attempt,result:'ready'})}};
    const video=after.gates.video.evidence||{};
    if(video.failed===true&&attempt<2){await wait(2);before=after;continue;}
    const blocker=video.failed===true
      ? typedBlocker('PLATFORM_REJECTED_ASSET','抖音明确显示视频上传失败，已完成一次有界重试',{retryable:true,evidence:{attempts,video}})
      : typedBlocker('UPLOAD_STALLED','抖音视频没有在等待窗口内稳定完成',{retryable:true,evidence:{attempts,video}});
    return {...after,actions:{upload:{mode:'injected'},uploadAttempts:attempts},blocker};
  }
  const after=await inspectDouyin();
  return {...after,blocker:typedBlocker('UPLOAD_STALLED','抖音视频重试后仍未稳定完成',{retryable:true,evidence:after.gates.video.evidence})};
}

async function setDouyinTitle() {
  const selector='input[placeholder*="作品标题"]';
  const before=await js(String.raw`((selector) => {const el=document.querySelector(selector);if(!el)return null;el.scrollIntoView({block:'center',inline:'center'});return el.value})(${JSON.stringify(selector)})`);
  if(before===null)return {ok:false,reason:'douyin title input missing'};
  let after=before;
  for(let attempt=1;attempt<=3&&after!==douyinTitle;attempt+=1){
    const exposed=await js(String.raw`((selector) => {const el=document.querySelector(selector);if(!el)return {ok:false};el.id='vp2-douyin-title';el.scrollIntoView({block:'center',inline:'center'});return {ok:true,selector:'#vp2-douyin-title'}})(${JSON.stringify(selector)})`);
    if(!exposed.ok)return {ok:false,reason:'douyin title input missing during retry'};
    try{await click(exposed.selector,{label:'focus douyin title'})}catch(error){return {ok:false,reason:String(error?.message||error)}}
    const selected=await js(String.raw`((selector) => {const el=document.querySelector(selector);if(!el)return {ok:false};el.focus();el.select();return {ok:el.selectionStart===0&&el.selectionEnd===el.value.length,start:el.selectionStart,end:el.selectionEnd,length:el.value.length}})(${JSON.stringify(selector)})`);
    if(!selected.ok)continue;
    await pressKey('Backspace').catch(()=>{});
    await wait(.25);
    const cleared=await js(String.raw`((selector) => (document.querySelector(selector)?.value||'')==='')(${JSON.stringify(selector)})`);
    if(!cleared)continue;
    await cdp('Input.insertText',{text:douyinTitle});
    await wait(.5);
    await js(String.raw`((selector) => {document.querySelector(selector)?.blur();return true})(${JSON.stringify(selector)})`);await wait(.7);
    after=await js(String.raw`((selector) => document.querySelector(selector)?.value||'')(${JSON.stringify(selector)})`);
  }
  return after===douyinTitle?{ok:true,before,value:after}:{ok:false,reason:'douyin title input did not persist exact value after bounded retries',expected:douyinTitle,actual:after};
}

async function locateDouyinEditor() {
  return await js(String.raw`(() => {
    const compact=v=>String(v||'').replace(/\s+/g,' ').trim();const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>180&&r.height>50&&s.display!=='none'&&s.visibility!=='hidden'}
    const rows=[...document.querySelectorAll('[contenteditable="true"],[contenteditable=""]')].map(el=>{const r=el.getBoundingClientRect();let p=el.parentElement,context='';for(let i=0;p&&i<5;i+=1){context+=' '+compact(p.innerText||p.textContent||'');p=p.parentElement}return {el,r,context,cls:String(el.className||'')}}).filter(item=>visible(item.el)&&!item.el.closest('[role="dialog"],[class*="modal"],[class*="dialog"]')).sort((a,b)=>Number(/作品描述|#添加话题|@好友/.test(b.context))-Number(/作品描述|#添加话题|@好友/.test(a.context))||Number(/editor|zone|ace/.test(b.cls))-Number(/editor|zone|ace/.test(a.cls))||b.r.width*b.r.height-a.r.width*a.r.height)
    const item=rows[0];if(!item)return {ok:false,reason:'douyin description editor missing'};item.el.id='vp2-douyin-editor';item.el.scrollIntoView({block:'center',inline:'center'});return {ok:true,selector:'#vp2-douyin-editor',text:item.el.innerText||item.el.textContent||'',className:item.cls,point:{x:item.r.left+Math.min(24,item.r.width/4),y:item.r.top+Math.min(24,item.r.height/3)}}
  })()`);
}

async function focusDouyinEditorEnd() {
  const located=await locateDouyinEditor();
  if(!located.ok)return located;
  const endpoint=await js(String.raw`(() => {
    const editor=document.querySelector('#vp2-douyin-editor');if(!editor)return {ok:false,reason:'douyin editor lost'}
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,last=null;while((node=walker.nextNode())){if(String(node.nodeValue||'').length)last=node}
    const er=editor.getBoundingClientRect();if(!last)return {ok:true,point:{x:er.left+12,y:er.top+20}}
    const range=document.createRange();range.setStart(last,Math.max(0,last.nodeValue.length-1));range.setEnd(last,last.nodeValue.length);const rect=range.getBoundingClientRect();
    return {ok:true,point:{x:Math.min(er.right-6,Math.max(er.left+6,rect.right+2)),y:Math.min(er.bottom-6,Math.max(er.top+6,rect.top+rect.height/2))}}
  })()`);
  if(!endpoint.ok)return endpoint;
  try{await click([endpoint.point.x,endpoint.point.y],{label:'focus douyin body end'})}catch(error){return {ok:false,reason:String(error?.message||error)}}
  const focused=await js(String.raw`(() => {const editor=document.querySelector('#vp2-douyin-editor');if(!editor)return{ok:false,reason:'douyin editor lost before focus confirmation'};editor.focus();const selection=window.getSelection(),range=document.createRange();range.selectNodeContents(editor);range.collapse(false);selection.removeAllRanges();selection.addRange(range);const active=document.activeElement;return{ok:active===editor||editor.contains(active),activeTag:active?.tagName||'',activeId:active?.id||''}})()`);
  await wait(.2);
  return focused.ok?{ok:true,point:endpoint.point,focus:focused}:{ok:false,reason:'douyin description editor did not retain focus',evidence:focused};
}

async function clearAndFillDouyinBody() {
  let located=await locateDouyinEditor();if(!located.ok)return located;
  for(let attempt=0;attempt<3;attempt+=1){
    try{await click([located.point.x,located.point.y],{label:'focus douyin body'})}catch(error){return {ok:false,reason:String(error?.message||error)}}
    const selected=await js(String.raw`(() => {const editor=document.querySelector('#vp2-douyin-editor');if(!editor)return{ok:false,reason:'douyin editor lost while selecting body'};editor.focus();const selection=window.getSelection(),range=document.createRange();range.selectNodeContents(editor);selection.removeAllRanges();selection.addRange(range);const active=document.activeElement;return{ok:active===editor||editor.contains(active),activeTag:active?.tagName||'',activeId:active?.id||''}})()`);
    if(!selected.ok)return {ok:false,reason:'douyin description editor did not retain selection focus',evidence:selected};
    // A DOM range alone is not always adopted by the editor model: with a multi-line body the
    // following Backspace removed a single character at the click caret instead of the selection.
    // Issue the native select-all editing command as well and let the selection settle first.
    await cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,commands:['selectAll']}).catch(()=>{});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65}).catch(()=>{});
    await wait(.35);
    await pressKey('Backspace').catch(()=>{});await wait(.7);
    located=await locateDouyinEditor();if(!String(located.text||'').replace(/[\s\u200b]/g,''))break;
  }
  const cleared=await locateDouyinEditor();if(String(cleared.text||'').replace(/[\s\u200b]/g,''))return {ok:false,reason:'douyin description editor did not clear',text:cleared.text};
  if(douyinDescription){const focused=await focusDouyinEditorEnd();if(!focused.ok)return focused;await cdp('Input.insertText',{text:douyinDescription});await wait(1);}
  const after=await locateDouyinEditor();const ok=String(after.text||'').replace(/[\s\u200b]/g,'')===String(douyinDescription||'').replace(/[\s\u200b]/g,'');return ok?{ok:true,text:after.text}:{ok:false,reason:'douyin description did not persist exact value',expected:douyinDescription,actual:after.text};
}

const normalizeDouyinTopic = value => String(value || '').replace(/^#/, '').replace(/\s+/g, '').toLowerCase();

async function inspectDouyinTrailingPlainText() {
  await locateDouyinEditor();
  return await js(String.raw`((expectedDescription) => {
    const editor=document.querySelector('#vp2-douyin-editor');if(!editor)return {ok:false,reason:'douyin editor missing during tail inspection'}
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,lastPlain=null
    while((node=walker.nextNode())){if(!node.parentElement?.closest('[data-mention], [contenteditable="false"]')&&String(node.nodeValue||'').replace(/\u200b/g,'').length)lastPlain=node}
    let value=String(lastPlain?.nodeValue||'').replace(/\u200b/g,'')
    // A multi-line description is rendered as one text node per line, so the tail node
    // starts with only the last line. Isolate the topic query from that line as well.
    const descriptionLines=String(expectedDescription||'').split('\n').map(line=>line.trim()).filter(Boolean)
    const lastDescriptionLine=descriptionLines.length>1?descriptionLines[descriptionLines.length-1]:''
    if(expectedDescription&&value.startsWith(expectedDescription))value=value.slice(expectedDescription.length)
    else if(lastDescriptionLine&&value.startsWith(lastDescriptionLine))value=value.slice(lastDescriptionLine.length)
    const entities=[...editor.querySelectorAll('[data-mention="#"], [data-mention="activity"]')].map(el=>String(el.innerText||el.textContent||'').replace(/[\s\u200b\u00a0]+/g,'').replace(/^#/,'').toLowerCase()).filter(Boolean)
    return {ok:true,value,trimmed:value.trim(),entities,editorText:String(editor.innerText||editor.textContent||'')}
  })(${JSON.stringify(douyinDescription)})`);
}

async function removeDouyinTrailingTopicQuery(tag, expectedCommitted = []) {
  const expected='#'+String(tag).replace(/\s+/g,'').toLowerCase();
  const before=await inspectDouyinTrailingPlainText();
  if(!before.ok)return before;
  const initial=String(before.trimmed||'').toLowerCase();
  if(!initial){
    const after=await inspectDouyin();
    const selected=after.gates.tags.evidence?.selected||[];
    const entitiesUnchanged=selected.length===expectedCommitted.length&&selected.every((value,index)=>normalizeDouyinTopic(value)===normalizeDouyinTopic(expectedCommitted[index]));
    return after.gates.description.ok&&entitiesUnchanged
      ? {ok:true,alreadyClean:true,before}
      : {ok:false,reason:'douyin empty topic tail did not preserve exact prose and committed entities',description:after.gates.description.evidence,selected,expectedCommitted};
  }
  if(!initial.startsWith('#')||!expected.startsWith(initial))return {ok:false,reason:'douyin trailing text is not a provable prefix of the failed topic query',expected,actual:before.trimmed,evidence:before};
  const focused=await focusDouyinEditorEnd();if(!focused.ok)return focused;
  const snapshots=[];
  for(let attempt=0;attempt<expected.length+4;attempt+=1){
    const current=await inspectDouyinTrailingPlainText();
    if(!current.ok)return current;
    snapshots.push(current.trimmed);
    const tail=String(current.trimmed||'').toLowerCase();
    if(!tail||!tail.startsWith('#'))break;
    if(!expected.startsWith(tail))return {ok:false,reason:'douyin failed-topic tail changed into an unsafe value during cleanup',expected,actual:current.trimmed,snapshots};
    await pressKey('Backspace').catch(()=>{});await wait(.18);
  }
  const after=await inspectDouyin();
  const selected=after.gates.tags.evidence?.selected||[];
  const entitiesUnchanged=selected.length===expectedCommitted.length&&selected.every((value,index)=>normalizeDouyinTopic(value)===normalizeDouyinTopic(expectedCommitted[index]));
  const tail=await inspectDouyinTrailingPlainText();
  const clean=!String(tail.trimmed||'').startsWith('#');
  return clean&&entitiesUnchanged&&after.gates.description.ok
    ? {ok:true,before,after:tail,snapshots}
    : {ok:false,reason:'douyin failed-topic tail could not be removed without changing committed entities or prose',clean,entitiesUnchanged,description:after.gates.description.evidence,selected,expectedCommitted,tail,snapshots};
}

async function addDouyinTopic(tag) {
  const queryTag=String(tag).replace(/\s+/g,'');
  const findRow=()=>js(String.raw`((tag) => {
    const c=v=>String(v||'').replace(/\s+/g,' ').trim();const expected='#'+String(tag).toLowerCase();
    const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'};
    // With only two or three suggestions the shared container is shorter than the row height
    // bound and its text starts with the first topic, so it used to pass as a row; its centre
    // then lands on a neighbouring suggestion. A real row carries exactly one topic.
    const single=text=>(text.match(/#/g)||[]).length===1;
    const direct=[...document.querySelectorAll('[class*="mention-suggest-item-container"]')].filter(visible).map(el=>({el,text:c(el.innerText||el.textContent||''),r:el.getBoundingClientRect()})).filter(item=>item.r.height>20&&item.r.height<90&&item.r.width>150&&single(item.text)&&(item.text.toLowerCase()===expected||item.text.toLowerCase().startsWith(expected+' ')));
    const containers=[...document.querySelectorAll('.mention-suggest-mount-dom')].filter(visible);
    const legacy=containers.flatMap(container=>[...container.querySelectorAll('*')]).map(el=>({el,text:c(el.innerText||el.textContent||''),r:el.getBoundingClientRect()})).filter(item=>item.r.height>20&&item.r.height<90&&item.r.width>150&&single(item.text)&&(item.text.toLowerCase()===expected||item.text.toLowerCase().startsWith(expected+' ')));
    const item=(direct.length?direct:legacy).sort((a,b)=>a.text.length-b.text.length||a.r.width*a.r.height-b.r.width*b.r.height)[0];
    return item?{x:item.r.left+Math.min(56,item.r.width/3),y:item.r.top+item.r.height/2,text:item.text,direct:direct.includes(item)}:null;
  })(${JSON.stringify(queryTag)})`);
  const clickExactLeaf=()=>js(String.raw`((tag) => {
    const c=v=>String(v||'').replace(/[\s\u200b]+/g,'').toLowerCase();const expected=[c(tag),'#'+c(tag)];
    const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'};
    const scopes=[...document.querySelectorAll('[class*="mention-suggest-item-container"],.mention-suggest-mount-dom')].filter(visible);
    const leaves=[...new Set(scopes.flatMap(scope=>[scope,...scope.querySelectorAll('*')]))].filter(el=>el.childElementCount===0&&visible(el)&&expected.includes(c(el.textContent)));
    if(leaves.length!==1)return {ok:false,reason:'douyin exact topic leaf missing or ambiguous',count:leaves.length};
    const el=leaves[0];for(const type of ['mousedown','mouseup','click'])el.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,view:window}));
    return {ok:true,text:el.textContent};
  })(${JSON.stringify(queryTag)})`);
  const attempts=[];
  for(let attempt=1;attempt<=3;attempt+=1){
    const before=await inspectDouyin();
    const committedBefore=before.gates.tags.evidence?.selected||[];
    if(committedBefore.some(value=>normalizeDouyinTopic(value)===normalizeDouyinTopic(tag)))return {ok:true,already:true,attempts};
    const focused=await focusDouyinEditorEnd();if(!focused.ok)return focused;
    await cdp('Input.insertText',{text:' '});await wait(.2);
    const buttonPoint=await js(String.raw`(() => {const c=v=>String(v||'').replace(/\s+/g,' ').trim();const item=[...document.querySelectorAll('button,[role="button"],div,span')].map(el=>({el,text:c(el.innerText||el.textContent||''),r:el.getBoundingClientRect()})).filter(x=>x.text==='#添加话题'&&x.r.width>20&&x.r.width<140&&x.r.height>=8&&x.r.height<50).sort((a,b)=>a.r.width*a.r.height-b.r.width*b.r.height)[0];if(!item)return null;item.el.scrollIntoView({block:'center',inline:'center'});const r=item.el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    if(!buttonPoint)return {ok:false,reason:'douyin add-topic button missing',attempts};
    try{await click([buttonPoint.x,buttonPoint.y],{label:`open douyin topic ${tag}`})}catch(error){return {ok:false,reason:String(error?.message||error),attempts}}
    await wait(.7);await cdp('Input.insertText',{text:queryTag});await wait(1.4);
    let typed=await inspectDouyinTrailingPlainText();
    if(!String(typed.trimmed||'')){
      const refocused=await focusDouyinEditorEnd();
      if(refocused.ok){
        await cdp('Input.insertText',{text:'#'+queryTag});await wait(1.4);
        typed=await inspectDouyinTrailingPlainText();
      }
    }
    if(String(typed.trimmed||'').toLowerCase()!==('#'+queryTag).toLowerCase()){
      const cleanup=await removeDouyinTrailingTopicQuery(queryTag,committedBefore);
      attempts.push({attempt,result:'query_not_exact',typed,cleanup});
      if(!cleanup.ok)return {ok:false,reason:cleanup.reason,tag,attempts};
      await wait(1.5*attempt);continue;
    }
    let row=null;for(let poll=0;poll<12&&!row;poll+=1){row=await findRow();if(!row)await wait(.8)}
    if(!row){
      const cleanup=await removeDouyinTrailingTopicQuery(queryTag,committedBefore);
      attempts.push({attempt,result:'suggestion_missing',cleanup});
      if(!cleanup.ok)return {ok:false,reason:cleanup.reason,tag,attempts};
      await wait(1.5*attempt);continue;
    }
    try{await click([row.x,row.y],{label:`commit douyin topic ${tag}`})}catch(error){return {ok:false,reason:String(error?.message||error),tag,attempts}}
    await wait(1.4);
    let state=await inspectDouyin();let committed=(state.gates.tags.evidence?.selected||[]).some(value=>normalizeDouyinTopic(value)===normalizeDouyinTopic(tag));
    let via='row_click';
    if(!committed){
      // A real click on the row can be swallowed by the suggestion popup. Never fall back to
      // blind keyboard selection: ArrowDown plus Enter commits whichever row is first, which
      // may be a longer neighbour such as a topic that only starts with the requested label.
      // Invoke only the leaf whose own text is exactly the requested topic.
      const leaf=await clickExactLeaf();
      if(leaf.ok){via='exact_leaf';await wait(1.2);state=await inspectDouyin();committed=(state.gates.tags.evidence?.selected||[]).some(value=>normalizeDouyinTopic(value)===normalizeDouyinTopic(tag))}
    }
    if(committed){await pressKey('ArrowRight').catch(()=>{});await cdp('Input.insertText',{text:' '}).catch(()=>{});await wait(.3);return {ok:true,text:row.text,attempts:[...attempts,{attempt,result:'committed',via}]}}
    const cleanup=await removeDouyinTrailingTopicQuery(queryTag,committedBefore);
    attempts.push({attempt,result:'entity_not_committed',cleanup,evidence:state.gates.tags.evidence});
    if(!cleanup.ok)return {ok:false,reason:cleanup.reason,tag,attempts};
    await wait(1.5*attempt);
  }
  return {ok:false,reason:'exact douyin topic suggestion did not commit after bounded retries',tag,attempts};
}

async function recoverDouyinTopicPrefix(before) {
  const evidence=before.gates.tags.evidence||{};
  const selected=evidence.selected||[];
  const validPrefix=selected.length<douyinTopics.length&&!evidence.duplicates?.length
    &&selected.every((value,index)=>normalizeDouyinTopic(value)===normalizeDouyinTopic(douyinTopics[index]));
  const editorText=String(evidence.editorText||before.gates.description.evidence?.editorText||'').replace(/\s+/g,' ').trim();
  const descriptionPrefix=editorText.startsWith(String(douyinDescription||'').replace(/\s+/g,' ').trim());
  if(!validPrefix||!descriptionPrefix)return {ok:false,recoverable:false,reason:'douyin editor is not a provable description plus ordered topic prefix',selected,editorText};
  const nextTag=douyinTopics[selected.length];
  const cleanup=await removeDouyinTrailingTopicQuery(nextTag,selected);
  if(!cleanup.ok)return {ok:false,recoverable:true,reason:cleanup.reason,cleanup};
  return {ok:true,recoverable:true,selected,nextIndex:selected.length,cleanup};
}

async function turnOffDouyinSync() {
  const located=await js(String.raw`(() => {const c=v=>String(v||'').replace(/\s+/g,' ').trim();const label=[...document.querySelectorAll('label')].find(el=>c(el.innerText||el.textContent||'').startsWith('不同时发布'));if(!label){const hasSettings=/发布设置|谁可以看|保存权限/.test(c(document.body?.innerText||''));const hasSim=[...document.querySelectorAll('label')].some(el=>c(el.innerText||el.textContent||'').startsWith('同时发布到'));if(hasSettings&&!hasSim)return {ok:true,absent:true,on:true};return {ok:false,reason:'douyin no-sync radio missing'}}const input=label.querySelector('input');label.scrollIntoView({block:'center',inline:'center'});const r=label.getBoundingClientRect();return {ok:true,on:Boolean(input?.checked),point:{x:r.left+r.width/2,y:r.top+r.height/2}}})()`);
  if(!located.ok)return located;if(located.absent)return {ok:true,wasOn:false,absent:true};if(!located.on){await click([located.point.x,located.point.y],{label:'disable douyin simultaneous publish'}).catch(()=>{});await wait(1)}const after=await inspectDouyin();return after.gates.settings.ok?{ok:true,wasOn:!located.on}:{ok:false,reason:'douyin simultaneous publish remained enabled',evidence:after.gates.settings.evidence};
}

async function uploadDouyinCoverSlot(asset) {
  await js(String.raw`(() => {document.querySelectorAll('[class*="animate-hide"]').forEach(el=>{el.style.pointerEvents='none'});return true})()`);
  const active=await js(String.raw`(() => Boolean([...document.querySelectorAll('[role="dialog"]')].find(el=>!/animate-hide/.test(String(el.className||''))&&(el.innerText||el.textContent||'').includes('封面'))))()`);
  if(!active){
    const prepared=await js(String.raw`((slot) => {const c=v=>String(v||'').replace(/\s+/g,' ').trim();const re=slot==='portrait'?/竖封面\s*3\s*:\s*4|竖封面3:4/:/横封面\s*4\s*:\s*3|横封面4:3/;const label=[...document.querySelectorAll('div,span')].filter(el=>re.test(c(el.innerText||el.textContent||''))&&c(el.innerText||el.textContent||'').length<40).sort((a,b)=>c(a.innerText||a.textContent||'').length-c(b.innerText||b.textContent||'').length)[0];const card=label?.closest('.coverControl-CjlzqC')||label?.parentElement?.parentElement;if(!card)return {ok:false,reason:'douyin cover slot control missing'};card.id='vp2-douyin-cover-card-'+slot;card.scrollIntoView({block:'center',inline:'center'});return {ok:true,selector:'#'+card.id}})(${JSON.stringify(asset.slot)})`);
    if(!prepared.ok)return {...prepared,slot:asset.slot};await hover(prepared.selector,{label:`reveal douyin ${asset.slot} cover`}).catch(()=>{});await wait(.5);const trigger=await js(String.raw`((selector,slot) => {const card=document.querySelector(selector);const target=card?.querySelector('.title-wA45Xd,.filter-k_CjvJ')||card;if(!target)return {ok:false,reason:'douyin cover edit trigger missing'};target.id='vp2-douyin-cover-trigger-'+slot;return {ok:true,selector:'#'+target.id}})(${JSON.stringify(prepared.selector)},${JSON.stringify(asset.slot)})`);if(!trigger.ok)return {...trigger,slot:asset.slot};await click(trigger.selector,{label:`open douyin ${asset.slot} cover`}).catch(()=>{});await wait(2);
  }
  const exposed=await js(String.raw`((slot) => {const dialog=[...document.querySelectorAll('[role="dialog"]')].find(el=>!/animate-hide/.test(String(el.className||''))&&(el.innerText||el.textContent||'').includes('封面'));if(!dialog)return {ok:false,reason:'douyin cover dialog missing'};const active=[...dialog.querySelectorAll('[class*="step-active"]')].map(el=>(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim()).join(' ');const expected=slot==='portrait'?'竖封面':'横封面';if(active&&!active.includes(expected))return {ok:false,reason:'douyin cover dialog opened on wrong slot',active,expected};const input=dialog.querySelector('.upload-BvM5FF input.semi-upload-hidden-input')||[...dialog.querySelectorAll('input[type=file]')].find(el=>(el.parentElement?.innerText||'').includes('点击上传文件'));if(!input)return {ok:false,reason:'douyin custom cover input missing'};input.id='vp2-douyin-cover-'+slot;return {ok:true,selector:'#'+input.id,active}})(${JSON.stringify(asset.slot)})`);
  if(!exposed.ok)return exposed;try{await uploadFile(exposed.selector,asset.path)}catch(error){return {ok:false,reason:String(error?.message||error)}}await wait(3);
  const allowedLabels=asset.slot==='portrait'?['设置横封面','完成']:['完成'];let action=null;
  for(let attempt=0;attempt<30&&!action;attempt+=1){action=await js(String.raw`((labels) => {const c=v=>String(v||'').replace(/\s+/g,' ').trim();const dialog=[...document.querySelectorAll('[role="dialog"]')].find(el=>!/animate-hide/.test(String(el.className||'')));const buttons=[...dialog?.querySelectorAll('button,[role="button"]')||[]];for(const label of labels){const button=buttons.find(el=>c(el.innerText||el.textContent||'')===label&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&!/disabled/.test(String(el.className||'')));if(button){const r=button.getBoundingClientRect();return{label,x:r.left+r.width/2,y:r.top+r.height/2}}}return null})(${JSON.stringify(allowedLabels)})`);if(!action)await wait(.75)}
  if(!action)return {ok:false,reason:`douyin ${allowedLabels.join(' or ')} button did not enable`,slot:asset.slot};await click([action.x,action.y],{label:`douyin cover ${action.label}`}).catch(()=>{});
  if(action.label==='完成'){let closed=false;for(let attempt=0;attempt<40;attempt+=1){closed=await js(String.raw`(() => ![...document.querySelectorAll('[role="dialog"]')].some(el=>!/animate-hide/.test(String(el.className||''))&&/封面/.test(el.innerText||el.textContent||'')))()`);if(closed)break;await wait(.75)}if(!closed)return {ok:false,reason:'douyin cover dialog did not close after completion',slot:asset.slot}}else await wait(2);
  return {ok:true,assetPath:asset.path,ratio:asset.ratio,completionLabel:action.label};
}

async function repairDelayedDouyinCoverReceipt(){
  const prior=expectedReceipts.cover;
  if(!prior?.slots?.portrait||!prior?.slots?.landscape)return {ok:false,skipped:true};
  const expected=Object.fromEntries(douyinCoverAssets.map(asset=>[asset.slot,asset]));
  if(!['portrait','landscape'].every(slot=>prior.slots[slot].assetPath===expected[slot].path&&prior.slots[slot].ratio===expected[slot].ratio))return {ok:false,skipped:true};
  const state=await inspectDouyin();const urls=state.gates.cover.evidence?.urls||{};
  const live={
    portrait:(urls.portrait||[]).find(url=>url&&!(urls.landscape||[]).includes(url)),
    landscape:(urls.landscape||[]).find(url=>url&&!(urls.portrait||[]).includes(url)),
  };
  if(!live.portrait||!live.landscape)return {ok:false,skipped:true};
  const mirroredCapture=prior.slots.portrait.afterUrl===prior.slots.landscape.afterUrl&&(urls.portrait||[]).includes(prior.slots.portrait.afterUrl);
  for(const slot of ['portrait','landscape']){
    const item=prior.slots[slot];
    if(live[slot]===item.afterUrl)continue;
    const capturedStale=(item.beforeUrls||[]).includes(item.afterUrl)&&!(item.beforeUrls||[]).includes(live[slot]);
    if(!(capturedStale||(slot==='landscape'&&mirroredCapture)))return {ok:false,skipped:true};
  }
  const receipt={slots:{portrait:{...prior.slots.portrait,afterUrl:live.portrait},landscape:{...prior.slots.landscape,afterUrl:live.landscape}}};
  return {ok:true,receipt,reason:'repaired delayed landscape card after both real slot uploads'};
}

async function ensureDouyinMetadata(before) {
  const actions = {};
  if (!before.gates.title.ok) {
    actions.title = await setDouyinTitle();
    if (!actions.title.ok) return { ok:false,actions,blocker:typedBlocker('ACTION_FAILED', actions.title.reason, { evidence: actions.title }) };
  }
  if (!(before.gates.description.ok && before.gates.tags.ok)) {
    // An entity that was never requested cannot be removed safely in place, so it forces
    // a full body rebuild instead of prefix recovery.
    const unexpectedEntities = before.gates.tags.evidence?.unexpected || [];
    const recovered = unexpectedEntities.length
      ? { ok:false, recoverable:false, rebuild:true, reason:'douyin editor holds topic entities that were not requested', unexpected:unexpectedEntities }
      : await recoverDouyinTopicPrefix(before);
    let startIndex = 0;
    if (recovered.ok) {
      actions.bodyRecovery = recovered;
      startIndex = recovered.nextIndex;
    } else {
      if (recovered.recoverable) return { ok:false,actions,blocker:typedBlocker('ACTION_FAILED', recovered.reason, { evidence: recovered }) };
      if (!recovered.rebuild && (before.gates.tags.evidence?.selected||[]).length) return { ok:false,actions,blocker:typedBlocker('STATE_AMBIGUOUS', recovered.reason, { evidence: recovered }) };
      if (recovered.rebuild) actions.bodyRebuild = recovered;
      actions.body = await clearAndFillDouyinBody();
      if (!actions.body.ok) return { ok:false,actions,blocker:typedBlocker('ACTION_FAILED', actions.body.reason) };
    }
    for (const tag of douyinTopics.slice(startIndex)) {
      const added = await addDouyinTopic(tag);
      (actions.topics ||= []).push({ tag, ...added });
      if (!added.ok) return { ok:false,actions,blocker:typedBlocker('ACTION_FAILED', added.reason, { evidence: added }) };
    }
  }
  actions.settings = await turnOffDouyinSync();
  if (!actions.settings.ok) return { ok:false,actions,blocker:typedBlocker('SELECTOR_DRIFT', actions.settings.reason) };
  return { ok:true,actions };
}

async function prefillDouyin() {
  const before=await inspectDouyin();
  if(!before.gates.draftIdentity.ok)return {...before,blocker:typedBlocker('FOREIGN_DRAFT','抖音当前编辑器属于其他视频草稿',{evidence:before.gates.draftIdentity.evidence})};
  const early=before.evidence?.earlyMutation||{};
  if(!before.gates.video.ok&&!(before.gates.video.evidence?.uploading===true&&early.ready===true)){
    return {...before,blocker:typedBlocker('STATE_AMBIGUOUS','抖音上传中的编辑区尚未满足提前填写条件',{retryable:true,evidence:{video:before.gates.video.evidence,early}})};
  }
  const metadata=await ensureDouyinMetadata(before);
  if(!metadata.ok)return {...(await inspectDouyin()),actions:metadata.actions,blocker:metadata.blocker};
  const after=await inspectDouyin();
  return {...after,actions:{...metadata.actions,prefill:{completedDuringUpload:after.gates.video.evidence?.uploading===true}}};
}

async function mutateDouyin() {
  const before = await inspectDouyin();
  if (!before.gates.video.ok) return { ...before, blocker: typedBlocker('STATE_AMBIGUOUS', '抖音没有可修复的已上传视频') };
  const metadata=await ensureDouyinMetadata(before);
  if(!metadata.ok)return {...(await inspectDouyin()),actions:metadata.actions,blocker:metadata.blocker};
  const actions = metadata.actions;

  const receipts = {};
  if (douyinCustomCover) {
    const repaired = await repairDelayedDouyinCoverReceipt();
    if (repaired.ok) {
      actions.coverReceiptRepair = { ok: true, reason: repaired.reason };
      receipts.cover = repaired.receipt;
      expectedReceipts.cover = receipts.cover;
    } else {
      const beforeUrls = before.gates.cover.evidence?.urls || {};
      const existingDistinct = (beforeUrls.portrait || []).some(url => url && (beforeUrls.landscape || []).some(other => other && other !== url));
      if (existingDistinct && !expectedReceipts.cover) {
        const current = await inspectDouyin();
        return {
          ...current,
          actions,
          blocker: typedBlocker('STATE_AMBIGUOUS', '抖音页面已有双封面，但正式回执和崩溃恢复 checkpoint 均缺失，无法证明素材身份；拒绝盲目重传', { retryable: false, evidence: { urls: beforeUrls } }),
        };
      }
      receipts.cover = { slots: {} };
      for (const asset of douyinCoverAssets) {
        const uploaded = await uploadDouyinCoverSlot(asset);
        (actions.covers ||= []).push({ asset, ...uploaded });
        if (!uploaded.ok) return { ...(await inspectDouyin()), blocker: typedBlocker('PLATFORM_REJECTED_ASSET', uploaded.reason, { retryable: true, evidence: uploaded }) };
      }
      let coverState = null;
      for (let attempt = 0; attempt < 45; attempt += 1) {
        coverState = await inspectDouyin();
        const portrait = coverState.gates.cover.evidence?.urls?.portrait || [];
        const landscape = coverState.gates.cover.evidence?.urls?.landscape || [];
        if (portrait.length && landscape.length && portrait.some(url => !landscape.includes(url)) && landscape.some(url => !portrait.includes(url))) break;
        await wait(1);
      }
      for (const asset of douyinCoverAssets) {
        const urls = coverState.gates.cover.evidence?.urls?.[asset.slot] || [];
        const otherSlot = asset.slot === 'portrait' ? 'landscape' : 'portrait';
        const otherUrls = coverState.gates.cover.evidence?.urls?.[otherSlot] || [];
        const afterUrl = urls.find(url => !(beforeUrls[asset.slot] || []).includes(url) && !otherUrls.includes(url)) || urls.find(url => !otherUrls.includes(url));
        if (!afterUrl) return { ...coverState, blocker: typedBlocker('PLATFORM_REJECTED_ASSET', `douyin ${asset.slot} cover did not produce a distinct preview`, { retryable: true, evidence: { before: beforeUrls[asset.slot] || [], after: urls, other: otherUrls } }) };
        receipts.cover.slots[asset.slot] = { assetPath: asset.path, ratio: asset.ratio, beforeUrls: beforeUrls[asset.slot] || [], afterUrl };
      }
      expectedReceipts.cover = receipts.cover;
    }
  }
  actions.receiptCheckpoint = checkpointReceipts(receipts);
  const after = await inspectDouyin();
  return { ...after, actions, receipts };
}

async function runPlatformPhase(){if(phase==='inspect'||phase==='verify')return await inspectDouyin();if(phase==='upload_start')return await startDouyinUpload();if(phase==='prefill')return await prefillDouyin();if(phase==='upload')return await uploadDouyin();if(phase==='mutate')return await mutateDouyin();return {...(await inspectDouyin()),blocker:typedBlocker('ACTION_FAILED',`unsupported Douyin phase: ${phase}`)}}
