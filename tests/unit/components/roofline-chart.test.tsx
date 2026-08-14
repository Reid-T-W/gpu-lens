import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RooflineChart } from "@/components/visualization/RooflineChart";
import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Test Profile Fixtures ---

function makeValidProfile(): ArchitectureProfile {
  return {
    id: "test-gpu",
    name: "Test GPU",
    smCount: 4,
    warpSize: 32,
    maxThreadsPerBlock: 512,
    registerFileSize: 32,
    sharedMemorySize: 16,
    l1CacheSize: 16,
    l2CacheSize: 256,
    memoryBandwidth: 64, // GB/s
    computeCapability: "5.0",
    peakFlops: 1.5, // TFLOPS → 1500 GFLOPS
    tags: { warpScheduling: "universal" },
  };
}

function makeProfileMissingPeakFlops(): ArchitectureProfile {
  return {
    ...makeValidProfile(),
    peakFlops: 0, // invalid
  } as ArchitectureProfile;
}

function makeProfileMissingBandwidth(): ArchitectureProfile {
  return {
    ...makeValidProfile(),
    memoryBandwidth: 0, // invalid
  } as ArchitectureProfile;
}

describe("RooflineChart", () => {
  describe("Rendering with valid profile", () => {
    it("renders the roofline chart container", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("roofline-chart")).toBeInTheDocument();
    });

    it("renders the bandwidth slope line", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("bandwidth-slope")).toBeInTheDocument();
    });

    it("renders the compute ceiling line", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("compute-ceiling")).toBeInTheDocument();
    });

    it("renders the ridge point marker", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("ridge-point")).toBeInTheDocument();
    });

    it("renders the ridge point label with correct value", () => {
      const profile = makeValidProfile();
      // Ridge = peakCompute / bandwidth = 1500 / 64 = 23.4375
      render(<RooflineChart profile={profile} />);
      const label = screen.getByTestId("ridge-point-label");
      expect(label).toBeInTheDocument();
      expect(label.textContent).toContain("23.4");
    });

    it("renders the kernel position dot", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("kernel-position")).toBeInTheDocument();
    });

    it("renders memory-bound and compute-bound region fills", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("memory-bound-region")).toBeInTheDocument();
      expect(screen.getByTestId("compute-bound-region")).toBeInTheDocument();
    });

    it("renders the classification label", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("classification-label")).toBeInTheDocument();
    });

    it("renders the intensity slider", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      expect(screen.getByTestId("intensity-slider")).toBeInTheDocument();
    });
  });

  describe("Classification logic", () => {
    it("shows Memory-bound when intensity is below ridge point", () => {
      // Ridge = 1500/64 = 23.4375. Default intensity = 1 (below ridge)
      render(<RooflineChart profile={makeValidProfile()} />);
      const label = screen.getByTestId("classification-label");
      expect(label.textContent).toBe("Memory-bound");
    });

    it("shows Compute-bound when slider moved to high intensity", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      const slider = screen.getByTestId("intensity-slider");
      // Set intensity to 100 (above ridge point of ~23.4)
      fireEvent.change(slider, { target: { value: String(Math.log10(100)) } });
      const label = screen.getByTestId("classification-label");
      expect(label.textContent).toBe("Compute-bound");
    });
  });

  describe("Slider interaction", () => {
    it("updates kernel position on slider change", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      const slider = screen.getByTestId("intensity-slider");

      // Change to intensity = 10
      fireEvent.change(slider, { target: { value: String(Math.log10(10)) } });

      // Kernel position should still be rendered
      expect(screen.getByTestId("kernel-position")).toBeInTheDocument();
      // Classification should be memory-bound (10 < 23.4)
      expect(screen.getByTestId("classification-label").textContent).toBe("Memory-bound");
    });

    it("slider range covers 0.1 to 1000", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      const slider = screen.getByTestId("intensity-slider");
      expect(slider).toHaveAttribute("min", String(Math.log10(0.1)));
      expect(slider).toHaveAttribute("max", String(Math.log10(1000)));
    });
  });

  describe("Error handling", () => {
    it("displays error when peakFlops is missing/invalid", () => {
      render(<RooflineChart profile={makeProfileMissingPeakFlops()} />);
      expect(screen.getByTestId("roofline-error")).toBeInTheDocument();
      expect(screen.getByTestId("roofline-error-message").textContent).toContain("peakFlops");
    });

    it("displays error when memoryBandwidth is missing/invalid", () => {
      render(<RooflineChart profile={makeProfileMissingBandwidth()} />);
      expect(screen.getByTestId("roofline-error")).toBeInTheDocument();
      expect(screen.getByTestId("roofline-error-message").textContent).toContain("memoryBandwidth");
    });

    it("does not render chart when profile is invalid", () => {
      render(<RooflineChart profile={makeProfileMissingPeakFlops()} />);
      expect(screen.queryByTestId("roofline-chart")).not.toBeInTheDocument();
      expect(screen.queryByTestId("bandwidth-slope")).not.toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("SVG has proper role and aria-label", () => {
      const { container } = render(<RooflineChart profile={makeValidProfile()} />);
      const svg = container.querySelector("svg[role='img']");
      expect(svg).toBeInTheDocument();
      expect(svg).toHaveAttribute("aria-label");
      expect(svg!.getAttribute("aria-label")).toContain("Roofline chart");
    });

    it("error state has role=alert for screen readers", () => {
      render(<RooflineChart profile={makeProfileMissingPeakFlops()} />);
      const error = screen.getByTestId("roofline-error");
      expect(error).toHaveAttribute("role", "alert");
    });

    it("classification label has aria-live for updates", () => {
      render(<RooflineChart profile={makeValidProfile()} />);
      const label = screen.getByTestId("classification-label");
      expect(label).toHaveAttribute("aria-live", "polite");
    });
  });
});
