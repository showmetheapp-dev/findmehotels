import { anthropic } from "./anthropic";
import { compileTSXtoHTML } from "./e2b-compiler";
import { renderFallbackPage } from "./fallback-renderer";
import { Hotel } from "./ota/adapter";

const TIER_STYLES = {
  premium: {
    aesthetic: `Art Deco luxury meets modern editorial — think The Grand Budapest Hotel title cards.`,
    colors: `Deep navy #0f0e17, warm gold #d4af37, cream #fffdf7. Gold is the accent — used on CTAs, dividers, star ratings. Navy is the primary background for hero and CTA sections. Cream for body text areas.`,
    typography: `Load Google Fonts via <link> in a useEffect or place them as constants:
- Headings: 'Playfair Display', serif (dramatic, italic for hero headline)
- Body: 'DM Sans', sans-serif`,
    layout: `Full-bleed hero (100vh) with gradient overlay (transparent → navy). Asymmetric text overlaps where the "Why for you" card bleeds into the hero bottom edge. Generous whitespace — 80px+ between sections. Art Deco geometric dividers (thin gold lines with diamond shapes) between major sections.`,
    animations: `CSS @keyframes only (no JS libraries):
- fadeInUp: sections fade in from 20px below (use animation-delay for stagger)
- shimmer: gold gradient sweep on CTA buttons on hover
- letterSpread: subtle letter-spacing expansion on hero heading hover
Add a grain texture overlay on dark sections using a CSS pseudo-element with a noise SVG data URI.`,
    signature: `Star rating as gold diamond shapes (◆). Decorative Art Deco line dividers. Hero headline in large italic serif: "Curated for {userName}". The "Why for you" section should feel like a personal letter — italic serif text with a gold left border.`,
  },
  balanced: {
    aesthetic: `Clean Scandinavian editorial — think Kinfolk magazine meets Airbnb Luxe. Warm, trustworthy, modern.`,
    colors: `Warm white #faf8f5, deep blue #1e3a5f, terracotta accent #c86b3c. Blue for headings and key text. Terracotta as the pop color — used on CTAs, quote marks, accent borders. Warm white background throughout.`,
    typography: `Load Google Fonts:
- Headings: 'Space Grotesk', sans-serif (geometric, modern)
- Body: 'Source Serif 4', serif (readable, elegant)`,
    layout: `Asymmetric split hero — 60% image (large, rounded-2xl, subtle 1deg rotation via transform) on left, 40% text on right with destination name in oversized geometric type. Bento-grid for amenities (varying card sizes). Alternating left-right content blocks for visual rhythm. Cards with rounded-2xl and shadow-xl.`,
    animations: `CSS @keyframes only:
- staggerIn: cards appear sequentially with 100ms delay each
- scaleHover: images scale to 1.03 on hover with smooth transition
- underlineExpand: links get an expanding underline from left to right on hover
Subtle transitions on everything (transition-all duration-300).`,
    signature: `"Why for you" section styled as a pull-quote with oversized terracotta quotation marks (font-size: 4rem). Paper-like texture feel. The pricing section uses a clean table layout with alternating subtle background stripes.`,
  },
  budget: {
    aesthetic: `Playful, bold, energetic — think Duolingo meets Google Material You. This page should feel fun and rewarding.`,
    colors: `Bright emerald #10b981, soft yellow #fef3c7, charcoal #1f2937, white. Emerald is the hero color. Yellow for badges and callouts. Charcoal for text. Gradient backgrounds from emerald-50 to yellow-50 on key sections.`,
    typography: `Load Google Fonts:
- Headings: 'Plus Jakarta Sans', sans-serif (rounded, friendly, bold 700-800)
- Body: 'Plus Jakarta Sans', sans-serif (weight 400-500)`,
    layout: `Card-stack layout with rounded-3xl corners. Compact but not cramped. A prominent "You Save $X" badge floating in the top-right of the hero with a pulse animation. Information-dense but organized with clear visual hierarchy. Dotted borders on secondary elements for playfulness.`,
    animations: `CSS @keyframes only:
- bounce: "You Save" badge bounces in on load (translateY with spring-like easing)
- slideIn: amenity chips slide in from the right sequentially
- pulse: subtle scale pulse on the savings badge (1 → 1.05 → 1, infinite, 2s)
- confettiBg: decorative dots/circles in the CTA section background using radial-gradient`,
    signature: `A value-meter bar showing "Value Score: 9.2/10" with an animated fill. Savings prominently displayed with a strikethrough "compare at" price. Cheerful emoji icons next to each amenity (🏊 Pool, 🍳 Breakfast, etc). The CTA says "Lock in this deal" instead of "Reserve".`,
  },
} as const;

const SYSTEM_PROMPT = `You are a world-class frontend developer who specializes in creating visually stunning, magazine-quality hotel recommendation pages. You write React + Tailwind CSS with exceptional attention to aesthetic detail.

CRITICAL RULES:
- Single default export named HotelPage
- All data is hardcoded as constants at the top of the file (no props)
- Use only Tailwind utility classes + inline <style> tags for custom CSS (@keyframes, Google Fonts @import, grain textures)
- No external imports except React and useState/useEffect from React
- The page must be VISUALLY EXTRAORDINARY — not a generic template. Each tier has a completely unique aesthetic identity.
- Include a <style> tag inside the component's return for @keyframes animations and @import for Google Fonts
- When complete, call the write_component tool with your full TSX string
- IMPORTANT: Make sure images use Tailwind classes for sizing (w-full, h-64, etc) and object-cover for proper display
- IMPORTANT: All interactive elements (buttons, links) should have hover states
- IMPORTANT: Use CSS animations for entrance effects — make the page feel alive when loaded`;

export async function generatePageForTier(
  tier: "premium" | "balanced" | "budget",
  hotel: Hotel,
  userName: string,
  partyDescription: string,
  whyForYou: string,
  rationale: string,
  checkIn: string,
  checkOut: string
): Promise<string> {
  const nights = Math.ceil(
    (new Date(checkOut).getTime() - new Date(checkIn).getTime()) /
      (1000 * 60 * 60 * 24)
  );
  const style = TIER_STYLES[tier];
  const taxes = Math.round(hotel.totalPrice * 0.15);
  const resortFee = 45 * nights;
  const grandTotal = hotel.totalPrice + taxes + resortFee;

  // Calculate a fake "compare at" price for the budget tier savings callout
  const comparePrice = Math.round(grandTotal * 1.3);
  const savings = comparePrice - grandTotal;

  const userMessage = `Generate a hotel recommendation page with the following creative direction and data.

TIER: ${tier}
AESTHETIC DIRECTION: ${style.aesthetic}

COLOR PALETTE: ${style.colors}

TYPOGRAPHY: ${style.typography}

LAYOUT DIRECTION: ${style.layout}

ANIMATION REQUIREMENTS: ${style.animations}

SIGNATURE ELEMENTS: ${style.signature}

---

HOTEL DATA:
- Name: ${hotel.name}
- Address: ${hotel.address}, ${hotel.city}
- Stars: ${hotel.stars}/5
- Price: $${hotel.pricePerNight}/night
- Total (room only): $${hotel.totalPrice} for ${nights} nights
- Check-in: ${checkIn} | Check-out: ${checkOut}
- Review score: ${hotel.reviewScore}/10 (${hotel.reviewCount} reviews)
- Amenities: [${hotel.amenities.join(", ")}]
- Hero image URL: ${hotel.images[0]}
- Gallery images: [${hotel.images.slice(0, 4).join(", ")}]
- Highlights: [${hotel.highlights.join(", ")}]
- Rationale: "${rationale}"
- Why for you: "${whyForYou}"
${tier === "budget" ? `- Compare-at price: $${comparePrice} (show as strikethrough)\n- You save: $${savings}` : ""}

USER CONTEXT:
- Name: ${userName}
- Party: ${partyDescription}

REQUIRED SECTIONS (in this order):
1. **Sticky navigation bar** — hotel name on the left, primary CTA button on the right. Style per tier aesthetic.
2. **Hero section** — the visual centerpiece. Must include the hero image, the user's name, and the destination. Style per tier layout direction.
3. **Quick stats strip** — stars, price/night, review score, check-in/out dates. Compact, scannable.
4. **"Why we chose this for you"** — uses the whyForYou text. This is the emotional core — style it as the tier's signature element.
5. **Photo gallery** — 3-4 images in an interesting grid (not just equal columns — try asymmetric sizing, overlapping, or Masonry-like).
6. **Amenities** — grid or flex with visual icons/emojis per amenity. Style per tier direction.
7. **Pricing breakdown** — $${hotel.pricePerNight} × ${nights} nights = $${hotel.totalPrice}, taxes (15%) = $${taxes}, resort fee ($45/night × ${nights}) = $${resortFee}, grand total = $${grandTotal}. ${tier === "budget" ? `Show the savings prominently: "Compare at $${comparePrice}" strikethrough → "Your price: $${grandTotal}" → "You save $${savings}"` : ""}
8. **Footer CTA** — final conversion section with a compelling headline and primary action button.

Make this page unforgettable. The user should feel like this was handcrafted just for them.`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    tools: [
      {
        name: "write_component",
        description: "Write the completed TSX component",
        input_schema: {
          type: "object" as const,
          properties: {
            tsx: { type: "string", description: "The full TSX file content" },
          },
          required: ["tsx"],
        },
      },
    ],
    messages: [{ role: "user", content: userMessage }],
  });

  // Extract TSX from tool use
  const toolUse = response.content.find((c) => c.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Claude did not use the write_component tool");
  }
  const tsx = (toolUse.input as { tsx: string }).tsx;

  // Compile TSX to HTML via E2B
  try {
    return await compileTSXtoHTML(tsx);
  } catch (err) {
    const compileError =
      err instanceof Error ? err.message : String(err);

    // Retry once with error feedback
    const retryResponse = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      tools: [
        {
          name: "write_component",
          description: "Write the completed TSX component",
          input_schema: {
            type: "object" as const,
            properties: {
              tsx: { type: "string", description: "The full TSX file content" },
            },
            required: ["tsx"],
          },
        },
      ],
      messages: [
        { role: "user", content: userMessage },
        { role: "assistant", content: response.content },
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: `The TSX failed to compile with this error:\n${compileError}\n\nPlease fix the component and call write_component again. Remember: only import React, use Tailwind classes, and include @keyframes in an inline <style> tag.`,
            },
          ],
        },
      ],
    });

    const retryToolUse = retryResponse.content.find(
      (c) => c.type === "tool_use"
    );
    if (!retryToolUse || retryToolUse.type !== "tool_use") {
      throw new Error("Retry failed: Claude did not use write_component");
    }
    const retryTsx = (retryToolUse.input as { tsx: string }).tsx;
    try {
      return await compileTSXtoHTML(retryTsx);
    } catch {
      // Both attempts failed — use fallback template
      console.error(`E2B failed twice for ${tier}, using fallback renderer`);
      return renderFallbackPage(tier, hotel, userName, partyDescription, whyForYou, checkIn, checkOut);
    }
  }
}
