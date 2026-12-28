/**
 * Pengaturan demo publik. Akun demo sebaiknya berperan "Hanya lihat" (VIEWER), karena emailnya
 * ikut terbaca di tampilan web. Jangan pernah memakai akun milik sendiri di sini.
 */
export interface DemoConfig {
  email: string;
  password: string;
  workspaceId: string;
  officeId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readDemoConfig(env: Record<string, unknown>): DemoConfig | null {
  const text = (key: string) => (typeof env[key] === 'string' ? (env[key] as string).trim() : '');
  const email = text('VITE_DEMO_EMAIL');
  const password = text('VITE_DEMO_PASSWORD');
  const workspaceId = text('VITE_DEMO_WORKSPACE_ID');
  const officeId = text('VITE_DEMO_OFFICE_ID');
  if (!email || !password || !UUID.test(workspaceId) || !UUID.test(officeId)) return null;
  return { email, password, workspaceId, officeId };
}

/** Alamat kantor live untuk demo; token tidak pernah ikut di alamat. */
export function demoLiveUrl(config: DemoConfig): string {
  const params = new URLSearchParams({ live: '1', workspace: config.workspaceId, office: config.officeId });
  return `/?${params.toString()}`;
}
