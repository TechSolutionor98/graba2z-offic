// A page that has been deliberately removed must answer 410 Gone, not 200.
// Google treats 410 as a stronger, faster removal signal than 404 and stops
// crawling the address sooner. Vercel rewrites cannot set a status, so this
// function exists purely to send the correct one.
export default function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8")
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=86400")
  res.status(410).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Page Removed | Grabatoz</title>
    <style>
      body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0f172a; color:#fff; font-family:Arial,Helvetica,sans-serif; text-align:center; }
      main { padding:2rem; }
      h1 { font-size:2.5rem; margin:0 0 .5rem; }
      p { color:#cbd5e1; margin:0 0 1.5rem; }
      a { display:inline-block; background:#84cc16; color:#0f172a; padding:.75rem 1.5rem; border-radius:.5rem; text-decoration:none; font-weight:bold; }
    </style>
  </head>
  <body>
    <main>
      <h1>410</h1>
      <p>This page has been permanently removed.</p>
      <a href="/ae-en">Back to Grabatoz</a>
    </main>
  </body>
</html>
`)
}
