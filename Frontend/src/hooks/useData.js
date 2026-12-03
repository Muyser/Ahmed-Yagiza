import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export const usePrograms = () =>
  useQuery({ queryKey: ['programs'], queryFn: () => base44.entities.Program.list('sort_order', 100) });

export const useWorkshops = () =>
  useQuery({ queryKey: ['workshops'], queryFn: () => base44.entities.Workshop.list('date', 100) });

export const useLiveSessions = () =>
  useQuery({ queryKey: ['liveSessions'], queryFn: () => base44.entities.LiveSession.list('date', 100) });

export const useGalleryItems = () =>
  useQuery({ queryKey: ['gallery'], queryFn: () => base44.entities.Gallery.list('sort_order', 100) });

export const useSettings = () =>
  useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const items = await base44.entities.Settings.filter({ key: 'main' }, '-updated_date', 1);
      return items[0] || null;
    },
  });