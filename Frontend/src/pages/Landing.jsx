import Hero from '@/components/landing/Hero';
import ProgramsSection from '@/components/landing/ProgramsSection';
import Workshops from '@/components/landing/Workshops';
import LiveSection from '@/components/landing/LiveSection';
import Gallery from '@/components/landing/Gallery';
import CTASection from '@/components/landing/CTASection';

export default function Landing() {
  return (
    <>
      <Hero />
      <ProgramsSection limit={3} />
      <Workshops limit={3} />
      <LiveSection />
      <Gallery limit={3} />
      <CTASection />
    </>
  );
}