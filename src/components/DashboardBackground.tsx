import { useEffect, useState } from "react";

const HD_SOURCE = "/backgrounds/cyberpunk-city-1080.mp4"; // 1080p, about 6 MB
const LIGHT_SOURCE = "/backgrounds/cyberpunk-city.mp4"; // 720p, about 3 MB

/** Wide, sharp screens get the 1080p file; phones and small windows get the lighter one. */
function pickSource(): string {
  const pixels = window.innerWidth * (window.devicePixelRatio || 1);
  return pixels > 1400 && window.innerWidth >= 900 ? HD_SOURCE : LIGHT_SOURCE;
}

/**
 * Full-page looping city video behind the dashboard. The still frame (poster) shows while the
 * video loads and stays for people who asked their device to reduce motion.
 */
export function DashboardBackground() {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(query.matches);
    setSource(pickSource());
    const onChange = (event: MediaQueryListEvent) => setReduceMotion(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="dashboard-bg" aria-hidden="true">
      {!reduceMotion && source && (
        <video
          className="dashboard-bg-video"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/backgrounds/cyberpunk-city-poster.jpg"
        >
          <source src={source} type="video/mp4" />
        </video>
      )}
    </div>
  );
}
