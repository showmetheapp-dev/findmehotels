import { Hotel } from "./ota/adapter";

type Tier = "premium" | "balanced" | "budget";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function amenityEmoji(amenity: string): string {
  const lower = amenity.toLowerCase();
  const map: Record<string, string> = {
    pool: "🏊", spa: "💆", gym: "🏋️", wifi: "📶", breakfast: "🍳",
    parking: "🅿️", restaurant: "🍽️", bar: "🍸", "room service": "🛎️",
    concierge: "🎩", "kids club": "👶", laundry: "👔", "business center": "💼",
    "pet friendly": "🐕", beach: "🏖️", garden: "🌿", terrace: "🌅",
    "air conditioning": "❄️", "family friendly": "👨‍👩‍👧‍👦", "free cancellation": "✅",
  };
  for (const [key, emoji] of Object.entries(map)) {
    if (lower.includes(key)) return emoji;
  }
  return "✨";
}

function renderPremiumPage(
  hotel: Hotel, userName: string, partyDescription: string,
  whyForYou: string, checkIn: string, checkOut: string,
  nights: number, taxes: number, resortFee: number, grandTotal: number
): string {
  const stars = Array.from({ length: hotel.stars }, () => "◆").join(" ");
  const amenitiesHtml = hotel.amenities
    .map((a) => `<div class="amenity-chip">${amenityEmoji(a)} ${escapeHtml(a)}</div>`)
    .join("");
  const galleryHtml = hotel.images.slice(0, 4).map((url, i) =>
    `<div class="gallery-item gallery-${i}"><img src="${escapeHtml(url)}" alt="${escapeHtml(hotel.name)}" /></div>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${escapeHtml(hotel.name)} — Premium Pick</title>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet"/>
<style>
:root{--navy:#0f0e17;--gold:#d4af37;--cream:#fffdf7;--gold-light:#f5e6b8;}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'DM Sans',sans-serif;color:var(--cream);background:var(--navy);overflow-x:hidden}
@keyframes fadeInUp{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}
@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes grainMove{0%{transform:translate(0,0)}100%{transform:translate(-10%,-10%)}}
.anim{animation:fadeInUp .8s ease both}
.d1{animation-delay:.1s}.d2{animation-delay:.2s}.d3{animation-delay:.3s}.d4{animation-delay:.4s}.d5{animation-delay:.5s}.d6{animation-delay:.6s}

/* Grain overlay */
.grain::after{content:'';position:fixed;top:-50%;left:-50%;width:200%;height:200%;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.04'/%3E%3C/svg%3E");animation:grainMove 8s steps(10) infinite;pointer-events:none;z-index:1}

/* Nav */
nav{position:sticky;top:0;z-index:100;background:rgba(15,14,23,.95);backdrop-filter:blur(12px);padding:18px 40px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(212,175,55,.15)}
nav .name{font-family:'Playfair Display',serif;font-size:18px;font-weight:700;letter-spacing:.5px}
.btn-gold{padding:12px 28px;background:linear-gradient(135deg,var(--gold),#b8962e);color:var(--navy);font-weight:700;font-size:14px;border:none;border-radius:6px;cursor:pointer;text-transform:uppercase;letter-spacing:1.5px;transition:all .3s;text-decoration:none}
.btn-gold:hover{background:linear-gradient(135deg,#e8c84a,var(--gold));transform:translateY(-1px);box-shadow:0 4px 20px rgba(212,175,55,.4)}

/* Hero */
.hero{position:relative;height:100vh;min-height:600px;overflow:hidden}
.hero img{width:100%;height:100%;object-fit:cover}
.hero-overlay{position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,14,23,0) 0%,rgba(15,14,23,.3) 40%,rgba(15,14,23,.85) 100%)}
.hero-content{position:absolute;bottom:80px;left:48px;right:48px}
.hero-tag{font-family:'DM Sans',sans-serif;font-size:13px;letter-spacing:4px;text-transform:uppercase;color:var(--gold);margin-bottom:16px}
.hero-title{font-family:'Playfair Display',serif;font-size:clamp(36px,5vw,64px);font-weight:900;font-style:italic;line-height:1.1;margin-bottom:16px}
.hero-sub{font-size:18px;color:rgba(255,253,247,.7);font-weight:400}

/* Deco divider */
.deco{display:flex;align-items:center;justify-content:center;gap:12px;padding:40px 0;color:var(--gold);font-size:10px;letter-spacing:8px}
.deco::before,.deco::after{content:'';flex:1;max-width:120px;height:1px;background:linear-gradient(90deg,transparent,var(--gold),transparent)}

/* Stats */
.stats{display:flex;flex-wrap:wrap;gap:40px;justify-content:center;padding:32px 48px;background:rgba(255,253,247,.03);border-top:1px solid rgba(212,175,55,.1);border-bottom:1px solid rgba(212,175,55,.1)}
.stat{text-align:center}
.stat-val{font-family:'Playfair Display',serif;font-size:28px;font-weight:700;color:var(--gold)}
.stat-label{font-size:12px;color:rgba(255,253,247,.5);text-transform:uppercase;letter-spacing:2px;margin-top:4px}

/* Why card */
.why-section{max-width:720px;margin:0 auto;padding:60px 48px}
.why-card{position:relative;padding:40px 48px;border-left:3px solid var(--gold);background:rgba(212,175,55,.04);border-radius:0 12px 12px 0}
.why-card h2{font-family:'Playfair Display',serif;font-size:24px;font-weight:700;margin-bottom:16px;color:var(--gold)}
.why-card p{font-family:'Playfair Display',serif;font-style:italic;font-size:18px;line-height:1.8;color:rgba(255,253,247,.8)}

/* Gallery */
.gallery{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:240px 240px;gap:8px;max-width:900px;margin:0 auto;padding:0 48px}
.gallery-item{overflow:hidden;border-radius:8px}
.gallery-item img{width:100%;height:100%;object-fit:cover;transition:transform .6s ease}
.gallery-item:hover img{transform:scale(1.05)}
.gallery-0{grid-row:1/3}

/* Amenities */
.amenities{max-width:720px;margin:60px auto;padding:0 48px}
.amenities h2{font-family:'Playfair Display',serif;font-size:22px;margin-bottom:24px;color:var(--gold)}
.amenities-grid{display:flex;flex-wrap:wrap;gap:10px}
.amenity-chip{padding:10px 20px;background:rgba(212,175,55,.08);border:1px solid rgba(212,175,55,.15);border-radius:100px;font-size:14px;color:var(--cream);transition:all .3s}
.amenity-chip:hover{background:rgba(212,175,55,.15);transform:translateY(-2px)}

/* Pricing */
.pricing{max-width:720px;margin:40px auto;padding:0 48px}
.pricing-card{background:rgba(255,253,247,.03);border:1px solid rgba(212,175,55,.12);border-radius:16px;padding:32px;overflow:hidden}
.pricing h2{font-family:'Playfair Display',serif;font-size:22px;margin-bottom:20px;color:var(--gold)}
.price-row{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid rgba(212,175,55,.08);font-size:15px}
.price-row:last-child{border:none;padding-top:16px;font-size:22px;font-weight:700;color:var(--gold);font-family:'Playfair Display',serif}

/* CTA */
.cta{text-align:center;padding:80px 48px;margin-top:60px;background:linear-gradient(180deg,var(--navy),#1a1830);position:relative}
.cta h2{font-family:'Playfair Display',serif;font-size:36px;font-weight:900;margin-bottom:12px}
.cta p{color:rgba(255,253,247,.6);margin-bottom:32px;font-size:16px}
.cta .btn-gold{font-size:16px;padding:16px 48px}

@media(max-width:768px){.hero-content{left:24px;right:24px;bottom:48px}.gallery{grid-template-columns:1fr 1fr;grid-template-rows:200px 200px}.gallery-0{grid-row:auto}.stats{gap:20px;padding:24px}.why-section,.amenities,.pricing{padding:0 24px}nav{padding:14px 20px}.cta{padding:60px 24px}}
</style>
</head>
<body class="grain">
<nav class="anim">
  <span class="name">${escapeHtml(hotel.name)}</span>
  <a href="#reserve" class="btn-gold">Reserve Now</a>
</nav>

<section class="hero">
  <img src="${escapeHtml(hotel.images[0])}" alt="${escapeHtml(hotel.name)}"/>
  <div class="hero-overlay"></div>
  <div class="hero-content anim d1">
    <div class="hero-tag">◆ Premium Pick ◆</div>
    <h1 class="hero-title">Curated for ${escapeHtml(userName)}</h1>
    <p class="hero-sub">${escapeHtml(hotel.city)} · ${nights} nights · ${escapeHtml(partyDescription)}</p>
  </div>
</section>

<div class="deco anim d2">◆ ◆ ◆</div>

<section class="stats anim d2">
  <div class="stat"><div class="stat-val">${stars}</div><div class="stat-label">${hotel.stars} Stars</div></div>
  <div class="stat"><div class="stat-val">$${hotel.pricePerNight}</div><div class="stat-label">Per Night</div></div>
  <div class="stat"><div class="stat-val">${hotel.reviewScore}</div><div class="stat-label">${hotel.reviewCount} Reviews</div></div>
  <div class="stat"><div class="stat-val">${checkIn}</div><div class="stat-label">Check In</div></div>
  <div class="stat"><div class="stat-val">${checkOut}</div><div class="stat-label">Check Out</div></div>
</section>

<section class="why-section anim d3">
  <div class="why-card">
    <h2>Why We Chose This for You</h2>
    <p>"${escapeHtml(whyForYou)}"</p>
  </div>
</section>

<div class="deco anim d3">◆</div>

<section class="gallery anim d4">
  ${galleryHtml}
</section>

<section class="amenities anim d5">
  <h2>Amenities</h2>
  <div class="amenities-grid">${amenitiesHtml}</div>
</section>

<section class="pricing anim d5">
  <div class="pricing-card">
    <h2>Pricing Breakdown</h2>
    <div class="price-row"><span>$${hotel.pricePerNight} × ${nights} nights</span><span>$${hotel.totalPrice}</span></div>
    <div class="price-row"><span>Taxes (15%)</span><span>$${taxes}</span></div>
    <div class="price-row"><span>Resort fee ($45/night × ${nights})</span><span>$${resortFee}</span></div>
    <div class="price-row"><span>Grand Total</span><span>$${grandTotal}</span></div>
  </div>
</section>

<section class="cta anim d6" id="reserve">
  <h2>Ready to Book Your Stay?</h2>
  <p>${escapeHtml(partyDescription)} · ${nights} nights in ${escapeHtml(hotel.city)}</p>
  <button class="btn-gold">Reserve Your Stay</button>
</section>
</body>
</html>`;
}

function renderBalancedPage(
  hotel: Hotel, userName: string, partyDescription: string,
  whyForYou: string, checkIn: string, checkOut: string,
  nights: number, taxes: number, resortFee: number, grandTotal: number
): string {
  const stars = "★".repeat(hotel.stars) + "☆".repeat(5 - hotel.stars);
  const amenitiesHtml = hotel.amenities
    .map((a, i) => `<div class="amenity-card anim" style="animation-delay:${0.3 + i * 0.08}s">${amenityEmoji(a)}<span>${escapeHtml(a)}</span></div>`)
    .join("");
  const galleryHtml = hotel.images.slice(0, 3).map((url, i) =>
    `<div class="gallery-item gi-${i}"><img src="${escapeHtml(url)}" alt="${escapeHtml(hotel.name)}" /></div>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${escapeHtml(hotel.name)} — Best Value</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Source+Serif+4:ital,wght@0,400;0,600;1,400&display=swap" rel="stylesheet"/>
<style>
:root{--white:#faf8f5;--blue:#1e3a5f;--terra:#c86b3c;--terra-light:rgba(200,107,60,.08);--shadow:0 8px 32px rgba(30,58,95,.08)}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Source Serif 4',serif;color:var(--blue);background:var(--white);overflow-x:hidden}
@keyframes fadeInUp{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
@keyframes scaleIn{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}
.anim{animation:fadeInUp .7s ease both}

/* Nav */
nav{position:sticky;top:0;z-index:100;background:rgba(250,248,245,.92);backdrop-filter:blur(16px);padding:18px 48px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(30,58,95,.06)}
nav .name{font-family:'Space Grotesk',sans-serif;font-size:17px;font-weight:600;color:var(--blue)}
.btn-terra{padding:12px 28px;background:var(--terra);color:#fff;font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:14px;border:none;border-radius:100px;cursor:pointer;transition:all .3s;text-decoration:none}
.btn-terra:hover{background:#b55d30;transform:translateY(-1px);box-shadow:0 4px 16px rgba(200,107,60,.3)}

/* Hero split */
.hero{display:grid;grid-template-columns:1.2fr 1fr;gap:0;min-height:520px;padding:60px 48px;align-items:center}
.hero-img{border-radius:24px;overflow:hidden;transform:rotate(-1deg);box-shadow:var(--shadow);animation:scaleIn .8s ease both;animation-delay:.2s}
.hero-img img{width:100%;height:440px;object-fit:cover;display:block}
.hero-text{padding:0 0 0 48px;animation:fadeInUp .8s ease both;animation-delay:.3s}
.hero-dest{font-family:'Space Grotesk',sans-serif;font-size:clamp(40px,5vw,56px);font-weight:700;line-height:1.1;margin-bottom:16px;color:var(--blue)}
.hero-sub{font-size:18px;color:rgba(30,58,95,.6);line-height:1.6;margin-bottom:8px}
.hero-tag{display:inline-block;padding:6px 16px;background:var(--terra-light);color:var(--terra);font-family:'Space Grotesk',sans-serif;font-size:13px;font-weight:600;border-radius:100px;margin-bottom:20px}

/* Stats */
.stats{display:flex;flex-wrap:wrap;gap:32px;justify-content:center;padding:40px 48px;background:#fff;border-radius:20px;max-width:800px;margin:-40px auto 0;position:relative;z-index:2;box-shadow:var(--shadow)}
.stat{text-align:center}
.stat-val{font-family:'Space Grotesk',sans-serif;font-size:24px;font-weight:700;color:var(--blue)}
.stat-label{font-size:12px;color:rgba(30,58,95,.45);text-transform:uppercase;letter-spacing:1.5px;margin-top:4px;font-family:'Space Grotesk',sans-serif}

/* Why - pullquote */
.why{max-width:700px;margin:80px auto;padding:0 48px;position:relative}
.why .quote-mark{font-size:100px;font-family:'Source Serif 4',serif;color:var(--terra);opacity:.3;line-height:0;position:absolute;top:20px;left:20px}
.why blockquote{font-size:22px;font-style:italic;line-height:1.8;padding:40px 0 40px 48px;border-left:3px solid var(--terra);color:var(--blue)}
.why .attr{font-family:'Space Grotesk',sans-serif;font-size:14px;color:rgba(30,58,95,.5);margin-top:16px;padding-left:48px}

/* Gallery */
.gallery{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;max-width:860px;margin:0 auto;padding:0 48px}
.gallery-item{border-radius:16px;overflow:hidden}
.gallery-item img{width:100%;height:240px;object-fit:cover;transition:transform .5s ease}
.gallery-item:hover img{transform:scale(1.04)}
.gi-0{border-radius:16px 4px 4px 16px}
.gi-2{border-radius:4px 16px 16px 4px}

/* Amenities - bento */
.amenities{max-width:700px;margin:60px auto;padding:0 48px}
.amenities h2{font-family:'Space Grotesk',sans-serif;font-size:22px;font-weight:700;margin-bottom:24px}
.amenity-grid{display:flex;flex-wrap:wrap;gap:12px}
.amenity-card{display:flex;align-items:center;gap:10px;padding:14px 20px;background:#fff;border-radius:14px;box-shadow:0 2px 8px rgba(30,58,95,.06);font-size:14px;font-family:'Space Grotesk',sans-serif;transition:all .3s}
.amenity-card:hover{transform:translateY(-2px);box-shadow:0 4px 16px rgba(30,58,95,.1)}

/* Pricing */
.pricing{max-width:700px;margin:40px auto;padding:0 48px}
.pricing-card{background:#fff;border-radius:20px;padding:32px;box-shadow:var(--shadow)}
.pricing h2{font-family:'Space Grotesk',sans-serif;font-size:22px;margin-bottom:20px}
.price-row{display:flex;justify-content:space-between;padding:14px 0;border-bottom:1px solid rgba(30,58,95,.06);font-size:15px}
.price-row:nth-child(even){background:rgba(30,58,95,.015);margin:0 -16px;padding:14px 16px;border-radius:8px}
.price-row:last-child{border:none;padding-top:18px;font-size:22px;font-weight:700;font-family:'Space Grotesk',sans-serif;color:var(--terra)}

/* CTA */
.cta{text-align:center;padding:80px 48px;margin-top:60px;background:#fff;border-top:1px solid rgba(30,58,95,.06)}
.cta h2{font-family:'Space Grotesk',sans-serif;font-size:32px;font-weight:700;margin-bottom:12px}
.cta p{color:rgba(30,58,95,.5);margin-bottom:28px;font-size:16px}
.cta .btn-terra{font-size:16px;padding:16px 48px}

@media(max-width:768px){.hero{grid-template-columns:1fr;gap:32px;padding:32px 24px}.hero-text{padding:0}.hero-img{transform:none}.stats{margin:0 24px;border-radius:16px;gap:16px;padding:24px}.why,.amenities,.pricing{padding:0 24px}.gallery{grid-template-columns:1fr;padding:0 24px}.gallery-item img{height:200px}nav{padding:14px 20px}.cta{padding:60px 24px}}
</style>
</head>
<body>
<nav class="anim">
  <span class="name">${escapeHtml(hotel.name)}</span>
  <a href="#reserve" class="btn-terra">Reserve Now</a>
</nav>

<section class="hero">
  <div class="hero-img"><img src="${escapeHtml(hotel.images[0])}" alt="${escapeHtml(hotel.name)}"/></div>
  <div class="hero-text">
    <div class="hero-tag">⚖️ Best Value Pick</div>
    <h1 class="hero-dest">${escapeHtml(hotel.city)}</h1>
    <p class="hero-sub">${escapeHtml(userName)}&#39;s ideal match — ${nights} nights for ${escapeHtml(partyDescription)}</p>
    <p class="hero-sub" style="font-size:15px;margin-top:4px">${stars} · ${hotel.reviewScore}/10 from ${hotel.reviewCount} reviews</p>
  </div>
</section>

<section class="stats anim" style="animation-delay:.4s">
  <div class="stat"><div class="stat-val">${hotel.stars}/5</div><div class="stat-label">Stars</div></div>
  <div class="stat"><div class="stat-val">$${hotel.pricePerNight}</div><div class="stat-label">Per Night</div></div>
  <div class="stat"><div class="stat-val">${hotel.reviewScore}</div><div class="stat-label">Score</div></div>
  <div class="stat"><div class="stat-val">${checkIn}</div><div class="stat-label">Check In</div></div>
  <div class="stat"><div class="stat-val">${checkOut}</div><div class="stat-label">Check Out</div></div>
</section>

<section class="why anim" style="animation-delay:.5s">
  <span class="quote-mark">"</span>
  <blockquote>${escapeHtml(whyForYou)}</blockquote>
  <div class="attr">— Personally selected for ${escapeHtml(userName)}</div>
</section>

<section class="gallery anim" style="animation-delay:.5s">
  ${galleryHtml}
</section>

<section class="amenities anim" style="animation-delay:.6s">
  <h2>What's Included</h2>
  <div class="amenity-grid">${amenitiesHtml}</div>
</section>

<section class="pricing anim" style="animation-delay:.6s">
  <div class="pricing-card">
    <h2>Your Stay</h2>
    <div class="price-row"><span>$${hotel.pricePerNight} × ${nights} nights</span><span>$${hotel.totalPrice}</span></div>
    <div class="price-row"><span>Taxes (15%)</span><span>$${taxes}</span></div>
    <div class="price-row"><span>Resort fee ($45/night × ${nights})</span><span>$${resortFee}</span></div>
    <div class="price-row"><span>Total</span><span>$${grandTotal}</span></div>
  </div>
</section>

<section class="cta anim" style="animation-delay:.7s" id="reserve">
  <h2>Your Perfect Balance</h2>
  <p>${escapeHtml(partyDescription)} · ${nights} nights in ${escapeHtml(hotel.city)}</p>
  <button class="btn-terra">Reserve Your Stay</button>
</section>
</body>
</html>`;
}

function renderBudgetPage(
  hotel: Hotel, userName: string, partyDescription: string,
  whyForYou: string, checkIn: string, checkOut: string,
  nights: number, taxes: number, resortFee: number, grandTotal: number
): string {
  const comparePrice = Math.round(grandTotal * 1.3);
  const savings = comparePrice - grandTotal;
  const stars = "★".repeat(hotel.stars) + "☆".repeat(5 - hotel.stars);
  const amenitiesHtml = hotel.amenities
    .map((a, i) => `<div class="amenity-chip anim" style="animation-delay:${0.4 + i * 0.06}s">${amenityEmoji(a)} ${escapeHtml(a)}</div>`)
    .join("");
  const galleryHtml = hotel.images.slice(0, 3).map((url) =>
    `<div class="gallery-item"><img src="${escapeHtml(url)}" alt="${escapeHtml(hotel.name)}" /></div>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${escapeHtml(hotel.name)} — Smart Budget Pick</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
<style>
:root{--emerald:#10b981;--emerald-dark:#059669;--yellow:#fef3c7;--charcoal:#1f2937;--bg:linear-gradient(135deg,#ecfdf5 0%,#fef3c7 100%)}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Plus Jakarta Sans',sans-serif;color:var(--charcoal);background:var(--bg);min-height:100vh;overflow-x:hidden}
@keyframes fadeInUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
@keyframes bounce{0%{transform:scale(.3) rotate(-3deg);opacity:0}50%{transform:scale(1.08) rotate(1deg)}70%{transform:scale(.97)}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
@keyframes slideRight{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:translateX(0)}}
.anim{animation:fadeInUp .6s ease both}

/* Nav */
nav{position:sticky;top:0;z-index:100;background:rgba(255,255,255,.88);backdrop-filter:blur(16px);padding:14px 32px;display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid var(--emerald)}
nav .name{font-size:17px;font-weight:700;color:var(--charcoal)}
.btn-green{padding:12px 28px;background:var(--emerald);color:#fff;font-weight:700;font-size:14px;border:none;border-radius:100px;cursor:pointer;transition:all .3s;text-decoration:none}
.btn-green:hover{background:var(--emerald-dark);transform:translateY(-1px);box-shadow:0 4px 16px rgba(16,185,129,.35)}

/* Hero */
.hero{position:relative;padding:48px 32px 64px;display:flex;align-items:center;gap:32px;max-width:900px;margin:0 auto}
.hero-img{width:280px;min-width:280px;height:320px;border-radius:28px;overflow:hidden;box-shadow:0 12px 40px rgba(16,185,129,.15);flex-shrink:0}
.hero-img img{width:100%;height:100%;object-fit:cover}
.hero-text{flex:1}
.hero-text h1{font-size:clamp(28px,4vw,40px);font-weight:800;line-height:1.15;margin-bottom:12px}
.hero-text h1 span{color:var(--emerald)}
.hero-text p{font-size:16px;color:rgba(31,41,55,.6);line-height:1.5}
.save-badge{position:absolute;top:32px;right:32px;background:var(--emerald);color:#fff;padding:14px 22px;border-radius:20px;font-weight:800;font-size:18px;animation:bounce .6s ease both .3s;box-shadow:0 4px 20px rgba(16,185,129,.3)}
.save-badge span{display:block;font-size:11px;font-weight:500;opacity:.8}

/* Stats */
.stats{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;padding:24px 32px;max-width:720px;margin:0 auto}
.stat-pill{display:flex;align-items:center;gap:8px;padding:12px 20px;background:#fff;border-radius:100px;box-shadow:0 2px 8px rgba(0,0,0,.04);font-size:14px;font-weight:600}
.stat-pill .icon{font-size:18px}

/* Why */
.why{max-width:700px;margin:40px auto;padding:0 32px}
.why-card{background:#fff;border-radius:24px;padding:32px;border:2px dashed rgba(16,185,129,.2);position:relative}
.why-card .badge{position:absolute;top:-14px;left:24px;background:var(--yellow);padding:6px 16px;border-radius:100px;font-size:13px;font-weight:700}
.why-card p{font-size:17px;line-height:1.7;color:var(--charcoal)}

/* Value meter */
.value-meter{max-width:700px;margin:32px auto;padding:0 32px}
.meter-card{background:#fff;border-radius:20px;padding:24px;box-shadow:0 2px 12px rgba(0,0,0,.04)}
.meter-card h3{font-size:16px;font-weight:700;margin-bottom:12px}
.meter-bar{height:12px;background:#e5e7eb;border-radius:100px;overflow:hidden}
.meter-fill{height:100%;background:linear-gradient(90deg,var(--emerald),#34d399);border-radius:100px;width:${Math.min(hotel.reviewScore * 10, 100)}%;transition:width 1s ease}
.meter-score{font-size:13px;color:rgba(31,41,55,.5);margin-top:6px;text-align:right}

/* Gallery */
.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:700px;margin:32px auto;padding:0 32px}
.gallery-item{border-radius:20px;overflow:hidden;aspect-ratio:4/3}
.gallery-item img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.gallery-item:hover img{transform:scale(1.05)}

/* Amenities */
.amenities{max-width:700px;margin:40px auto;padding:0 32px}
.amenities h2{font-size:20px;font-weight:800;margin-bottom:16px}
.chip-grid{display:flex;flex-wrap:wrap;gap:8px}
.amenity-chip{padding:10px 18px;background:#fff;border-radius:100px;font-size:13px;font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,.04);transition:all .3s;animation:slideRight .5s ease both}
.amenity-chip:hover{background:var(--emerald);color:#fff;transform:translateY(-2px)}

/* Pricing */
.pricing{max-width:700px;margin:40px auto;padding:0 32px}
.pricing-card{background:#fff;border-radius:24px;padding:32px;box-shadow:0 4px 20px rgba(0,0,0,.05)}
.pricing h2{font-size:20px;font-weight:800;margin-bottom:20px}
.price-row{display:flex;justify-content:space-between;padding:12px 0;font-size:15px;border-bottom:1px solid #f3f4f6}
.savings-row{background:linear-gradient(90deg,#ecfdf5,var(--yellow));margin:16px -16px 0;padding:20px 16px;border-radius:16px;display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:18px;animation:pulse 2s ease infinite}
.savings-row .compare{text-decoration:line-through;color:rgba(31,41,55,.4);font-weight:400;font-size:14px}

/* CTA */
.cta{text-align:center;padding:64px 32px;margin-top:48px;background:#fff;border-top:3px solid var(--emerald);position:relative;overflow:hidden}
.cta::before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 20% 50%,rgba(16,185,129,.06) 0,transparent 50%),radial-gradient(circle at 80% 30%,rgba(254,243,199,.3) 0,transparent 40%)}
.cta h2{font-size:28px;font-weight:800;margin-bottom:8px;position:relative}
.cta p{color:rgba(31,41,55,.5);margin-bottom:24px;position:relative}
.cta .btn-green{font-size:16px;padding:16px 48px;position:relative}

@media(max-width:768px){.hero{flex-direction:column;padding:32px 24px}.hero-img{width:100%;min-width:0;height:240px}.save-badge{top:16px;right:16px;font-size:16px;padding:10px 16px}.gallery{grid-template-columns:1fr;padding:0 24px}.stats{padding:16px}.why,.value-meter,.amenities,.pricing{padding:0 24px}nav{padding:12px 16px}.cta{padding:48px 24px}}
</style>
</head>
<body>
<nav class="anim">
  <span class="name">${escapeHtml(hotel.name)}</span>
  <a href="#reserve" class="btn-green">Lock In This Deal</a>
</nav>

<section class="hero anim" style="animation-delay:.1s">
  <div class="hero-img"><img src="${escapeHtml(hotel.images[0])}" alt="${escapeHtml(hotel.name)}"/></div>
  <div class="hero-text">
    <h1><span>${escapeHtml(hotel.city)}</span> — Smart Pick for ${escapeHtml(userName)}</h1>
    <p>${stars} · ${hotel.reviewScore}/10 from ${hotel.reviewCount} reviews</p>
    <p style="margin-top:4px">${escapeHtml(partyDescription)} · ${nights} nights</p>
  </div>
  <div class="save-badge">
    <span>You Save</span>
    $${savings}
  </div>
</section>

<section class="stats anim" style="animation-delay:.2s">
  <div class="stat-pill"><span class="icon">⭐</span> ${hotel.stars} Stars</div>
  <div class="stat-pill"><span class="icon">💵</span> $${hotel.pricePerNight}/night</div>
  <div class="stat-pill"><span class="icon">📊</span> ${hotel.reviewScore}/10</div>
  <div class="stat-pill"><span class="icon">📅</span> ${checkIn} → ${checkOut}</div>
</section>

<section class="why anim" style="animation-delay:.3s">
  <div class="why-card">
    <div class="badge">💡 Why this hotel?</div>
    <p style="margin-top:8px">${escapeHtml(whyForYou)}</p>
  </div>
</section>

<section class="value-meter anim" style="animation-delay:.35s">
  <div class="meter-card">
    <h3>Value Score</h3>
    <div class="meter-bar"><div class="meter-fill"></div></div>
    <div class="meter-score">${hotel.reviewScore}/10 — Excellent value for ${escapeHtml(hotel.city)}</div>
  </div>
</section>

<section class="gallery anim" style="animation-delay:.4s">
  ${galleryHtml}
</section>

<section class="amenities anim" style="animation-delay:.4s">
  <h2>Everything You Get</h2>
  <div class="chip-grid">${amenitiesHtml}</div>
</section>

<section class="pricing anim" style="animation-delay:.5s">
  <div class="pricing-card">
    <h2>Your Price</h2>
    <div class="price-row"><span>$${hotel.pricePerNight} × ${nights} nights</span><span>$${hotel.totalPrice}</span></div>
    <div class="price-row"><span>Taxes (15%)</span><span>$${taxes}</span></div>
    <div class="price-row"><span>Resort fee ($45/night × ${nights})</span><span>$${resortFee}</span></div>
    <div class="savings-row">
      <span><span class="compare">Compare at $${comparePrice}</span></span>
      <span style="color:var(--emerald)">$${grandTotal}</span>
    </div>
  </div>
</section>

<section class="cta anim" style="animation-delay:.6s" id="reserve">
  <h2>Lock In Your Deal</h2>
  <p>${escapeHtml(partyDescription)} · ${nights} nights in ${escapeHtml(hotel.city)} · Save $${savings}</p>
  <button class="btn-green">Lock In This Deal</button>
</section>
</body>
</html>`;
}

export function renderFallbackPage(
  tier: Tier,
  hotel: Hotel,
  userName: string,
  partyDescription: string,
  whyForYou: string,
  checkIn: string,
  checkOut: string
): string {
  const nights = Math.ceil(
    (new Date(checkOut).getTime() - new Date(checkIn).getTime()) /
      (1000 * 60 * 60 * 24)
  );
  const taxes = Math.round(hotel.totalPrice * 0.15);
  const resortFee = 45 * nights;
  const grandTotal = hotel.totalPrice + taxes + resortFee;

  const renderers = { premium: renderPremiumPage, balanced: renderBalancedPage, budget: renderBudgetPage };
  return renderers[tier](hotel, userName, partyDescription, whyForYou, checkIn, checkOut, nights, taxes, resortFee, grandTotal);
}
