import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, type User } from "firebase/auth";
import { getFirestore, doc, runTransaction, serverTimestamp } from "firebase/firestore/lite";
import { cloudEnabled } from "./deployment";

const app = initializeApp({
  projectId: "lvnchat-studio",
  appId: "1:777263912402:web:418f41a37e6fe25f67a40b",
  apiKey: "AIzaSyCPksu-xvE-5UkCdxWMf5Z3mpN3ROGNffs",
  authDomain: "lvnchat-studio.firebaseapp.com",
});
export const auth = getAuth(app);
export const database = getFirestore(app);
export const usagePreference = "lvnchat_basic_usage";
export const usageAllowed = () => localStorage.getItem(usagePreference) === "yes";

let signingIn: Promise<User> | undefined;
export async function visitor() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  signingIn ??= signInAnonymously(auth).then(result => result.user).finally(() => { signingIn = undefined; });
  return signingIn;
}

const interval = 12 * 60 * 60 * 1000;
export async function recordPlatformVisit() {
  if (!cloudEnabled || !usageAllowed()) return;
  const user = await visitor();
  const cacheKey = `lvnchat_usage_at:${user.uid}`;
  if (Date.now() - Number(localStorage.getItem(cacheKey)) < interval) return;
  const reference = doc(database, "platformUsage", user.uid);
  await runTransaction(database, async transaction => {
    const stored = await transaction.get(reference);
    if (!stored.exists()) {
      transaction.set(reference, { first: serverTimestamp(), last: serverTimestamp() });
    } else if (Date.now() - stored.get("last").toMillis() >= interval) {
      transaction.update(reference, { last: serverTimestamp() });
    }
  });
  localStorage.setItem(cacheKey, String(Date.now()));
}
