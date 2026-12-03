import useRole from '@/hooks/useRole';
import Skeleton from '@/components/shared/Skeleton';
import TrainerPrograms from '@/components/trainer/TrainerPrograms';
import MyEnrollments from '@/components/programs/MyEnrollments';

// «برامجي»: للمدرب برامجه التي أنشأها وحالة مراجعتها، وللمستخدم برامجه التي سجّل فيها
export default function MyPrograms() {
  const { isTrainer, isLoading } = useRole();

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
      </div>
    );
  }

  return isTrainer ? <TrainerPrograms /> : <MyEnrollments />;
}