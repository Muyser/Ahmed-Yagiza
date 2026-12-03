import { useState } from 'react';
import { Menu } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import Sidebar from './Sidebar';

export default function MobileBar({ navItems }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-background/85 backdrop-blur-md border-b border-border/60">
      <span className="font-display text-lg font-bold">أحمد يقظه</span>
      <button onClick={() => setOpen(true)} className="h-9 w-9 grid place-items-center rounded-xl hover:bg-secondary" aria-label="القائمة">
        <Menu className="h-5 w-5" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="p-0 w-72 border-0">
          <SheetTitle className="sr-only">القائمة</SheetTitle>
          <Sidebar navItems={navItems} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </header>
  );
}