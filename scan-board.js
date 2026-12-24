// One coordinate system for the LED, operator preview and scan board.
(function () {
  'use strict';
  // Preserve the stored IDs. These are compositions, all using the current wall theme.
  const layouts = { ivory: 'Signature', midnight: 'Halo', sage: 'Duet' };
  const number = (v,min,max,fallback) => Number.isFinite(parseInt(v,10)) ? Math.min(max,Math.max(min,parseInt(v,10))) : fallback;
  const clean = (value,max) => String(value || '').trim().slice(0,max);
  const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function stage(cfg={}, vw=window.innerWidth, vh=window.innerHeight) {
    const w = Math.max(1,vw), h = Math.max(1,vh);
    const ratio = cfg.outputWidth>0 && cfg.outputHeight>0 ? cfg.outputWidth/cfg.outputHeight : w/h;
    // Normalize the shorter side. At 16:9 these are the original 1920 x 1080 units.
    const width = Math.max(1080,1080*ratio), height = Math.max(1080,1080/ratio);
    return {width,height,ratio,scale:Math.min(w/width,h/height)};
  }
  function settings(cfg={}) {
    return {
      showQr: cfg.showQr === true, qrStyle: Object.hasOwn(layouts,cfg.qrStyle) ? cfg.qrStyle : 'ivory',
      qrTitle: clean(cfg.qrTitle,36), qrSubtitle: clean(cfg.qrSubtitle,90),
      qrRhythm: cfg.qrRhythm === 'cycle' ? 'cycle' : 'always',
      qrShowSeconds: number(cfg.qrShowSeconds,5,120,12), qrRestSeconds: number(cfg.qrRestSeconds,5,300,45),
      qrBoardScale: number(cfg.qrBoardScale,65,125,100),
      qrBoardX: number(cfg.qrBoardX,30,70,50), qrBoardY: number(cfg.qrBoardY,35,75,50),
      qrSourceCode: clean(cfg.qrSourceCode,48).replace(/[^a-z0-9_-]/ig,'-') || 'main-qr',
      qrItems: {guest:true,whatsapp:true,telegram:true,...cfg.qrItems},
      lowerThirdPhotoEnabled: !!cfg.lowerThirdPhotoEnabled, lowerThirdPhoto:cfg.lowerThirdPhoto || null,
      waNumber: clean(cfg.waNumber,32), tgHandle: clean(cfg.tgHandle,40)
    };
  }
  function destinations(cfg,base) {
    const ch=cfg.channels || {};
    const qi=cfg.qrItems || {};
    const codes=[];
    if (qi.guest!==false) {
      const u = new URL(base);
      const pin = new URLSearchParams(location.search);
      const event = pin.get('e') || pin.get('wall');
      if (event) u.searchParams.set('e',event);
      u.searchParams.set('guest','1');
      u.searchParams.set('channel',ch.type!==false?'type':ch.pen!==false?'write':ch.whatsapp!==false||ch.telegram!==false?'phone':'type');
      u.searchParams.set('code',cfg.qrSourceCode || 'main-qr');
      codes.push({kind:'guest',label:'Guest app',href:window.guestQrUrl(u.href)});
    }
    const wa = String(cfg.waNumber || '').replace(/\D/g,'');
    const tg = String(cfg.tgHandle || '').trim().replace(/^@/,'');
    if (qi.whatsapp!==false && ch.whatsapp!==false && wa.length>=9 && wa!=='15550199214')
      codes.push({kind:'whatsapp',label:'WhatsApp',href:'https://wa.me/'+wa+'?text='+encodeURIComponent('Our note for the wall: ')});
    if (qi.telegram!==false && ch.telegram!==false && /^[a-z0-9_]{4,}$/i.test(tg) && tg.toLowerCase()!=='amaradavid_notesbot')
      codes.push({kind:'telegram',label:'Telegram',href:'https://t.me/'+tg});
    return codes;
  }
  function visible(cfg,now) {
    if (!cfg.showQr) return false;
    if (cfg.qrRhythm!=='cycle') return true;
    const on=number(cfg.qrShowSeconds,5,120,12), off=number(cfg.qrRestSeconds,5,300,45);
    return Math.max(0,now-(Number(cfg.qrStartedAt)||0))%((on+off)*1000) < on*1000;
  }

  // The lines run behind the composition. The code itself and its white margin
  // stay completely still, including when the wall repeats an invitation.
  function ribbons(layout) {
    const lines = Array.from({length:29},(_,i)=>{
      const t=i/28;
      const d=layout==='duet'
        ? `M${315+t*440} -30 C${1290-t*410} 300 ${395+t*510} 900 ${1260-t*540} 1120`
        : `M-60 ${690+t*355} C${510-t*170} ${1260-t*460} ${860+t*470} ${705+t*500} 1990 ${1130-t*475}`;
      const opacity=i===0 ? .9 : i===28 ? .5 : .07+.16*t;
      return `<path d="${d}" opacity="${opacity}" stroke-width="${i===0?2.7:1.4}"/>`;
    }).join('');
    return `<g stroke="url(#silk)" fill="none">${lines}</g>` +
      (layout==='signature'?`<g transform="translate(1940 840) rotate(180) scale(1 .84)" stroke="url(#silk)" opacity=".52" fill="none">${lines}</g>`:'');
  }
  const artwork = {};
  for (const layout of ['signature','halo','duet']) {
    const halos=layout==='halo';
    const curves=halos ? [452,477,529,690,706,746,883,921].map((radius,i)=>
      `<circle cx="960" cy="540" r="${radius}" stroke="url(#silk)" stroke-width="${i%3===0?2:1.3}" opacity="${i%3===0 ? .7 : .26}" fill="none"/>`).join('') : ribbons(layout);
    const drops=halos?[[508,540],[1412,540],[294,294],[1626,786],[125,827],[1795,253]] :
      layout==='duet'?[[570,81],[827,875],[217,167],[1690,869]]:[[196,883],[595,963],[1588,70],[1785,119]];
    const lights=drops.map(([x,y],i)=>`<g transform="translate(${x} ${y})" style="color:var(--${i%2?'end':'start'})">
      <circle r="54" fill="url(#light)"/><circle r="4.5" fill="currentColor"/><circle r="2.2" fill="var(--ink)"/></g>`).join('');
    // Fixed positions keep the artwork identical in the editor, thumbnails and output.
    const dust=Array.from({length:80},(_,i)=>`<circle cx="${(i*631+51)%1920}" cy="${(i*i*151+37*i+75)%1080}" r="${i%3+1}" opacity="${.13+i%5*.1}"/>`).join('');
    artwork[layout]=`<svg class="motif" aria-hidden="true" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="silk" gradientUnits="userSpaceOnUse" x1="0" y1="760" x2="1830" y2="330">
          <stop stop-color="var(--end)"/><stop offset=".18" stop-color="var(--start)"/>
          <stop offset=".53" stop-color="var(--accent)" stop-opacity="${layout==='duet' ? .64 : .13}"/>
          <stop offset=".84" stop-color="var(--end)"/><stop offset="1" stop-color="var(--start)"/>
        </linearGradient>
        <radialGradient id="light">
          <stop stop-color="var(--start)" stop-opacity=".84"/><stop offset=".22" stop-color="var(--accent)" stop-opacity=".26"/>
          <stop offset=".58" stop-color="var(--accent)" stop-opacity=".06"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g fill="var(--start)">${dust}</g>${curves}${lights}
    </svg>`;
  }
  const css = `
    *{box-sizing:border-box}
    .scene{position:absolute;inset:0;overflow:hidden;background:var(--stage);color:var(--ink);
      text-align:center;letter-spacing:normal;font:400 40px/1.2 'Proxima Nova','Segoe UI','Jost',sans-serif}
    .backdrop,.motif,.scene:after{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
    .scene:after{content:'';background:
      radial-gradient(ellipse 42% 40% at var(--glow),color-mix(in srgb,var(--accent) 15%,transparent),transparent),
      radial-gradient(ellipse 34% 26% at 6% 91%,color-mix(in srgb,var(--end) 10%,transparent),transparent)}
    .composition{position:absolute;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:72px;transform-origin:center}
    .copy,.identity,.codes,.marks,.event,.tile{display:flex;align-items:center;justify-content:center}
    .copy{min-width:0;flex:1;flex-direction:column}
    .identity{flex-direction:column;gap:28px;max-width:100%}
    .marks{gap:34px;flex:none}
    .marks img{display:block;width:var(--mark);height:var(--mark);object-fit:contain}
    .marks img.portrait{border-radius:50%;object-fit:cover;outline:3px solid var(--accent);outline-offset:7px}
    .event{min-width:0;max-width:100%;gap:22px;font-family:var(--title-font);font-weight:var(--weight);line-height:1.13}
    .event span,.headline,.subtitle{min-width:0;max-width:100%;overflow-wrap:anywhere;text-wrap:balance}
    .dash{position:relative;flex:none;width:88px;height:2px;background:linear-gradient(90deg,transparent,currentColor);color:var(--start)}
    .dash:last-child{transform:rotate(180deg);color:var(--end)}
    .dash:before{content:'';position:absolute;top:-4px;right:0;height:10px;width:10px;border-radius:50%;background:currentColor;box-shadow:0 0 20px 2px currentColor}
    .headline{font-weight:400;line-height:1.05;letter-spacing:-.035em;margin:34px 0 22px}
    .subtitle{line-height:1.27;color:var(--body);max-width:min(100%,800px)}
    .codes{flex:none;gap:48px}
    .tile{flex-direction:column;gap:34px;color:inherit;text-decoration:none}
    .tile svg{display:block;width:var(--size);height:var(--size);background:white;border-radius:18px}
    .tile b{position:relative;display:block;box-shadow:var(--shadow);border-radius:18px}
    .tile b:before{content:'';position:absolute;inset:-13px;border:2px solid var(--accent);border-radius:30px;opacity:.75}
    .tile span{font:500 27px/1.2 'Proxima Nova','Segoe UI','Jost',sans-serif;letter-spacing:.16em;text-transform:uppercase}
    .empty{width:var(--size);height:var(--size);display:grid;place-items:center;border:2px dashed var(--accent);border-radius:18px}
    .signature{--glow:82% 43%;--mark:212px}
    .signature .codes{margin-right:36px}
    .signature .tile b:before{border-width:3px 1px;border-color:var(--start) var(--accent) var(--end)}
    .halo{--glow:50% 48%;--mark:110px}
    .halo .composition{flex-direction:column;gap:0;justify-content:center}
    .halo .copy{display:contents}
    .halo :is(.identity,.headline,.subtitle){flex:none}
    .halo .identity{flex-direction:row;gap:32px}
    .halo .event .dash{display:none}
    .halo .headline{margin:16px 0 46px}
    .halo .subtitle{order:1;margin-top:38px;max-width:100%}
    .halo.guest-only .tile span{display:none}
    .duet{--glow:21% 47%;--mark:156px}
    .duet .composition{flex-direction:row-reverse;gap:200px}
    .duet .copy{align-items:flex-start;text-align:left}
    .duet .identity{flex-direction:row;gap:32px}
    .duet .identity .marks{gap:24px}
    .duet .event .dash{display:none}
    .duet .event span,.duet .headline,.duet .subtitle{text-wrap:pretty}
    .duet .headline{margin:54px 0 0}
    .duet .headline:after{content:'';display:block;margin:36px 0;width:150px;height:5px;background:linear-gradient(90deg,var(--start),var(--end))}
    .duet .codes{margin-left:38px}
    .duet .tile b:before{inset:-19px;border-radius:34px;opacity:.44}
    .duet .tile{gap:48px}
    .multi{--mark:158px}
    .multi .codes{gap:42px}
    .multi .tile span{font-size:23px}
    .multi .dash{width:48px}
    .halo.multi{--mark:105px}
    .duet.multi{--mark:108px}
    .duet.multi .composition{gap:104px}
    .stacked .composition{flex-direction:column;justify-content:center;gap:70px}
    .stacked .copy{display:flex;flex:none;align-items:center;text-align:center;width:100%}
    .stacked .identity{flex-direction:row;gap:24px}
    .stacked .event .dash,.stacked .headline:after{display:none}
    .stacked .headline{margin:24px 0 16px}
    .stacked .subtitle{margin:0;max-width:100%}
    .stacked .codes{margin:0}
    .stacked .tile{gap:28px}
    .stacked .tile span{font-size:22px}
    .stacked{--mark:126px}
    .stacked.multi{--mark:108px}
    .stacked.tall .identity{flex-direction:column}
    .stacked.tall .codes{flex-wrap:wrap;row-gap:58px;max-width:100%}
    .wide.halo .composition{flex-direction:row;gap:130px}
    .wide.halo .copy{display:flex}
    .wide.halo .headline{margin:30px 0 0}
  `;

  const imageUrl = value => typeof value==='string' && /^(data:image\/(?:jpeg|png|webp);base64,|https?:\/\/|\.?\/)/i.test(value) ? window.wallMedia(value) : '';
  function isLight(hex) {
    const [r,g,b]=hex.slice(1).match(/../g).map(part=>parseInt(part,16));
    return (.299*r + .587*g + .114*b) > 150;
  }

  function eventLogo(cfg,light) {
    return imageUrl(cfg.eventLogo) || window.WallTheme.logo(light);
  }
  function draw(el, cfg, base, geometry=stage(cfg)) {
    if (!el) return;
    const c=settings(cfg), codes=destinations({...cfg,...c},base);
    const theme=window.WallTheme.resolve(cfg), heading=window.WallTheme.heading(cfg);
    const logo=eventLogo(cfg,isLight(theme.bg));
    const photo=c.lowerThirdPhotoEnabled ? imageUrl(c.lowerThirdPhoto) : '';
    const background=cfg.stageBgOn ? imageUrl(cfg.stageBgImage) : '';
    // Keep image data out of the per-frame serialisation on the LED wall.
    const {width:sw,height:sh,ratio}=geometry;
    const stamp=JSON.stringify([{...c,lowerThirdPhoto:undefined},cfg.names,codes,theme,heading,cfg.stageBgDim,cfg.audiencePrompt,sw,sh]);
    if(el._stamp===stamp && el._logo===logo && el._photo===photo && el._background===background) return;
    const root=el.shadowRoot || el.attachShadow({mode:'open'});
    const layout=layouts[c.qrStyle].toLowerCase(), halo=layout==='halo', duet=layout==='duet';
    const n=codes.length;
    const stacked=ratio<1.32, tall=ratio<.7, wide=ratio>2.35;
    const size=stacked ? (n===3 && !tall?284:n>=2?404:tall?680:442)
      : halo && !wide ? (n===3?380:n===2?418:472) : (n===3?290:n===2?394:540);
    const width=stacked?970:wide?Math.min(2440,sw-130):halo?1460:n===3?1730:n===2?1670:1560;
    const height=stacked?Math.min(sh-96,tall?1820:1280):halo && !wide?878:744;
    const scale=Math.min(c.qrBoardScale/100,(sw-80)/width,(sh-80)/height);
    const bound=(v,side,len)=>Math.max(len*scale/2+40,Math.min(side-len*scale/2-40,v*side/100));
    const x=bound(c.qrBoardX,sw,width), y=bound(c.qrBoardY,sh,height);
    const names=clean(cfg.names,120);
    const title=c.qrTitle || 'Scan to join';
    const subtitle=c.qrSubtitle || clean(cfg.audiencePrompt,240) || (n===1 && codes[0].kind==='guest'?'Leave a message or share a selfie.':'Scan a code to share your wishes.');
    const tiles=codes.map(q=>`<a class="tile" href="${escape(q.href)}" aria-label="${escape(q.label)}" target="_blank" rel="noopener">
      <b>${window.scanCodeSvg(q.href)}</b><span>${escape(q.label)}</span></a>`).join('');
    const marks=`${logo?`<img class="logo" alt="Event logo" src="${escape(logo)}">`:''}
      ${photo?`<img class="portrait" alt="Couple portrait" src="${escape(photo)}">`:''}`;
    const titleSize = Math.min(halo?96:n===3?105:138,title.length>24?76:title.length>15?100:140);
    const nameSize = Math.min(halo?58:duet?56:54,names.length>50?34:names.length>26?44:60);
    const copySize = subtitle.length>58?33:40;
    const start=theme.start || theme.accent, end=theme.end || theme.accent;
    const dim=number(cfg.stageBgDim,0,100,35)/100;
    root.innerHTML=`<style>${css}</style>
      <div class="scene ${layout} ${stacked?'stacked':''} ${tall?'tall':''} ${wide?'wide':''} ${n>1?'multi':codes[0]?.kind==='guest'?'guest-only':''}" style="
        --stage:${theme.stage};--ink:${theme.title};--body:color-mix(in srgb,${theme.title} 55%,${theme.sub});
        --start:${start};--end:${end};--accent:${theme.accent};--shadow:${theme.shadow};
        --title-font:${heading.family};--weight:${heading.weight};--size:${size}px">
        ${background?`<img class="backdrop" src="${escape(background)}" style="opacity:${.45*(1-dim)}" alt="">`:''}
        ${artwork[layout]}
        <div class="composition" style="left:${x}px;top:${y}px;width:${width}px;height:${height}px;transform:translate(-50%,-50%) scale(${scale})">
          <div class="copy">
            <div class="identity">
              ${logo||photo?`<div class="marks">${marks}</div>`:''}
              ${names?`<div class="event"><i class="dash"></i><span>${escape(names)}</span><i class="dash"></i></div>`:''}
            </div>
            <div class="headline">${escape(title)}</div>
            <div class="subtitle">${escape(subtitle)}</div>
          </div>
          <div class="codes">${tiles||'<div class="empty">Choose a QR code</div>'}</div>
        </div>
      </div>`;
    // Measure before stage scaling. Long unbroken headlines and script names
    // can wrap differently when the web font arrives. Leave QR size untouched.
    const box=root.querySelector('.composition');
    const copy=root.querySelector('.copy');
    const fonts=[['.event',nameSize],['.headline',titleSize],['.subtitle',copySize]]
      .map(([selector,size])=>[root.querySelector(selector),size]).filter(([node])=>node);
    const fit=()=>{
      if(!box.isConnected) return;
      for(let step=0;step<=12;step++){
        for(const [node,size] of fonts) node.style.fontSize=Math.round(size*(1-step*.05))+'px';
        if((stacked || (halo && !wide) ? box.scrollHeight : copy.offsetHeight)<=height+1) break;
      }
    };
    fit();
    if(document.fonts.status==='loading') document.fonts.ready.then(fit);
    el._stamp=stamp;
    el._logo=logo;
    el._photo=photo;
    el._background=background;
  }
  window.ScanBoard={ layouts, settings, destinations, visible, draw, stage, eventLogo };
})();
