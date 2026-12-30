// Run via check-ego-arrow.sh. The test uses a disposable Ego Lite page.
const {pointAt}=await import(modulePath);
const task=await createTaskSpace('Arrow regression '+Date.now());
const page=task.page('p1');
const html=`<meta charset="utf-8"><title>Arrow regression</title>
<style>body{margin:32px;font:16px sans-serif}button{display:block;width:180px;height:44px;margin-bottom:8px}
#spacer{height:80px}#clip{height:0;overflow:hidden}#covered{position:relative;width:180px;height:44px}
#shade{position:absolute;inset:0;background:#eee}#transparent{opacity:0}
#moving{transition:transform .18s linear}
#pointer-cover{position:absolute;background:white;pointer-events:none;z-index:100}
#thin-clip{height:44px;overflow:hidden}</style>
<div data-agent-page-arrow id="site-node">Site-owned element</div>
<div id="spacer"></div><button id="edit">Edit</button><button id="delete">Delete</button>
<button>Duplicate</button><button>Duplicate</button>
<div id="transparent"><button>Transparent</button></div><div id="clip"><button>Clipped</button></div>
<div id="covered"><button>Covered</button><div id="shade"></div></div>
<button id="moving">Moving</button><dialog id="dlg"><button>Modal</button></dialog>`;
const assert=(v,msg)=>{if(!v)throw Error(msg)};
const get=()=>page.evaluate(()=>{
  const host=[...document.querySelectorAll('[data-agent-page-arrow]')].find(e=>e.shadowRoot);
  if(!host)return null;
  const d=host.shadowRoot.querySelector('path').getAttribute('d');
  const point=d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const close=host.shadowRoot.querySelector('button').getBoundingClientRect();
  return {d,tip:{x:point[2],y:point[3]},shaft:{x:(point[0]+point[2])/2,y:(point[1]+point[3])/2},
    close:{x:close.x+close.width/2,y:close.y+close.height/2}};
});
const waitRemoved=()=>page.waitForFunction(()=>![...document.querySelectorAll('[data-agent-page-arrow]')].some(e=>e.shadowRoot),undefined,{timeout:3000});
const checkTip=async id=>{
  const arrow=await get();
  assert(arrow, 'arrow missing');
  assert(await page.evaluate(({id,tip})=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return tip.x>=r.left-1&&tip.x<=r.right+1&&tip.y>=r.top-1&&tip.y<=r.bottom+1;
  },{id,tip:arrow.tip}), 'arrow points outside '+id);
};
try{
  await page.goto('data:text/html,'+encodeURIComponent(html));
  let r=await pointAt(page,{text:'Edit'});
  assert(r.ok,JSON.stringify(r));
  const old=await get();
  await page.evaluate(()=>document.querySelector('#spacer').style.height='0px');
  await page.waitForFunction(d=>{
    const host=[...document.querySelectorAll('[data-agent-page-arrow]')].find(e=>e.shadowRoot);
    return host?.shadowRoot.querySelector('path').getAttribute('d')!==d;
  },old.d,{timeout:3000});
  await checkTip('edit');console.log('PASS reflow');
  r=await pointAt(page,{text:'Moving'});assert(r.ok,JSON.stringify(r));
  await page.evaluate(()=>document.getElementById('moving').style.transform='translateX(150px)');
  await page.waitForFunction(()=>document.getElementById('moving').getBoundingClientRect().left>=181,undefined,{timeout:3000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await checkTip('moving');console.log('PASS CSS transform animation');
  for(const text of ['Duplicate','Transparent','Clipped','Covered','Missing','']){
    r=await pointAt(page,{text});assert(!r.ok,text+' unexpectedly succeeded');
    assert(await page.evaluate(()=>!!document.getElementById('site-node')),'site element deleted');
    console.log('PASS rejected',text||'<empty>',r.reason);
  }
  r=await pointAt(page,{selector:'['});assert(!r.ok&&r.reason==='invalid-selector','invalid CSS');
  await page.evaluate(()=>document.getElementById('dlg').showModal());
  r=await pointAt(page,{text:'Modal'});assert(!r.ok,'native top layer reported success');
  await page.evaluate(()=>document.getElementById('dlg').close());console.log('PASS modal rejection');
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'edit missing');
  await page.evaluate(()=>document.querySelector('#edit').textContent='Changed to Delete');
  await waitRemoved();
  await page.evaluate(()=>document.querySelector('#edit').textContent='Edit');
  console.log('PASS semantic identity after text change');
  // CSS can change actual button wording without changing its DOM text.
  await page.evaluate(()=>{
    const style=document.createElement('style');style.id='generated-label-style';
    style.textContent='#generated-act{position:fixed;left:280px;top:50px;width:160px;height:48px}#generated-act.confirm>span{opacity:0}#generated-act.confirm::after{content:attr(data-action);position:absolute;inset:0;line-height:46px;color:#222}';
    const e=document.createElement('button');e.id='generated-act';e.dataset.action='Delete generated';e.innerHTML='<span>Edit generated</span>';
    document.head.append(style);document.body.append(e);
  });
  r=await pointAt(page,{selector:'#generated-act',text:'Edit generated'});assert(r.ok,'ordinary generated fixture initially missing');
  await page.evaluate(()=>document.getElementById('generated-act').classList.add('confirm'));
  await waitRemoved();
  assert(await page.evaluate(()=>{
    const e=document.getElementById('generated-act');
    return getComputedStyle(e.firstElementChild).opacity==='0'&&getComputedStyle(e,'::after').content.includes('Delete generated')&&e.innerText.includes('Edit generated');
  }),'generated replacement fixture did not actually change rendering');
  for(const request of [{text:'Edit generated'},{selector:'#generated-act',text:'Edit generated'},{text:'Delete generated'},{selector:'#generated-act',text:'Delete generated'}]){
    r=await pointAt(page,request);assert(!r.ok&&r.reason==='unverifiable-visible-label'&&!await get(),'generated wording falsely verified '+JSON.stringify({request,r}));
  }
  // A second visible Delete must not be selected by ignoring generated text.
  await page.evaluate(()=>{
    const e=document.createElement('button');e.id='plain-delete-generated';e.textContent='Delete generated';
    Object.assign(e.style,{position:'fixed',left:'280px',top:'125px',width:'160px',height:'48px'});
    document.body.append(e);document.getElementById('generated-act').style.color='transparent';
  });
  r=await pointAt(page,{text:'Delete generated'});assert(!r.ok&&r.reason==='unverifiable-visible-label'&&r.unresolved===1&&!await get(),'generated replacement with transparent root was ignored');
  r=await pointAt(page,{selector:'#plain-delete-generated',text:'Delete generated'});assert(r.ok,'unrelated generated control blocked explicit ordinary selector');
  r=await pointAt(page,{selector:'#generated-act'});assert(r.ok,'explicit observed selector-only fallback failed');
  await page.evaluate(()=>{
    const e=document.getElementById('generated-act');e.classList.remove('confirm');e.style.color='';e.firstElementChild.textContent='Delete generated';
    document.getElementById('plain-delete-generated').remove();
  });
  r=await pointAt(page,{text:'Delete generated'});assert(r.ok,'normal actual DOM replacement no longer verifiable');
  r=await pointAt(page,{text:'Edit generated'});assert(!r.ok&&!await get(),'old normal label falsely matched after actual replacement');
  await page.evaluate(()=>{document.getElementById('generated-act').remove();document.getElementById('generated-label-style').remove();});
  console.log('PASS generated CSS wording/transparent stale text rejects old and new unverifiable labels; real DOM change and explicit selectors still work');
  // A visible name can be split across CSS and DOM fragments. Reconstructed
  // combinations establish possible ambiguity, never a successful target.
  for(const sample of [
    {base:'删除',before:'永久',after:'',wanted:'永久删除'},
    {base:'永久',before:'',after:'删除',wanted:'永久删除'},
    {base:'久删',before:'永',after:'除',wanted:'永久删除'},
    {base:'消息',before:'',after:' (3)',wanted:'消息 (3)'}
  ]){
    for(const upperGenerated of [true,false]){
      await page.evaluate(({sample,upperGenerated})=>{
        const style=document.createElement('style');style.id='composition-style';
        style.textContent='#composition-generated::before{content:attr(data-before)}#composition-generated::after{content:attr(data-after)}';
        const gen=document.createElement('button');gen.id='composition-generated';gen.textContent=sample.base;gen.dataset.before=sample.before;gen.dataset.after=sample.after;
        const plain=document.createElement('button');plain.id='composition-plain';plain.textContent=sample.wanted;
        const other=document.createElement('button');other.id='composition-other';other.textContent='Unrelated composition action';
        for(const [e,top] of [[gen,upperGenerated?50:125],[plain,upperGenerated?125:50],[other,200]])
          Object.assign(e.style,{position:'fixed',left:'280px',top:top+'px',width:'160px',height:'48px'});
        document.head.append(style);document.body.append(gen,plain,other);
      },{sample,upperGenerated});
      const painted=await page.evaluate(()=>new Promise(resolve=>{
        const gen=document.getElementById('composition-generated'),plain=document.getElementById('composition-plain');
        const entries=new Map();
        const observer=new IntersectionObserver(batch=>{
          for(const entry of batch)entries.set(entry.target.id,{visible:entry.isVisible,ratio:entry.intersectionRatio});
          if(entries.size===2){observer.disconnect();resolve({
            base:gen.innerText,before:getComputedStyle(gen,'::before').content,
            after:getComputedStyle(gen,'::after').content,entries:[...entries.values()]
          });}
        },{trackVisibility:true,delay:100});
        observer.observe(gen);observer.observe(plain);
      }));
      assert(painted.base===sample.base&&painted.before.includes(sample.before)&&painted.after.includes(sample.after)&&painted.entries.every(x=>x.visible&&x.ratio===1),'composition fixture did not present both painted controls: '+JSON.stringify({sample,painted}));
      r=await pointAt(page,{text:sample.wanted});
      assert(!r.ok&&r.reason==='unverifiable-visible-label'&&r.matches===1&&r.unresolved===1&&!await get(),'CSS composite same name falsely unique: '+JSON.stringify({sample,upperGenerated,r}));
      r=await pointAt(page,{selector:'#composition-generated',text:sample.wanted});
      assert(!r.ok&&r.reason==='unverifiable-visible-label'&&!await get(),'inferred composite name became a verified target');
      r=await pointAt(page,{selector:'#composition-plain',text:sample.wanted});assert(r.ok,'explicit plain selector with verified text failed');await checkTip('composition-plain');
      r=await pointAt(page,{text:'Unrelated composition action'});assert(r.ok,'unrelated generated decoration blocked ordinary target');await checkTip('composition-other');
      await page.evaluate(()=>{
        for(const id of ['composition-generated','composition-plain','composition-other','composition-style'])document.getElementById(id).remove();
      });await waitRemoved();
    }
  }
  console.log('PASS eight CSS prefix/suffix/dual pseudo/badge same-name cases reject, selector disambiguation and unrelated controls remain usable');

  // A clipped screen-reader-only label fragment can inflate innerText while
  // the two controls have the same visible label.
  await page.evaluate(()=>{
    for(const [id,top] of [['sr-upper',50],['sr-lower',125]]){
      const e=document.createElement('button');e.id=id;e.textContent='Save visible';
      Object.assign(e.style,{position:'fixed',left:'280px',top:top+'px',width:'160px',height:'48px'});document.body.append(e);
    }
  });
  for(const id of ['sr-upper','sr-lower']){
    await page.evaluate(id=>{
      const e=document.createElement('span');e.id='sr-fragment';e.textContent='Current project';
      Object.assign(e.style,{position:'absolute',clip:'rect(0px,0px,0px,0px)',width:'1px',height:'1px',overflow:'hidden',whiteSpace:'nowrap'});
      document.getElementById(id).append(e);
    },id);
    assert(await page.evaluate(id=>document.getElementById(id).innerText.includes('Current project'),id),'screen reader detail not included in DOM innerText');
    r=await pointAt(page,{text:'Save visible'});
    assert(!r.ok&&r.reason==='unverifiable-visible-label'&&r.matches===1&&r.unresolved===1&&!await get(),'clipped screen-reader label gave false uniqueness: '+JSON.stringify(r));
    const other=id==='sr-upper'?'sr-lower':'sr-upper';
    r=await pointAt(page,{selector:'#'+other,text:'Save visible'});assert(r.ok,'plain explicit label unexpectedly refused');
    r=await pointAt(page,{selector:'#'+id});assert(r.ok,'observed selector-only accessible-label fallback refused');
    await page.evaluate(()=>document.getElementById('sr-fragment').style.display='none');
    r=await pointAt(page,{text:'Save visible'});assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'display-none detail comparison no longer ambiguous');
    await page.evaluate(()=>document.getElementById('sr-fragment').remove());
  }
  await page.evaluate(()=>{document.getElementById('sr-upper').remove();document.getElementById('sr-lower').remove();});
  console.log('PASS screen-reader-only visually clipped text cannot erase same-name visual candidates, both positions');

  // Visible text is authoritative: stale metadata cannot resurrect an old
  // human-facing name, either during following or in a fresh lookup.
  for(const attribute of ['title','aria-label']){
    await page.evaluate(attribute=>document.querySelector('#edit').setAttribute(attribute,'Edit'),attribute);
    r=await pointAt(page,{text:'Edit'});assert(r.ok,'original label missing');
    await page.evaluate(()=>document.querySelector('#edit').textContent='Permanently delete');
    await waitRemoved();
    r=await pointAt(page,{text:'Edit'});assert(!r.ok,'stale '+attribute+' matched renamed target');
    assert(!await get(),'stale auxiliary text left an arrow');
    r=await pointAt(page,{text:'Permanently delete'});assert(r.ok,'current visible name not found');
    await page.evaluate(attribute=>{
      const edit=document.querySelector('#edit');edit.textContent='Edit';edit.removeAttribute(attribute);
    },attribute);
    await waitRemoved();
    console.log('PASS stale '+attribute+' cannot override current visible label');
  }
  // Textless controls still support metadata labels, but the original match
  // source must remain unchanged, even if the replacement source is identical.
  await page.evaluate(()=>{
    const edit=document.querySelector('#edit');edit.textContent='';
    edit.setAttribute('aria-label','Icon edit');edit.title='Icon edit';
  });
  r=await pointAt(page,{text:'Icon edit'});assert(r.ok,'textless aria target missing');
  await page.evaluate(()=>document.querySelector('#edit').removeAttribute('aria-label'));
  await waitRemoved();
  r=await pointAt(page,{text:'Icon edit'});assert(r.ok,'textless title target missing');
  await page.evaluate(()=>document.querySelector('#edit').textContent='Icon edit');
  await waitRemoved();
  await page.evaluate(()=>{const edit=document.querySelector('#edit');edit.textContent='Edit';edit.removeAttribute('title');});
  console.log('PASS textless metadata targets and no source switching');
  await page.evaluate(()=>{
    const e=document.createElement('input');e.id='input-edit';e.type='button';e.value='Input edit';
    e.title='Input edit';e.setAttribute('aria-label','Input edit');
    Object.assign(e.style,{position:'fixed',top:'50px',left:'280px',width:'130px',height:'40px'});
    document.body.append(e);
  });
  r=await pointAt(page,{selector:'#input-edit',text:'Input edit'});assert(r.ok,'input button label not found');
  await page.evaluate(()=>document.querySelector('#input-edit').value='Input delete');
  await waitRemoved();
  r=await pointAt(page,{selector:'#input-edit',text:'Input edit'});
  assert(!r.ok&&!await get(),'old input button auxiliary label matched');
  await page.evaluate(()=>document.querySelector('#input-edit').remove());
  console.log('PASS native input button value overrides stale metadata');
  // Native value labels are not known-visible merely because the input has
  // a visible border/background. Their own glyph paint must remain readable.
  for(const type of ['button','submit','reset']){
    for(const appearance of ['auto','none']){
      await page.evaluate(({type,appearance})=>{
        const e=document.createElement('input');e.id='native-paint-target';e.type=type;e.value='Native painted edit';
        Object.assign(e.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px',appearance});
        document.body.append(e);
      },{type,appearance});
      const q={selector:'#native-paint-target',text:'Native painted edit'};
      for(const [property,value] of [['color','transparent'],['webkitTextFillColor','transparent'],['fontSize','0px']]){
        r=await pointAt(page,q);assert(r.ok,'initial visible native button failed: '+JSON.stringify({type,appearance,property,r}));
        await page.evaluate(({property,value})=>{document.getElementById('native-paint-target').style[property]=value;},{property,value});
        const observed=await page.evaluate(property=>new Promise(resolve=>{
          const e=document.getElementById('native-paint-target'),style=getComputedStyle(e);
          const observer=new IntersectionObserver(([entry])=>{
            observer.disconnect();resolve({value:e.value,computed:style[property],visible:entry.isVisible,ratio:entry.intersectionRatio});
          },{trackVisibility:true,delay:100});observer.observe(e);
        }),property);
        assert(observed.value==='Native painted edit'&&observed.visible&&observed.ratio===1&&
          (property==='fontSize'?observed.computed==='0px':observed.computed==='rgba(0, 0, 0, 0)'||observed.computed==='transparent'),
          'native transparent value fixture not actually rendered as a visible box with hidden text: '+JSON.stringify({type,appearance,property,observed}));
        await waitRemoved();
        for(const request of [{text:'Native painted edit'},q]){
          r=await pointAt(page,request);
          assert(!r.ok&&r.reason==='unverifiable-visible-label'&&!await get(),'invisible native value falsely verified '+JSON.stringify({type,appearance,property,r}));
        }
        await page.evaluate(property=>{document.getElementById('native-paint-target').style[property]='';},property);
        r=await pointAt(page,q);assert(r.ok,'restored native value did not mark: '+JSON.stringify({type,appearance,property,r}));
      }
      await page.evaluate(()=>document.getElementById('native-paint-target').remove());await waitRemoved();
    }
  }
  console.log('PASS native button/submit/reset transparent color/fill/zero font rejects and withdraws with default and none appearance; restoration works');
  for(const [property,value] of [['color','transparent'],['webkitTextFillColor','transparent'],['fontSize','0px']]){
    r=await pointAt(page,{selector:'#edit',text:'Edit'});assert(r.ok,'HTML contrast initially missing');
    await page.evaluate(({property,value})=>{document.getElementById('edit').style[property]=value;},{property,value});await waitRemoved();
    r=await pointAt(page,{text:'Edit'});assert(!r.ok&&r.reason==='unverifiable-visible-label'&&!await get(),'HTML transparent text contrast failed');
    await page.evaluate(property=>{document.getElementById('edit').style[property]='';},property);
  }
  console.log('PASS ordinary HTML transparent text contrast remains consistent');

  // Pure-text lookup must cover the native button family, including
  // mixed HTML/input same-name ambiguity. A text input is not a button.
  for(const type of ['button','submit','reset']){
    await page.evaluate(type=>{
      const input=document.createElement('input');input.id='native-button';input.type=type;input.value='Native '+type;
      Object.assign(input.style,{position:'fixed',left:'280px',top:'50px',width:'130px',height:'42px'});
      document.body.append(input);
    },type);
    r=await pointAt(page,{text:'Native '+type});
    assert(r.ok,'default search missed native '+type+': '+JSON.stringify(r));
    await checkTip('native-button');
    await page.evaluate(type=>{
      const button=document.createElement('button');button.id='mixed-button';button.textContent='Native '+type;
      Object.assign(button.style,{position:'fixed',left:'280px',top:'125px',width:'130px',height:'42px'});
      document.body.append(button);
    },type);
    r=await pointAt(page,{text:'Native '+type});
    assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'mixed native and HTML button not ambiguous: '+JSON.stringify(r));
    r=await pointAt(page,{selector:'#native-button',text:'Native '+type});
    assert(r.ok,'explicit selector could not distinguish the native '+type);
    await checkTip('native-button');
    await page.evaluate(()=>{document.querySelector('#native-button').remove();document.querySelector('#mixed-button').remove();});
    await waitRemoved();
  }
  await page.evaluate(()=>{
    const field=document.createElement('input');field.id='ordinary-text-input';field.type='text';
    field.value='Edit';field.setAttribute('aria-label','Edit');field.title='Edit';
    Object.assign(field.style,{position:'fixed',left:'280px',top:'50px',width:'130px',height:'42px'});
    document.body.append(field);
  });
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'ordinary text input made button search ambiguous');
  await checkTip('edit');
  await page.evaluate(()=>document.querySelector('#ordinary-text-input').remove());
  console.log('PASS default native button/submit/reset, mixed ambiguity, selector disambiguation, ordinary input exclusion');
  // The renderer may localize an unvalued native submit/reset label.
  // If DOM has no name to compare, do not falsely claim a unique text match.
  for(const type of ['submit','reset']){
    const known=await page.evaluate(type=>{
      const input=document.createElement('input');input.id='ua-default-button';input.type=type;
      Object.assign(input.style,{position:'fixed',left:'280px',top:'50px',width:'130px',height:'42px'});
      document.body.append(input);
      return input.value;
    },type);
    if(!known){
      r=await pointAt(page,{text:'Edit'});
      assert(!r.ok&&r.reason==='unverifiable-native-label'&&r.unresolved===1&&!await get(),'unverifiable UA label gave false uniqueness');
    }
    r=await pointAt(page,{selector:'#edit',text:'Edit'});assert(r.ok,'explicit selector blocked by unrelated UA label');
    r=await pointAt(page,{selector:'#ua-default-button'});assert(r.ok,'UA default native target selector failed');
    await page.evaluate(()=>document.querySelector('#ua-default-button').remove());await waitRemoved();
  }
  console.log('PASS unknown native default label fails closed, explicit selectors remain usable');
  // Native rendered labels may be transformed by inherited CSS while .value
  // is unchanged. Treat that label as unverifiable rather than invent casing.
  for(const type of ['button','submit','reset']){
    await page.evaluate(type=>{
      const wrap=document.createElement('div');wrap.id='transform-wrap';wrap.style.textTransform='uppercase';
      const input=document.createElement('input');input.id='transform-native';input.type=type;input.value='save';input.style.textTransform='inherit';
      Object.assign(input.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px'});
      wrap.append(input);document.body.append(wrap);
      const button=document.createElement('button');button.id='transform-html';button.textContent='SAVE';
      Object.assign(button.style,{position:'fixed',left:'280px',top:'125px',width:'160px',height:'48px'});
      document.body.append(button);
    },type);
    assert(await page.evaluate(()=>document.querySelector('#transform-native').value==='save'&&getComputedStyle(document.querySelector('#transform-native')).textTransform==='uppercase'),'native inherited transform fixture wrong');
    for(const text of ['SAVE','save']){
      r=await pointAt(page,{text});
      assert(!r.ok&&r.reason==='unverifiable-native-label'&&!await get(),'CSS transformed native label falsely verified: '+JSON.stringify(r));
    }
    r=await pointAt(page,{selector:'#transform-native'});assert(r.ok,'explicit native selector rejected transformed label');
    r=await pointAt(page,{selector:'#transform-html',text:'SAVE'});assert(r.ok,'explicit ordinary button selector failed');
    await page.evaluate(()=>document.querySelector('#transform-wrap').style.textTransform='none');
    r=await pointAt(page,{text:'save'});assert(r.ok,'untransformed native value not found');
    await checkTip('transform-native');
    await page.evaluate(()=>document.querySelector('#transform-wrap').style.textTransform='uppercase');
    await waitRemoved();
    await page.evaluate(()=>{document.querySelector('#transform-wrap').remove();document.querySelector('#transform-html').remove();});
  }
  await page.evaluate(()=>{
    const button=document.createElement('button');button.id='html-case';button.textContent='edit';
    Object.assign(button.style,{textTransform:'uppercase',position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px'});
    document.body.append(button);
  });
  const htmlCase=await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const e=document.querySelector('#html-case');return {text:e.innerText,computed:getComputedStyle(e).textTransform};});assert(htmlCase.text==='EDIT','HTML rendered text fixture wrong: '+JSON.stringify(htmlCase));
  r=await pointAt(page,{text:'EDIT'});assert(r.ok,'normal HTML transformed text not found');await checkTip('html-case');
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'differently cased visible names were wrongly merged');await checkTip('edit');
  await page.evaluate(()=>document.querySelector('#html-case').remove());
  console.log('PASS transformed native visible labels fail closed with inherited style, stable HTML exact labels and explicit selectors');
  // Drawing safety and potential same-name identity are independent: a
  // rounded/unsupported clip or mouse-transparent control may be visible.
  await page.evaluate(()=>{
    for(const [id,top] of [['candidate-upper',50],['candidate-lower',125]]){
      const wrap=document.createElement('div');wrap.id=id+'-wrap';
      Object.assign(wrap.style,{position:'fixed',left:'280px',top:top+'px',width:'160px',height:'48px'});
      const button=document.createElement('button');button.id=id;button.textContent='Same candidate';
      Object.assign(button.style,{width:'160px',height:'48px'});wrap.append(button);document.body.append(wrap);
    }
  });
  for(const [id,property,value,clear] of [
    ['candidate-upper','clipPath','inset(0 round 8px)','none'],
    ['candidate-lower','clipPath','inset(0 round 8px)','none'],
    ['candidate-upper-wrap','clipPath','inset(0)','none'],
    ['candidate-upper-wrap','pointerEvents','none','auto'],
    ['candidate-upper','clip','rect(0px,160px,48px,0px)','auto']
  ]){
    await page.evaluate(({id,property,value})=>{
      const e=document.getElementById(id);
      if(property==='clip')e.style.position='absolute';
      e.style[property]=value;
    },{id,property,value});
    r=await pointAt(page,{text:'Same candidate'});
    assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'undrawable same-name candidate was erased: '+JSON.stringify({id,property,r}));
    const other=id.includes('lower')?'candidate-upper':'candidate-lower';
    r=await pointAt(page,{selector:'#'+other,text:'Same candidate'});assert(r.ok,'explicit unclipped candidate failed');
    await page.evaluate(({id,property,clear})=>{
      const e=document.getElementById(id);e.style[property]=clear;if(property==='clip')e.style.position='';
    },{id,property,clear});
  }
  await page.evaluate(()=>{
    for(const id of ['candidate-upper','candidate-lower'])document.getElementById(id).style.clipPath='inset(0)';
  });
  r=await pointAt(page,{text:'Same candidate'});
  assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'both clipped candidates disappeared from ambiguity');
  await page.evaluate(()=>{
    for(const id of ['candidate-upper','candidate-lower'])document.getElementById(id).style.clipPath='none';
  });
  for(const [property,value,clear] of [['display','none',''],['opacity','0','1'],['visibility','hidden','visible'],['left','-2000px','280px']]){
    await page.evaluate(({property,value})=>document.getElementById('candidate-upper-wrap').style[property]=value,{property,value});
    r=await pointAt(page,{text:'Same candidate'});assert(r.ok,'definitely hidden candidate blocked valid target: '+JSON.stringify({property,r}));await checkTip('candidate-lower');
    await page.evaluate(({property,clear})=>document.getElementById('candidate-upper-wrap').style[property]=clear,{property,clear});
  }
  await page.evaluate(()=>{
    document.getElementById('candidate-upper-wrap').remove();
    const e=document.createElement('div');e.id='contents-candidate';e.setAttribute('role','button');e.style.display='contents';
    const child=document.createElement('span');child.textContent='Same candidate';Object.assign(child.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px'});e.append(child);document.body.append(e);
  });
  r=await pointAt(page,{text:'Same candidate'});
  assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'display:contents visible candidate disappeared');
  await page.evaluate(()=>{document.getElementById('contents-candidate').remove();document.getElementById('candidate-lower-wrap').remove();});
  console.log('PASS ambiguity counts clipped, mouse-transparent and visible-child candidates; confirmed invisible controls excluded and explicit selectors work');
  await page.evaluate(()=>{
    const input=document.createElement('input');input.id='uncertain-native-clip';input.type='submit';input.value='save';
    Object.assign(input.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px',textTransform:'uppercase',clipPath:'inset(0)'});
    const button=document.createElement('button');button.id='plain-save';button.textContent='SAVE';
    Object.assign(button.style,{position:'fixed',left:'280px',top:'125px',width:'160px',height:'48px'});
    document.body.append(input,button);
  });
  r=await pointAt(page,{text:'SAVE'});
  assert(!r.ok&&r.reason==='unverifiable-native-label'&&r.unresolved===1&&!await get(),'clipped unknown native candidate was erased');
  r=await pointAt(page,{selector:'#plain-save',text:'SAVE'});assert(r.ok,'explicit text match blocked by clipped unknown native candidate');
  await page.evaluate(()=>{document.getElementById('uncertain-native-clip').remove();document.getElementById('plain-save').remove();});await waitRemoved();
  console.log('PASS clipped unknown native text still prevents false uniqueness');
  // display:contents produces no painting box. Its opacity and
  // content-visibility do not hide the independently rendered child.
  await page.evaluate(()=>{
    for(const [id,top] of [['boxless-upper',50],['boxless-lower',125]]){
      const wrap=document.createElement('div');wrap.id=id+'-wrap';
      const button=document.createElement('button');button.id=id;button.textContent='Boxless save';
      Object.assign(button.style,{position:'fixed',left:'280px',top:top+'px',width:'160px',height:'48px'});
      wrap.append(button);document.body.append(wrap);
    }
  });
  const realBoxlessVisibility=id=>page.evaluate(id=>new Promise(resolve=>{
    const e=document.getElementById(id),rect=e.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===e;
    const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve({hit,visible:entry.isVisible,ratio:entry.intersectionRatio});},{trackVisibility:true,delay:100});
    observer.observe(e);
  }),id);
  for(const id of ['boxless-upper','boxless-lower']){
    for(const [property,hidden,clear] of [['opacity','0','1'],['contentVisibility','hidden','visible']]){
      await page.evaluate(({id,property,hidden})=>{
        const wrap=document.getElementById(id+'-wrap');wrap.style.display='contents';wrap.style[property]=hidden;
      },{id,property,hidden});
      const observed=await realBoxlessVisibility(id);
      assert(observed.hit&&observed.visible&&observed.ratio===1,'boxless actual paint fixture was not visible: '+JSON.stringify({id,property,observed}));
      r=await pointAt(page,{text:'Boxless save'});
      assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'boxless visible candidate disappeared: '+JSON.stringify({id,property,r}));
      r=await pointAt(page,{selector:'#'+id,text:'Boxless save'});assert(r.ok,'explicit visible boxless child failed: '+JSON.stringify(r));await checkTip(id);
      await page.evaluate(id=>document.getElementById(id+'-wrap').style.display='block',id);
      r=await pointAt(page,{text:'Boxless save'});assert(r.ok,'ordinary genuinely hidden ancestor blocked remaining button: '+JSON.stringify(r));
      await checkTip(id==='boxless-upper'?'boxless-lower':'boxless-upper');
      await page.evaluate(({id,property,clear})=>{const wrap=document.getElementById(id+'-wrap');wrap.style.display='contents';wrap.style[property]=clear;},{id,property,clear});
    }
    await page.evaluate(id=>document.getElementById(id+'-wrap').style.visibility='hidden',id);
    r=await pointAt(page,{text:'Boxless save'});assert(r.ok,'inherited visibility:hidden on boxless ancestor blocked remaining button');await checkTip(id==='boxless-upper'?'boxless-lower':'boxless-upper');
    await page.evaluate(id=>document.getElementById(id+'-wrap').style.visibility='visible',id);
  }
  await page.evaluate(()=>{document.getElementById('boxless-upper-wrap').remove();document.getElementById('boxless-lower-wrap').remove();});await waitRemoved();
  console.log('PASS visible boxless opacity/content-visibility candidates are ambiguous, both positions; true hiding and explicit selector controls');
  // Chromium does not suppress descendants of a non-replaced inline span
  // merely because content-visibility:hidden is declared on that span.
  await page.evaluate(()=>{
    for(const [id,top] of [['inline-upper',50],['inline-lower',125]]){
      const wrap=document.createElement('span');wrap.id=id+'-wrap';
      const button=document.createElement('button');button.id=id;button.textContent='Inline save';
      Object.assign(button.style,{position:'fixed',left:'280px',top:top+'px',width:'160px',height:'48px'});
      wrap.append(button);document.body.append(wrap);
    }
  });
  for(const id of ['inline-upper','inline-lower']){
    await page.evaluate(id=>{const wrap=document.getElementById(id+'-wrap');wrap.style.display='inline';wrap.style.contentVisibility='hidden';},id);
    const observed=await realBoxlessVisibility(id);
    assert(observed.hit&&observed.visible&&observed.ratio===1,'ordinary inline actual paint fixture incorrect '+JSON.stringify(observed));
    r=await pointAt(page,{text:'Inline save'});
    assert(!r.ok&&r.reason==='ambiguous'&&r.matches===2&&!await get(),'inline content-visibility erased visible candidate: '+JSON.stringify(r));
    r=await pointAt(page,{selector:'#'+id,text:'Inline save'});assert(r.ok,'visible inline child explicit selector failed');await checkTip(id);
    await page.evaluate(id=>document.getElementById(id+'-wrap').style.display='inline-block',id);
    r=await pointAt(page,{text:'Inline save'});assert(r.ok,'truly hidden inline-block child wrongly counted');await checkTip(id==='inline-upper'?'inline-lower':'inline-upper');
    await page.evaluate(id=>{const wrap=document.getElementById(id+'-wrap');wrap.style.display='inline';wrap.style.contentVisibility='visible';},id);
  }
  await page.evaluate(()=>{document.getElementById('inline-upper-wrap').remove();document.getElementById('inline-lower-wrap').remove();});await waitRemoved();
  console.log('PASS ordinary inline content-visibility:hidden leaves painted same-name controls ambiguous; inline-block true hiding contrast');

  r=await pointAt(page,{selector:'#edit'});assert(r.ok,'edit selector missing');
  await page.evaluate(()=>document.querySelector('#edit').id='edit-other');
  await waitRemoved();
  await page.evaluate(()=>document.querySelector('#edit-other').id='edit');
  console.log('PASS semantic identity after selector change');
  // Insert candidates during both asynchronous stages, not before the call.
  // A different-name insertion must not cause an unnecessary failure.
  for(const phase of ['first-observe','host-mounted']){
    for(const kind of ['same','default','different','same-clipped','default-clipped','same-boxless-opacity','same-boxless-content']){
      await page.evaluate(({phase,kind})=>{
        window.semanticRaceTriggered=false;
        const insert=()=>{
          if(window.semanticRaceTriggered)return;
          window.semanticRaceTriggered=true;
          const e=document.createElement('input');e.id='semantic-race-input';e.type=kind.startsWith('default')?'reset':'submit';
          if(!kind.startsWith('default'))e.value=kind.startsWith('same')?'Edit':'Different';
          if(kind.endsWith('clipped'))e.style.clipPath='inset(0 round 8px)';
          Object.assign(e.style,{position:'fixed',left:'280px',top:'50px',width:'130px',height:'42px'});
          if(kind.includes('boxless')){
            const wrap=document.createElement('div');wrap.id='semantic-race-wrap';wrap.style.display='contents';
            if(kind.endsWith('opacity'))wrap.style.opacity='0';else wrap.style.contentVisibility='hidden';
            wrap.append(e);document.body.append(wrap);
          }else document.body.append(e);
        };
        if(phase==='first-observe'){
          const NativeObserver=window.IntersectionObserver;
          window.stopSemanticRace=()=>{window.IntersectionObserver=NativeObserver;};
          window.IntersectionObserver=class extends NativeObserver{
            observe(target){
              super.observe(target);
              if(target.id==='edit'&&!window.semanticRaceTriggered)queueMicrotask(insert);
            }
          };
        }else{
          const watch=new MutationObserver(records=>{
            if(records.some(record=>[...record.addedNodes].some(n=>n.nodeType===1&&n.matches('[data-agent-page-arrow]')&&n.shadowRoot))){
              watch.disconnect();insert();
            }
          });
          watch.observe(document.documentElement,{childList:true,subtree:true});
          window.stopSemanticRace=()=>watch.disconnect();
        }
      },{phase,kind});
      try{
        r=await pointAt(page,{text:'Edit'});
        assert(await page.evaluate(()=>window.semanticRaceTriggered),'semantic candidate race did not run');
        if(kind==='different'){
          assert(r.ok,'unrelated candidate blocked valid target: '+JSON.stringify(r));await checkTip('edit');
        }else{
          const expected=kind.startsWith('same')?'ambiguous':'unverifiable-native-label';
          assert(!r.ok&&r.reason===expected&&!await get(),'semantic candidate race falsely succeeded: '+JSON.stringify({phase,kind,r}));
          if(kind.startsWith('same'))assert(r.matches===2,'wrong duplicate count after race');
        }
      }finally{
        await page.evaluate(()=>{window.stopSemanticRace();document.querySelector('#semantic-race-input')?.remove();document.querySelector('#semantic-race-wrap')?.remove();});
      }
    }
  }
  console.log('PASS first/final semantic confirmation rechecks duplicate and unknown labels including clipped and visible boxless ones; unrelated insertions still succeed');
  const cover=()=>page.evaluate(()=>{
    const e=document.querySelector('#edit'),b=e.getBoundingClientRect(),d=document.createElement('div');
    d.id='pointer-cover';Object.assign(d.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'});
    document.body.append(d);
  });
  const uncover=()=>page.evaluate(()=>document.querySelector('#pointer-cover')?.remove());
  await cover();
  r=await pointAt(page,{text:'Edit'});assert(!r.ok,'pointer-events:none opaque initial cover falsely succeeded');
  assert(!await get(),'initial occlusion left an arrow');
  await uncover();
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'edit missing before dynamic cover');
  await cover();await waitRemoved();await uncover();
  console.log('PASS pointer-events:none opaque initial and dynamic occlusion');
  await page.evaluate(()=>{
    const e=document.querySelector('#edit'),wrap=document.createElement('div');
    wrap.id='thin-clip';e.before(wrap);wrap.append(e);
  });
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'clipped target initially absent');
  await page.evaluate(()=>document.querySelector('#thin-clip').style.height='2px');
  await waitRemoved();
  r=await pointAt(page,{text:'Edit'});assert(!r.ok,'two-pixel sliver falsely succeeded');
  await page.evaluate(()=>{const w=document.querySelector('#thin-clip');w.replaceWith(w.firstElementChild);});
  console.log('PASS tiny visible sliver initial and dynamic');
  await page.evaluate(()=>{
    const e=document.createElement('button');e.id='css-clip-target';e.textContent='CSS clipped target';
    Object.assign(e.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'48px'});
    document.body.append(e);
  });
  for(const [property,value,clear] of [['clipPath','inset(23px 0)','none'],['clip','rect(23px, 160px, 25px, 0px)','auto']]){
    await page.evaluate(({property,value})=>document.querySelector('#css-clip-target').style[property]=value,{property,value});
    r=await pointAt(page,{text:'CSS clipped target'});assert(!r.ok&&!await get(),'2px '+property+' initially accepted');
    await page.evaluate(({property,clear})=>document.querySelector('#css-clip-target').style[property]=clear,{property,clear});
    r=await pointAt(page,{text:'CSS clipped target'});assert(r.ok,'clear CSS target not found');
    await page.evaluate(({property,value})=>document.querySelector('#css-clip-target').style[property]=value,{property,value});await waitRemoved();
    await page.evaluate(({property,clear})=>document.querySelector('#css-clip-target').style[property]=clear,{property,clear});
  }
  await page.evaluate(()=>document.querySelector('#css-clip-target').remove());
  console.log('PASS CSS clip-path and legacy clip 2px initial and dynamic rejection');
  // Paint containment can crop a centered sliver without overflow:hidden
  // or a CSS clip-path; the renderer's measured intersection is authoritative.
  await page.evaluate(()=>{
    const wrap=document.createElement('div');wrap.id='paint-clip';Object.assign(wrap.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'2px',contain:'paint',overflow:'visible'});
    const e=document.createElement('button');e.id='paint-clip-target';e.textContent='Paint clipped target';
    Object.assign(e.style,{position:'absolute',left:'0',top:'-23px',width:'160px',height:'48px'});
    wrap.append(e);document.body.append(wrap);
  });
  const paintedIntersection=await page.evaluate(()=>new Promise(resolve=>{
    const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve({height:entry.intersectionRect.height,ratio:entry.intersectionRatio,visible:entry.isVisible});},{trackVisibility:true,delay:100});
    observer.observe(document.querySelector('#paint-clip-target'));
  }));
  assert(paintedIntersection.height<=2&&paintedIntersection.ratio<.1,'paint containment fixture wrong: '+JSON.stringify(paintedIntersection));
  r=await pointAt(page,{text:'Paint clipped target'});assert(!r.ok&&!await get(),'renderer sliver initially accepted');
  await page.evaluate(()=>{const wrap=document.querySelector('#paint-clip');wrap.style.height='48px';wrap.firstElementChild.style.top='0';});
  r=await pointAt(page,{text:'Paint clipped target'});assert(r.ok,'fully visible contained target rejected');
  await page.evaluate(()=>{const wrap=document.querySelector('#paint-clip');wrap.style.height='2px';wrap.firstElementChild.style.top='-23px';});await waitRemoved();
  await page.evaluate(()=>document.querySelector('#paint-clip').remove());
  console.log('PASS renderer intersection geometry initial and dynamic sliver rejection',JSON.stringify(paintedIntersection));
  // A 20px high target crosses the 4px minimum without crossing the 10%
  // observer threshold (40% -> 15% -> 10%). Per-frame paint containment
  // geometry must remove it immediately at both 3px and 2px.
  await page.evaluate(()=>{
    const wrap=document.createElement('div');wrap.id='paint-threshold-wrap';
    Object.assign(wrap.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'8px',contain:'paint',overflow:'visible'});
    const e=document.createElement('button');e.id='paint-threshold-button';e.textContent='Dynamic threshold target';
    Object.assign(e.style,{position:'absolute',left:'0',top:'-6px',width:'160px',height:'20px',boxSizing:'border-box',padding:'0'});
    wrap.append(e);document.body.append(wrap);
  });
  const setPaintHeight=height=>page.evaluate(height=>{
    const wrap=document.getElementById('paint-threshold-wrap');wrap.style.height=height+'px';wrap.firstElementChild.style.top=((height-20)/2)+'px';
  },height);
  const paintRatio=()=>page.evaluate(()=>new Promise(resolve=>{
    const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve({height:entry.intersectionRect.height,ratio:entry.intersectionRatio,visible:entry.isVisible});},{trackVisibility:true,delay:100});
    observer.observe(document.getElementById('paint-threshold-button'));
  }));
  for(const height of [3,2]){
    await setPaintHeight(8);
    r=await pointAt(page,{text:'Dynamic threshold target'});assert(r.ok,'8px paint target initially failed: '+JSON.stringify(r));
    await setPaintHeight(height);
    const observed=await paintRatio();
    assert(observed.height===height&&Math.abs(observed.ratio-height/20)<.001&&observed.visible,'paint threshold fixture incorrect: '+JSON.stringify(observed));
    await waitRemoved();
    r=await pointAt(page,{text:'Dynamic threshold target'});assert(!r.ok&&!await get(),'fresh paint target at '+height+'px accepted');
  }
  await setPaintHeight(4);r=await pointAt(page,{text:'Dynamic threshold target'});assert(r.ok,'4px exact floor wrongly rejected');
  await setPaintHeight(1);await waitRemoved();
  await page.evaluate(()=>document.getElementById('paint-threshold-wrap').remove());
  console.log('PASS dynamic paint containment 8→3/2px within same observer ratio interval, 4px floor and 1px rejection');
  await page.evaluate(()=>{
    const wrap=document.createElement('div');wrap.id='fractional-clip-wrap';
    Object.assign(wrap.style,{position:'fixed',left:'280px',top:'50px',width:'160px',height:'8px',contain:'paint',overflow:'visible'});
    const e=document.createElement('button');e.id='fractional-clip-button';e.textContent='Fractional clip target';
    Object.assign(e.style,{position:'absolute',left:'0',top:'-6px',width:'160px',height:'20px',boxSizing:'border-box',padding:'0'});
    wrap.append(e);document.body.append(wrap);
  });
  const setFractional=({height,mode,border})=>page.evaluate(({height,mode,border})=>{
    const wrap=document.getElementById('fractional-clip-wrap');
    wrap.style.contain=mode==='overflow'?'none':mode;wrap.style.overflow=mode==='overflow'?'hidden':'visible';
    wrap.style.border=border?'0.5px solid transparent':'none';
    wrap.style.height=height+'px';wrap.firstElementChild.style.top=((height-20)/2)+'px';
  },{height,mode,border});
  const observeFractional=()=>page.evaluate(()=>new Promise(resolve=>{
    const wrap=document.getElementById('fractional-clip-wrap');
    const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve({height:entry.intersectionRect.height,ratio:entry.intersectionRatio,visible:entry.isVisible,clientHeight:wrap.clientHeight});},{trackVisibility:true,delay:100});
    observer.observe(document.getElementById('fractional-clip-button'));
  }));
  for(const [mode,height,border] of [['paint',3.75,false],['strict',3.75,false],['overflow',3.75,false],['paint',3.99,false],['paint',3.75,true]]){
    await setFractional({height:8,mode,border});
    r=await pointAt(page,{text:'Fractional clip target'});assert(r.ok,'fractional fixture 8px initial failed: '+JSON.stringify({mode,border,r}));
    await setFractional({height,mode,border});
    const observed=await observeFractional();
    assert(observed.visible&&observed.height<4&&observed.height>=3.5&&observed.clientHeight===4&&observed.ratio>.1,'rounded fractional fixture did not reproduce: '+JSON.stringify({mode,height,border,observed}));
    await waitRemoved();
    r=await pointAt(page,{text:'Fractional clip target'});assert(!r.ok&&!await get(),'fractional clipped target retry falsely drew');
  }
  await setFractional({height:4,mode:'paint',border:false});r=await pointAt(page,{text:'Fractional clip target'});assert(r.ok,'fractional geometry rejected exact 4px floor');
  await page.evaluate(()=>document.getElementById('fractional-clip-wrap').remove());await waitRemoved();
  console.log('PASS fractional paint/strict/overflow and bordered clipping 3.75–3.99px with rounded clientHeight=4; 4px still accepted');
  const point=await page.evaluate(()=>{const r=document.querySelector('#edit').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  r=await pointAt(page,point);assert(r.ok,'coordinate target missing: '+JSON.stringify(r));
  const coordinateArrow=await get();assert(Math.abs(coordinateArrow.tip.x-point.x)<.1&&Math.abs(coordinateArrow.tip.y-point.y)<.1,'coordinate tip incorrect');
  await page.evaluate(()=>document.querySelector('#edit').textContent='Changed');
  await waitRemoved();
  await page.evaluate(()=>document.querySelector('#edit').textContent='Edit');
  await cover();r=await pointAt(page,point);assert(!r.ok,'covered coordinate falsely succeeded');await uncover();
  console.log('PASS coordinate snapshot exact position, mutation, initial occlusion');
  // Trigger a deterministic same-size mutation at first visibility observe(),
  // before the native renderer can deliver confirmation.
  for(const restoreOriginal of [false,true]){
    await page.evaluate(restoreOriginal=>{
      const NativeObserver=window.IntersectionObserver;
      window.restoreArrowObserver=()=>{window.IntersectionObserver=NativeObserver;};
      window.coordinateRaceTriggered=false;
      window.IntersectionObserver=class extends NativeObserver {
        observe(target){
          super.observe(target);
          if(target.id==='edit'&&!window.coordinateRaceTriggered){
            queueMicrotask(()=>{
              window.coordinateRaceTriggered=true;
              target.textContent='Delete now';
              if(restoreOriginal)target.textContent='Edit';
            });
          }
        }
      };
    },restoreOriginal);
    try{
      r=await pointAt(page,point);
      assert(await page.evaluate(()=>window.coordinateRaceTriggered),'race fixture did not run');
      assert(!r.ok,'same-sized coordinate mutation during confirmation falsely succeeded');
      assert(!await get(),'coordinate race left an arrow');
    }finally{
      await page.evaluate(()=>{window.restoreArrowObserver();document.querySelector('#edit').textContent='Edit';});
    }
  }
  // Mutate after this invocation appends its overlay but before the two
  // rendering frames have completed; own-overlay append alone must be ignored.
  await page.evaluate(()=>{
    window.coordinatePaintRaceTriggered=false;
    const watch=new MutationObserver(records=>{
      if(records.some(record=>[...record.addedNodes].some(n=>n.nodeType===1&&n.matches('[data-agent-page-arrow]')&&n.shadowRoot))){
        watch.disconnect();window.coordinatePaintRaceTriggered=true;
        document.querySelector('#edit').textContent='Delete at paint';
      }
    });
    watch.observe(document.documentElement,{childList:true,subtree:true});
  });
  r=await pointAt(page,point);
  assert(await page.evaluate(()=>window.coordinatePaintRaceTriggered),'paint race fixture did not run');
  assert(!r.ok&&!await get(),'coordinate mutation during final rendering falsely succeeded');
  await page.evaluate(()=>document.querySelector('#edit').textContent='Edit');
  r=await pointAt(page,point);assert(r.ok,'ordinary coordinate marking failed after race rejection');
  console.log('PASS coordinate mutation during first confirmation, transient revert, final render, static retry');
  // A top-level hit is merely the iframe or shadow host. Neither its
  // rectangle nor the top-level scroll state identifies the inner control.
  const nestedHtml='<style>body{margin:0}button{display:block;position:absolute;width:120px;height:42px;left:40px}#edit{top:30px}#delete{top:94px}.tall{height:600px}</style><div class="tall"><button id="edit">Edit</button><button id="delete">Delete</button></div>';
  await page.evaluate(async html=>{
    const iframe=document.createElement('iframe');iframe.id='coordinate-frame';
    Object.assign(iframe.style,{position:'fixed',left:'400px',top:'180px',width:'500px',height:'155px',border:'0'});
    await new Promise(resolve=>{iframe.onload=resolve;iframe.srcdoc=html;document.body.append(iframe);});
  },nestedHtml);
  const nestedPoint={x:490,y:231};
  assert(await page.evaluate(()=>document.querySelector('#coordinate-frame').contentDocument.elementFromPoint(90,51)?.id==='edit'),'iframe first target fixture wrong');
  r=await pointAt(page,nestedPoint);
  assert(!r.ok&&r.reason==='coordinate-unsupported-boundary'&&!await get(),'iframe coordinate falsely accepted: '+JSON.stringify(r));
  const iframeMoved=await page.evaluate(async()=>{
    const frame=document.querySelector('#coordinate-frame'),before=frame.getBoundingClientRect().toJSON();
    frame.contentWindow.scrollTo(0,64);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const after=frame.getBoundingClientRect().toJSON();
    return {same:before.top===after.top&&before.left===after.left&&before.width===after.width&&before.height===after.height,
      inner:frame.contentDocument.elementFromPoint(90,51)?.id,topHit:document.elementFromPoint(490,231)?.id};
  });
  assert(iframeMoved.same&&iframeMoved.inner==='delete'&&iframeMoved.topHit==='coordinate-frame','iframe scroll fixture did not switch target');
  assert(!await get(),'iframe scroll left an arrow');
  r=await pointAt(page,nestedPoint);assert(!r.ok&&!await get(),'scrolled iframe coordinate falsely accepted');
  await page.evaluate(()=>document.querySelector('#coordinate-frame').remove());
  console.log('PASS iframe scroll retargets inner control but no coordinate arrow can remain');
  for(const mode of ['open','closed']){
    await page.evaluate(mode=>{
      const host=document.createElement('div');host.id='coordinate-shadow';
      Object.assign(host.style,{position:'fixed',left:'400px',top:'180px',width:'500px',height:'155px'});
      const root=host.attachShadow({mode});window.coordinateTestRoot=root;
      root.innerHTML='<style>#scroller{height:155px;overflow:auto;position:relative}.tall{height:600px;position:relative}button{position:absolute;left:40px;width:120px;height:42px}#edit{top:30px}#delete{top:94px}</style><div id="scroller"><div class="tall"><button id="edit">Edit</button><button id="delete">Delete</button></div></div>';
      document.body.append(host);
    },mode);
    assert(await page.evaluate(()=>window.coordinateTestRoot.elementFromPoint(490,231)?.id==='edit'),'shadow first target fixture wrong');
    if(mode==='closed')assert(await page.evaluate(()=>document.querySelector('#coordinate-shadow').shadowRoot===null),'closed root unexpectedly inspectable');
    r=await pointAt(page,nestedPoint);
    assert(!r.ok&&r.reason==='coordinate-unsupported-boundary'&&!await get(),mode+' shadow coordinate falsely accepted: '+JSON.stringify(r));
    const shadowMoved=await page.evaluate(async()=>{
      const host=document.querySelector('#coordinate-shadow'),root=window.coordinateTestRoot,before=host.getBoundingClientRect().toJSON();
      root.querySelector('#scroller').scrollTop=64;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const after=host.getBoundingClientRect().toJSON();
      return {same:before.top===after.top&&before.left===after.left&&before.width===after.width&&before.height===after.height,
        inner:root.elementFromPoint(490,231)?.id,topHit:document.elementFromPoint(490,231)?.id};
    });
    assert(shadowMoved.same&&shadowMoved.inner==='delete'&&shadowMoved.topHit==='coordinate-shadow',mode+' shadow scroll fixture did not switch target');
    assert(!await get(),mode+' shadow scroll left an arrow');
    r=await pointAt(page,nestedPoint);assert(!r.ok&&!await get(),'scrolled '+mode+' shadow coordinate falsely accepted');
    await page.evaluate(()=>{document.querySelector('#coordinate-shadow').remove();delete window.coordinateTestRoot;});
    console.log('PASS '+mode+' shadow scroll retargets inner control but no coordinate arrow can remain');
  }
  // A genuinely closed author root cannot be distinguished from a plain
  // eligible host. Guard the raw point, but preserve the semantic path.
  await page.evaluate(()=>{
    const host=document.createElement('div');host.id='coordinate-plain';host.textContent='Plain target';
    Object.assign(host.style,{position:'fixed',left:'400px',top:'180px',width:'500px',height:'155px',background:'#ddd'});
    document.body.append(host);
  });
  r=await pointAt(page,nestedPoint);
  assert(!r.ok&&r.reason==='coordinate-unsupported-boundary','uninspectable host-eligible element accepted');
  r=await pointAt(page,{selector:'#coordinate-plain'});assert(r.ok,'semantic marking of explicit ordinary host failed');
  await page.evaluate(()=>document.querySelector('#coordinate-plain').remove());await waitRemoved();
  r=await pointAt(page,point);assert(r.ok,'ordinary coordinate button stopped working');
  console.log('PASS conservative closed-shadow boundary and ordinary semantic/coordinate fallback');
  // Real pointer movement may trigger a pure CSS hover paint change, with
  // no DOM mutation and unchanged hit testing; raw snapshots must expire.
  await page.mouse.move(20,20);
  await page.evaluate(()=>{
    const box=document.createElement('div');box.id='coordinate-hover-box';
    box.innerHTML='<button id="coordinate-hover-target">Edit hover</button><div id="coordinate-hover-sheet">Delete</div><style>#coordinate-hover-box{position:fixed;left:400px;top:180px;width:160px;height:48px}#coordinate-hover-target{width:100%;height:100%}#coordinate-hover-sheet{display:none;position:absolute;inset:0;background:#fbeaea;pointer-events:none}#coordinate-hover-box:hover #coordinate-hover-sheet{display:block}</style>';
    document.body.append(box);
  });
  const hoverPoint={x:480,y:204};
  assert(await page.evaluate(()=>getComputedStyle(document.querySelector('#coordinate-hover-sheet')).display==='none'),'hover fixture starts active');
  r=await pointAt(page,hoverPoint);assert(r.ok,'ordinary hover coordinate target initially missing: '+JSON.stringify(r));
  await page.mouse.move(hoverPoint.x,hoverPoint.y);
  await waitRemoved();
  assert(await page.evaluate(()=>getComputedStyle(document.querySelector('#coordinate-hover-sheet')).display==='block'&&document.elementFromPoint(480,204)?.id==='coordinate-hover-target'),'hover fixture did not visually replace original label');
  r=await pointAt(page,hoverPoint);assert(!r.ok&&!await get(),'covered hover coordinate succeeded');
  await page.mouse.move(20,20);
  r=await pointAt(page,hoverPoint);assert(r.ok,'coordinate could not be refreshed after hover cleared');
  await page.evaluate(()=>document.querySelector('#coordinate-hover-box').remove());await waitRemoved();
  console.log('PASS actual pointer hover invalidates coordinate snapshot without DOM mutation; clear retry works');
  await page.evaluate(()=>{
    window.coordinateClosePageClicks=0;
    window.countCoordinateClick=()=>window.coordinateClosePageClicks++;
    document.addEventListener('click',window.countCoordinateClick);
  });
  r=await pointAt(page,point);assert(r.ok,'ordinary coordinate target lost close behavior');
  const rawClose=await get();
  await page.mouse.click(rawClose.close.x,rawClose.close.y,{label:'close coordinate arrow'});
  assert(!await get(),'coordinate close failed');
  assert(await page.evaluate(()=>window.coordinateClosePageClicks===0),'coordinate close click leaked to page');
  await page.evaluate(()=>document.removeEventListener('click',window.countCoordinateClick));
  console.log('PASS raw-coordinate close remains clickable despite interaction invalidation');

  const timings=[];
  for(let i=0;i<15;i++){
    const start=performance.now();r=await pointAt(page,{text:i%2?'Delete':'Edit'});
    assert(r.ok,JSON.stringify(r)); timings.push(performance.now()-start);
  }
  console.log('15 page-evaluate times (ms)',timings.map(x=>x.toFixed(2)),
    'median',timings.sort((a,b)=>a-b)[7].toFixed(2));
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'edit missing');
  const arrow=await get();
  assert(await page.evaluate(({shaft})=>!document.elementFromPoint(shaft.x,shaft.y)?.shadowRoot,arrow),
    'shaft blocks page clicks');
  await page.mouse.click(arrow.close.x,arrow.close.y,{label:'close test arrow'});
  assert(!await get(),'close failed');
  assert(await page.evaluate(()=>!!document.getElementById('site-node')),'site element deleted');
  console.log('PASS close, click-through, ownership');
  await page.evaluate(()=>{
    const t=document.createElement('button');t.id='avoid-target';t.textContent='Close avoidance target';
    Object.assign(t.style,{position:'fixed',left:'400px',top:'160px',width:'160px',height:'48px'});
    document.body.append(t);
  });
  r=await pointAt(page,{text:'Close avoidance target'});assert(r.ok,'avoidance baseline target not found');
  const baselineClose=(await get()).close;
  for(const kind of ['label','switch']){
    await page.evaluate(({kind,point})=>{
      const n=document.createElement(kind==='label'?'label':'div');n.id='avoid-neighbor';n.textContent=kind==='label'?'Subscribe':'Enabled';
      Object.assign(n.style,{position:'fixed',left:(point.x-40)+'px',top:(point.y-16)+'px',width:'80px',height:'32px',background:'#ddd'});
      if(kind==='label'){
        const input=document.createElement('input');input.id='avoid-checkbox';input.type='checkbox';
        Object.assign(input.style,{position:'fixed',left:(point.x+55)+'px',top:(point.y-8)+'px'});
        document.body.append(input);n.htmlFor=input.id;
      }else{n.setAttribute('role','switch');n.tabIndex=0;n.setAttribute('aria-checked','false');}
      document.body.append(n);
    },{kind,point:baselineClose});
    r=await pointAt(page,{text:'Close avoidance target'});assert(r.ok,'no safe alternative around '+kind);
    const a=await get();
    const clear=await page.evaluate(({point,close})=>{
      const n=document.getElementById('avoid-neighbor'),r=n.getBoundingClientRect();
      return document.elementFromPoint(point.x,point.y)?.closest('#avoid-neighbor')===n&&
        (close.x+12<=r.left||close.x-12>=r.right||close.y+12<=r.top||close.y-12>=r.bottom);
    },{point:baselineClose,close:a.close});
    assert(clear,'close still covers '+kind+' '+JSON.stringify(a.close));
    await page.evaluate(()=>{document.getElementById('avoid-neighbor').remove();document.getElementById('avoid-checkbox')?.remove();});
  }
  await page.evaluate(()=>document.getElementById('avoid-target').remove());await waitRemoved();
  console.log('PASS close-button avoidance protects associated label and focusable switch');
  r=await pointAt(page,{text:'Edit'});assert(r.ok,'edit missing');
  await page.evaluate(()=>document.getElementById('edit').remove());
  await page.waitForFunction(()=>![...document.querySelectorAll('[data-agent-page-arrow]')].some(e=>e.shadowRoot),undefined,{timeout:3000});
  console.log('PASS target removed');

  // Synthetic pressure test. Compare the same animated target with and
  // without an arrow; the frame rate is diagnostic (not a machine-specific
  // hard threshold), while bounded hit-test activity is a regression gate.
  for(const count of [1000,10000]){
    await page.goto('data:text/html,'+encodeURIComponent(`<meta charset="utf-8">
      <title>Arrow animation pressure ${count}</title>
      <style>body{margin:0}.canvas{position:fixed;inset:0;overflow:hidden}
      .cell{position:absolute;width:8px;height:8px;background:#ddd}
      #target{position:fixed;top:180px;left:200px;width:120px;height:36px;z-index:1;
      animation:move 1.4s ease-in-out infinite alternate}@keyframes move{to{transform:translateX(100px)}}</style>
      <div class="canvas"></div><button id="target">Moving target</button>
      <script>const f=document.createDocumentFragment();for(let i=0;i<${count};i++){
      const e=document.createElement('div');e.className='cell';
      e.style.left=(i%120)*8+'px';e.style.top=Math.floor(i/120)*8+'px';f.append(e)}
      document.querySelector('.canvas').append(f);</script>`));
    await page.evaluate(()=>{
      let hits=0;
      for(const name of ['elementFromPoint','elementsFromPoint']){
        const original=document[name].bind(document);
        document[name]=(...args)=>{hits++;return original(...args);};
      }
      window.measureArrowFrames=duration=>new Promise(resolve=>{
        const start=performance.now();let frames=0,maxHits=0,totalHits=0,missing=0;
        hits=0;
        const tick=()=>{
          frames++;maxHits=Math.max(maxHits,hits);totalHits+=hits;hits=0;
          if(!document.querySelector('div[data-agent-page-arrow]')?.shadowRoot)missing++;
          const elapsed=performance.now()-start;
          if(elapsed<duration)requestAnimationFrame(tick);
          else resolve({fps:Math.round(frames*1000/elapsed),maxHits,totalHits,frames,missing});
        };
        requestAnimationFrame(tick);
      });
    });
    const measure=()=>page.evaluate(()=>window.measureArrowFrames(1100));
    const baseline=await measure();
    r=await pointAt(page,{selector:'#target'});assert(r.ok,'pressure test target missing: '+JSON.stringify(r));
    const annotated=await measure();
    assert(annotated.missing===0,'arrow disappeared during pressure animation: '+JSON.stringify(annotated));
    assert(annotated.maxHits<=35,'reused direction exceeded expected bounded per-frame queries: '+JSON.stringify(annotated));
    const marker=await get();
    await page.mouse.click(marker.close.x,marker.close.y,{label:'close pressure test arrow'});
    await waitRemoved();
    const after=await measure();
    console.log('PRESSURE',count,JSON.stringify({baseline,annotated,after}));
  }

  // body overflow can propagate to the viewport, but explicit paint
  // containment on body is an independent clipping box.
  await page.goto('data:text/html,'+encodeURIComponent(`<meta charset=utf-8><title>Body clip regression</title>
    <style>html{margin:0}body{position:relative;margin:180px 0 0 280px;width:160px;height:8px;contain:paint;overflow:visible}
    #body-target{position:absolute;left:0;top:-6px;width:160px;height:20px;box-sizing:border-box;padding:0}</style>
    <button id="body-target">Body clip target</button>`));
  const bodyHeight=height=>page.evaluate(height=>{
    document.body.style.height=height+'px';document.getElementById('body-target').style.top=((height-20)/2)+'px';
  },height);
  const bodyIntersection=()=>page.evaluate(()=>new Promise(resolve=>{
    const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve({height:entry.intersectionRect.height,ratio:entry.intersectionRatio,visible:entry.isVisible});},{trackVisibility:true,delay:100});
    observer.observe(document.getElementById('body-target'));
  }));
  for(const height of [3,2]){
    await bodyHeight(8);r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'body 8px initial failed: '+JSON.stringify(r));
    await bodyHeight(height);
    const observed=await bodyIntersection();
    assert(observed.height===height&&observed.visible&&Math.abs(observed.ratio-height/20)<.001,'body containment fixture wrong: '+JSON.stringify(observed));
    await waitRemoved();
    r=await pointAt(page,{text:'Body clip target'});assert(!r.ok&&!await get(),'body clip retry falsely drew');
  }
  await bodyHeight(4);r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'body clipping rejected exact 4px floor');
  await page.evaluate(()=>{document.body.style.contain='none';document.body.style.overflow='hidden';document.body.style.height='3px';document.getElementById('body-target').style.top='0';});
  const propagated=await bodyIntersection();
  assert(propagated.visible&&propagated.height>=4,'ordinary body overflow propagation fixture wrong: '+JSON.stringify(propagated));
  r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'ordinary body overflow incorrectly treated as own paint clip');
  console.log('PASS body paint containment 8→3/2px withdraws, 4px floor, ordinary viewport-propagated overflow unaffected');
  for(const rootOverflow of ['hidden','auto','clip']){
    await page.evaluate(rootOverflow=>{
      document.documentElement.style.overflow=rootOverflow;document.body.style.contain='none';document.body.style.overflow='hidden';
    },rootOverflow);
    for(const height of [3,2]){
      await bodyHeight(8);r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'body own overflow initial 8px failed: '+JSON.stringify({rootOverflow,r}));
      await bodyHeight(height);
      const observed=await bodyIntersection();
      assert(observed.height===height&&observed.visible&&Math.abs(observed.ratio-height/20)<.001,'body own overflow measurable fixture wrong: '+JSON.stringify({rootOverflow,observed}));
      await waitRemoved();
      r=await pointAt(page,{text:'Body clip target'});assert(!r.ok&&!await get(),'body own overflow retry falsely drew');
    }
    await bodyHeight(4);r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'body own overflow exact 4px wrongly rejected');
  }
  await page.evaluate(()=>{document.documentElement.style.overflow='visible';document.body.style.overflow='hidden';document.body.style.height='3px';document.getElementById('body-target').style.top='0';});
  const rootVisible=await bodyIntersection();
  assert(rootVisible.visible&&rootVisible.height===20,'visible root propagation control incorrect: '+JSON.stringify(rootVisible));
  r=await pointAt(page,{text:'Body clip target'});assert(r.ok,'visible root propagated overflow should not clip target');
  console.log('PASS body own overflow under html hidden/auto/clip 8→3/2px, 4px boundary; html visible propagation stays 20px');

}catch(e){console.error(e);throw e;}finally{await task.finish({keep:[]});}
