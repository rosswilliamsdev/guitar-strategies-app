"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/store", label: "Teachers and students" },
  { href: "/store/invoices", label: "Invoices" },
];

export function StoreNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Store" className="mb-6 mt-4 flex gap-6 border-b border-border">
      {tabs.map(({ href, label }) => {
        const isCurrent = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 pb-2 text-sm font-medium",
              isCurrent
                ? "border-turquoise-500 text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
