"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function HeaderNav() {
  const pathname = usePathname();

  return (
    <>
      {[
        { href: "/", label: "Training log" },
        { href: "/calendar", label: "Calendar" },
        { href: "/checkin", label: "Daily check-in" },
        { href: "/workouts", label: "Workouts" },
        { href: "/training-plans", label: "Plans" },
        { href: "/chat", label: "Chat" },
      ].map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href || (href !== "/" && pathname.startsWith(`${href}/`))
            ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </>
  );
}
