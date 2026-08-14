import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ExplorerPanel } from "@/components/workspace/ExplorerPanel";
import { useAppStore } from "@/store";
import type { SimConfig } from "@/lib/sim/types";

// --- Test helpers ---

function createMockConfig(overrides?: Partial<SimConfig>): SimConfig {
  return {
    kernel: {
      id: "vector-add",
      name: "Vector Addition",
      source: "C[i] = A[i] + B[i]",
      instructions: [
        { index: 0, opcode: "LOAD", operands: [], isBranch: false },
        { index: 1, opcode: "LOAD", operands: [], isBranch: false },
        { index: 2, opcode: "ADD", operands: [], isBranch: false },
        { index: 3, opcode: "STORE", operands: [], isBranch: false },
      ],
    },
    launchParams: {
      gridSize: 2,
      blockSize: 64,
    },
    architectureProfile: {
      id: "test-gpu",
      name: "Test GPU",
      smCount: 4,
      warpSize: 32,
      maxThreadsPerBlock: 1024,
      registerFileSize: 64,
      sharedMemorySize: 48,
      l1CacheSize: 48,
      l2CacheSize: 512,
      memoryBandwidth: 320,
      computeCapability: "8.0",
      peakFlops: 10,
      tags: {},
    },
    ...overrides,
  };
}

function resetStore() {
  useAppStore.setState({
    config: null,
    selectedEntityId: null,
    zoomLevel: "conceptual",
    zoomTarget: null,
  });
}

describe("ExplorerPanel", () => {
  beforeEach(() => {
    resetStore();
  });

  describe("when no simulation is loaded", () => {
    it("renders 'No simulation loaded' message", () => {
      render(<ExplorerPanel />);
      expect(screen.getByTestId("explorer-no-simulation")).toBeInTheDocument();
      expect(screen.getByText("No simulation loaded")).toBeInTheDocument();
    });

    it("does not render the hierarchy tree", () => {
      render(<ExplorerPanel />);
      expect(screen.queryByTestId("explorer-tree")).not.toBeInTheDocument();
    });
  });

  describe("when config is present", () => {
    beforeEach(() => {
      useAppStore.setState({ config: createMockConfig() });
    });

    it("renders the GPU hierarchy tree", () => {
      render(<ExplorerPanel />);
      expect(screen.getByTestId("explorer-tree")).toBeInTheDocument();
    });

    it("renders Grid as root node", () => {
      render(<ExplorerPanel />);
      expect(screen.getByTestId("tree-node-grid")).toBeInTheDocument();
      expect(screen.getByText("Grid")).toBeInTheDocument();
    });

    it("renders correct number of blocks based on gridSize", () => {
      render(<ExplorerPanel />);
      // gridSize = 2, so Block 0 and Block 1
      expect(screen.getByTestId("tree-node-block-0")).toBeInTheDocument();
      expect(screen.getByTestId("tree-node-block-1")).toBeInTheDocument();
      expect(screen.getByText("Block 0")).toBeInTheDocument();
      expect(screen.getByText("Block 1")).toBeInTheDocument();
    });

    it("renders correct number of warps per block (blockSize / 32)", () => {
      // blockSize = 64, so 2 warps per block
      // Expand Block 0 to see warps
      render(<ExplorerPanel />);
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);

      expect(screen.getByTestId("tree-node-warp-0-0")).toBeInTheDocument();
      expect(screen.getByTestId("tree-node-warp-0-1")).toBeInTheDocument();
      expect(screen.getByText("Warp 0")).toBeInTheDocument();
      expect(screen.getByText("Warp 1")).toBeInTheDocument();
    });

    it("renders thread groups within a warp when expanded", () => {
      render(<ExplorerPanel />);
      // Expand Block 0
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);
      // Expand Warp 0
      const warp0Toggle = screen.getByTestId("toggle-warp-0-0");
      fireEvent.click(warp0Toggle);

      expect(screen.getByText("Thread 0-7")).toBeInTheDocument();
      expect(screen.getByText("Thread 8-15")).toBeInTheDocument();
      expect(screen.getByText("Thread 16-23")).toBeInTheDocument();
      expect(screen.getByText("Thread 24-31")).toBeInTheDocument();
    });
  });

  describe("node selection", () => {
    beforeEach(() => {
      useAppStore.setState({ config: createMockConfig() });
    });

    it("clicking a block node calls selectEntity with correct ID", () => {
      render(<ExplorerPanel />);
      const block0Node = screen.getByTestId("tree-node-block-0");
      fireEvent.click(block0Node);

      const state = useAppStore.getState();
      expect(state.selectedEntityId).toBe("block-0");
    });

    it("clicking the grid node calls selectEntity with 'grid'", () => {
      render(<ExplorerPanel />);
      const gridNode = screen.getByTestId("tree-node-grid");
      fireEvent.click(gridNode);

      const state = useAppStore.getState();
      expect(state.selectedEntityId).toBe("grid");
    });

    it("clicking a warp node calls selectEntity with correct ID", () => {
      render(<ExplorerPanel />);
      // Expand Block 0
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);

      const warpNode = screen.getByTestId("tree-node-warp-0-0");
      fireEvent.click(warpNode);

      const state = useAppStore.getState();
      expect(state.selectedEntityId).toBe("warp-0-0");
    });
  });

  describe("zoom level changes", () => {
    beforeEach(() => {
      useAppStore.setState({ config: createMockConfig() });
    });

    it("clicking Grid sets zoom level to 'conceptual'", () => {
      // Start at non-conceptual zoom level
      useAppStore.setState({ zoomLevel: "execution" });

      render(<ExplorerPanel />);
      const gridNode = screen.getByTestId("tree-node-grid");
      fireEvent.click(gridNode);

      expect(useAppStore.getState().zoomLevel).toBe("conceptual");
    });

    it("clicking Block sets zoom level to 'execution'", () => {
      render(<ExplorerPanel />);
      const block0Node = screen.getByTestId("tree-node-block-0");
      fireEvent.click(block0Node);

      expect(useAppStore.getState().zoomLevel).toBe("execution");
    });

    it("clicking Warp sets zoom level to 'execution'", () => {
      render(<ExplorerPanel />);
      // Expand block 0
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);

      const warpNode = screen.getByTestId("tree-node-warp-0-0");
      fireEvent.click(warpNode);

      expect(useAppStore.getState().zoomLevel).toBe("execution");
    });

    it("clicking a Thread group sets zoom level to 'execution'", () => {
      render(<ExplorerPanel />);
      // Expand block 0
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);
      // Expand warp 0
      const warp0Toggle = screen.getByTestId("toggle-warp-0-0");
      fireEvent.click(warp0Toggle);

      const threadNode = screen.getByTestId("tree-node-thread-group-0-0-0");
      fireEvent.click(threadNode);

      expect(useAppStore.getState().zoomLevel).toBe("execution");
    });

    it("clicking a node sets zoomTarget to the node id", () => {
      render(<ExplorerPanel />);
      const block0Node = screen.getByTestId("tree-node-block-0");
      fireEvent.click(block0Node);

      expect(useAppStore.getState().zoomTarget).toBe("block-0");
    });
  });

  describe("collapsible nodes", () => {
    beforeEach(() => {
      useAppStore.setState({ config: createMockConfig() });
    });

    it("Grid node is expanded by default (shows blocks)", () => {
      render(<ExplorerPanel />);
      // Blocks should be visible without explicit expand
      expect(screen.getByTestId("tree-node-block-0")).toBeInTheDocument();
    });

    it("Block nodes are collapsed by default (warps not visible)", () => {
      render(<ExplorerPanel />);
      expect(screen.queryByTestId("tree-node-warp-0-0")).not.toBeInTheDocument();
    });

    it("clicking the chevron toggle expands a block to show warps", () => {
      render(<ExplorerPanel />);
      const block0Toggle = screen.getByTestId("toggle-block-0");
      fireEvent.click(block0Toggle);

      expect(screen.getByTestId("tree-node-warp-0-0")).toBeInTheDocument();
    });

    it("clicking the chevron toggle again collapses the block", () => {
      render(<ExplorerPanel />);
      const block0Toggle = screen.getByTestId("toggle-block-0");
      // Expand
      fireEvent.click(block0Toggle);
      expect(screen.getByTestId("tree-node-warp-0-0")).toBeInTheDocument();
      // Collapse
      fireEvent.click(block0Toggle);
      expect(screen.queryByTestId("tree-node-warp-0-0")).not.toBeInTheDocument();
    });
  });

  describe("selected node highlighting", () => {
    beforeEach(() => {
      useAppStore.setState({
        config: createMockConfig(),
        selectedEntityId: "block-0",
      });
    });

    it("highlights the selected node", () => {
      render(<ExplorerPanel />);
      const block0Node = screen.getByTestId("tree-node-block-0");
      expect(block0Node.className).toContain("bg-blue-100");
    });

    it("does not highlight non-selected nodes", () => {
      render(<ExplorerPanel />);
      const block1Node = screen.getByTestId("tree-node-block-1");
      expect(block1Node.className).not.toContain("bg-blue-100");
    });
  });
});
