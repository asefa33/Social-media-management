"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
} from "react";

const VARIANT_CLASSES = {
  "fade-up": "animate-fade-up",
  "fade-in": "animate-fade-in",
  "slide-left": "animate-slide-in-left",
  "slide-right": "animate-slide-in-right",
  "scale-in": "animate-scale-in",
};

export default function Reveal({
  as: Component = "div",
  variant = "fade-up",
  delay = 0,
  threshold = 0.15,
  rootMargin = "0px",
  once = true,
  className = "",
  style,
  children,
  ...props
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const element = ref.current;
    if (!element) return;

    const safeThreshold =
      typeof threshold === "number" ? Math.min(Math.max(threshold, 0), 1) : 0.15;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setVisible(false);
          }
        });
      },
      { threshold: safeThreshold, rootMargin }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [threshold, rootMargin, once]);

  const animationClass = visible
    ? VARIANT_CLASSES[variant] || VARIANT_CLASSES["fade-up"]
    : "";
  const animationDelay = delay ? `${delay}ms` : undefined;

  return (
    <Component
      ref={ref}
      className={`${className} ${animationClass}`.trim()}
      style={{ ...style, animationDelay }}
      {...props}
    >
      {children}
    </Component>
  );
}

export function RevealGroup({
  as: Component = "div",
  stagger = 80,
  className = "",
  children,
  ...props
}) {
  let index = 0;

  const staggeredChildren = Children.toArray(children).map((child) => {
    const currentIndex = index;
    index += 1;

    if (isValidElement(child) && child.type === Reveal) {
      const baseDelay = child.props.delay || 0;
      return cloneElement(child, {
        delay: baseDelay + currentIndex * stagger,
      });
    }

    return child;
  });

  return (
    <Component className={className} {...props}>
      {staggeredChildren}
    </Component>
  );
}
