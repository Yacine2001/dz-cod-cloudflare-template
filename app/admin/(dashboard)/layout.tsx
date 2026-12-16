import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin/session';

export default async function ProtectedAdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const valid = await verifyAdminSessionToken(token);
  if (!valid) redirect('/admin/login?next=/admin');
  return children;
}
