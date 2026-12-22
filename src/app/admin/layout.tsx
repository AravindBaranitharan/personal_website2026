import type { Metadata, Viewport } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "routine", template: "%s · routine" },
  description: "Aravind's private routine tracker.",
  robots: { index: false, follow: false, nocache: true },
  manifest: "/api/admin/manifest",
  appleWebApp: { capable: true, title: "routine", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/api/admin/icons/192", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/api/admin/icons/180", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0b",
  colorScheme: "dark",
};

/** The admin app (admin.aravindbaranitharan.in): dark, single owner, no public site chrome. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className="adm">{children}</div>;
}
