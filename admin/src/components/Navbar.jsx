import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  Home,
  UserPlus,
  Users,
  Calendar,
  Grid,
  PlusSquare,
  List,
  Menu,
  X,
} from "lucide-react";

import { useClerk, useAuth, useUser } from "@clerk/clerk-react";
import { navbarStyles as ns } from "../assets/dummyStyles";
import logoImg from "../assets/logo.png";

const NAV_ITEMS = [
  { to: "/h", label: "Dashboard", icon: Home },
  { to: "/add", label: "Add Doctor", icon: UserPlus },
  { to: "/list", label: "List Doctors", icon: Users },
  { to: "/appointments", label: "Appointments", icon: Calendar },
  {
    to: "/service-dashboard",
    label: "Service Dashboard",
    icon: Grid,
  },
  {
    to: "/add-service",
    label: "Add Service",
    icon: PlusSquare,
  },
  {
    to: "/list-service",
    label: "List Services",
    icon: List,
  },
  {
    to: "/service-appointments",
    label: "Service Appointments",
    icon: Calendar,
  },
];

const Navbar = () => {
  const [open, setOpen] = useState(false);

  const navInnerRef = useRef(null);
  const indicatorRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();

  const { signOut, openSignIn } = useClerk();

  const {
    getToken,
    isLoaded: authLoaded,
    isSignedIn: authSignedIn,
  } = useAuth();

  const { isLoaded: userLoaded, isSignedIn: userSignedIn } = useUser();

  const isSignedIn = Boolean(authSignedIn && userSignedIn);
  const authReady = authLoaded && userLoaded;

  const closeMenu = useCallback(() => {
    setOpen(false);
  }, []);

  const moveIndicator = useCallback(() => {
    const container = navInnerRef.current;
    const indicator = indicatorRef.current;

    if (!container || !indicator) return;

    const activeItem = container.querySelector(".nav-item.active");

    if (!activeItem) {
      indicator.style.opacity = "0";
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const activeRect = activeItem.getBoundingClientRect();

    const left =
      activeRect.left -
      containerRect.left +
      container.scrollLeft;

    indicator.style.transform = `translateX(${left}px)`;
    indicator.style.width = `${activeRect.width}px`;
    indicator.style.opacity = "1";
  }, []);

  useLayoutEffect(() => {
    moveIndicator();

    const frameId = requestAnimationFrame(moveIndicator);
    const timeoutId = window.setTimeout(moveIndicator, 150);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [location.pathname, open, moveIndicator]);

  useEffect(() => {
    const container = navInnerRef.current;

    if (!container) return;

    container.addEventListener("scroll", moveIndicator, {
      passive: true,
    });

    window.addEventListener("resize", moveIndicator);

    let resizeObserver;

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(moveIndicator);
      resizeObserver.observe(container);

      if (container.parentElement) {
        resizeObserver.observe(container.parentElement);
      }
    }

    return () => {
      container.removeEventListener("scroll", moveIndicator);
      window.removeEventListener("resize", moveIndicator);
      resizeObserver?.disconnect();
    };
  }, [moveIndicator]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [closeMenu]);

  useEffect(() => {
    closeMenu();
  }, [location.pathname, closeMenu]);

  useEffect(() => {
    let cancelled = false;

    const syncToken = async () => {
      if (!authReady) return;

      if (!isSignedIn) {
        localStorage.removeItem("clerk_token");
        return;
      }

      try {
        const token = await getToken();

        if (cancelled) return;

        if (token) {
          localStorage.setItem("clerk_token", token);
        } else {
          localStorage.removeItem("clerk_token");
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Could not retrieve Clerk token:", error);
        }
      }
    };

    syncToken();

    return () => {
      cancelled = true;
    };
  }, [authReady, isSignedIn, getToken]);

  const handleOpenSignIn = async () => {
    closeMenu();

    try {
      await openSignIn();
    } catch (error) {
      console.error("Could not open Clerk sign-in:", error);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();

      localStorage.removeItem("clerk_token");
      closeMenu();
      navigate("/", { replace: true });
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  };

  return (
    <header className={ns.header}>
      <nav className={ns.navContainer}>
        <div className={ns.flexContainer}>
          {/* Logo */}
          <div className={ns.logoContainer}>
            <Link
              to="/"
              className={ns.logoLink}
              aria-label="MediCare Home"
              onClick={closeMenu}
            >
              <img
                src={logoImg}
                alt="MediCare Logo"
                className={ns.logoImage}
              />

              <span>
                <span className="block">MediCare</span>
                <span className={ns.logoSubtext}>
                  Healthcare Solutions
                </span>
              </span>
            </Link>
          </div>

          {/* Desktop and tablet navigation */}
          <div
            className={`${ns.centerNavContainer} ${
              open ? "block" : "hidden"
            } md:block`}
          >
            <div className={ns.glowEffect}>
              <div className={ns.centerNavInner}>
                <div
                  ref={navInnerRef}
                  className={`${ns.centerNavScrollContainer} relative`}
                  style={{ WebkitOverflowScrolling: "touch" }}
                >
                  {NAV_ITEMS.map((item) => (
                    <CenterNavItem
                      key={item.to}
                      to={item.to}
                      label={item.label}
                      Icon={item.icon}
                      onNavigate={closeMenu}
                    />
                  ))}

                  <span
                    ref={indicatorRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-blue-600 transition-all duration-300"
                    style={{
                      width: 0,
                      opacity: 0,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Authentication and mobile menu */}
          <div className={ns.rightContainer}>
            {!authReady ? (
              <div
                className="hidden lg:block"
                aria-label="Loading authentication"
              />
            ) : isSignedIn ? (
              <button
                type="button"
                onClick={handleSignOut}
                className={`${ns.signOutButton} ${ns.cursorPointer} hidden md:inline-flex`}
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenSignIn}
                className={`${ns.loginButton} ${ns.cursorPointer} hidden lg:inline-flex`}
              >
                Login
              </button>
            )}

            {/* Single mobile menu button */}
            <button
              type="button"
              onClick={() => setOpen((previous) => !previous)}
              className={`${ns.mobileMenuButton} md:hidden`}
              aria-label={open ? "Close navigation" : "Open navigation"}
              aria-expanded={open}
              aria-controls="mobile-menu"
            >
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Mobile overlay */}
        {open && (
          <button
            type="button"
            className={ns.mobileOverlay}
            onClick={closeMenu}
            aria-label="Close navigation menu"
          />
        )}

        {/* Mobile navigation menu */}
        {open && (
          <div
            className={ns.mobileMenuContainer}
            id="mobile-menu"
          >
            <div className={ns.mobileMenuInner}>
              {NAV_ITEMS.map((item) => (
                <MobileItem
                  key={item.to}
                  to={item.to}
                  label={item.label}
                  Icon={item.icon}
                  onNavigate={closeMenu}
                />
              ))}

              <div className={ns.mobileAuthContainer}>
                {!authReady ? (
                  <p className="py-2 text-sm text-gray-500">
                    Loading account...
                  </p>
                ) : isSignedIn ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className={`${ns.mobileSignOutButton} ${ns.cursorPointer}`}
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenSignIn}
                    className={`${ns.mobileLoginButton} ${ns.cursorPointer}`}
                  >
                    Login
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
};

export default Navbar;

function CenterNavItem({ to, Icon, label, onNavigate }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onNavigate}
      className={({ isActive }) =>
        `nav-item ${isActive ? "active" : ""} ${
          ns.centerNavItemBase || ""
        } ${
          isActive
            ? ns.centerNavItemActive || ""
            : ns.centerNavItemInactive || ""
        }`
      }
    >
      <Icon size={16} />
      <span className="font-medium">{label}</span>
    </NavLink>
  );
}

function MobileItem({ to, Icon, label, onNavigate }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onNavigate}
      className={({ isActive }) =>
        `${ns.mobileItemBase} ${
          isActive
            ? ns.mobileItemActive
            : ns.mobileItemInactive
        }`
      }
    >
      <Icon size={16} />
      <span className="font-medium text-sm">{label}</span>
    </NavLink>
  );
}