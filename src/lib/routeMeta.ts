// Page title + description per route. Dynamic pages can call usePageMeta themselves.
export const SITE = "Sportlified";
export const DEFAULT_DESCRIPTION =
  "Sportlified helps schools and campuses run sports tournaments: set up teams, generate fixtures and brackets, score matches live, and share standings with everyone.";

const ROUTES: Array<[RegExp, string, string?]> = [
  [/^\/$/, "Run school tournaments, follow every match"],
  [/^\/events\/[^/]+\/leaderboard/, "Tournament leaderboard", "Prediction leaderboard for this tournament."],
  [/^\/events\/[^/]+\/predictions/, "Tournament predictions", "Predict match winners in this tournament."],
  [/^\/events\/[^/]+/, "Tournament", "Bracket, fixtures, results and standings for this tournament."],
  [/^\/events/, "Tournaments", "Browse published school and campus tournaments."],
  [/^\/(matches|live)/, "Matches", "Live scores, upcoming fixtures and recent results."],
  [/^\/fixtures/, "Fixtures", "Upcoming and completed fixtures across tournaments."],
  [/^\/predictions/, "Predictions", "Predict match winners and earn points."],
  [/^\/leaderboard/, "Leaderboard", "Top predictors across tournaments."],
  [/^\/gallery/, "Gallery", "Photos and highlights from tournaments."],
  [/^\/about/, "About", "What Sportlified is and who it is for."],
  [/^\/teams\//, "Team", "Team profile, roster and results."],
  [/^\/profile/, "Your profile"],
  [/^\/admin\/login/, "Organiser sign in", "Sign in to manage tournaments, teams and fixtures."],
  [/^\/login/, "Sign in"],
  [/^\/forgot-password/, "Reset your password"],
  [/^\/reset-password/, "Choose a new password"],
  [/^\/organizer/, "Organiser dashboard"],
  [/^\/super-admin/, "Platform admin"],
];

export function metaForPath(pathname: string): { title: string; description: string } {
  for (const [re, title, description] of ROUTES) {
    if (re.test(pathname)) {
      return { title: pathname === "/" ? `${SITE} — ${title}` : `${title} · ${SITE}`, description: description ?? DEFAULT_DESCRIPTION };
    }
  }
  return { title: `Page not found · ${SITE}`, description: DEFAULT_DESCRIPTION };
}
