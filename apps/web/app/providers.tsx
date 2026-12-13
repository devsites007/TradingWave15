"use client";
import { ThemeProvider } from "@/lib/theme";
import { AuthProvider } from "@/lib/auth";
import { MotionConfig } from "framer-motion";
import { MotionEffects } from "@/components/motion/Effects";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MotionConfig reducedMotion="user"><MotionEffects />{children}</MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  );
}
