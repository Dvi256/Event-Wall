// The event's logo. It is shown on the guest pages, the big screens and the control room.
// To use another logo, put its files in the logo folder and change the names here.
// Set a name to '' to leave that one out.
window.EVENT_BRAND = {
  logo: './logo/RS-logo-white.svg',                    // for dark backgrounds
  logoDark: './logo/RS-logo.svg',                      // for light backgrounds
  logoAnimated: './logo/RS-logo-animated-white.svg',   // draws itself once when a page opens
  icon: './logo/icon.svg',                             // the small picture in the browser tab
  // Pictures for the couple's keepsake book. Without them its pages are plain blue.
  keepsake: { cover: './keepsake/cover.jpg', sea: './keepsake/sea.jpg', diamonds: './keepsake/diamonds.jpg', emblem: './keepsake/emblem.png' }
};
// The shared scripts reach the server and the event's pictures through these two.
window.wallFetch = function (path, options) { return window.fetch(path, options); };
window.wallMedia = function (value) { return value; };
(function () {
  var brand = window.EVENT_BRAND;
  if (!brand || !brand.icon) return;
  var link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.href = brand.icon;
  (document.head || document.documentElement).appendChild(link);
})();

// Use the same event palette and type on the wall and in Desktop Control.
window.WallTheme = (function () {
  const presets = {
    midnight: { label: 'n8n Midnight', bg: '#0e0918', start: '#fd8925', end: '#ff0c00', sw: 'linear-gradient(135deg,#0e0918 0%,#21172f 58%,#ff3f0d 100%)', stage: 'radial-gradient(1200px 760px at 78% 34%, rgba(255,45,0,.12) 0%, transparent 48%),radial-gradient(960px 620px at 18% 72%, rgba(92,53,124,.14) 0%, transparent 56%),#0e0918', accent: '#ff5c20', title: '#f5f3f7', sub: '#8f8998', frame: 'rgba(255,92,32,.42)', dot: 'rgba(209,206,206,.26)', shadow: '0 36px 76px rgba(5,2,10,.68)', chromeBg: 'rgba(23,16,32,.88)', chromeFg: '#d1cece', chromeBorder: 'rgba(209,206,206,.18)', sweep: 'rgba(255,45,0,.075)' },
    evergreen:{ label: 'Evergreen', bg: '#1b2620', sw: '#24332a', stage: 'radial-gradient(1500px 850px at 50% 10%, #2d3d33 0%, #1b2620 55%, #121a15 100%)', accent: '#cfb27a', title: '#f2eee1', sub: '#94a89a', frame: 'rgba(207,178,122,.5)', dot: 'rgba(242,238,225,.28)', shadow: '0 34px 70px rgba(5,9,7,.55)', chromeBg: 'rgba(22,30,25,.72)', chromeFg: '#d3ddd5', chromeBorder: 'rgba(207,178,122,.35)', sweep: 'rgba(207,178,122,.07)' },
    mulberry: { label: 'Mulberry', bg: '#281b23',  sw: '#3a2833', stage: 'radial-gradient(1500px 850px at 50% 10%, #43303c 0%, #281b23 55%, #191016 100%)', accent: '#dcaab6', title: '#f6ecef', sub: '#ab93a0', frame: 'rgba(220,170,182,.5)', dot: 'rgba(246,236,239,.28)', shadow: '0 34px 70px rgba(9,4,7,.55)', chromeBg: 'rgba(30,20,27,.72)', chromeFg: '#e0d0d7', chromeBorder: 'rgba(220,170,182,.35)', sweep: 'rgba(220,170,182,.06)' },
    ivory:    { label: 'Ivory', bg: '#f3ecdc',     sw: '#efe7d3', stage: 'radial-gradient(1500px 850px at 50% 8%, #fdfaf2 0%, #f3ecdc 60%, #eae1cc 100%)', accent: '#a07f3a', title: '#3d3425', sub: '#8a7d63', frame: 'rgba(160,127,58,.45)', dot: 'rgba(61,52,37,.22)', shadow: '0 26px 55px rgba(120,95,55,.28)', chromeBg: 'rgba(255,253,246,.8)', chromeFg: '#5f5340', chromeBorder: 'rgba(160,127,58,.4)', sweep: 'rgba(160,127,58,.06)' }
  };

  const defaults = { bg: '#0e0918', glow: '#21172f', accent: '#ff5c20', title: '#f5f3f7', sub: '#8f8998' };
  function customPalette(cfg) {
    const colors = { ...defaults };
    for (const key of Object.keys(defaults)) {
      const value = cfg.customTheme?.[key];
      if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) colors[key] = value;
    }
    return colors;
  }

  function resolve(cfg) {
    if (cfg.theme !== 'custom') return Object.hasOwn(presets, cfg.theme) ? presets[cfg.theme] : presets.midnight;
    const c = customPalette(cfg);
    return {
      label: 'Custom', bg: c.bg,
      sw: `linear-gradient(135deg, ${c.bg} 0%, ${c.glow} 54%, ${c.accent} 100%)`,
      stage: `radial-gradient(1500px 850px at 50% 10%, ${c.glow} 0%, ${c.bg} 58%, ${c.bg} 100%)`,
      accent: c.accent,
      title: c.title,
      sub: c.sub,
      frame: c.accent + '80',
      dot: c.title + '38',
      shadow: '0 34px 70px rgba(4,6,9,.55)',
      chromeBg: c.bg + 'cc',
      chromeFg: c.title,
      chromeBorder: c.accent + '66',
      sweep: c.accent + '14'
    };
  }

  function heading(cfg) {
    return cfg.headingFont === 'script'
      ? { family: "'Dancing Script', cursive", weight: 600, label: 'Wedding script' }
      : { family: "'Proxima Nova','Segoe UI','Jost', sans-serif", weight: 700, label: 'Modern' };
  }
  function logo(light) {
    const brand = window.EVENT_BRAND || {};
    return (light ? brand.logoDark : brand.logo) || brand.logo || brand.logoDark || brand.icon || '';
  }
  return { presets, defaults, customPalette, resolve, heading, logo };
})();
