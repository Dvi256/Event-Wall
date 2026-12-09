// The event's logo. It is shown on the guest pages, the big screens and the control room.
// To use another logo, put its files in the logo folder and change the names here.
// Set a name to '' to leave that one out.
window.EVENT_BRAND = {
  logo: './logo/RS-logo-white.svg',                    // for dark backgrounds
  logoDark: './logo/RS-logo.svg',                      // for light backgrounds
  logoAnimated: './logo/RS-logo-animated-white.svg',   // draws itself once when a page opens
  icon: './logo/icon.svg'                              // the small picture in the browser tab
};
(function () {
  var brand = window.EVENT_BRAND;
  if (!brand || !brand.icon) return;
  var link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.href = brand.icon;
  (document.head || document.documentElement).appendChild(link);
})();
