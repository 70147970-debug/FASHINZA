/** Main public navigation (desktop header and the "Explore" group of the phone menu). */
export const PUBLIC_NAV = [
  { href: "/user-guide", label: "User Guide" },
  { href: "/for-brands", label: "For Brands" },
  { href: "/for-manufacturers", label: "For Manufacturers" },
  { href: "/sustainability", label: "Sustainability" },
  { href: "/faq", label: "FAQ" },
];

/** Company pages ("Company" group of the phone menu; Contact also sits in the desktop header from xl). */
export const SECONDARY_NAV = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

/**
 * The three ways to sign in, shown on the homepage, in the phone menu and as the picker on /login (?as=…).
 * All three use the same form; the server sends each account to its own workspace after sign-in.
 */
export const SIGN_IN_AS = [
  { key: "brand", label: "Brand owner", href: "/login?as=brand" },
  { key: "factory", label: "Factory owner", href: "/login?as=factory" },
  { key: "admin", label: "Admin", href: "/login?as=admin" },
];
