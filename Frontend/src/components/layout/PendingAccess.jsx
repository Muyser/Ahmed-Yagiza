import { Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';

export default function PendingAccess({ title, message, actions }) {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto h-14 w-14 rounded-2xl bg-accent grid place-items-center mb-5">
          <Clock className="h-6 w-6 text-primary" />
        </span>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
          {message || `مرحباً ${user?.full_name || ''}. سيتم تفعيل حسابك قريباً.`}
        </p>
        {actions || (
          <Button variant="outline" className="mt-6 rounded-xl" onClick={() => logout()}>
            تسجيل الخروج
          </Button>
        )}
      </div>
    </div>
  );
}