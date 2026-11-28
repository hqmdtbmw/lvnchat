export const cloudEnabled = import.meta.env.VITE_LVNCHAT_CLOUD === "firebase"
  || ["lvnchat-studio.web.app", "lvnchat-studio.firebaseapp.com"].includes(window.location.hostname);
