import { verifyPreview } from '@server/lib/notifications/telegramPreview';
import { getSettings } from '@server/lib/settings';
import { Router } from 'express';

const router = Router();

const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        char
      ] as string)
  );

const CRAWLER_PATTERN = /bot|crawler|spider|preview|facebookexternalhit/i;

router.get('/', (req, res) => {
  const { title, site, desc, img, to, sig } = req.query;

  if (
    typeof title !== 'string' ||
    typeof site !== 'string' ||
    typeof desc !== 'string' ||
    typeof img !== 'string' ||
    typeof to !== 'string' ||
    typeof sig !== 'string' ||
    title.length > 300 ||
    site.length > 200 ||
    desc.length > 1000 ||
    !verifyPreview({ title, site, desc, img, to }, sig)
  ) {
    return res.status(404).end();
  }

  const { applicationUrl } = getSettings().main;

  // People clicking the preview card go straight to the app
  if (!CRAWLER_PATTERN.test(req.get('user-agent') ?? '')) {
    return res.redirect(302, `${applicationUrl}${to}`);
  }

  res.type('html').send(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${escapeHtml(site)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />${
    desc
      ? `
    <meta property="og:description" content="${escapeHtml(desc)}" />`
      : ''
  }
    <meta property="og:image" content="${escapeHtml(img)}" />
  </head>
  <body></body>
</html>`);
});

export default router;
