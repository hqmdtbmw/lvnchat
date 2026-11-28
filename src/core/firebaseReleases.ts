import { collection, deleteDoc, doc, getCount, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from "firebase/firestore/lite";
import { auth, database, usageAllowed, visitor } from "./firebaseClient";
import type { PlayerManifest } from "./interactivePlayer";

export type PlaybackEvent = "start" | "scene" | "choice" | "ending";
type ReleaseAccess = { version: number; reviewToken: string };
type Revision = { title: string; created: { toMillis(): number }; parts: number; eventKeys: string[] };
const releaseDoc = (id: string) => doc(database, "cloudReleases", id);
const revisionDoc = (id: string, version: string | number) => doc(releaseDoc(id), "revisions", String(version));
const liveDoc = (id: string) => doc(database, "liveEpisodes", id);
const reviewDoc = (token: string) => doc(database, "reviewLinks", token);
const signal = (kind: PlaybackEvent, scene: string, choice?: string) =>
  kind === "start" ? "start" : `${kind}:${encodeURIComponent(scene)}${choice ? ":" + encodeURIComponent(choice) : ""}`;

async function requireCreator() {
  await auth.authStateReady();
  const account = auth.currentUser;
  if (!account || account.isAnonymous) throw new Error("Sign in with a verified email on the Account page to publish.");
  await account.reload();
  if (!account.emailVerified) throw new Error("Verify your email before you publish.");
  await account.getIdToken(true);
  return account;
}

function packManifest(manifest: PlayerManifest) {
  const source = JSON.stringify(manifest);
  if (new TextEncoder().encode(source).length > 4 * 1024 * 1024)
    throw new Error("This episode exceeds the 4 MB cloud publishing limit. Reduce the size of its media or export it as a file.");
  const parts: string[] = [];
  for (let start = 0; start < source.length;) {
    let end = Math.min(source.length, start + 120_000);
    if (end < source.length && /[\uD800-\uDBFF]/.test(source[end - 1])) end--;
    parts.push(source.slice(start, end));
    start = end;
  }
  const eventKeys = ["start", ...manifest.scenes.flatMap(scene => [
    signal("scene", scene.id),
    ...(scene.choices.length ? scene.choices.map(choice => signal("choice", scene.id, choice.id)) : [signal("ending", scene.id)]),
  ])];
  if (eventKeys.length > 256) throw new Error("This episode has too many scenes and choices to publish as one release.");
  return { parts, eventKeys };
}

export async function saveCloudRelease(manifest: PlayerManifest, existingId?: string): Promise<ReleaseAccess & { id: string; manageToken: string }> {
  const account = await requireCreator();
  const { parts, eventKeys } = packManifest(manifest);
  const id = existingId || crypto.randomUUID();
  const release = releaseDoc(id);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  const review = reviewDoc(token);
  const version = await runTransaction(database, async transaction => {
    const current = existingId ? await transaction.get(release) : null;
    if (existingId && !current?.exists()) throw new Error("This Firebase release is unavailable for this account.");
    const next: number = current ? current.get("latest") + 1 : 1;
    if (current) transaction.update(release, { latest: next });
    else transaction.set(release, { owner: account.uid, latest: next });
    const revision = revisionDoc(id, next);
    transaction.set(revision, { title: manifest.title.slice(0, 160), created: serverTimestamp(), parts: parts.length, eventKeys });
    transaction.set(review, { release: id, revision: String(next), parts: parts.length });
    parts.forEach((json, index) => {
      transaction.set(doc(revision, "payloads", String(index)), { json });
      transaction.set(doc(review, "payloads", String(index)), { json });
    });
    return next;
  });
  return { id, manageToken: "firebase", version, reviewToken: token };
}

export async function cloudVersions(id: string) {
  await auth.authStateReady();
  const [live, revisions] = await Promise.all([getDoc(liveDoc(id)), getDocs(collection(releaseDoc(id), "revisions"))]);
  return { active: live.exists() ? Number(live.get("revision")) : null, versions: revisions.docs.map(item => {
    const details = item.data() as Revision;
    return { version: Number(item.id), title: details.title, created: details.created.toMillis() };
  }).sort((a, b) => b.version - a.version) };
}

export async function setCloudPublic(id: string, version: number | null) {
  if (version === null) return deleteDoc(liveDoc(id));
  const revision = await getDoc(revisionDoc(id, version));
  if (!revision.exists()) throw new Error("This release version is missing.");
  await setDoc(liveDoc(id), { revision: String(version), parts: revision.get("parts") });
}

export async function loadCloudEpisode(id: string, version?: string, token?: string) {
  const reference = token ? reviewDoc(token) : liveDoc(id);
  const snapshot = await getDoc(reference);
  const metadata = snapshot.data();
  if (!metadata || (token && (metadata.release !== id || metadata.revision !== version)))
    throw new Error("This episode or review link is unavailable.");
  const payload = token ? reference : revisionDoc(id, metadata.revision);
  const documents = await Promise.all(Array.from({ length: Number(metadata.parts) }, (_, index) => getDoc(doc(payload, "payloads", String(index)))));
  const manifest: PlayerManifest = JSON.parse(documents.map(part => part.get("json")).join(""));
  return { version: Number(metadata.revision), manifest, review: Boolean(token) };
}

export async function trackCloudEpisode(id: string, version: number, run: string, kind: PlaybackEvent, scene: string, choice?: string) {
  if (!usageAllowed()) return;
  const account = await visitor();
  const reference = doc(revisionDoc(id, version), "signals", signal(kind, scene, choice), "runs", account.uid + "_" + run);
  await setDoc(reference, { run, at: serverTimestamp() });
}

export async function cloudEpisodeMetrics(id: string, version: number) {
  const revision = revisionDoc(id, version);
  const details = await getDoc(revision);
  if (!details.exists()) throw new Error("This release version is missing.");
  const documents = await Promise.all(Array.from({ length: Number(details.get("parts")) }, (_, index) => getDoc(doc(revision, "payloads", String(index)))));
  const manifest: PlayerManifest = JSON.parse(documents.map(part => part.get("json")).join(""));
  const count = async (key: string) => (await getCount(collection(revision, "signals", key, "runs"))).data().count;
  const [starts, scenes] = await Promise.all([count("start"), Promise.all(manifest.scenes.map(async scene => {
    const [entered, ended, choices] = await Promise.all([
      count(signal("scene", scene.id)),
      scene.choices.length ? 0 : count(signal("ending", scene.id)),
      Promise.all(scene.choices.map(async choice => ({ label: choice.label, count: await count(signal("choice", scene.id, choice.id)) }))),
    ]);
    return { title: scene.title, entered, ended, choices };
  }))]);
  return { starts, scenes };
}
