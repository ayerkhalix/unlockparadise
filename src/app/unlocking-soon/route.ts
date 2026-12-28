export function GET() {
  return new Response(
    `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#081823">
<title>Unlocking Soon | Unlock Paradise</title>
<link rel="icon" href="/original/wp-content/uploads/2026/07/upd-favicon-teal.png">
<style>
@font-face{font-family:Outfit;src:url(/original/wp-content/themes/unlock-paradise/assets/fonts/outfit-600.woff2) format('woff2');font-weight:600;font-display:swap}
body{margin:0;background:#081823;color:#f4f4eb;font:600 1rem Outfit,system-ui,sans-serif}
main{display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;min-height:100svh;padding:6vh 12px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 32%,#006164 0%,#003440 33%,#051b28 68%,#03121e)}
img{height:clamp(100px,min(28vh,42vw),310px);width:auto;filter:drop-shadow(0 5px 14px #00192355)}
strong{font-size:clamp(14px,2.1vw,36px);letter-spacing:.28em;margin:1em 0 0 .28em}
h1{font:inherit;font-size:clamp(30px, min(8vw,14vh),140px);line-height:1.08;letter-spacing:-.035em;margin:.44em 0 0}
span,svg{color:#83d9c6}
nav{display:flex;align-items:center;gap:1.1em;margin-top:clamp(32px,11vh,140px);font-size:clamp(16px,1.65vw,28px)}
a{display:flex;align-items:center;gap:.6em;padding:12px 4px;color:inherit;text-decoration:none}
a:hover,a:focus-visible{color:#83d9c6;text-decoration:underline;text-underline-offset:6px}
svg{width:1.4em;height:1.4em;fill:currentColor}
main:before,main:after{content:"";position:absolute;pointer-events:none;width:45vw;height:29vw;top:-16vw;right:-9vw;transform:rotate(25deg);border-radius:48% 52% 26% 74%;border:1px solid #168c9166;box-shadow:0 0 0 2vw #051e2b,0 0 0 calc(2vw + 1px) #168c9155,0 0 0 4vw #051e2b,0 0 0 calc(4vw + 1px) #168c9144}
main:after{top:auto;right:auto;bottom:-21vw;left:-16vw;transform:rotate(205deg)}
@media(max-width:600px){h1{font-size:10.9vw}strong{font-size:4vw}}
@media(prefers-reduced-motion:no-preference){img{animation:glow 5s ease-in-out infinite alternate}@keyframes glow{to{filter:drop-shadow(0 0 26px #83d9c650)}}}
</style></head>
<body><main>
<img src="/site/launch-lock.png" alt="">
<strong>UNLOCK PARADISE</strong>
<h1>Unlocking <span>Soon</span></h1>
<nav aria-label="Social media">
<a href="https://www.facebook.com/unlockparadise.ph" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 1a11 11 0 0 0-1.7 21.87v-7.69H7.49V12h2.81V9.58c0-2.77 1.65-4.3 4.17-4.3 1.21 0 2.47.22 2.47.22v2.71h-1.39c-1.37 0-1.8.85-1.8 1.72V12h3.06l-.49 3.18h-2.57v7.68A11 11 0 0 0 12 1Z"/></svg>Facebook</a>
</nav></main></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
