import { Fragment } from "react";

export default function Marquee({
  items = [],
  direction = "left",
  speed = 30,
  className = "",
  ariaLabel = "Scrolling highlights",
}) {
  const duration = Number.isFinite(speed) && speed > 0 ? speed : 30;
  const trackClass =
    direction === "right" ? "marquee-track marquee-track--right" : "marquee-track";

  const renderGroup = (hidden) => (
    <div className="marquee-group" aria-hidden={hidden || undefined}>
      {items.map((item, index) => (
        <Fragment key={index}>
          <span className="marquee-item">{item}</span>
          <span className="marquee-separator" aria-hidden="true">
            •
          </span>
        </Fragment>
      ))}
    </div>
  );

  return (
    <div className={`marquee ${className}`} role="region" aria-label={ariaLabel}>
      <div
        className={trackClass}
        style={{ "--marquee-duration": `${duration}s` }}
      >
        {renderGroup(false)}
        {renderGroup(true)}
      </div>
    </div>
  );
}
