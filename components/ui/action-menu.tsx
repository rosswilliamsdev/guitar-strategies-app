"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface MenuPosition {
  x: number;
  y: number;
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  /** Accessible name, e.g. "Actions for Blues" */
  label: string;
  items: MenuItem[];
  /** Where to open it, in viewport coordinates */
  position: MenuPosition;
  onClose: () => void;
}

/** Just below a button, for a menu that the button opens. */
export function positionBelow(element: Element): MenuPosition {
  const { left, bottom } = element.getBoundingClientRect();
  return { x: left, y: bottom + 4 };
}

/** A small menu for a button or a right-click. Render it only while open. */
export function ActionMenu({ label, items, position, onClose }: ActionMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [offset, setOffset] = useState(position);

  // Keep the menu inside the window
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const margin = 8;
    setOffset({
      x: Math.max(
        margin,
        Math.min(position.x, window.innerWidth - menu.offsetWidth - margin),
      ),
      y: Math.max(
        margin,
        Math.min(position.y, window.innerHeight - menu.offsetHeight - margin),
      ),
    });
  }, [position]);

  useEffect(() => {
    openerRef.current ??= document.activeElement;
    menuRef.current?.querySelector("button")?.focus({ preventScroll: true });

    const close = () => closeRef.current();
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", close);
    // Wait a moment: the page may still be settling from a scroll before the tap
    const timer = setTimeout(
      () => window.addEventListener("scroll", close, true),
      150,
    );
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, []);

  const closeAndRestoreFocus = () => {
    if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
    onClose();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      closeAndRestoreFocus();
      return;
    }
    const buttons = [...(menuRef.current?.querySelectorAll("button") ?? [])];
    const current = buttons.findIndex((b) => b === document.activeElement);
    const next = {
      ArrowDown: (current + 1) % buttons.length,
      ArrowUp: (current - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus();
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className="fixed z-50 min-w-44 rounded-md border border-border bg-white p-1 shadow-md"
      style={{ left: offset.x, top: offset.y }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={() => {
            // Restore focus first, so a dialog opened here can return to it
            closeAndRestoreFocus();
            item.onSelect();
          }}
          className={cn(
            "flex w-full items-center gap-2 rounded-sm px-3 py-3 text-left md:py-2 text-sm outline-none hover:bg-accent focus:bg-accent [&_svg]:size-4",
            item.destructive ? "text-red-600" : "text-foreground",
          )}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
