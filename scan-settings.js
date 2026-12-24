// Desktop Control's editor uses an isolated draft until the operator applies it.
(function () {
  'use strict';
  const css = `
    #scan-dialog { color-scheme:dark; width:min(1140px,96vw); max-width:none; max-height:95vh; padding:0; overflow:auto; background:#1b1e24; color:#f3f4f7;
      border:1px solid #464a52; border-radius:16px; box-shadow:0 32px 95px #000b; font:14px/1.4 var(--ui); --soft:#aeb5c0; --line:#343840;
      --highlight:color-mix(in srgb,var(--tone) 65%,white); }
    #scan-dialog::backdrop { background:rgba(3,5,10,.72); backdrop-filter:blur(4px) }
    #scan-dialog [hidden] {display:none!important}
    #scan-dialog :is(button,label:has(input[type=checkbox]),input[type=range],select){cursor:pointer}
    #scan-dialog header,#scan-dialog footer,#scan-dialog .sr {display:flex;align-items:center;gap:12px}
    #scan-dialog header {border-bottom:1px solid var(--line);padding:14px 23px;background:#20242b}
    #scan-dialog .si {width:46px;height:46px;object-fit:contain}
    #scan-dialog h2 {font-size:18px;margin:0;letter-spacing:-.3px;font-weight:600}
    #scan-dialog small {font-size:12px;color:var(--soft);display:block}
    #scan-dialog .end {margin-left:auto}
    #scan-dialog .stoggle {display:flex;align-items:center;gap:10px;font-weight:600}
    #scan-dialog .stoggle input {appearance:none;cursor:pointer;position:relative;width:40px;height:23px;background:#515762;border-radius:20px;margin:0}
    #scan-dialog .stoggle input:checked {background:#29a770}
    #scan-dialog .stoggle input:before {content:'';position:absolute;left:3px;top:3px;width:17px;height:17px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #0005}
    #scan-dialog .stoggle input:checked:before {left:20px}
    #scan-dialog .sclose {font-size:24px;line-height:1;color:#a7afbc;margin-left:8px;padding:4px 6px}
    #scan-dialog button:hover {filter:brightness(1.18)}
    #scan-dialog .sgrid {display:grid;grid-template-columns:minmax(0,1.8fr) minmax(366px,1fr)}
    #scan-dialog .left {background:#14171c;padding:20px 22px;min-width:0}
    #scan-dialog .right {border-left:1px solid var(--line);padding:20px 22px;min-width:0}
    #scan-dialog .caption {color:var(--soft);font-size:11px;text-transform:uppercase;letter-spacing:1.45px;font-weight:600;margin-bottom:12px}
    #scan-dialog .movie {background:#101013;position:relative;width:min(100%,calc(47vh * var(--wall-ratio)));margin:auto;aspect-ratio:var(--wall-ratio);overflow:hidden;border-radius:8px;box-shadow:0 0 0 1px #ffffff20}
    #scan-dialog :is(.artwork,.thumbnail) {display:block;width:var(--wall-w);height:var(--wall-h);pointer-events:none;transform-origin:0 0;position:absolute;top:0;left:0}
    #scan-dialog #expand-preview {display:flex;align-items:center;gap:7px;color:#e2e5ec;font-size:12px;font-weight:500;letter-spacing:0}
    #scan-dialog #expand-preview svg {width:15px;height:15px}
    #scan-dialog.expanded {width:min(96vw,calc((95vh - 98px) * var(--wall-ratio) + 44px))}
    #scan-dialog.expanded .movie {width:100%}
    #scan-dialog.expanded .sgrid {display:block}
    #scan-dialog.expanded :is(header,.right,.timing,footer) {display:none}
    #scan-dialog .timing {margin-top:18px;display:flex;flex-direction:column;gap:12px}
    #scan-dialog .segment {display:flex;padding:3px;background:#101318;border-radius:8px;gap:3px}
    #scan-dialog .segment button {flex:1;padding:7px 10px;border-radius:6px;min-width:0;font-size:13px;color:#b9bfca;white-space:nowrap}
    #scan-dialog .segment button[aria-pressed=true] {background:#383e49;box-shadow:0 1px 4px #0004;color:white}
    #scan-dialog .tab {display:flex;flex-direction:column;gap:16px;margin-top:20px}
    #scan-dialog .field {display:grid;gap:7px;font-weight:500;font-size:13px;color:#e5e8ef}
    #scan-dialog input:is([type=text],[type=number]) {background:#12151b;border-radius:7px;border:1px solid #414650;padding:8px 10px;min-width:0;width:100%;font-size:14px;font-weight:400}
    #scan-dialog input[type=number] {width:77px}
    #scan-dialog input[type=range] {margin:0;width:100%}
    #scan-dialog input {accent-color:var(--highlight)}
    #scan-dialog .dest input[type=checkbox] {width:16px;height:16px;margin:0;cursor:pointer}
    #scan-dialog .dest {display:grid;gap:8px}
    #scan-dialog .dest label {display:flex;gap:8px;align-items:center}
    #scan-dialog .theme {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
    #scan-dialog .theme button {display:grid;gap:6px;font-size:12px;padding:4px 4px 6px;border:1px solid #454953;border-radius:9px}
    #scan-dialog .mini {display:block;width:min(100%,calc(70px * var(--wall-ratio)));margin:auto;aspect-ratio:var(--wall-ratio);position:relative;overflow:hidden;border-radius:5px}
    #scan-dialog .theme [aria-pressed=true]{border-color:var(--highlight);color:var(--highlight);background:color-mix(in srgb,var(--tone) 9%,transparent);font-weight:600}
    #scan-dialog .sub {font-weight:600;color:var(--highlight)}
    #scan-dialog .sbtn {border:1px solid #474d58;background:#2d323c;color:#eef0f5;padding:8px 15px;border-radius:8px;font-weight:500;white-space:nowrap;font-size:13px}
    #scan-dialog .primary {background:var(--highlight);color:#12151b;border-color:transparent;font-weight:650}
    #scan-dialog button:disabled {opacity:.5;cursor:default}
    #scan-dialog footer {padding:14px 22px;border-top:1px solid var(--line)}
    #scan-dialog .error {color:#ffad9e}
    #scan-dialog .shelp {color:var(--soft);font-size:13px}
    #scan-dialog output {font-variant-numeric:tabular-nums}
    @media(max-width:835px){#scan-dialog .sgrid {grid-template-columns:1fr} #scan-dialog .right {border-left:0} #scan-dialog .sr {flex-wrap:wrap}}
  `;

  async function portrait(file) {
    const src = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const side = Math.min(src.width,src.height);
    canvas.getContext('2d').drawImage(src,(src.width-side)/2,(src.height-side)/2,side,side,0,0,512,512);
    src.close();
    return canvas.toDataURL('image/jpeg',.87);
  }

  window.openScanSettings = function (cfg,base,save) {
    if (document.getElementById('scan-dialog')) return;
    const api=window.ScanBoard;
    const original=api.settings(cfg);
    const draft=api.settings(cfg);
    const modal=document.createElement('dialog');
    modal.id='scan-dialog';
    modal.setAttribute('aria-labelledby','scan-heading');
    const theme=window.WallTheme.resolve(cfg);
    modal.style.setProperty('--tone',theme.accent);
    const $ = query => modal.querySelector(query);
    const each = (selector,fn)=>modal.querySelectorAll(selector).forEach(fn);
    const slider=(key,label,min,max)=>`<label class="field"><span class="sr">${label}<output class="end sub"></output></span><input data-key="${key}" type="range" aria-label="${label}" min="${min}" max="${max}"></label>`;
    const channel=(key,title,contact,example)=>`<div class="dest"><label><input type="checkbox" data-channel="${key}">${title}</label>
      <input data-key="${contact}" type="text" aria-label="${title} destination" placeholder="${example}" maxlength="${key==='guest'?48:32}" spellcheck="false">
      <small data-hint="${key}"></small></div>`;
    modal.innerHTML=`<style>${css}</style><form>
      <header>
        <img class="si" alt="">
        <div><h2 id="scan-heading">Scan now</h2><small>Message wall invitation</small></div>
        <label class="end stoggle"><span id="scan-status"></span><input type="checkbox" data-key="showQr" role="switch" aria-label="Show invitation on message wall"></label>
        <button class="sclose" type="button" data-close aria-label="Close Scan now">×</button>
      </header>
      <div class="sgrid">
        <div class="left">
          <div class="sr caption">Preview <span>16 ∶ 9</span>
            <button type="button" class="end" id="expand-preview" aria-expanded="false">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg>
              <span>Enlarge preview</span>
            </button>
          </div>
          <div class="movie"><div class="artwork" inert></div></div>
          <div class="timing">
            <div class="sr"><strong>Display timing</strong>
              <div class="segment end">
                <button type="button" data-timing="always">Continuous</button>
                <button type="button" data-timing="cycle">At intervals</button>
              </div>
            </div>
            <div class="sr" id="scan-period">
              <label class="sr">Invitation <input type="number" data-key="qrShowSeconds" min="5" max="120" required> sec</label>
              <label class="sr end">Messages <input type="number" data-key="qrRestSeconds" min="5" max="300" required> sec</label>
            </div>
            <div class="shelp" id="scan-timing-hint">The invitation fills the wall until you switch it off.</div>
          </div>
        </div>
        <div class="right">
          <nav class="segment" aria-label="Invitation settings">
            <button type="button" data-panel="design">Design</button>
            <button type="button" data-panel="codes">QR codes</button>
            <button type="button" data-panel="position">Position</button>
          </nav>
          <section class="tab" id="design">
            <div class="field">
              <div class="sr">Layout <small class="end" id="wall-style"></small></div>
              <div class="theme" role="group" aria-label="Invitation layout">
                ${Object.entries(api.layouts).map(([id,name])=>`<button type="button" data-theme="${id}">
                  <span class="mini" inert aria-hidden="true"><span class="thumbnail"></span></span>${name}</button>`).join('')}
              </div>
            </div>
            <label class="field">Headline<input type="text" data-key="qrTitle" maxlength="36" placeholder="Scan to join"></label>
            <label class="field">Invitation text<input type="text" data-key="qrSubtitle" maxlength="90" placeholder="Leave a message or share a selfie."></label>
            <div class="field">Couple portrait
              <div class="sr">
                <button type="button" class="sbtn" id="pick-photo">Choose photo</button>
                <button type="button" class="sub" id="use-photo"></button>
                <button type="button" class="sub" id="remove-photo">Remove</button>
              </div>
              <input type="file" accept="image/*" hidden>
              <small id="portrait-hint"></small>
            </div>
          </section>
          <section class="tab" id="codes" hidden>
            ${channel('guest','Guest app','qrSourceCode','main-qr')}
            ${channel('whatsapp','WhatsApp','waNumber','Phone with country code')}
            ${channel('telegram','Telegram','tgHandle','@BotUsername')}
          </section>
          <section class="tab" id="position" hidden>
            ${slider('qrBoardScale','Size',65,125)}
            ${slider('qrBoardX','Horizontal position',30,70)}
            ${slider('qrBoardY','Vertical position',35,75)}
            <div class="shelp">The invitation stays within the edges of the screen, including when you show several codes.</div>
            <button type="button" class="sbtn" id="centre">Reset size and position</button>
          </section>
        </div>
      </div>
      <footer>
        <div id="scan-tip" class="shelp" role="status"></div>
        <button type="button" class="sbtn end" data-close>Cancel</button>
        <button type="submit" class="sbtn primary">Apply changes</button>
      </footer>
    </form>`;
    const logo=api.eventLogo(cfg,false);
    if(logo) $('.si').src=logo;
    else $('.si').hidden=true;
    $('#wall-style').textContent=theme.label.replace(/^n8n /,'')+' · '+window.WallTheme.heading(cfg).label;
    document.body.append(modal);
    let tab='design',busy=false,reading=false;
    const writeFields=()=>each('[data-key]',el=>{
      const val=draft[el.dataset.key];
      if(el.type==='checkbox') el.checked=val;
      else el.value=val;
    });
    function patch() {
      const change={};
      for(const key of Object.keys(draft)) {
        if(key==='qrItems') {
          for(const k of ['guest','whatsapp','telegram']) if(original.qrItems[k]!==draft.qrItems[k]) {
            change.qrItems=change.qrItems||{};
            change.qrItems[k]=draft.qrItems[k];
          }
        } else if(draft[key]!==original[key]) change[key]=draft[key];
      }
      if (draft.showQr && Object.keys(change).length) change.qrStartedAt=Date.now();
      return change;
    }
    function paint() {
      const display={...cfg,...draft};
      const stage=api.stage(display);
      modal.style.setProperty('--wall-ratio',stage.ratio);
      modal.style.setProperty('--wall-w',stage.width+'px');
      modal.style.setProperty('--wall-h',stage.height+'px');
      const valid=api.destinations({...display,qrItems:{}},base).map(x=>x.kind);
      const selected=api.destinations(display,base);
      const cycle=draft.qrRhythm==='cycle';
      const noCodes=draft.showQr && !selected.length;
      $('#scan-status').textContent=draft.showQr?'On':'Off';
      $('#pick-photo').disabled=$('#use-photo').disabled=$('#remove-photo').disabled=reading;
      $('#scan-period').hidden=!cycle;
      each('#scan-period input',el=>el.disabled=!cycle);
      $('#scan-timing-hint').hidden=cycle;
      each('[data-panel]',el=>el.setAttribute('aria-pressed',el.dataset.panel===tab));
      each('section',el=>el.hidden=el.id!==tab);
      each('[data-theme]',el=>el.setAttribute('aria-pressed',el.dataset.theme===draft.qrStyle));
      each('[data-timing]',el=>el.setAttribute('aria-pressed',el.dataset.timing===draft.qrRhythm));
      each('input[type=range]',el=>el.parentElement.querySelector('output').value=el.value+'%');
      each('[data-channel]',el=>{
        const k=el.dataset.channel;
        const off=cfg.channels?.[k]===false;
        el.disabled=!valid.includes(k);
        el.checked=!el.disabled && draft.qrItems[k];
        const group=el.closest('.dest');
        group.querySelector('input[type=text]').disabled=off;
        group.querySelector('small').textContent=k==='guest'?'Source code for tracking guest visits.':off?'Enable this channel in Wall settings.':
          el.disabled?(k==='whatsapp'?'Add the WhatsApp number to show its code.':'Add the Telegram username to show its code.'):'This destination is also used on the guest page.';
      });
      $('#use-photo').hidden=$('#remove-photo').hidden=!draft.lowerThirdPhoto;
      $('#use-photo').textContent=draft.lowerThirdPhotoEnabled?'Hide photo':'Show photo';
      $('#portrait-hint').textContent=reading?'Preparing photo…':draft.lowerThirdPhotoEnabled && draft.lowerThirdPhoto?'The portrait appears beside your logo.':'Add a photo beside the event logo.';
      const submit=$('.primary');
      submit.textContent=busy?'Saving…':draft.showQr===original.showQr?'Apply changes':draft.showQr?'Show on wall':'Hide from wall';
      submit.disabled=busy||reading||noCodes||!Object.keys(patch()).length;
      $('#scan-tip').textContent=noCodes?'Select at least one available QR code.':'The Welcome screen keeps its own QR code.';
      $('#scan-tip').classList.toggle('error',noCodes);
      api.draw($('.artwork'),display,base,stage);
      if(tab==='design') each('[data-theme]',button=>{
        api.draw(button.querySelector('.thumbnail'),{...display,qrStyle:button.dataset.theme},base,stage);
      });
    }
    function error(message) {
      $('#scan-tip').textContent=message;
      $('#scan-tip').classList.add('error');
    }
    each('[data-close]',el=>el.onclick=()=>{if(!busy) modal.close()});
    each('[data-panel]',el=>el.onclick=()=>{tab=el.dataset.panel;paint()});
    each('[data-theme]',el=>el.onclick=()=>{draft.qrStyle=el.dataset.theme;paint()});
    each('[data-timing]',el=>el.onclick=()=>{draft.qrRhythm=el.dataset.timing;paint()});
    each('[data-channel]',el=>el.onchange=()=>{draft.qrItems[el.dataset.channel]=el.checked;paint()});
    each('[data-key]',el=>el.oninput=()=>{
      const key=el.dataset.key;
      if(key==='qrSourceCode') el.value=el.value.replace(/[^a-z0-9_-]/gi,'-');
      draft[key]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?Number(el.value):el.value;
      paint();
    });
    $('#centre').onclick=()=>{
      Object.assign(draft,{qrBoardScale:100,qrBoardX:50,qrBoardY:50});
      writeFields();paint();
    };
    const picker=$('input[type=file]');
    $('#pick-photo').onclick=()=>picker.click();
    picker.onchange=async()=>{
      if(!picker.files.length) return;
      reading=true;paint();
      try {
        draft.lowerThirdPhoto=await portrait(picker.files[0]);
        draft.lowerThirdPhotoEnabled=true;
      } catch {
        reading=false;paint();error('Could not open this image. Try JPEG or PNG.');return;
      } finally { reading=false;picker.value=''; }
      paint();
    };
    $('#use-photo').onclick=()=>{draft.lowerThirdPhotoEnabled=!draft.lowerThirdPhotoEnabled;paint()};
    $('#remove-photo').onclick=()=>{draft.lowerThirdPhoto=null;draft.lowerThirdPhotoEnabled=false;paint()};
    const togglePreview=()=>{
      const expanded=modal.classList.toggle('expanded');
      $('#expand-preview').setAttribute('aria-expanded',expanded);
      $('#expand-preview span').textContent=expanded?'Back to settings':'Enlarge preview';
    };
    $('#expand-preview').onclick=togglePreview;
    const observer=new ResizeObserver(entries=>{
      for(const {target,contentRect} of entries) {
        target.firstElementChild.style.transform='scale('+contentRect.width/api.stage(cfg).width+')';
      }
    });
    each('.movie,.mini',el=>observer.observe(el));
    modal.addEventListener('cancel',e=>{
      if(busy)e.preventDefault();
      else if(modal.classList.contains('expanded')){e.preventDefault();togglePreview()}
    });
    window.addEventListener('resize',paint);
    modal.addEventListener('close',()=>{
      window.removeEventListener('resize',paint);
      observer.disconnect();modal.remove();
    });
    $('form').onsubmit=async event=>{
      event.preventDefault();
      if($('.primary').disabled) return;
      const changes=patch();
      const normalized=api.settings(draft);
      for(const key of Object.keys(changes)) {
        if(key!=='qrItems' && key in normalized) changes[key]=normalized[key];
      }
      busy=true;paint();
      $('form').inert=true;
      try { await save(changes); modal.close(); }
      catch(err) { $('form').inert=false;busy=false;paint();error(err.message); }
    };
    writeFields();modal.showModal();paint();
  };
})();
