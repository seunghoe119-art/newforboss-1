# Executive OS Design Guidelines

## Design Approach
**Reference-Based:** Apple Intelligence & new Siri UI aesthetic - hyper-minimalist, premium tech vibe with futuristic "Zero UI" philosophy.

## Core Design Principles
- **Zero UI Philosophy:** Center-focused, minimal chrome, content-first
- **Premium Tech Aesthetic:** Soft shadows, blur effects, no harsh borders
- **Living Interface:** Subtle animations that make the UI feel "alive"

## Color System
- **Background:** Pure white (#FFFFFF) to very subtle off-white gradient
- **Glow Effects:** Multi-colored gradients (blue, purple, pink, orange)
- **Glass Elements:** Frosted translucent surfaces

## Typography
- **Primary Font:** San Francisco or similar sleek, thin sans-serif
- **Logo:** Elegant, minimal text treatment for "Executive OS"
- **Input Placeholder:** 'Ask Executive OS...' in thin weight

## Layout System
**Spacing:** Tailwind units of 4, 6, 8 for consistent rhythm

### Desktop Layout
- **Hero/Center Element:** Pill-shaped input field vertically centered in viewport
- **Navigation:** Top bar with logo (left) and minimal menu icon (right, 2-line hamburger)
- **Results Area:** Glassmorphism cards appear below input when active

### Mobile Layout
- **Input Position:** Sticky to bottom area for thumb access
- **Background Treatment:** Glass blur behind bottom-anchored input
- **Navigation:** Maintains top position, collapses appropriately

## Component Library

### Primary Input Field (The Centerpiece)
- **Shape:** Large pill/capsule shape
- **Glow Effect (Critical):** Animated multi-colored gradient border/shadow that gently pulses - must look "alive" and waiting
- **Icons:** Minimalist microphone and camera icons on right side
- **Interaction States:**
  - Resting: Soft pulsing glow
  - Focused/Clicked: Intensified glow
  - Processing: Glow animation intensifies further

### Glassmorphism Result Cards
- **Effect:** Frosted glass with backdrop blur
- **Visibility:** Appears only when typing/processing
- **Content:** AI processing status (e.g., "Analyzing... ➡️ Routing to Schedule")

### Navigation
- **Logo:** Top left, minimal text treatment
- **Menu:** Top right, 2-line icon (subtle, minimal)

## Animation Strategy
- **Input Glow:** Continuous gentle pulse (multi-colored gradient movement)
- **Focus Transition:** Smooth intensification of glow on interaction
- **Card Appearance:** Smooth fade-in with slight blur for glassmorphism effect
- All animations should be smooth, premium-feeling (use Framer Motion)

## Images
No hero images required - this is a pure "Zero UI" interface centered on the glowing input field.

## Key Implementation Notes
- Everything uses soft shadows and blur - no harsh borders
- Maintain airy, clean spacing throughout
- Mobile-first responsive design with bottom-anchored input for accessibility
- High-end, premium tech vibe throughout