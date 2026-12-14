import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LessonView } from './LessonView';

export const metadata: Metadata = { title: 'Lesson' };

export default function LessonPage() {
  return (
    <Suspense fallback={null}>
      <LessonView />
    </Suspense>
  );
}
