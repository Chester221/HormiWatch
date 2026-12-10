import { useEffect, useRef, useState, type ReactNode } from "react";

type LazyVisibleProps = {
  children: ReactNode;
  placeholder?: ReactNode;
  rootMargin?: string;
  once?: boolean;
  className?: string;
};

export function LazyVisible({
  children,
  placeholder = null,
  rootMargin = "200px",
  once = true,
  className,
}: LazyVisibleProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible && once) return;
    const el = ref.current;
    if (!el) return;

    // Fallback: if IO not supported, render immediately.
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setVisible(true);
          if (once) obs.disconnect();
        } else if (!once) {
          setVisible(false);
        }
      },
      { rootMargin }
    );

    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin, once, visible]);

  return <div ref={ref} className={className}>{visible ? children : placeholder}</div>;
}
