import type { Metadata } from 'next';
import { SkillPage } from '@/components/guitar/spine/map/SkillView';

export const metadata: Metadata = { title: 'Skill' };

export default function Page() {
  return <SkillPage />;
}
