import { useEffect, useState } from "react";

/**
 * Full-page looping city video behind the dashboard. The still frame (poster) shows while the
 * video loads and stays for people who asked their device to reduce motion.
 */
export function DashboardBackground() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduceMotion(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="dashboard-bg" aria-hidden="true">
      {!reduceMotion && (
        <video
          className="dashboard-bg-video"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/backgrounds/cyberpunk-city-poster.jpg"
        >
          <source src="/backgrounds/cyberpunk-city.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  );
}
