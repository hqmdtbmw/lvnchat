import { useEffect, useState } from "react";

interface Photo { pageid: number; title: string; imageinfo?: { thumburl?: string; mime?: string }[] }
export function CommonsImages({ query, onChoose }: { query: string; onChoose: (url: string) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setPhotos([]);
    if (!query.trim()) { setStatus("Enter an image search above."); return; }
    setStatus("Searching Wikimedia Commons…");
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ action: "query", generator: "search", gsrsearch: query,
          gsrnamespace: "6", gsrlimit: "16", prop: "imageinfo", iiprop: "url|mime", iiurlwidth: "320", format: "json", origin: "*" });
        const result = await fetch("https://commons.wikimedia.org/w/api.php?" + params, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!result.ok) throw new Error();
        const data = await result.json();
        const images = Object.values<Photo>(data.query?.pages ?? {}).filter(photo => photo.imageinfo?.[0]?.mime?.startsWith("image/") && photo.imageinfo[0].thumburl);
        if (!controller.signal.aborted) { setPhotos(images); setStatus(images.length ? "" : "No matching images."); }
      } catch { if (!controller.signal.aborted) setStatus("Wikimedia Commons could not be reached."); }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  return <section aria-label="Wikimedia Commons images">
    {status && <p role="status">{status}</p>}
    <div className="commons-images">{photos.map(photo => {
      const url = photo.imageinfo![0].thumburl!;
      const title = photo.title.replace(/^File:/, "");
      return <div key={photo.pageid}><button type="button" onClick={() => onChoose(url)} title={title}><img src={url} alt={title} loading="lazy" /></button><a href={"https://commons.wikimedia.org/?curid=" + photo.pageid} target="_blank" rel="noreferrer">Source & license</a></div>;
    })}</div>
  </section>;
}
