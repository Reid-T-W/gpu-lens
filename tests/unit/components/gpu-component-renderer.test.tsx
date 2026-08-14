/**
 * Unit tests for GPUComponentRenderer.
 *
 * Tests the full GPU chip architecture diagram that shows all components
 * simultaneously in one unified SVG view (no zoom-level switching).
 */

import { render, screen } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock the store before importing the component
const mockStoreState: {
  zoomLevel: string;
  config: ReturnType<typeof createMockConfig> | null;
  selectedEntityId: string | null;
  zoomTarget: string | null;
  currentIndex: number;
  eventLog: { events: Array<{ id: number; type: string; cycle: number; componentId: string; details: Record<string, unknown> }> } | null;
} = {
  zoomLevel: "conceptual",
  config: null,
  selectedEntityId: null,
  zoomTarget: null,
  currentIndex: 0,
  eventLog: null,
};

vi.mock("@/store", () => ({
  useAppStore: (selector: (state: typeof mockStoreState) => unknown) =>
    selector(mockStoreState),
}));

import { GPUComponentRenderer } from "@/components/visualization/GPUComponentRenderer";

// --- Test helpers ---

function createMockConfig() {
  return {
    kernel: {
      id: "vec-add",
      name: "Vector Addition",
      source: "C[i] = A[i] + B[i]",
      instructions: [
        { index: 0, opcode: "LOAD" as const, operands: [], isBranch: false },
        { index: 1, opcode: "LOAD" as const, operands: [], isBranch: false },
        { index: 2, opcode: "ADD" as const, operands: [], isBranch: false },
        { index: 3, opcode: "STORE" as const, operands: [], isBranch: false },
      ],
    },
    launchParams: {
      gridSize: 4,
      blockSize: 128,
    },
    architectureProfile: {
      id: "test-gpu",
      name: "Test GPU",
      smCount: 4,
      warpSize: 32,
      maxThreadsPerBlock: 1024,
      registerFileSize: 256,
      sharedMemorySize: 48,
      l1CacheSize: 48,
      l2CacheSize: 512,
      memoryBandwidth: 320,
      computeCapability: "8.0",
      peakFlops: 10,
      tags: {},
    },
  };
}

describe("GPUComponentRenderer", () => {
  beforeEach(() => {
    mockStoreState.zoomLevel = "conceptual";
    mockStoreState.config = null;
    mockStoreState.selectedEntityId = null;
    mockStoreState.zoomTarget = null;
    mockStoreState.currentIndex = 0;
    mockStoreState.eventLog = null;
  });

  it("shows no-config message when config is null", () => {
    render(<GPUComponentRenderer />);
    expect(screen.getByTestId("gpu-renderer-no-config")).toBeInTheDocument();
    expect(screen.getByText("No simulation configured")).toBeInTheDocument();
  });

  it("renders SVG element when config is present", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);
    expect(screen.getByTestId("gpu-renderer-svg")).toBeInTheDocument();
    const svg = screen.getByTestId("gpu-renderer-svg");
    expect(svg.tagName.toLowerCase()).toBe("svg");
  });

  it("renders all 4 SMs in the unified view", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);

    expect(screen.getByTestId("sm-0")).toBeInTheDocument();
    expect(screen.getByTestId("sm-1")).toBeInTheDocument();
    expect(screen.getByTestId("sm-2")).toBeInTheDocument();
    expect(screen.getByTestId("sm-3")).toBeInTheDocument();
  });

  it("renders L2 cache component", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);

    expect(screen.getByTestId("l2-cache")).toBeInTheDocument();
  });

  it("renders memory controller and VRAM", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);

    expect(screen.getByTestId("memory-controller")).toBeInTheDocument();
    expect(screen.getByTestId("vram")).toBeInTheDocument();
  });

  it("shows the same unified view regardless of zoom level", () => {
    mockStoreState.config = createMockConfig();

    // At conceptual level
    mockStoreState.zoomLevel = "conceptual";
    const { unmount: u1 } = render(<GPUComponentRenderer />);
    expect(screen.getByTestId("sm-0")).toBeInTheDocument();
    expect(screen.getByTestId("l2-cache")).toBeInTheDocument();
    expect(screen.getByTestId("vram")).toBeInTheDocument();
    u1();

    // At SM level — same unified view
    mockStoreState.zoomLevel = "sm";
    const { unmount: u2 } = render(<GPUComponentRenderer />);
    expect(screen.getByTestId("sm-0")).toBeInTheDocument();
    expect(screen.getByTestId("l2-cache")).toBeInTheDocument();
    expect(screen.getByTestId("vram")).toBeInTheDocument();
    u2();

    // At memory level — same unified view
    mockStoreState.zoomLevel = "memory";
    render(<GPUComponentRenderer />);
    expect(screen.getByTestId("sm-0")).toBeInTheDocument();
    expect(screen.getByTestId("l2-cache")).toBeInTheDocument();
    expect(screen.getByTestId("vram")).toBeInTheDocument();
  });

  it("uses SVG rendering (no WebGL or 3D libraries)", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);
    const svg = screen.getByTestId("gpu-renderer-svg");
    expect(svg.tagName.toLowerCase()).toBe("svg");
    // No canvas elements
    expect(document.querySelector("canvas")).toBeNull();
  });

  it("provides ARIA label for accessibility", () => {
    mockStoreState.config = createMockConfig();
    mockStoreState.zoomLevel = "conceptual";
    render(<GPUComponentRenderer />);
    const svg = screen.getByTestId("gpu-renderer-svg");
    expect(svg.getAttribute("aria-label")).toContain("GPU chip architecture diagram");
  });

  it("shows event info bar when an event is present", () => {
    mockStoreState.config = createMockConfig();
    mockStoreState.currentIndex = 0;
    mockStoreState.eventLog = {
      events: [
        {
          id: 0,
          type: "instruction_issue",
          cycle: 1,
          componentId: "sm-block0-warp0",
          details: {
            warpId: 0,
            instruction: { index: 0, opcode: "LOAD", operands: [], isBranch: false },
            activeMask: 0xFFFFFFFF,
          },
        },
      ],
    };
    render(<GPUComponentRenderer />);

    expect(screen.getByTestId("event-info-bar")).toBeInTheDocument();
  });

  it("highlights affected SM on event", () => {
    mockStoreState.config = createMockConfig();
    mockStoreState.currentIndex = 0;
    mockStoreState.eventLog = {
      events: [
        {
          id: 0,
          type: "instruction_issue",
          cycle: 1,
          componentId: "sm-block0-warp0",
          details: {
            warpId: 0,
            instruction: { index: 0, opcode: "LOAD", operands: [], isBranch: false },
            activeMask: 0xFFFFFFFF,
          },
        },
      ],
    };
    render(<GPUComponentRenderer />);

    // Block 0 maps to SM 0 (0 % 4 = 0), so SM 0 should be highlighted
    expect(screen.getByTestId("event-highlight-sm-0")).toBeInTheDocument();
  });

  it("caps visual SMs at 4 even when smCount is higher", () => {
    const config = createMockConfig();
    config.architectureProfile.smCount = 16;
    mockStoreState.config = config;
    render(<GPUComponentRenderer />);

    expect(screen.getByTestId("sm-0")).toBeInTheDocument();
    expect(screen.getByTestId("sm-1")).toBeInTheDocument();
    expect(screen.getByTestId("sm-2")).toBeInTheDocument();
    expect(screen.getByTestId("sm-3")).toBeInTheDocument();
    expect(screen.queryByTestId("sm-4")).not.toBeInTheDocument();
  });

  it("uses viewBox 0 0 1000 800 for the full chip layout", () => {
    mockStoreState.config = createMockConfig();
    render(<GPUComponentRenderer />);
    const svg = screen.getByTestId("gpu-renderer-svg");
    expect(svg.getAttribute("viewBox")).toBe("0 0 1000 800");
  });
});
