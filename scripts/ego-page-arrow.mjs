// Ego Lite page-only pointer. No native screen coordinates or compiler.
export async function pointAt(page, target = {}) {
  return page.evaluate(async (input) => {
    const start = performance.now();
    const {text, selector, x, y} = input || {};
    const key = Symbol.for('mac-screen-annotation.ego-page-arrow.v2');
    // Remove only the instance we created, never nodes matched by an attribute.
    window[key]?.remove();
    let coordinateObserver, coordinateChanged=false, coordinateHost=null, coordinateInvalidate=null, activeHost=null;
    // A coordinate is a snapshot: pointer/focus interaction can change paint
    // via :hover/:active/:focus without changing a single DOM node.
    const coordinateEvents=['scroll','resize','animationstart','transitionrun',
      'pointermove','pointerover','pointerout','pointerdown','pointerup',
      'wheel','keydown','keyup','focusin','focusout'];
    function coordinateChange(event) {
      // The close control must remain usable; interaction with our own
      // shadow host is not interaction with page content.
      if(event&&coordinateHost&&
         (event.composedPath().includes(coordinateHost)||event.relatedTarget===coordinateHost))return;
      coordinateChanged=true;coordinateInvalidate?.();
    }
    function externalChanges(records) {
      return records.some(r=>{
        if(!coordinateHost)return true;
        if(r.target===coordinateHost||coordinateHost.contains(r.target))return false;
        // Appending/removing our own overlay is not a page layout change.
        if(r.type==='childList'){
          const nodes=[...r.addedNodes,...r.removedNodes];
          if(nodes.length&&nodes.every(n=>n===coordinateHost))return false;
        }
        return true;
      });
    }
    function coordinateWasChanged() {
      if(coordinateObserver&&externalChanges(coordinateObserver.takeRecords()))coordinateChanged=true;
      return coordinateChanged;
    }
    function stopCoordinateWatch() {
      coordinateObserver?.disconnect();
      coordinateObserver=null;
      for(const event of coordinateEvents)window.removeEventListener(event,coordinateChange,true);
    }
    const pending={remove(){stopCoordinateWatch();if(window[key]===pending)delete window[key];}};
    window[key]=pending;
    const fail = (reason, extra = {}) => {
      pending.remove();return {ok:false,reason,...extra};
    };
    const norm = s => String(s ?? '').trim().replace(/\s+/g, ' ');
    // Native input buttons are default text-search candidates too; ordinary
    // form inputs are not. Otherwise a same-named HTML button looks unique.
    const defaultSelector = 'button,input[type=button],input[type=submit],input[type=reset],a,[role=button],[role=menuitem],[role=tab],summary,label';
    const interactive = 'button,a[href],input,select,textarea,summary,label,[role=button],[role=menuitem],[role=tab],[role=link],[role=switch],[role=checkbox],[role=radio],[contenteditable=true]';

    // A fixed DOM overlay cannot reliably cover a native top-layer surface.
    function topLayerPresent() {
      return !!(document.fullscreenElement || document.querySelector('dialog:modal, [popover]:popover-open'));
    }
    // clientWidth/clientHeight are integer metrics: round-up cannot
    // establish a strict 4 CSS px floor. Intersect them with the fractional
    // border-adjusted viewport rectangle. Where a scrollbar/gutter is
    // apparent, leave a half-pixel margin for the rounded client metric.
    function fractionalClip(start,end,offset,size,borderStart,borderEnd) {
      const first=start+(parseFloat(borderStart)||0);
      const last=end-(parseFloat(borderEnd)||0);
      const gutter=last-first-size>.5;
      const clientStart=start+offset;
      return {
        start:Math.max(first,clientStart+(gutter&&clientStart-first>.5 ? .5 : 0)),
        end:Math.min(last,clientStart+size-(gutter ? .5 : 0))
      };
    }
    // A boxless layer does not paint; content-visibility also does not
    // reliably suppress descendants of an ordinary non-atomic inline box.
    // Native rendered visibility remains the final drawing authority.
    function hiddenByPaintLayer(s) {
      return s.display!=='contents'&&
        (Number(s.opacity)===0||(s.display!=='inline'&&s.contentVisibility==='hidden'));
    }
    function bodyOwnOverflow() {
      const root=getComputedStyle(document.documentElement);
      // Body overflow propagates to the viewport when both root axes are
      // visible. Otherwise the body retains its own overflow clip.
      return root.overflowX!=='visible'||root.overflowY!=='visible';
    }
    function targetRect(el) {
      if (!el?.isConnected || topLayerPresent()) return null;
      const b = el.getBoundingClientRect();
      let r = {left:Math.max(0,b.left), right:Math.min(innerWidth,b.right),
        top:Math.max(0,b.top), bottom:Math.min(innerHeight,b.bottom)};
      for(let n=el;n;n=n.parentElement) {
        const s=getComputedStyle(n);
        if(s.display==='none'||s.visibility!=='visible')return null;
        // A display:contents ancestor does not generate a painting box.
        // Its opacity/content-visibility/clip cannot establish that the
        // descendant is hidden; visibility inheritance is checked above.
        if(s.display==='contents')continue;
        if(hiddenByPaintLayer(s))return null;
        // Arbitrary CSS clip shapes may expose only a tiny or disjoint region
        // while leaving the element's ordinary bounding box unchanged.
        // Prefer a native fallback rather than guess the usable shape.
        if(s.clipPath!=='none'||s.clip!=='auto')return null;
        if(n!==el && n!==document.documentElement) {
          // Paint containment clips descendants even with overflow:visible.
          // Keep the 4px geometric floor independent of IO ratio callbacks.
          const paintClip=s.display!=='inline'&&
            (/(^|\s)(paint|strict|content)(\s|$)/.test(s.contain)||s.contentVisibility==='auto');
          const overflowX=/^(auto|scroll|hidden|clip)$/.test(s.overflowX);
          const overflowY=/^(auto|scroll|hidden|clip)$/.test(s.overflowY);
          // Body overflow may propagate to the viewport, but a non-visible
          // root overflow leaves the body with its own rectangular clip.
          const ownOverflow=n!==document.body||((overflowX||overflowY)&&bodyOwnOverflow());
          const clipX=paintClip||(ownOverflow&&overflowX);
          const clipY=paintClip||(ownOverflow&&overflowY);
          if(clipX||clipY){
            const a=n.getBoundingClientRect();
            if(clipX){
              const clip=fractionalClip(a.left,a.right,n.clientLeft,n.clientWidth,s.borderLeftWidth,s.borderRightWidth);
              r.left=Math.max(r.left,clip.start);
              r.right=Math.min(r.right,clip.end);
            }
            if(clipY){
              const clip=fractionalClip(a.top,a.bottom,n.clientTop,n.clientHeight,s.borderTopWidth,s.borderBottomWidth);
              r.top=Math.max(r.top,clip.start);
              r.bottom=Math.min(r.bottom,clip.end);
            }
          }
        }
      }
      // A tiny sliver is not a useful visible target, on initial draw or follow.
      if(r.right-r.left<4||r.bottom-r.top<4||
         (r.right-r.left)*(r.bottom-r.top)<b.width*b.height*.1)return null;
      return r;
    }
    // Candidate identity is separate from whether we can safely draw. A
    // clipped or mouse-transparent same-named element may still be visible
    // to the human. Only discard clear invisibility, not a failed hit test,
    // small visible sliver, unsupported shape, or uncertain paint geometry.
    function possiblyVisible(el) {
      if(!el?.isConnected)return false;
      const inViewport=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&
        r.left<innerWidth&&r.top<innerHeight;
      let selfStyle;
      for(let n=el;n;n=n.parentElement){
        const s=getComputedStyle(n);
        if(n===el)selfStyle=s;
        if(s.display==='none')return false;
        // Boxless ancestors cannot hide their rendered descendants by
        // opacity or content-visibility alone.
        if(hiddenByPaintLayer(s))return false;
      }
      if(selfStyle.visibility==='visible'){
        if(inViewport(el.getBoundingClientRect()))return true;
        // A display:contents/zero-size control may still expose child text.
        if(el.childNodes.length){
          const range=document.createRange();range.selectNodeContents(el);
          if([...range.getClientRects()].some(inViewport))return true;
        }
      }
      // A descendant may explicitly override inherited visibility:hidden,
      // or extend outside its host's own bounds. Count such candidates
      // conservatively; the drawing path still requires safe target bounds.
      for(const child of el.querySelectorAll('*')){
        const s=getComputedStyle(child);
        if(s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0&&
           inViewport(child.getBoundingClientRect()))return true;
      }
      return false;
    }
    function hitTarget(el, px, py, ignoreOwnClose=false) {
      let hit=document.elementFromPoint(px,py);
      if(ignoreOwnClose&&hit===activeHost)
        hit=document.elementsFromPoint(px,py).find(node=>node!==activeHost);
      return !!hit && (hit===el||el.contains(hit));
    }
    // The outer document cannot see coordinate changes inside embedded
    // documents or author shadow trees. Closed roots report null for
    // shadowRoot; their eligible host elements must also fail closed.
    // Host-name list: DOM Standard, "valid shadow host name".
    const possibleShadowHosts=new Set([
      'article','aside','blockquote','body','div','footer','h1','h2','h3','h4','h5','h6',
      'header','main','nav','p','section','span'
    ]);
    function coordinateBoundary(el) {
      if(!el||el.getRootNode()!==document)return true;
      if(['iframe','frame','object','embed'].includes(el.localName))return true;
      if(el.namespaceURI==='http://www.w3.org/1999/xhtml'&&
         (possibleShadowHosts.has(el.localName)||el.localName.includes('-')||el.hasAttribute('is')))return true;
      for(let n=el;n;n=n.parentElement){
        if(n.shadowRoot||n.assignedSlot)return true;
        // A custom ancestor may have a closed shadow tree and slotted content.
        if(n.namespaceURI==='http://www.w3.org/1999/xhtml'&&
           (n.localName.includes('-')||n.hasAttribute('is')))return true;
      }
      return false;
    }
    // Prefer what a human can actually read. An obsolete title or aria-label
    // cannot override a different non-empty visible label. Remember the original
    // source as well: following must not silently switch to another field.
    function textLabel(e) {
      // Native input buttons display value rather than child text.
      if(e.tagName==='INPUT'&&['button','submit','reset'].includes(e.type)){
        const value=norm(e.value);
        // CSS text-transform (including inherited rules and language-specific
        // casing) changes the rendered native button label without changing
        // value. It is safer to flag it as unresolved than reconstruct it.
        if(getComputedStyle(e).textTransform!=='none'||
           ((e.type==='submit'||e.type==='reset')&&!e.hasAttribute('value')&&!value))
          return {source:'unverifiable-native',label:''};
        if(value)return {source:'visible-value',label:value};
      }
      for(const [source,value] of [['visible',e.innerText],['aria-label',e.getAttribute('aria-label')],['title',e.getAttribute('title')]]){
        const label=norm(value);
        if(label)return {source,label};
      }
      return {source:null,label:''};
    }
    // innerText is not a pixel-level visible label: it can include visually
    // hidden accessibility text and omit CSS-generated text. Inspect those
    // readily detectable cases, but never reconstruct an uncertain name as
    // a successful match. Only treat plausible name overlaps as unresolved
    // so an unrelated decorative control cannot block every menu lookup.
    function zeroTextColor(value) {
      const v=String(value||'').trim().toLowerCase();
      return v==='transparent'||/^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(v)||/\/\s*0(?:\.0+)?%?\)$/.test(v);
    }
    function textPaintHidden(s) {
      return zeroTextColor(s.color)||zeroTextColor(s.webkitTextFillColor)||parseFloat(s.fontSize)===0;
    }
    function visibleLabelRisk(e,label,wanted) {
      // Native buttons have a value-backed painted label, not child text.
      // Recheck its own text paint before skipping DOM fragment inspection.
      if(e.tagName==='INPUT')
        return label.source==='visible-value'&&label.label===wanted&&textPaintHidden(getComputedStyle(e));
      const hidden=[],generatedBefore=[],generatedAfter=[];
      for(const node of [e,...e.querySelectorAll('*')]){
        if(node.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
        const s=getComputedStyle(node);
        if(s.display==='none'||s.visibility!=='visible')continue;
        const fragment=norm(node.innerText);
        const boxless=s.display==='contents';
        const textHidden=textPaintHidden(s);
        const visuallyHidden=(!boxless&&(hiddenByPaintLayer(s)||s.clipPath!=='none'||s.clip!=='auto'))||textHidden;
        // Whole-target clips already have a separate drawing/ambiguity rule;
        // hidden *text fragments* are what makes the DOM label uncertain.
        if(fragment&&((node!==e&&visuallyHidden)||textHidden))hidden.push(fragment);
        if(!boxless&&hiddenByPaintLayer(s))continue;
        for(const pseudo of ['::before','::after']){
          const p=getComputedStyle(node,pseudo),content=p.content;
          if(p.display==='none'||p.visibility!=='visible'||Number(p.opacity)===0||
             content==='none'||content==='normal'||!content)continue;
          // Chromium serializes rendered attr()/literal content as quoted
          // text; do not interpret images as textual labels.
          if(/^url\(/i.test(content))continue;
          const name=norm(content.replace(/^["']|["']$/g,''));
          if(name&&(/[\p{L}\p{N}]/u.test(name)||name===wanted))
            (pseudo==='::before'?generatedBefore:generatedAfter).push(name);
        }
      }
      if(!hidden.length&&!generatedBefore.length&&!generatedAfter.length)return false;
      // Raw labels, individual generated fragments and plausible joined
      // prefixes + DOM text + suffixes are *possible* overlap only. A
      // reconstructed name can block uniqueness but never grant drawing.
      const alternatives=[label.label,...generatedBefore,...generatedAfter];
      let stripped=label.label;
      for(const fragment of hidden)stripped=norm(stripped.replace(fragment,' '));
      alternatives.push(stripped);
      for(const middle of [label.label,stripped])
        alternatives.push(norm([...generatedBefore,middle,...generatedAfter].join(' ')));
      const compact=s=>s.replace(/\s+/g,'');
      return alternatives.some(v=>v===wanted||v.includes(wanted)||
        (compact(wanted)&&compact(v).includes(compact(wanted))));
    }
    function inViewport(e) {
      const b=e.getBoundingClientRect();
      return b.width>0&&b.height>0&&b.right>0&&b.bottom>0&&
        b.left<innerWidth&&b.top<innerHeight;
    }
    let labelSource=null;
    const matchesIdentity=e=>{
      if(!e.matches(selector||defaultSelector))return false;
      if(text==null)return true;
      const current=textLabel(e);
      return current.source===labelSource&&current.label===norm(text)&&!visibleLabelRisk(e,current,norm(text));
    };
    // Chromium's visibility observer detects painted occlusion even when
    // the covering layer is pointer-events:none. It is conservative.
    const visibilitySupported=typeof IntersectionObserverEntry!=='undefined'&&
      'isVisible' in IntersectionObserverEntry.prototype;
    if(!visibilitySupported)return fail('visibility-check-unsupported');
    function observeVisibility(e, callback) {
      const observer=new IntersectionObserver(([entry])=>{
        const r=entry.intersectionRect;
        callback(entry.isVisible&&entry.isIntersecting&&r.width>=4&&r.height>=4&&entry.intersectionRatio>=.1);
      },{trackVisibility:true,delay:100,threshold:[0,.1,1]});
      observer.observe(e);return observer;
    }
    async function visibleBeforeOverlay(e) {
      return new Promise(resolve=>{
        let settled=false;
        const done=value=>{if(settled)return;settled=true;observer.disconnect();clearTimeout(timer);resolve(value);};
        const observer=observeVisibility(e,done);
        const timer=setTimeout(()=>done(false),600);
      });
    }
    // A request must still have exactly the same unique, visible candidate
    // when its asynchronous confirmation completes, not merely at entry.
    // The full lookup is repeated only during initial confirmation, never on
    // every subsequent follow frame.
    function resolveSemanticTarget() {
      let list;
      try { list=[...document.querySelectorAll(selector||defaultSelector)]; }
      catch { return {reason:'invalid-selector'}; }
      const matches=[];
      let unresolved=0,unreadable=0;
      const wanted=norm(text);
      for(const e of list){
        const label=text==null?null:textLabel(e);
        const unknownNativeLabel=label?.source==='unverifiable-native';
        const exact=text==null||label.label===wanted;
        let risky=false;
        // A different raw DOM label can still display the requested name
        // through generated or hidden fragments. Inspect visible candidates
        // without scanning descendants of unrelated offscreen plain controls.
        if(text!=null&&!unknownNativeLabel&&!exact){
          if(!inViewport(e)&&(!e.children.length||!possiblyVisible(e)))continue;
          risky=visibleLabelRisk(e,label,wanted);
          if(!risky)continue;
        }
        const r=targetRect(e);
        const drawable=!!r&&[[.5,.5],[.15,.5],[.85,.5],[.5,.15],[.5,.85]].some(([u,v])=>
          hitTarget(e,r.left+(r.right-r.left)*u,r.top+(r.bottom-r.top)*v,true));
        if(!drawable&&!possiblyVisible(e))continue;
        if(unknownNativeLabel)unresolved++;
        else if(risky||(text!=null&&visibleLabelRisk(e,label,wanted)))unreadable++;
        else matches.push({el:e,source:label?.source??null,drawable});
      }
      if(matches.length>1)return {reason:'ambiguous',matches:matches.length};
      if(unresolved)return {reason:'unverifiable-native-label',matches:matches.length,unresolved};
      if(unreadable)return {reason:'unverifiable-visible-label',matches:matches.length,unresolved:unreadable};
      if(matches.length!==1||!matches[0].drawable)return {reason:'not-visible',matches:matches.length};
      return matches[0];
    }
    function verifySemanticTarget(el) {
      const result=resolveSemanticTarget();
      if(result.reason)return result;
      if(result.el!==el||result.source!==labelSource)return {reason:'target-changed'};
      return null;
    }
    const semanticFailure=({reason,...details})=>fail(reason,details);
    let el, coordinate=false, initial, initialViewport;
    if (selector != null || text != null) {
      if((selector!=null&&(typeof selector!=='string'||!selector.trim()))||
         (text!=null&&(typeof text!=='string'||!norm(text))))return fail('invalid-target');
      const result=resolveSemanticTarget();
      if(result.reason)return semanticFailure(result);
      el=result.el;labelSource=result.source;
    } else {
      if(!Number.isFinite(x)||!Number.isFinite(y))return fail('target-required');
      if(x<0||y<0||x>=innerWidth||y>=innerHeight||topLayerPresent())return fail('not-visible');
      el=document.elementFromPoint(x,y);
      if(!el||!targetRect(el))return fail('not-visible');
      if(coordinateBoundary(el))return fail('coordinate-unsupported-boundary');
      coordinate=true;initial=el.getBoundingClientRect();
      initialViewport=[innerWidth,innerHeight,scrollX,scrollY];
      // This is a snapshot, not a semantic match. Start before the first
      // asynchronous visibility check, so a same-sized replacement/rename
      // in the confirmation window cannot silently invalidate the point.
      coordinateObserver=new MutationObserver(records=>{
        if(externalChanges(records))coordinateChange();
      });
      coordinateObserver.observe(document.documentElement,{attributes:true,childList:true,characterData:true,subtree:true});
      for(const event of coordinateEvents)window.addEventListener(event,coordinateChange,true);
    }

    // Check actual visibility before painting anything, even for a raw
    // coordinate. A coordinate arrow might cover its own backing element, so
    // its ongoing validation must instead be treated as a snapshot.
    const initiallyVisible=await visibleBeforeOverlay(el);
    if(window[key]!==pending)return fail('superseded');
    if(coordinate&&coordinateWasChanged())return fail('coordinate-changed');
    if(!initiallyVisible||!el.isConnected)return fail('not-visible');
    if(!coordinate){
      const invalid=verifySemanticTarget(el);
      if(invalid)return semanticFailure(invalid);
    }
    const host=document.createElement('div');
    activeHost=host;
    if(coordinate)coordinateHost=host;
    host.dataset.agentPageArrow=''; // Diagnostic marker only. Never used for cleanup.
    for(const [k,v] of Object.entries({position:'fixed',inset:'0',zIndex:'2147483647',
      pointerEvents:'none',display:'block',margin:'0',padding:'0',border:'0',background:'transparent',
      opacity:'1',visibility:'visible',transform:'none',overflow:'visible'}))
      host.style.setProperty(k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),v,'important');
    const shadow=host.attachShadow({mode:'open'});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    Object.assign(svg.style,{width:'100%',height:'100%',display:'block',pointerEvents:'none'});
    const path=document.createElementNS(svg.namespaceURI,'path');
    for(const [k,v] of Object.entries({fill:'none',stroke:'#ff4038','stroke-width':'5',
      'stroke-linecap':'round','stroke-linejoin':'round'}))path.setAttribute(k,v);
    path.style.filter='drop-shadow(0 1px 2px #0009)';
    svg.append(path);
    const close=document.createElement('button');
    close.type='button';close.textContent='×';close.setAttribute('aria-label','Close arrow');
    Object.assign(close.style,{position:'absolute',width:'24px',height:'24px',
      border:'1px solid #d6d6d6',borderRadius:'50%',background:'#f0f0f0',color:'#666',
      font:'bold 20px/20px sans-serif',padding:'0',pointerEvents:'auto',cursor:'pointer'});
    shadow.append(svg,close);
    let frame=0, stopped=false, last=null, visibilityObserver;
    const owner={remove};
    window[key]=owner;
    if(coordinate)coordinateInvalidate=remove;
    function remove() {
      if(stopped)return;
      stopped=true;cancelAnimationFrame(frame);visibilityObserver?.disconnect();stopCoordinateWatch();
      host.remove();
      if(window[key]===owner)delete window[key];
    }
    close.addEventListener('click',e=>{e.stopPropagation();remove();});
    // Hit-test the close button area, not just its center. The close button
    // should not take a click away from a nearby page control.
    const closeSamples=[[0,0],[-9,0],[9,0],[0,-9],[0,9],[-7,-7],[7,7],[-7,7],[7,-7]];
    function blocked(px,py) {
      let h=document.elementFromPoint(px,py);
      if(h===host)h=document.elementsFromPoint(px,py).find(node=>node!==host);
      return !!h?.closest(interactive);
    }
    function closeClear(q) {
      return closeSamples.every(([a,b])=>!blocked(q.bx+a,q.by+b));
    }
    function sidesFor(r) {
      const cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2;
      return [
        {side:0,space:innerWidth-r.right,tx:r.right,ty:cy,dx:1,dy:0},
        {side:1,space:r.left,tx:r.left,ty:cy,dx:-1,dy:0},
        {side:2,space:innerHeight-r.bottom,tx:cx,ty:r.bottom,dx:0,dy:1},
        {side:3,space:r.top,tx:cx,ty:r.top,dx:0,dy:-1},
      ];
    }
    function candidate(side,desired,checkShaft) {
      const {space,tx,ty,dx,dy}=side;
      if(!coordinate&&!hitTarget(el,tx-dx,ty-dy))return null;
      const length=Math.min(desired,space-30);
      if(length<18)return null;
      const sx=tx+dx*length,sy=ty+dy*length;
      const bx=Math.max(12,Math.min(innerWidth-12,sx+dx*18));
      const by=Math.max(12,Math.min(innerHeight-12,sy+dy*18));
      const q={...side,length,sx,sy,bx,by};
      if(!closeClear(q))return null;
      let obstruction=0;
      if(checkShaft)for(const f of [.2,.4,.6,.8,1])if(blocked(tx+dx*length*f,ty+dy*length*f))obstruction++;
      return {...q,score:obstruction*1000-length};
    }
    function pick(r,previous) {
      const sides=sidesFor(r);
      // Keep the previous direction and length when safe, including while
      // animating; expensive exploration is only required on invalidation.
      if(previous) {
        const q=candidate(sides[previous.side],previous.length,true);
        if(q&&q.score<0)return q;
      }
      const choices=[];
      for(const side of sides)for(const desired of [95,70,45,25]){
        const q=candidate(side,desired,true);
        if(q)choices.push(q);
      }
      return choices.sort((a,b)=>a.score-b.score)[0]||null;
    }
    function draw() {
      if(stopped||!host.isConnected||!el.isConnected||(!coordinate&&!matchesIdentity(el)))return null;
      const r=targetRect(el);if(!r)return null;
      let bounds=r;
      if(coordinate) {
        const now=el.getBoundingClientRect();
        // A screenshot coordinate has no stable semantic identity. Do not
        // keep an arrow after its backing element moves, or is covered.
        if(coordinateWasChanged()||coordinateBoundary(el)||
           [innerWidth,innerHeight,scrollX,scrollY].some((v,i)=>v!==initialViewport[i])||
           document.getAnimations().some(a=>a.playState==='running')||
           ['left','top','width','height'].some(k=>Math.abs(now[k]-initial[k])>.5)||
           !hitTarget(el,x,y))return null;
        bounds={left:x,right:x,top:y,bottom:y};
      }
      const h=host.getBoundingClientRect();
      if(Math.abs(h.left)>.5||Math.abs(h.top)>.5||
        Math.abs(h.width-innerWidth)>1||Math.abs(h.height-innerHeight)>1)return null;
      const boundsKey=[bounds.left,bounds.top,bounds.right,bounds.bottom,innerWidth,innerHeight].join(',');
      let q=last?.boundsKey===boundsKey?last.q:null;
      if(q&&(!coordinate&&!hitTarget(el,q.tx-q.dx,q.ty-q.dy)||!closeClear(q)))q=null;
      q=q||pick(bounds,last?.q);if(!q)return null;
      // Clip our full-viewport layer to the outward side. This prevents
      // our transparent SVG from being counted as occluding its own target.
      // Keep the tip at the target's edge; the pointer remains click-through.
      if(!coordinate) {
        const clip=[
          `inset(0px 0px 0px ${r.right}px)`,
          `inset(0px ${innerWidth-r.left}px 0px 0px)`,
          `inset(${r.bottom}px 0px 0px 0px)`,
          `inset(0px 0px ${innerHeight-r.top}px 0px)`
        ][q.side];
        if(clip!==last?.clip)host.style.setProperty('clip-path',clip,'important');
        q.clip=clip;
      }
      const {tx,ty,dx,dy,sx,sy,bx,by}=q;
      const hx=tx+dx*15,hy=ty+dy*15;
      const d=`M ${sx} ${sy} L ${tx} ${ty} M ${hx-dy*9} ${hy+dx*9} L ${tx} ${ty} L ${hx+dy*9} ${hy-dx*9}`;
      if(!last||last.d!==d)path.setAttribute('d',d);
      if(!last||last.bx!==bx)close.style.left=(bx-12)+'px';
      if(!last||last.by!==by)close.style.top=(by-12)+'px';
      if(document.elementFromPoint(bx,by)!==host)return null;
      last={d,bx,by,q,boundsKey,clip:q.clip};
      return {x:tx,y:ty,target:bounds};
    }
    function follow() {
      if(!draw()){remove();return;}
      frame=requestAnimationFrame(follow);
    }
    document.documentElement.append(host);
    let tip=draw();
    if(!tip){remove();return fail(coordinateChanged?'coordinate-changed':'no-safe-visible-position');}
    // Keep semantic target visibility checked by the renderer, including
    // transparent-to-mouse but opaque-to-eyes overlays. First callback is
    // required before reporting success; later callbacks auto-dismiss.
    frame=requestAnimationFrame(follow);
    let confirmation=Promise.resolve(true);
    if(!coordinate) {
      confirmation=new Promise(resolve=>{
        let first=true;
        const timer=setTimeout(()=>{if(first){first=false;resolve(false);}},600);
        visibilityObserver=observeVisibility(el,visible=>{
          if(first){first=false;clearTimeout(timer);resolve(visible);}
          if(!visible)remove();
        });
      });
    }
    // The renderer's confirmation and two animation frames can run together.
    const [confirmed,rendered]=await Promise.all([confirmation,new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(false),600);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve(true);}));
    })]);
    if(!confirmed){remove();return fail('not-visible');}
    tip=rendered&&draw();
    if(!tip){remove();return fail(coordinateChanged?'coordinate-changed':'no-safe-visible-position');}
    if(!coordinate){
      const invalid=verifySemanticTarget(el);
      if(invalid){remove();return semanticFailure(invalid);}
    }
    return {ok:true,...tip,milliseconds:performance.now()-start};
  }, target);
}
