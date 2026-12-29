import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Maximize2, RotateCw } from 'lucide-react';
import { useModalBackClose } from '../hooks/useModalBackClose';

const FILM = '/demo/aurafin-demo.mp4';
const POSTER = '/demo/aurafin-demo.jpg';

/** The looping app preview, with a thin green line along its bottom edge showing how far it has played.
 *  Tapping it shows the video full screen, turned to landscape when the phone is upright. */
export default function DemoPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [full, setFull] = useState(false);
  // On an upright phone: true shows the video sideways (landscape), false shows it upright.
  const [turned, setTurned] = useState(true);
  // Phone Back closes the full-screen video first, not the password screen.
  useModalBackClose(full, () => setFull(false));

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

  useEffect(() => {
    if (!full) return;
    // Capture, so Escape does not also close the password screen underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setFull(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [full]);

  return (
    <>
      <button type="button" className="access-video" onClick={() => {
          setTurned(true);
          setFull(true);
        }} aria-label="Watch the app preview full screen">
        <video
          ref={video}
          className="access-film"
          src={FILM}
          poster={POSTER}
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          tabIndex={-1}
          aria-label="Aurafin app preview with sample data"
        />
        <span className="access-expand" aria-hidden="true">
          <Maximize2 size={12} /> Tap to expand
        </span>
        <span ref={line} className="access-progress" aria-hidden="true" />
      </button>
      {full &&
        createPortal(
          // Clicks bubble through portals in React, so stop them before the password screen's backdrop.
          <div className="access-full" role="dialog" aria-modal="true" aria-label="App preview" onClick={(e) => e.stopPropagation()}>
            <div className={`access-full-stage${turned ? ' is-turned' : ''}`}>
              <video
                className="access-full-film"
                src={FILM}
                poster={POSTER}
                autoPlay
                muted
                loop
                playsInline
                onLoadedMetadata={(e) => {
                  e.currentTarget.currentTime = video.current?.currentTime ?? 0;
                }}
              />
              <button type="button" className="access-full-btn access-full-back" onClick={() => setFull(false)}>
                <ArrowLeft size={18} aria-hidden="true" /> Back
              </button>
              <button
                type="button"
                className="access-full-btn access-full-rotate"
                onClick={() => setTurned((v) => !v)}
                aria-label={turned ? 'Show upright' : 'Rotate to landscape'}
              >
                <RotateCw size={20} aria-hidden="true" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
