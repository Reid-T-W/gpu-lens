/**
 * React hook for AnimationEngine integration.
 * Provides a stable AnimationEngine instance and reactive active animations state.
 * Automatically detects OS-level reduced motion preference and disables animations.
 *
 * Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 18.3
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimationEngine,
  type Animation,
  type AnimationEngineConfig,
  type EnqueueAnimationInput,
} from "@/lib/animation/animation-engine";
import { useReducedMotion } from "@/lib/accessibility/reduced-motion";

export interface UseAnimationEngineReturn {
  engine: AnimationEngine;
  activeAnimations: Animation[];
  enqueue: (input: EnqueueAnimationInput) => string;
  clear: () => void;
}

export function useAnimationEngine(
  config?: Partial<AnimationEngineConfig>
): UseAnimationEngineReturn {
  const engineRef = useRef<AnimationEngine | null>(null);
  const rafRef = useRef<number | null>(null);
  const [activeAnimations, setActiveAnimations] = useState<Animation[]>([]);

  // Detect OS-level reduced motion preference
  const systemReducedMotion = useReducedMotion();

  // Lazily initialize engine
  if (!engineRef.current) {
    engineRef.current = new AnimationEngine(config);
  }

  const engine = engineRef.current;

  // Sync config changes - system reduced motion takes priority if no explicit config
  useEffect(() => {
    if (config?.speed !== undefined) {
      engine.setSpeed(config.speed);
    }
    // Use explicit config if provided, otherwise use system preference
    const shouldReduceMotion = config?.reducedMotion ?? systemReducedMotion;
    engine.setReducedMotion(shouldReduceMotion);
  }, [engine, config?.speed, config?.reducedMotion, systemReducedMotion]);

  // Animation loop
  useEffect(() => {
    let running = true;

    function loop(timestamp: number) {
      if (!running) return;

      const active = engine.tick(timestamp);
      setActiveAnimations(active);

      // Continue loop if there are active or queued animations
      if (active.length > 0 || engine.getQueued().length > 0) {
        rafRef.current = requestAnimationFrame(loop);
      } else {
        rafRef.current = null;
      }
    }

    // Start loop if there are animations
    function maybeStart() {
      rafRef.current ??= requestAnimationFrame(loop);
    }

    // We expose maybeStart via the enqueue wrapper
    (engine as unknown as { _maybeStart?: () => void })._maybeStart = maybeStart;

    return () => {
      running = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [engine]);

  const enqueue = useCallback(
    (input: EnqueueAnimationInput): string => {
      const id = engine.enqueue(input);
      // Kick off the animation loop if it's not running
      const maybeStart = (engine as unknown as { _maybeStart?: () => void })
        ._maybeStart;
      if (maybeStart) {
        maybeStart();
      }
      return id;
    },
    [engine]
  );

  const clear = useCallback(() => {
    engine.clear();
    setActiveAnimations([]);
  }, [engine]);

  return {
    engine,
    activeAnimations,
    enqueue,
    clear,
  };
}
