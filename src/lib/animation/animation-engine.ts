/**
 * AnimationEngine for GPU Explorer.
 * Manages simulation-driven animations: data movement along memory hierarchy paths
 * and state change animations (in-place color/pattern transitions).
 *
 * Every animation represents simulation state — no decorative animations.
 *
 * Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 10.6
 */

// --- Types ---

export type AnimationType = "data-movement" | "state-change";

/**
 * Directional encoding:
 * - "read": movement toward the processor
 * - "write": movement away from the processor
 */
export type AnimationDirection = "read" | "write";

export interface Animation {
  id: string;
  type: AnimationType;
  direction?: AnimationDirection;
  duration: number; // base duration in ms at 1x speed (200-2000)
  startTime: number; // ms timestamp when animation started
  progress: number; // 0-1
  source: string; // component ID
  target: string; // component ID
  completed: boolean;
  eventId: number; // related simulation event
}

export interface AnimationEngineConfig {
  speed: number; // playback speed multiplier (0.25, 0.5, 1, 2, 4)
  reducedMotion: boolean; // if true, all animations are instant
}

export type EnqueueAnimationInput = Omit<
  Animation,
  "id" | "startTime" | "progress" | "completed"
>;

// --- Constants ---

const MIN_DURATION_MS = 200;
const MAX_DURATION_MS = 2000;

const DEFAULT_CONFIG: AnimationEngineConfig = {
  speed: 1,
  reducedMotion: false,
};

// --- Utility ---

let nextId = 0;

function generateId(): string {
  return `anim_${++nextId}`;
}

/** Clamp base duration to [200, 2000] ms. */
function clampDuration(duration: number): number {
  return Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, duration));
}

// --- AnimationEngine Class ---

export class AnimationEngine {
  private queue: Animation[] = [];
  private active: Animation[] = [];
  private config: AnimationEngineConfig;

  constructor(config?: Partial<AnimationEngineConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Queue a new animation for sequential playback.
   * Returns the animation ID.
   */
  enqueue(input: EnqueueAnimationInput): string {
    const id = generateId();
    const clampedDuration = clampDuration(input.duration);

    const animation: Animation = {
      ...input,
      id,
      duration: clampedDuration,
      startTime: 0,
      progress: 0,
      completed: false,
    };

    // If reduced motion, mark as instant (will complete immediately on next tick)
    if (this.config.reducedMotion) {
      animation.duration = 0;
    }

    this.queue.push(animation);
    return id;
  }

  /**
   * Update all active animations. Called on each frame.
   * Dequeues from the queue when there's capacity.
   * Returns the currently active animations.
   */
  tick(timestamp: number): Animation[] {
    // Dequeue animations: process sequentially within the same type,
    // but allow concurrent animations of different types.
    this.dequeueAnimations(timestamp);

    // Update progress on all active animations
    for (const anim of this.active) {
      if (anim.completed) continue;

      const effectiveDuration = this.getEffectiveDuration(anim.duration);

      if (effectiveDuration === 0) {
        // Instant animation (reduced motion or zero duration)
        anim.progress = 1;
        anim.completed = true;
      } else {
        const elapsed = timestamp - anim.startTime;
        anim.progress = Math.min(1, Math.max(0, elapsed / effectiveDuration));

        if (anim.progress >= 1) {
          anim.completed = true;
        }
      }
    }

    // Remove completed animations from active
    this.active = this.active.filter((a) => !a.completed);

    // After removing completed, try to dequeue more
    this.dequeueAnimations(timestamp);

    return [...this.active];
  }

  /**
   * Dequeue animations from the queue into active.
   * Sequential within the same type; concurrent across different types.
   */
  private dequeueAnimations(timestamp: number): void {
    // Determine which animation types are currently active
    const activeTypes = new Set(this.active.map((a) => a.type));

    // Process the queue: for each type not currently active, dequeue one
    const typesDequeued = new Set<AnimationType>();

    const remaining: Animation[] = [];

    for (const anim of this.queue) {
      // Only dequeue one animation per type per tick (sequential within type)
      if (typesDequeued.has(anim.type)) {
        remaining.push(anim);
        continue;
      }

      // Don't dequeue if there's already an active animation of this type
      if (activeTypes.has(anim.type)) {
        remaining.push(anim);
        continue;
      }

      // Dequeue this animation
      anim.startTime = timestamp;
      this.active.push(anim);
      activeTypes.add(anim.type);
      typesDequeued.add(anim.type);
    }

    this.queue = remaining;
  }

  /**
   * Get currently active animations.
   */
  getActive(): Animation[] {
    return [...this.active];
  }

  /**
   * Get queued animations (not yet started).
   */
  getQueued(): Animation[] {
    return [...this.queue];
  }

  /**
   * Clear all queued and active animations.
   */
  clear(): void {
    this.queue = [];
    this.active = [];
  }

  /**
   * Update playback speed.
   */
  setSpeed(speed: number): void {
    this.config.speed = speed;
  }

  /**
   * Set reduced motion preference.
   * When enabled, all animations are instant (duration = 0).
   */
  setReducedMotion(enabled: boolean): void {
    this.config.reducedMotion = enabled;
  }

  /**
   * Get the effective duration considering playback speed.
   * effectiveDuration = baseDuration / speed
   * If reducedMotion is enabled, returns 0.
   */
  getEffectiveDuration(baseDuration: number): number {
    if (this.config.reducedMotion) {
      return 0;
    }
    return clampDuration(baseDuration) / this.config.speed;
  }

  /**
   * Get current configuration.
   */
  getConfig(): AnimationEngineConfig {
    return { ...this.config };
  }
}

/** Reset the internal ID counter (for testing purposes). */
export function resetIdCounter(): void {
  nextId = 0;
}
