/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
            },
            colors: {
                brand: {
                    primary: '#4f6ef7',      // Soft indigo-blue
                    secondary: '#7c3aed',     // Violet
                    accent: '#06b6d4',        // Cyan
                    mint: '#10b981',          // Emerald mint
                    coral: '#f87171',         // Soft coral
                    lavender: '#a78bfa',      // Lavender
                    surface: 'rgba(255,255,255,0.85)',
                    glass: 'rgba(255,255,255,0.6)',
                    background: '#f0f4ff',    // Soft periwinkle-white
                    border: 'rgba(99,102,241,0.12)',
                    text: '#1e1b4b',          // Deep indigo
                    muted: '#6366f1',         // Muted indigo
                    subtle: '#94a3b8',
                }
            },
            boxShadow: {
                'liquid': '0 8px 32px rgba(99, 102, 241, 0.08), 0 2px 8px rgba(79, 110, 247, 0.06)',
                'liquid-hover': '0 16px 40px rgba(99, 102, 241, 0.14), 0 4px 12px rgba(79, 110, 247, 0.1)',
                'liquid-lg': '0 24px 64px rgba(99, 102, 241, 0.12), 0 8px 24px rgba(79, 110, 247, 0.08)',
                'glow-blue': '0 0 20px rgba(79, 110, 247, 0.3)',
                'glow-mint': '0 0 20px rgba(16, 185, 129, 0.3)',
                'glow-coral': '0 0 20px rgba(248, 113, 113, 0.3)',
                'inner-light': 'inset 0 1px 0 rgba(255, 255, 255, 0.8)',
            },
            backgroundImage: {
                'liquid-1': 'linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(240,244,255,0.8) 100%)',
                'liquid-2': 'linear-gradient(135deg, rgba(79,110,247,0.08) 0%, rgba(124,58,237,0.05) 100%)',
                'liquid-mint': 'linear-gradient(135deg, rgba(16,185,129,0.1) 0%, rgba(6,182,212,0.05) 100%)',
                'liquid-coral': 'linear-gradient(135deg, rgba(248,113,113,0.1) 0%, rgba(251,146,60,0.05) 100%)',
                'liquid-violet': 'linear-gradient(135deg, rgba(167,139,250,0.1) 0%, rgba(124,58,237,0.05) 100%)',
                'hero-gradient': 'linear-gradient(135deg, #f0f4ff 0%, #faf0ff 50%, #f0f8ff 100%)',
                'sidebar-gradient': 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(240,244,255,0.9) 100%)',
            },
            backdropBlur: {
                'liquid': '20px',
                'liquid-lg': '40px',
            },
            animation: {
                'float': 'float 6s ease-in-out infinite',
                'float-delay': 'float 6s ease-in-out 2s infinite',
                'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
                'shimmer': 'shimmer 2s ease-in-out infinite',
                'breathe': 'breathe 4s ease-in-out infinite',
            },
            keyframes: {
                float: {
                    '0%, 100%': { transform: 'translateY(0px)' },
                    '50%': { transform: 'translateY(-6px)' },
                },
                'pulse-soft': {
                    '0%, 100%': { opacity: '1', transform: 'scale(1)' },
                    '50%': { opacity: '0.8', transform: 'scale(0.98)' },
                },
                shimmer: {
                    '0%': { backgroundPosition: '-200% center' },
                    '100%': { backgroundPosition: '200% center' },
                },
                breathe: {
                    '0%, 100%': { boxShadow: '0 8px 32px rgba(99, 102, 241, 0.08)' },
                    '50%': { boxShadow: '0 16px 48px rgba(99, 102, 241, 0.18)' },
                },
            },
            borderRadius: {
                '2xl': '1rem',
                '3xl': '1.5rem',
                '4xl': '2rem',
            },
        },
    },
    plugins: [],
}
