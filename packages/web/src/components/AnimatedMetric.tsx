import { animate, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { fmtSize } from "../lib/format.js";

export function AnimatedSize({
  value,
  className,
  prefix = "",
}: {
  value: number | null | undefined;
  className?: string;
  prefix?: string;
}) {
  const reduceMotion = useReducedMotion();
  const target = value ?? 0;
  const motionValue = useMotionValue(reduceMotion ? target : 0);
  const [label, setLabel] = useState(
    value === null || value === undefined
      ? fmtSize(null)
      : fmtSize(reduceMotion ? target : 0),
  );

  useEffect(() => {
    if (value === null || value === undefined) {
      setLabel(fmtSize(null));
      return;
    }
    if (reduceMotion) {
      motionValue.set(target);
      setLabel(fmtSize(target));
      return;
    }

    const controls = animate(motionValue, target, {
      duration: 0.55,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (latest) => setLabel(fmtSize(latest)),
    });
    return () => controls.stop();
  }, [motionValue, reduceMotion, target, value]);

  return (
    <span className={className}>
      {prefix}
      {label}
    </span>
  );
}

export function AnimatedCount({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(reduceMotion ? value : 0);
  const [label, setLabel] = useState(String(reduceMotion ? value : 0));

  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(value);
      setLabel(String(value));
      return;
    }
    const controls = animate(motionValue, value, {
      duration: 0.45,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (latest) => setLabel(String(Math.round(latest))),
    });
    return () => controls.stop();
  }, [motionValue, reduceMotion, value]);

  return <span className={className}>{label}</span>;
}
