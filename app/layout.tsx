import type { Metadata, Viewport } from "next";
// Google sign-in is switched off for now. To bring it back, un-comment these SaveBanner lines,
// <AccountButton /> in components/Nav.tsx, and SHOW_GOOGLE_ACCOUNT in app/settings/page.tsx.
// import { SaveBanner } from "@/components/AccountButton";
import { InstallBanner } from "@/components/InstallApp";
import Nav from "@/components/Nav";
import RepeatEditor from "@/components/RepeatEditor";
import Scheduler from "@/components/Scheduler";
import TaskEditor from "@/components/TaskEditor";
import { CloudProvider } from "@/lib/cloud";
import { PlannerProvider } from "@/lib/store";
import { INSTALL_SCRIPT, THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "SkyPlan — Monthly, weekly & daily planner",
  description: "Plan monthly goals, weekly targets and time-blocked daily plans with reminders, breaks and alarms.",
  appleWebApp: { capable: true, title: "SkyPlan", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0ea5e9",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // use the full screen on phones with a notch (padding keeps content clear)
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the theme script adds the "dark" class before React loads
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + INSTALL_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <PlannerProvider>
          <CloudProvider>
            <Nav />
            <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-4 sm:py-5">
              <InstallBanner />
              {/* <SaveBanner /> */}
              {children}
            </main>
            <TaskEditor />
            <RepeatEditor />
            <Scheduler />
          </CloudProvider>
        </PlannerProvider>
      </body>
    </html>
  );
}
