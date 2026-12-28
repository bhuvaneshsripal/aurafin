import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface Props {
  open: boolean;
  onClose: () => void;
  onTryDemo: () => void;
}

/** Walkthrough video shown from the login page's "live demo" buttons. */
export default function DemoVideoModal({ open, onClose, onTryDemo }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useBodyScrollLock(open);

  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
  }, [open]);

  // Unmounted when closed, so the video stops and is only downloaded on demand.
  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className="dv"
      aria-labelledby="dv-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="dv-box">
        <div className="dv-head">
          <h2 id="dv-title" className="fb-serif">See Aurafin in action</h2>
          <button type="button" className="dv-close" onClick={onClose} aria-label="Close video">
            <X size={20} />
          </button>
        </div>
        <video
          className="dv-video"
          src="/demo/aurafin-demo.mp4"
          poster="/demo/aurafin-demo.jpg"
          autoPlay
          muted
          loop
          playsInline
          controls
        />
        <div className="dv-foot">
          <p>Want to click around yourself?</p>
          <button type="button" className="btn-press fb-btn fb-btn-primary" onClick={onTryDemo}>
            Open interactive demo
          </button>
        </div>
      </div>
    </dialog>
  );
}
