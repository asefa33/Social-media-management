const VARIANTS = {
  "fade-in": "animate-fade-in",
  "fade-up": "animate-fade-up",
  "fade-down": "animate-fade-down",
  "scale-in": "animate-scale-in",
  "slide-in-left": "animate-slide-in-left",
  "slide-in-right": "animate-slide-in-right",
};

export default function AnimatedContainer({
  as: Component = "div",
  variant = "fade-up",
  delay = 0,
  className = "",
  style,
  children,
  ...props
}) {
  const animationClass = VARIANTS[variant] || VARIANTS["fade-up"];
  const animationDelay = delay ? `${delay}ms` : undefined;

  return (
    <Component
      className={`${animationClass} ${className}`.trim()}
      style={{ ...style, animationDelay }}
      {...props}
    >
      {children}
    </Component>
  );
}
