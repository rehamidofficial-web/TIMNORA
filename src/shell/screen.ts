export type Screen = 'demo' | 'login' | 'picker' | 'live';

export function decideScreen(input: {
  shellEnabled: boolean;
  search: string;
  hasToken: boolean;
}): Screen {
  if (!input.shellEnabled) return 'demo';

  const params = new URLSearchParams(input.search);
  if (params.get('rekam') === '1' || params.get('demo') === '1') return 'demo';
  if (params.get('live') === '1') return input.hasToken ? 'live' : 'login';
  return input.hasToken ? 'picker' : 'login';
}
