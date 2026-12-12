// Shared by the server layout (inline <head> script) and the client theme hook. No "use client" here.
export const THEME_KEY = "skyplan-theme";

/** Runs in <head> before first paint, so a dark page never flashes light. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}})();`;

/** Keeps the browser's "install this app" offer (Chrome/Edge/Android) until the Install button uses it.
 *  It can fire before React loads, so it's caught here in <head>. */
export const INSTALL_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__skyplanInstall=e;window.dispatchEvent(new Event("skyplan-installable"))});window.addEventListener("appinstalled",function(){window.__skyplanInstall=null;window.dispatchEvent(new Event("skyplan-installable"))});`;
