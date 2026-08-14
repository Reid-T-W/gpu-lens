import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { LearningPathView } from "@/components/learning/LearningPathView";
import { LESSONS } from "@/lib/learning/lessons";

/**
 * Unit tests for LearningPathView component.
 * Requirements: 17.1, 17.2, 17.3, 17.4, 17.5
 */

/** Helper: get the expand/collapse button for a given lesson card */
function getLessonButton(lessonId: number) {
  const card = screen.getByTestId(`lesson-card-${lessonId}`);
  return within(card).getByRole("button", { name: /Click to expand|Completed|Locked/i }) ??
    card.querySelector('button[aria-expanded]')!;
}

/** Helper: get the expand button within a card by aria-controls */
function getExpandButton(lessonId: number) {
  const card = screen.getByTestId(`lesson-card-${lessonId}`);
  return card.querySelector(`button[aria-controls="lesson-content-${lessonId}"]`) as HTMLButtonElement;
}

describe("LearningPathView", () => {
  describe("Display 20 lessons in sequential order (17.1)", () => {
    it("renders all 20 lesson cards", () => {
      render(<LearningPathView />);

      for (const lesson of LESSONS) {
        expect(
          screen.getByTestId(`lesson-card-${lesson.id}`)
        ).toBeInTheDocument();
      }
    });

    it("displays lesson titles", () => {
      render(<LearningPathView />);

      // Use getAllByText since titles may appear in prerequisite messages too
      expect(screen.getAllByText("What is a GPU Thread?").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Warps: Groups of 32 Threads").length).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByText("Optimization Strategies: Putting It All Together")
      ).toBeInTheDocument();
    });

    it("renders lessons in sequential order (1 through 20)", () => {
      render(<LearningPathView />);

      const listItems = screen.getAllByRole("listitem");
      expect(listItems).toHaveLength(20);

      // Verify order by checking test IDs
      listItems.forEach((item, index) => {
        const card = item.querySelector(
          `[data-testid="lesson-card-${index + 1}"]`
        );
        expect(card).toBeInTheDocument();
      });
    });

    it("displays progress counter", () => {
      render(<LearningPathView />);

      expect(
        screen.getByText("0 of 20 lessons completed")
      ).toBeInTheDocument();
    });
  });

  describe("Responsive layout and minimum text size (17.3)", () => {
    it("renders the learning path container", () => {
      render(<LearningPathView />);

      const container = screen.getByTestId("learning-path-view");
      expect(container).toBeInTheDocument();
    });

    it("renders heading with adequate text size class", () => {
      render(<LearningPathView />);

      const heading = screen.getByRole("heading", { name: "Learning Path" });
      expect(heading).toBeInTheDocument();
      expect(heading.className).toContain("text-lg");
    });

    it("lesson titles use text-base (16px) size class", () => {
      render(<LearningPathView />);

      const firstCard = screen.getByTestId("lesson-card-1");
      const titleElement = firstCard.querySelector("h3");
      expect(titleElement).not.toBeNull();
      expect(titleElement!.className).toContain("text-base");
    });
  });

  describe("Complete Lesson control (17.2)", () => {
    it("shows Complete Lesson button when first lesson is expanded", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Click lesson 1 expand button
      const expandBtn = getExpandButton(1);
      await user.click(expandBtn);

      expect(screen.getByTestId("complete-lesson-1")).toBeInTheDocument();
    });

    it("marks lesson as completed when Complete Lesson is clicked", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Expand lesson 1
      await user.click(getExpandButton(1));

      // Click complete
      await user.click(screen.getByTestId("complete-lesson-1"));

      // Progress should update
      expect(
        screen.getByText("1 of 20 lessons completed")
      ).toBeInTheDocument();
    });

    it("unlocks the next lesson after completing current", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Initially lesson 2 expand button should be disabled
      const lesson2BtnBefore = getExpandButton(2);
      expect(lesson2BtnBefore).toBeDisabled();

      // Complete lesson 1
      await user.click(getExpandButton(1));
      await user.click(screen.getByTestId("complete-lesson-1"));

      // Now lesson 2 should be unlocked (not disabled)
      const lesson2BtnAfter = getExpandButton(2);
      expect(lesson2BtnAfter).not.toBeDisabled();
    });

    it("does not show Complete Lesson button for already completed lesson", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Expand and complete lesson 1
      await user.click(getExpandButton(1));
      await user.click(screen.getByTestId("complete-lesson-1"));

      // Expand lesson 1 again
      await user.click(getExpandButton(1));

      // Complete button should not be present
      expect(
        screen.queryByTestId("complete-lesson-1")
      ).not.toBeInTheDocument();
    });
  });

  describe("Prerequisite message with link (17.5)", () => {
    it("shows prerequisite message for locked lessons", () => {
      render(<LearningPathView />);

      // Lesson 2 should show prerequisite message
      const prereqMsg = screen.getByTestId("prerequisite-message-2");
      expect(prereqMsg).toBeInTheDocument();
      expect(prereqMsg).toHaveTextContent(
        /Complete.*What is a GPU Thread\?.*first to unlock this lesson/
      );
    });

    it("prerequisite message contains a clickable link", () => {
      render(<LearningPathView />);

      const prereqMsg = screen.getByTestId("prerequisite-message-2");
      const link = prereqMsg.querySelector("button");
      expect(link).toBeInTheDocument();
      expect(link).toHaveTextContent("What is a GPU Thread?");
    });

    it("clicking prerequisite link scrolls to the prerequisite lesson", async () => {
      const user = userEvent.setup();
      const scrollIntoViewMock = vi.fn();

      render(<LearningPathView />);

      // Mock scrollIntoView on lesson 1 card
      const lesson1Card = screen.getByTestId("lesson-card-1");
      lesson1Card.scrollIntoView = scrollIntoViewMock;

      // Click the prerequisite link in lesson 2
      const prereqMsg = screen.getByTestId("prerequisite-message-2");
      const link = prereqMsg.querySelector("button")!;
      await user.click(link);

      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "center",
      });
    });
  });

  describe("Simulation link loads referenced simulation (17.4)", () => {
    it("calls onLoadSimulation with correct experiment ID and params when clicking simulation link", async () => {
      const user = userEvent.setup();
      const onLoadSimulation = vi.fn();
      render(<LearningPathView onLoadSimulation={onLoadSimulation} />);

      // Expand lesson 1
      await user.click(getExpandButton(1));

      // Click simulation link
      await user.click(screen.getByTestId("simulation-link-1"));

      expect(onLoadSimulation).toHaveBeenCalledTimes(1);
      expect(onLoadSimulation).toHaveBeenCalledWith(
        "memory-coalescing",
        LESSONS[0].preConfiguredParams
      );
    });

    it("simulation link experiment ID matches lesson linkedSimulation field", async () => {
      const user = userEvent.setup();
      const onLoadSimulation = vi.fn();
      render(<LearningPathView onLoadSimulation={onLoadSimulation} />);

      // Complete lesson 1 to unlock lesson 2
      await user.click(getExpandButton(1));
      await user.click(screen.getByTestId("complete-lesson-1"));

      // Expand lesson 2
      await user.click(getExpandButton(2));

      // Click simulation link for lesson 2
      await user.click(screen.getByTestId("simulation-link-2"));

      expect(onLoadSimulation).toHaveBeenCalledWith(
        "warp-divergence",
        LESSONS[1].preConfiguredParams
      );
    });
  });

  describe("Lesson expansion and key terms display", () => {
    it("shows key terms when lesson is expanded", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Expand lesson 1
      await user.click(getExpandButton(1));

      // Key terms for lesson 1: Thread, Kernel, Grid
      const card = screen.getByTestId("lesson-card-1");
      expect(within(card).getByText("Thread")).toBeInTheDocument();
      expect(within(card).getByText("Kernel")).toBeInTheDocument();
      expect(within(card).getByText("Grid")).toBeInTheDocument();
    });

    it("shows concept explanation when lesson is expanded", async () => {
      const user = userEvent.setup();
      render(<LearningPathView />);

      // Expand lesson 1
      await user.click(getExpandButton(1));

      // First paragraph of the concept explanation
      expect(
        screen.getByText(/A GPU thread is the smallest unit of execution/)
      ).toBeInTheDocument();
    });
  });

  describe("First lesson unlocked by default", () => {
    it("first lesson (no prerequisite) is unlocked", () => {
      render(<LearningPathView />);

      const expandBtn = getExpandButton(1);
      expect(expandBtn).not.toBeDisabled();
    });

    it("first lesson does not show prerequisite message", () => {
      render(<LearningPathView />);

      expect(
        screen.queryByTestId("prerequisite-message-1")
      ).not.toBeInTheDocument();
    });
  });
});
