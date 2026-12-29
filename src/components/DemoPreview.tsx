import { useEffect, useRef } from 'react';

/** The looping app preview, with a thin green line along its bottom edge showing how far it has played. */
export default function DemoPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const v = video.current;
      if (line.current && v && v.duration) line.current.style.transform = `scaleX(${v.currentTime / v.duration})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="access-video">
      <video
        ref={video}
        className="access-film"
        src="/demo/aurafin-demo.mp4"
        poster="/demo/aurafin-demo.jpg"
        autoPlay
        muted
        loop
        playsInline
        disablePictureInPicture
        tabIndex={-1}
        aria-label="Aurafin app preview with sample data"
      />
      <span ref={line} className="access-progress" aria-hidden="true" />
    </div>
  );
}
