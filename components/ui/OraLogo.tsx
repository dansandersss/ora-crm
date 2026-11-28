"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import { getThemeSnapshot, subscribeToTheme, type OraTheme } from "@/lib/theme";

type OraLogoProps = {
  variant?: "full" | "compact";
  initialTheme?: OraTheme;
  theme?: OraTheme;
  width?: number;
  alt?: string;
  className?: string;
  priority?: boolean;
};

const logos = {
  full: { src: "/assets/main-logo.svg", width: 248, height: 137 },
  compact: { src: "/assets/short-logo.svg", width: 94, height: 133 },
};

/** Use the original SVG assets and preserve their proportions at every size. */
export function OraLogo({ variant = "full", initialTheme = "dark", theme, width, alt = "ORA Project", className, priority }: OraLogoProps) {
  const currentTheme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const logo = logos[variant];
  const src = variant === "full" && (theme ?? currentTheme) === "light" ? "/assets/logo_dark.svg" : logo.src;
  const renderedWidth = width ?? logo.width;
  return <Image src={src} alt={alt} width={renderedWidth} height={Math.round(renderedWidth * logo.height / logo.width)} className={className} priority={priority}/>;
}
