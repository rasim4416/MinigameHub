import { createContext, useContext, type MouseEventHandler, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The game's root element; overlays render there so they cover the game, not the scrolled content. */
export const OverlayRootContext = createContext<HTMLElement | null>(null);

interface OverlayProps {
  labelledBy: string;
  onBackdropClick?: MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
}

export default function Overlay({ labelledBy, onBackdropClick, children }: OverlayProps) {
  const root = useContext(OverlayRootContext);
  const overlay = (
    <div className="fb-overlay" role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={onBackdropClick}>
      {children}
    </div>
  );
  return root ? createPortal(overlay, root) : overlay;
}
