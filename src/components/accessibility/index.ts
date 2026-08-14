/**
 * Accessibility components for GPU Explorer.
 * Provides ARIA live region announcements and utilities for screen reader support.
 *
 * Requirements: 18.2
 */

export {
  LiveRegionAnnouncer,
  LiveRegionProvider,
  useLiveAnnouncer,
  useDebouncedAnnouncer,
} from "./LiveRegionAnnouncer";
export type {
  AriaLivePoliteness,
  Announcement,
  LiveRegionAnnouncerProps,
  LiveRegionProviderProps,
} from "./LiveRegionAnnouncer";

export { SimulationStatusAnnouncer } from "./SimulationStatusAnnouncer";
