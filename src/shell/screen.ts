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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Layar tujuan setelah masuk berhasil: langsung ke kantor live kalau alamat
 * memuat live=1 dengan workspace dan office berupa UUID yang valid,
 * selain itu ke layar pilih kantor.
 */
export function screenAfterLogin(search: string): 'live' | 'picker' {
  const params = new URLSearchParams(search);
  if (params.get('rekam') === '1' || params.get('demo') === '1') return 'picker';
  if (params.get('live') !== '1') return 'picker';
  const workspace = params.get('workspace') ?? '';
  const office = params.get('office') ?? '';
  return UUID.test(workspace) && UUID.test(office) ? 'live' : 'picker';
}
