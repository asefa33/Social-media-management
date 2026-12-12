"use client";

import { usePathname } from "next/navigation";

export default function PageTransition({ children, className = "" }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className={`page-transition ${className}`}>
      {children}
    </div>
  );
}
