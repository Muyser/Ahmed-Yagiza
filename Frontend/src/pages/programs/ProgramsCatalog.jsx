import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, RotateCcw, BookOpen } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PageHeader from '@/components/shared/PageHeader';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import CatalogCard from '@/components/programs/CatalogCard';
import { PROGRAM_TYPE } from '@/lib/format';

function useDebouncedValue(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function ProgramsCatalog() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [trainer, setTrainer] = useState('all');
  const [sort, setSort] = useState('-created_date');
  const debounced = useDebouncedValue(search);

  const query = {
    status: 'published',
    is_active: true,
    ...(type !== 'all' ? { type } : {}),
    ...(trainer !== 'all' ? { trainer_name: trainer } : {}),
    ...(debounced.trim() ? { title: { $regex: debounced.trim(), $options: 'i' } } : {}),
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['catalog', type, trainer, sort, debounced],
    queryFn: () => base44.entities.Program.filter(query, { sort, limit: 60 }),
  });
  const items = data?.items ?? [];

  const { data: trainersData } = useQuery({
    queryKey: ['catalogTrainers'],
    queryFn: () => base44.entities.Program.filter({ status: 'published', is_active: true }, { distinct: 'trainer_name' }),
  });
  const trainers = (trainersData?.items ?? []).filter(Boolean);

  const hasFilters = type !== 'all' || trainer !== 'all' || debounced.trim() !== '';

  return (
    <div className="space-y-8">
      <PageHeader
        title="البرامج"
        subtitle="الدورات التدريبية والورش المعتمدة والمنشورة في المنصة — سجّل مباشرة من صفحة البرنامج."
      />

      <div className="rounded-2xl bg-card border border-border/70 p-4 sm:p-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن برنامج…"
            className="pe-9"
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الأنواع</SelectItem>
            <SelectItem value="course">{PROGRAM_TYPE.course}</SelectItem>
            <SelectItem value="workshop">{PROGRAM_TYPE.workshop}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={trainer} onValueChange={setTrainer}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل المدربين</SelectItem>
            {trainers.map((t) => (
              <SelectItem key={t} value={t}>{t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="-created_date">الأحدث أولاً</SelectItem>
            <SelectItem value="price">السعر: من الأقل</SelectItem>
            <SelectItem value="-price">السعر: من الأعلى</SelectItem>
            <SelectItem value="sort_order">الترتيب الافتراضي</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="rounded-2xl bg-card border border-border/70 overflow-hidden">
              <Skeleton className="h-44 rounded-none" />
              <div className="p-5 space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="text-center py-12 space-y-3">
          <p className="text-sm text-destructive">تعذر تحميل البرامج. تحقق من اتصالك وحاول مجدداً.</p>
          <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>
            <RotateCcw className="h-4 w-4" /> إعادة المحاولة
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          text={hasFilters
            ? 'لا توجد برامج مطابقة لبحثك. جرّب تعديل عوامل التصفية.'
            : 'لا توجد برامج متاحة حالياً. تابعنا قريباً لبرامج جديدة.'}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((p) => (
            <CatalogCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}