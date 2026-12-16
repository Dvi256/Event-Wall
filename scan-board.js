// Shared 1920 x 1080 artwork for the message wall and the operator's draft preview.
(function () {
  'use strict';
  const themes = {
    ivory: ['#f8f2e6','#30271e','#856038','#705d48','#be9356','#141724','#533c39'],
    midnight: ['#141e31','#fff5de','#e8c486','#ddd4c1','#deb670','#080e18','#243959'],
    sage: ['#193e34','#fff8e5','#e5cd98','#d6dfd0','#debc79','#081914','#385244']
  };
  const number = (v,min,max,fallback) => Number.isFinite(parseInt(v,10)) ? Math.min(max,Math.max(min,parseInt(v,10))) : fallback;
  const clean = (value,max) => String(value || '').trim().slice(0,max);
  const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function settings(cfg={}) {
    return {
      showQr: cfg.showQr === true, qrStyle: Object.hasOwn(themes,cfg.qrStyle) ? cfg.qrStyle : 'ivory',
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

  // Engraved olive branches, drawn in the paper's foil color.
  const leaf = '<path d="M0 0Q-20 -35 6 -75Q24 -38 0 0ZM0 0Q6 -32 6 -75M2 -11l-6 -18M3 -20l9 -17M4 -32l-5 -14M5 -39l6 -12"/>';
  const sprig = `<svg class="sprig" viewBox="0 0 250 330" fill="none" stroke="currentColor" stroke-width="1.45">
    <path d="M-5 326Q97 225 75 112Q69 77 87 41M53 243Q87 197 149 183M28 277Q84 239 128 259Q167 272 187 254M76 148Q64 126 44 115"/>
    ${[[42,259,-27,1],[51,237,-18,1.25],[68,205,36,1.15],[74,174,-24,.83],[75,132,23,1],[75,98,-19,.88],[79,72,11,.85],[90,210,51,.87],[119,194,25,.7],[143,185,61,1.05],[77,252,23,.57],[99,254,62,1],[124,258,114,.95],[155,264,90,1],[34,278,80,.8],[43,115,-27,.68]].map(([x,y,r,s])=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${leaf}</g>`).join('')}
    <path d="M8 311Q35 296 78 305M16 305Q72 278 118 289M107 198Q132 173 131 144"/>
    <g fill="currentColor"><circle cx="81" cy="305" r="5"/><circle cx="121" cy="290" r="6"/><circle cx="132" cy="141" r="5"/><circle cx="111" cy="154" r="4"/></g>
  </svg>`;
  const css = `
    *{box-sizing:border-box}
    .scene{position:absolute;inset:0;overflow:hidden;background:radial-gradient(ellipse at 8% 90%,var(--light),transparent 57%),radial-gradient(ellipse at 94% 3%,var(--light),transparent 46%),var(--dark);font-family:'Jost','Segoe UI',sans-serif}
    .scene:before,.scene:after{content:'';position:absolute;width:1760px;height:1080px;border:1.5px solid #e7c88c48;border-radius:50%;transform:rotate(-42deg);box-shadow:0 0 0 19px #e7c88c09,0 0 0 20px #e7c88c21,0 0 0 65px #e7c88c05}
    .scene:before{top:-770px;left:-700px}.scene:after{bottom:-810px;right:-720px}
    .paper{position:absolute;z-index:1;display:flex;align-items:center;overflow:hidden;padding:64px 80px;border-radius:7px;
      color:var(--ink);background:linear-gradient(119deg,#ffffff15,transparent 19%,#00000008 49%,#ffffff0d 75%,#0000000f),var(--paper);
      box-shadow:0 50px 100px -28px #000a,0 8px 22px #0004,inset 0 1px 2px #ffffff70,inset 0 -3px 4px #0002}
    .paper:before{content:'';position:absolute;inset:24px;border:2px solid var(--foil);outline:1px solid var(--foil);outline-offset:7px;opacity:.67;pointer-events:none}
    .sprig{position:absolute;bottom:0;left:0;width:208px;color:var(--gold);opacity:.6}
    .sprig.top{transform:rotate(180deg);bottom:auto;left:auto;top:0;right:0}
    .copy{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;flex:1;min-width:0;padding:0 42px}
    .seal{display:grid;place-items:center;width:122px;height:122px;overflow:hidden;border:2px solid var(--foil);border-radius:50%;outline:1px solid var(--foil);outline-offset:6px;color:var(--gold);font:italic 500 47px/1 'Cormorant Garamond',Georgia,serif}
    .seal img{width:100%;height:100%;object-fit:cover}
    .overline{display:flex;align-items:center;gap:20px;color:var(--gold);font-size:20px;font-weight:600;letter-spacing:.23em;text-transform:uppercase;margin:38px 0 14px}
    .overline:before,.overline:after{content:'';width:68px;height:1px;background:var(--foil)}
    .headline{font:italic 500 116px/.97 'Cormorant Garamond',Georgia,serif;letter-spacing:-.035em;overflow-wrap:anywhere;text-wrap:balance;max-width:100%}
    .subtitle{font-weight:400;font-size:33px;line-height:1.28;color:var(--quiet);margin:22px 0 26px;max-width:660px;overflow-wrap:anywhere;text-wrap:balance}
    .couple{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--gold);font:600 34px/1.15 'Cormorant Garamond',Georgia,serif;letter-spacing:.02em}
    .tear{height:80%;width:1.5px;background:linear-gradient(transparent,var(--foil) 15%,var(--foil) 85%,transparent);position:relative;margin:0 46px 0 10px}
    .tear:before{content:'';position:absolute;top:50%;left:50%;width:14px;height:14px;background:var(--gold);transform:translate(-50%,-50%) rotate(45deg);outline:1px solid var(--foil);outline-offset:5px}
    .codes{display:flex;gap:26px;justify-content:center;margin-right:25px;position:relative}
    .tile{display:flex;flex-direction:column;align-items:center;gap:24px;color:inherit;text-decoration:none}
    .tile svg{display:block;background:#fff;border-radius:4px;box-shadow:0 6px 16px #0001,0 0 0 2px var(--foil),0 0 0 9px var(--paper),0 0 0 10px var(--foil)}
    .tile span{font-weight:500;font-size:22px;letter-spacing:.15em;text-transform:uppercase}
    .empty{font-size:30px;width:375px;text-align:center}
  `;
  function draw(el, cfg, base) {
    if (!el) return;
    const c = settings(cfg), codes=destinations({...cfg,...c},base);
    const stamp = JSON.stringify([c, cfg.names, codes]);
    if (el._stamp===stamp) return;
    const root=el.shadowRoot || el.attachShadow({mode:'open'});
    const [paper,ink,gold,quiet,foil,dark,light]=themes[c.qrStyle];
    const n=codes.length, size=n===3?238:n===2?318:422;
    const width=n===3?1640:n===2?1580:1450, height=670;
    const scale=Math.min(c.qrBoardScale/100,1840/width);
    const bound=(v,side,len)=>Math.max(len*scale/2+40,Math.min(side-len*scale/2-40,v*side/100));
    const x=bound(c.qrBoardX,1920,width), y=bound(c.qrBoardY,1080,height);
    const names=clean(cfg.names,120);
    const initials=names.split(/&|\s+(?:and|weds)\s+/i).map(p=>p.trim().charAt(0)).filter(Boolean).slice(0,2).join(' & ').toUpperCase() || '♡';
    const avatar=c.lowerThirdPhotoEnabled && /^(data:image\/(?:jpeg|png|webp);base64,|https?:\/\/|\.?\/)/i.test(c.lowerThirdPhoto || '') ?
      `<img alt="" src="${escape(c.lowerThirdPhoto)}">` : escape(initials);
    const title=c.qrTitle || 'Scan to join';
    const subtitle=c.qrSubtitle || (n===1 && codes[0].kind==='guest'?'Leave a message or share a selfie.':'Scan a code to share your wishes.');
    const tiles=codes.map(q=>`<a class="tile" href="${escape(q.href)}" aria-label="${escape(q.label)}" target="_blank" rel="noopener">
      ${window.scanCodeSvg(q.href)}<span>${escape(q.label)}</span></a>`).join('');
    root.innerHTML=`<style>${css}.tile svg{width:${size}px;height:${size}px}</style>
      <div class="scene" style="--paper:${paper};--ink:${ink};--gold:${gold};--quiet:${quiet};--foil:${foil};--dark:${dark};--light:${light}">
        <div class="paper" style="left:${x}px;top:${y}px;width:${width}px;height:${height}px;transform:translate(-50%,-50%) scale(${scale})">
          ${sprig}${sprig.replace('class="sprig"','class="sprig top"')}
          <div class="copy">
            <div class="seal">${avatar}</div>
            <div class="overline">Guest book</div>
            <div class="headline" style="font-size:${title.length>24?66:title.length>15?82:n===3?96:116}px">${escape(title)}</div>
            <div class="subtitle" style="font-size:${subtitle.length>58?26:32}px">${escape(subtitle)}</div>
            <div class="couple">${escape(names)}</div>
          </div>
          <div class="tear"></div>
          <div class="codes">${tiles||'<div class="empty">Choose a QR code</div>'}</div>
        </div>
      </div>`;
    el._stamp=stamp;
  }
  window.ScanBoard={ settings, destinations, visible, draw };
})();
