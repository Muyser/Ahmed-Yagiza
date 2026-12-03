import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingState from '@/components/shared/LoadingState';

// يُوجّه المستخدم إلى لوحته حسب دوره بعد تسجيل الدخول
export default function PostLogin() {
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = localStorage.getItem("token");
        const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
        
        const response = await fetch(`${apiUrl}/auth/me`, {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });

        const data = await response.json();
        
        if (!response.ok) {
          throw new Error(data.message || "Failed to fetch user session");
        }

        const me = data.user || data;
        let target = '/dashboard';
        if (me?.role === 'admin') target = '/admin';
        else if (me?.role === 'instructor') target = '/instructor';

        if (alive) navigate(target, { replace: true });
      } catch (err) {
        console.error("PostLogin role check failed:", err);
        if (alive) navigate('/login', { replace: true });
      }
    })();

    return () => {
      alive = false;
    };
  }, [navigate]);

  return <LoadingState />;
}