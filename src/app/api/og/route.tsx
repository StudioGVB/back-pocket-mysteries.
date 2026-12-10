import { ImageResponse } from 'next/og';
import fs from 'fs';
import path from 'path';
import { getLivePricingServer } from '@/lib/live-pricing';

let cachedFontBold: Buffer | null = null;
let cachedFontBlack: Buffer | null = null;
let cachedLogoWhite: string | null = null;
let cachedHeroBg: string | null = null;

function getFontBold() {
  if (!cachedFontBold) {
    cachedFontBold = fs.readFileSync(
      path.join(process.cwd(), 'src', 'assets', 'Montserrat-Bold.woff')
    );
  }
  return cachedFontBold;
}

function getFontBlack() {
  if (!cachedFontBlack) {
    cachedFontBlack = fs.readFileSync(
      path.join(process.cwd(), 'src', 'assets', 'Montserrat-Black.woff')
    );
  }
  return cachedFontBlack;
}

function getLogoWhite() {
  if (!cachedLogoWhite) {
    const p = path.join(process.cwd(), 'public', 'logo-horizontal-white.png');
    if (fs.existsSync(p)) {
      cachedLogoWhite = `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
    }
  }
  return cachedLogoWhite;
}

function getHeroBg() {
  if (!cachedHeroBg) {
    const p = path.join(process.cwd(), 'public', 'hero', '05-masquerade.png');
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      const isJpeg = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8;
      const mime = isJpeg ? 'image/jpeg' : 'image/png';
      cachedHeroBg = `data:${mime};base64,${buf.toString('base64')}`;
    }
  }
  return cachedHeroBg;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const title = (searchParams.get('title') || 'Custom Murder Mystery Parties').slice(0, 72);
    const highlight = (searchParams.get('highlight') || '').slice(0, 48);
    const badge = (
      searchParams.get('badge') || '100% ONLINE • ZERO PRINTING • READY IN ~20 MINS'
    )
      .toUpperCase()
      .slice(0, 68);
    const subtitle = (
      searchParams.get('subtitle') ||
      'Personalised around your real friends with custom portraits, CCTV stills & audio clues.'
    ).slice(0, 125);
    const explicitPrice = searchParams.get('price');
    const defaultPrice = explicitPrice
      ? explicitPrice
      : `From £${(await getLivePricingServer()).gbp.basic}`;
    const price = defaultPrice.slice(0, 24);
    const chip = (searchParams.get('chip') || '4–16 Players (+ Free Detectives)').slice(0, 42);

    const fontBold = getFontBold();
    const fontBlack = getFontBlack();
    const logoWhite = getLogoWhite();
    const heroBg = getHeroBg();

    const titleFontSize = title.length + highlight.length > 42 ? 50 : 58;

    const imgResponse = new ImageResponse(
      (
        <div
          style={{
            width: '1200px',
            height: '630px',
            display: 'flex',
            position: 'relative',
            backgroundColor: '#141013',
            color: '#ffffff',
            fontFamily: 'Montserrat',
            overflow: 'hidden',
          }}
        >
          {/* Right-side atmospheric photo */}
          {heroBg && (
            <img
              src={heroBg}
              alt=""
              width={680}
              height={630}
              style={{
                position: 'absolute',
                left: '520px',
                top: '0px',
                width: '680px',
                height: '630px',
                objectFit: 'cover',
              }}
            />
          )}

          {/* Smooth editorial dark gradient mask */}
          <div
            style={{
              position: 'absolute',
              left: '0px',
              top: '0px',
              width: '1200px',
              height: '630px',
              display: 'flex',
              backgroundImage:
                'linear-gradient(90deg, #141013 0%, #141013 43%, rgba(20,16,19,0.88) 57%, rgba(20,16,19,0.22) 100%)',
            }}
          />

          {/* Top brand pink stripe */}
          <div
            style={{
              position: 'absolute',
              top: '0px',
              left: '0px',
              width: '1200px',
              height: '8px',
              backgroundColor: '#fe04c6',
              display: 'flex',
            }}
          />

          {/* Main Left Content Column */}
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: '820px',
              height: '630px',
              padding: '50px 56px',
            }}
          >
            {/* Brand Logo */}
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {logoWhite ? (
                <img
                  src={logoWhite}
                  alt="Back Pocket Mysteries"
                  style={{ height: '42px', objectFit: 'contain' }}
                />
              ) : (
                <span style={{ fontSize: '26px', fontWeight: 900, color: '#ffffff' }}>
                  BACK POCKET MYSTERIES
                </span>
              )}
            </div>

            {/* Kicker + Dynamic Page Title + Subtitle */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  alignSelf: 'flex-start',
                  padding: '8px 18px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(254, 4, 198, 0.16)',
                  border: '1.5px solid rgba(254, 4, 198, 0.5)',
                  color: '#ff6de0',
                  fontSize: '13px',
                  fontWeight: 900,
                  letterSpacing: '0.12em',
                  marginBottom: '18px',
                }}
              >
                {badge}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  fontSize: `${titleFontSize}px`,
                  fontWeight: 900,
                  lineHeight: 0.98,
                  letterSpacing: '-0.03em',
                  textTransform: 'uppercase',
                  marginBottom: '18px',
                }}
              >
                <span style={{ color: '#ffffff' }}>{title}</span>
                {highlight ? <span style={{ color: '#fe04c6' }}>{highlight}</span> : null}
              </div>

              <div
                style={{
                  display: 'flex',
                  fontSize: '21px',
                  fontWeight: 700,
                  lineHeight: 1.38,
                  color: 'rgba(255, 255, 255, 0.82)',
                  maxWidth: '650px',
                }}
              >
                {subtitle}
              </div>
            </div>

            {/* Feature Badges Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  padding: '10px 16px',
                  borderRadius: '13px',
                  backgroundColor: '#fe04c6',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 900,
                }}
              >
                {chip}
              </div>
              <div
                style={{
                  display: 'flex',
                  padding: '10px 16px',
                  borderRadius: '13px',
                  backgroundColor: 'rgba(255, 255, 255, 0.09)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                }}
              >
                Spoiler-Free Host Mode
              </div>
              <div
                style={{
                  display: 'flex',
                  padding: '10px 16px',
                  borderRadius: '13px',
                  backgroundColor: 'rgba(255, 255, 255, 0.09)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                }}
              >
                Zero Printing
              </div>
            </div>
          </div>

          {/* Bottom-right floating pricing card */}
          <div
            style={{
              position: 'absolute',
              right: '44px',
              bottom: '44px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              backgroundColor: 'rgba(20, 16, 19, 0.9)',
              border: '1.5px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '22px',
              padding: '18px 24px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 900,
                letterSpacing: '0.14em',
                color: '#ff6de0',
                textTransform: 'uppercase',
                marginBottom: '4px',
              }}
            >
              FLAT GROUP RATE • GUESTS PAY £0
            </span>
            <span style={{ fontSize: '32px', fontWeight: 900, color: '#ffffff' }}>{price}</span>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>
              backpocketmysteries.com
            </span>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
        fonts: [
          { name: 'Montserrat', data: fontBold, weight: 700, style: 'normal' },
          { name: 'Montserrat', data: fontBlack, weight: 900, style: 'normal' },
        ],
      }
    );

    const arrayBuffer = await imgResponse.arrayBuffer();
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    console.error('Dynamic OG image error:', err);
    return Response.redirect(new URL('/og-image.png', request.url), 302);
  }
}
