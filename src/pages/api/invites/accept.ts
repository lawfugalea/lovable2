// Redirect old API links to the page route.
// e.g. /api/invites/accept?token=ABC -> /invites/accept?token=ABC
import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const token = (req.query.token as string) || '';
  const dest = `/invites/accept${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  res.redirect(307, dest);
}
