/** @type {import('tailwindcss').Config} */
export default {
  // Light and dark themes: `.dark` on <html> selects the dark palette.
  // index.html sets it before first paint (see src/lib/theme.ts).
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      borderRadius: {
        // xl/2xl/3xl used to fall through to Tailwind's defaults while `lg`
        // came from --radius (0.75rem = 12px). That made `rounded-lg` and
        // `rounded-xl` render at exactly the same size, which is a large part
        // of why corners looked arbitrary. The whole scale now derives from
        // one variable.
        sm: "calc(var(--radius) - 4px)",
        md: "calc(var(--radius) - 2px)",
        lg: "var(--radius)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 10px)",
        "3xl": "calc(var(--radius) + 18px)",
      },
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
          bright: "hsl(var(--secondary-bright))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          bright: "hsl(var(--destructive-bright))",
        },
        // Theme-aware stand-ins for white/black with alpha: `ink` is white on
        // dark and slate on light; `well` is black on dark and a soft slate on
        // light, its alpha scaled by --well-k so wells stay light on white.
        ink: "hsl(var(--ink) / <alpha-value>)",
        well: "hsl(var(--well) / calc(<alpha-value> * var(--well-k)))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        // Algorithm state colours, shared by DOM, SVG and canvas renderers.
        viz: {
          idle: "hsl(var(--viz-idle))",
          current: "hsl(var(--viz-current))",
          compare: "hsl(var(--viz-compare))",
          swap: "hsl(var(--viz-swap))",
          visited: "hsl(var(--viz-visited))",
          found: "hsl(var(--viz-found))",
          pointer: "hsl(var(--viz-pointer))",
        },
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        // A band sweeping down a panel. `animate-[scan_...]` was used on the
        // landing page against a keyframe that was never defined.
        scan: {
          "0%": { transform: "translateY(-100%)", opacity: "0" },
          "50%": { opacity: "1" },
          "100%": { transform: "translateY(300%)", opacity: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        scan: "scan 3s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/forms")],
};
