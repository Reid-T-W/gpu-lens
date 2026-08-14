"use client";

import { useState, useCallback, useRef } from "react";
import { useAppStore } from "@/store";
import { handleTreeKeyDown } from "@/lib/accessibility/keyboard-navigation";
import type { ZoomLevel } from "@/store/ui-slice";

/**
 * ExplorerPanel — GPU hierarchy tree navigation.
 *
 * Displays the GPU component hierarchy (Grid → Blocks → Warps → Threads)
 * and allows users to navigate the central visualization by clicking nodes.
 *
 * Requirements: 6.5
 */

// --- Types ---

type NodeType = "grid" | "block" | "warp" | "thread-group";

interface TreeNode {
  readonly id: string;
  readonly label: string;
  readonly type: NodeType;
  readonly children?: readonly TreeNode[];
}

// --- Icons (simple SVG indicators per node type) ---

function NodeIcon({ type }: Readonly<{ type: NodeType }>) {
  const baseClass = "inline-block w-4 h-4 mr-1.5 flex-shrink-0";

  switch (type) {
    case "grid":
      return (
        <svg
          className={baseClass}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <line x1="6" y1="2" x2="6" y2="14" stroke="currentColor" strokeWidth="1" />
          <line x1="10" y1="2" x2="10" y2="14" stroke="currentColor" strokeWidth="1" />
          <line x1="2" y1="6" x2="14" y2="6" stroke="currentColor" strokeWidth="1" />
          <line x1="2" y1="10" x2="14" y2="10" stroke="currentColor" strokeWidth="1" />
        </svg>
      );
    case "block":
      return (
        <svg
          className={baseClass}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="12" height="12" rx="1" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.1" />
        </svg>
      );
    case "warp":
      return (
        <svg
          className={baseClass}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="M3 8 C5 4, 11 4, 13 8 C11 12, 5 12, 3 8Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.1" />
        </svg>
      );
    case "thread-group":
      return (
        <svg
          className={baseClass}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="5" cy="8" r="2" fill="currentColor" fillOpacity="0.6" />
          <circle cx="8" cy="8" r="2" fill="currentColor" fillOpacity="0.6" />
          <circle cx="11" cy="8" r="2" fill="currentColor" fillOpacity="0.6" />
        </svg>
      );
  }
}

// --- Chevron indicator ---

function ChevronIcon({ expanded }: Readonly<{ expanded: boolean }>) {
  return (
    <svg
      className={`inline-block w-3 h-3 mr-1 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path d="M4 2L8 6L4 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// --- Helper: build tree from config ---

function buildHierarchy(gridSize: number, blockSize: number): TreeNode {
  const warpsPerBlock = Math.floor(blockSize / 32);

  const blocks: TreeNode[] = [];
  for (let b = 0; b < gridSize; b++) {
    const warps: TreeNode[] = [];
    for (let w = 0; w < warpsPerBlock; w++) {
      const threadGroups: TreeNode[] = [];
      // Group threads into 8-thread groups for display
      for (let tg = 0; tg < 4; tg++) {
        const startThread = tg * 8;
        const endThread = startThread + 7;
        threadGroups.push({
          id: `thread-group-${b}-${w}-${tg}`,
          label: `Thread ${startThread}-${endThread}`,
          type: "thread-group",
        });
      }

      warps.push({
        id: `warp-${b}-${w}`,
        label: `Warp ${w}`,
        type: "warp",
        children: threadGroups,
      });
    }

    blocks.push({
      id: `block-${b}`,
      label: `Block ${b}`,
      type: "block",
      children: warps,
    });
  }

  return {
    id: "grid",
    label: "Grid",
    type: "grid",
    children: blocks,
  };
}

// --- Zoom level mapping ---

function getZoomLevelForNodeType(type: NodeType): ZoomLevel {
  switch (type) {
    case "grid":
      return "conceptual";
    case "block":
    case "warp":
    case "thread-group":
      return "execution";
  }
}

// --- TreeNodeItem component (recursive) ---

interface TreeNodeItemProps {
  readonly node: TreeNode;
  readonly selectedEntityId: string | null;
  readonly onSelect: (node: TreeNode) => void;
  readonly depth: number;
}

function TreeNodeItem({ node, selectedEntityId, onSelect, depth }: TreeNodeItemProps) {
  const [expanded, setExpanded] = useState(depth === 0); // Grid is expanded by default

  const hasChildren = node.children && node.children.length > 0;
  const isSelected = selectedEntityId === node.id;

  const handleToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (hasChildren) {
        setExpanded((prev) => !prev);
      }
    },
    [hasChildren]
  );

  const handleSelect = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect(node);
    },
    [node, onSelect]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(node);
      } else if (e.key === "ArrowRight" && hasChildren && !expanded) {
        e.preventDefault();
        setExpanded(true);
      } else if (e.key === "ArrowLeft" && hasChildren && expanded) {
        e.preventDefault();
        setExpanded(false);
      }
    },
    [node, onSelect, hasChildren, expanded]
  );

  return (
    <li role="treeitem" aria-expanded={hasChildren ? expanded : undefined} aria-selected={isSelected}>
      <button
        type="button"
        className={`flex w-full items-center py-1 px-1 rounded cursor-pointer text-sm select-none transition-colors duration-150 border-none bg-transparent text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 dark:focus-visible:ring-blue-400 ${
          isSelected
            ? "bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-200"
            : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
        }`}
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        onClick={handleSelect}
        onKeyDown={handleKeyDown}
        aria-label={`${node.label} (${node.type})`}
        data-testid={`tree-node-${node.id}`}
      >
        {hasChildren ? (
          <span
            onClick={handleToggle}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }
            }}
            role="button"
            tabIndex={-1}
            className="flex items-center"
            data-testid={`toggle-${node.id}`}
          >
            <ChevronIcon expanded={expanded} />
          </span>
        ) : (
          <span className="inline-block w-3 mr-1" />
        )}
        <NodeIcon type={node.type} />
        <span className="truncate">{node.label}</span>
      </button>

      {hasChildren && expanded && (
        <ul role="group" className="list-none">
          {node.children!.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              selectedEntityId={selectedEntityId}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

// --- ExplorerPanel (main export) ---

export function ExplorerPanel() {
  const config = useAppStore((s) => s.config);
  const selectedEntityId = useAppStore((s) => s.selectedEntityId);
  const selectEntity = useAppStore((s) => s.selectEntity);
  const setZoomLevel = useAppStore((s) => s.setZoomLevel);
  const setZoomTarget = useAppStore((s) => s.setZoomTarget);

  const treeRef = useRef<HTMLUListElement>(null);

  const handleNodeSelect = useCallback(
    (node: TreeNode) => {
      selectEntity(node.id);
      setZoomLevel(getZoomLevelForNodeType(node.type));
      setZoomTarget(node.id);
    },
    [selectEntity, setZoomLevel, setZoomTarget]
  );

  const handleTreeKey = useCallback(
    (e: React.KeyboardEvent) => {
      handleTreeKeyDown(e, treeRef.current);
    },
    []
  );

  if (!config) {
    return (
      <div
        className="flex items-center justify-center h-full p-4"
        data-testid="explorer-no-simulation"
      >
        <p className="text-sm text-zinc-400 dark:text-zinc-500 text-center">
          No simulation loaded
        </p>
      </div>
    );
  }

  const { gridSize, blockSize } = config.launchParams;
  const tree = buildHierarchy(gridSize, blockSize);

  return (
    <nav
      aria-label="GPU component hierarchy"
      className="h-full overflow-auto"
      data-testid="explorer-tree"
    >
      <ul role="tree" className="list-none p-1" ref={treeRef} onKeyDown={handleTreeKey}>
        <TreeNodeItem
          node={tree}
          selectedEntityId={selectedEntityId}
          onSelect={handleNodeSelect}
          depth={0}
        />
      </ul>
    </nav>
  );
}
