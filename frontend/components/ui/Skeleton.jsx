export default function Skeleton({
  className = "",
  width,
  height,
  style,
  ...props
}) {
  const dimensionStyle = {
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...style,
  };

  return (
    <div
      className={`animate-shimmer rounded-lg bg-slate-200 dark:bg-slate-700 ${className}`}
      style={dimensionStyle}
      {...props}
    />
  );
}
