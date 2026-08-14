import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { act } from "@testing-library/react";
import { InspectorPanel, parseEntityId, popcount } from "@/components/workspace/InspectorPanel";
import { useAppStore } from "@/store";

describe("InspectorPanel", () => {
  beforeEach(() => {
    act(() => {
      useAppStore.setState({ selectedEntityId: null });
    });
  });

  describe("empty state", () => {
    it("should show prompt message when no entity is selected", () => {
      render(<InspectorPanel />);
      expect(
        screen.getByText("Select a component from the Explorer panel to view details")
      ).toBeInTheDocument();
    });

    it("should render the inspector-empty testid when nothing is selected", () => {
      render(<InspectorPanel />);
      expect(screen.getByTestId("inspector-empty")).toBeInTheDocument();
    });

    it("should show prompt when entity ID is not a recognized format", () => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "unknown-entity-123" });
      });
      render(<InspectorPanel />);
      expect(
        screen.getByText("Select a component from the Explorer panel to view details")
      ).toBeInTheDocument();
    });
  });

  describe("thread details", () => {
    beforeEach(() => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-0-warp-0-thread-5" });
      });
    });

    it("should render thread details when a thread entity is selected", () => {
      render(<InspectorPanel />);
      expect(screen.getByTestId("thread-details")).toBeInTheDocument();
    });

    it("should display the thread ID", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Thread ID")).toBeInTheDocument();
      // Both Thread ID and Global ID are 5 for block-0, warp-0, thread-5
      const fives = screen.getAllByText("5");
      expect(fives.length).toBeGreaterThanOrEqual(1);
    });

    it("should display the global ID", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Global ID")).toBeInTheDocument();
      // globalId = blockId * 256 + warpId * 32 + threadId = 0*256 + 0*32 + 5 = 5
      const fives = screen.getAllByText("5");
      expect(fives).toHaveLength(2); // Thread ID and Global ID
    });

    it("should display thread state badge", () => {
      render(<InspectorPanel />);
      // Thread 5 should be "active" (threadId < 28)
      expect(screen.getByTestId("state-badge-active")).toBeInTheDocument();
    });

    it("should display registers section", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Registers")).toBeInTheDocument();
      // Should show R0 through R15
      expect(screen.getByText("R0")).toBeInTheDocument();
      expect(screen.getByText("R15")).toBeInTheDocument();
    });

    it("should display recent memory addresses in hex format", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Recent Addresses")).toBeInTheDocument();
      // Thread 5 should have min(8, 5+1) = 6 addresses, starting at 0x1000
      expect(screen.getByText("0x00001000")).toBeInTheDocument();
    });

    it("should display last instruction index", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Last Instruction")).toBeInTheDocument();
      expect(screen.getByText("#3")).toBeInTheDocument();
    });

    it("should show inactive state badge for inactive threads", () => {
      act(() => {
        // Thread 30 is inactive (threadId >= 28)
        useAppStore.setState({ selectedEntityId: "block-0-warp-0-thread-30" });
      });
      render(<InspectorPanel />);
      expect(screen.getByTestId("state-badge-inactive")).toBeInTheDocument();
    });
  });

  describe("warp details", () => {
    beforeEach(() => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-0-warp-2" });
      });
    });

    it("should render warp details when a warp entity is selected", () => {
      render(<InspectorPanel />);
      expect(screen.getByTestId("warp-details")).toBeInTheDocument();
    });

    it("should display the warp ID", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Warp ID")).toBeInTheDocument();
      expect(screen.getByText("2")).toBeInTheDocument();
    });

    it("should display warp status badge", () => {
      render(<InspectorPanel />);
      expect(screen.getByTestId("state-badge-executing")).toBeInTheDocument();
    });

    it("should display active mask as hex", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Active Mask")).toBeInTheDocument();
      // Mock mask is 0xFFFFFFF0
      expect(screen.getByText("0xFFFFFFF0")).toBeInTheDocument();
    });

    it("should display active thread count", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Active Threads")).toBeInTheDocument();
      // 0xFFFFFFF0 has 28 bits set
      expect(screen.getByText("28/32")).toBeInTheDocument();
    });

    it("should display program counter", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Program Counter")).toBeInTheDocument();
      expect(screen.getByText("#2")).toBeInTheDocument();
    });
  });

  describe("block details", () => {
    beforeEach(() => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-3" });
      });
    });

    it("should render block details when a block entity is selected", () => {
      render(<InspectorPanel />);
      expect(screen.getByTestId("block-details")).toBeInTheDocument();
    });

    it("should display the block ID", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Block ID")).toBeInTheDocument();
      // Block ID and SM ID are both 3 for block-3 (3 % 4 = 3)
      const threes = screen.getAllByText("3");
      expect(threes.length).toBeGreaterThanOrEqual(1);
    });

    it("should display the SM ID", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("SM ID")).toBeInTheDocument();
      // smId = blockId % 4 = 3 % 4 = 3
      const threes = screen.getAllByText("3");
      expect(threes).toHaveLength(2); // Block ID and SM ID
    });

    it("should display warp count", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Warps")).toBeInTheDocument();
      expect(screen.getByText("8")).toBeInTheDocument();
    });

    it("should display shared memory bank count", () => {
      render(<InspectorPanel />);
      expect(screen.getByText("Shared Memory Banks")).toBeInTheDocument();
      expect(screen.getByText("32")).toBeInTheDocument();
    });
  });

  describe("state badges", () => {
    it("should display correct badge for active thread state", () => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-0-warp-0-thread-5" });
      });
      render(<InspectorPanel />);
      const badge = screen.getByTestId("state-badge-active");
      expect(badge).toHaveTextContent("active");
      expect(badge).toHaveAttribute("aria-label", "State: active");
    });

    it("should display correct badge for inactive thread state", () => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-0-warp-0-thread-30" });
      });
      render(<InspectorPanel />);
      const badge = screen.getByTestId("state-badge-inactive");
      expect(badge).toHaveTextContent("inactive");
      expect(badge).toHaveAttribute("aria-label", "State: inactive");
    });

    it("should display correct badge for executing warp status", () => {
      act(() => {
        useAppStore.setState({ selectedEntityId: "block-0-warp-0" });
      });
      render(<InspectorPanel />);
      const badge = screen.getByTestId("state-badge-executing");
      expect(badge).toHaveTextContent("executing");
    });
  });
});

describe("parseEntityId", () => {
  it("should return null for null input", () => {
    expect(parseEntityId(null)).toBeNull();
  });

  it("should return null for empty string", () => {
    expect(parseEntityId("")).toBeNull();
  });

  it("should parse block entity ID", () => {
    expect(parseEntityId("block-3")).toEqual({
      type: "block",
      blockId: 3,
    });
  });

  it("should parse warp entity ID", () => {
    expect(parseEntityId("block-1-warp-2")).toEqual({
      type: "warp",
      blockId: 1,
      warpId: 2,
    });
  });

  it("should parse thread entity ID", () => {
    expect(parseEntityId("block-0-warp-1-thread-15")).toEqual({
      type: "thread",
      blockId: 0,
      warpId: 1,
      threadId: 15,
    });
  });

  it("should return null for unrecognized format", () => {
    expect(parseEntityId("sm-0")).toBeNull();
    expect(parseEntityId("random-string")).toBeNull();
  });
});

describe("popcount", () => {
  it("should return 0 for 0", () => {
    expect(popcount(0)).toBe(0);
  });

  it("should return 32 for 0xFFFFFFFF", () => {
    expect(popcount(0xFFFFFFFF)).toBe(32);
  });

  it("should return 28 for 0xFFFFFFF0", () => {
    expect(popcount(0xFFFFFFF0)).toBe(28);
  });

  it("should return 1 for a single bit set", () => {
    expect(popcount(1)).toBe(1);
    expect(popcount(0x80000000)).toBe(1);
  });
});
