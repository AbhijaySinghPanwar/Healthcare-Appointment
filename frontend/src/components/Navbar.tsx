import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth, Role } from "../auth/AuthContext";
import { cn } from "../lib/cn";
import { Button, buttonVariants } from "./ui/Button";
import { MenuIcon, CloseIcon } from "./ui/Icons";

/** Role → nav entries. Kept as data so desktop and mobile render the same source. */
const NAV_BY_ROLE: Record<Role, { to: string; label: string }[]> = {
  patient: [
    { to: "/patient/dashboard", label: "Dashboard" },
    { to: "/patient/search", label: "Find a doctor" },
    { to: "/patient/appointments", label: "My appointments" },
  ],
  doctor: [
    { to: "/doctor/dashboard", label: "Dashboard" },
    { to: "/doctor/appointments", label: "Appointments" },
    { to: "/doctor/calendar", label: "Calendar" },
  ],
  admin: [
    { to: "/admin/dashboard", label: "Dashboard" },
    { to: "/admin/doctors", label: "Doctors" },
    { to: "/admin/appointments", label: "Appointments" },
    { to: "/admin/failed-items", label: "Failed items" },
  ],
};

function useIsActive() {
  const { pathname } = useLocation();
  return (to: string) => pathname === to || pathname.startsWith(to + "/");
}

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} className="flex shrink-0 items-center gap-2.5 font-display text-lg text-foreground">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-gradient text-sm font-bold text-accent-foreground shadow-accent">
        H
      </span>
      <span className="hidden sm:inline">Healthcare Manager</span>
    </Link>
  );
}

function NavLink({ to, children, onClick }: { to: string; children: ReactNode; onClick?: () => void }) {
  const active = useIsActive()(to);
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative py-1 text-sm font-medium transition-colors duration-200",
        active ? "text-accent" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
      {active && <span className="absolute -bottom-[21px] left-0 hidden h-0.5 w-full rounded-full bg-accent-gradient md:block" />}
    </Link>
  );
}

export function Navbar() {
  const { role, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  // Close the mobile drawer on navigation so it never lingers over the new page.
  useEffect(() => setOpen(false), [pathname]);

  async function handleLogout() {
    setOpen(false);
    await logout();
    navigate("/login");
  }

  const links = role ? NAV_BY_ROLE[role] : [];

  return (
    <nav className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-6">
        <Logo />

        <div className="hidden flex-1 items-center gap-7 md:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to}>
              {l.label}
            </NavLink>
          ))}
        </div>

        <div className="ml-auto hidden items-center gap-3 md:flex">
          {role ? (
            <Button variant="outline" size="sm" onClick={handleLogout}>
              Log out
            </Button>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground">
                Log in
              </Link>
              <Link to="/register" className={buttonVariants({ size: "sm" })}>
                Get started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
        >
          {open ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-border bg-background px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((l) => {
              const active = pathname === l.to || pathname.startsWith(l.to + "/");
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium transition-colors",
                    active ? "bg-accent/10 text-accent" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </div>

          <div className="mt-4 border-t border-border pt-4">
            {role ? (
              <Button variant="outline" onClick={handleLogout} className="w-full">
                Log out
              </Button>
            ) : (
              <div className="flex flex-col gap-2">
                <Link to="/login" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
                  Log in
                </Link>
                <Link to="/register" className={cn(buttonVariants(), "w-full")}>
                  Get started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
