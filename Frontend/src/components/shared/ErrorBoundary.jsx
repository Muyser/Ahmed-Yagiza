import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

// يمنع ظهور شاشة بيضاء عند حدوث خطأ غير متوقع في أي صفحة
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="rounded-2xl border border-border/70 bg-card p-10 text-center">
        <span className="mx-auto h-12 w-12 rounded-2xl bg-secondary grid place-items-center mb-4">
          <AlertTriangle className="h-5 w-5 text-destructive" />
        </span>
        <h2 className="font-display font-semibold">تعذر عرض هذه الصفحة</h2>
        <p className="text-sm text-muted-foreground mt-2">حدث خطأ غير متوقع أثناء التحميل.</p>
        <Button variant="outline" className="mt-5 rounded-xl" onClick={() => this.setState({ error: null })}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
}