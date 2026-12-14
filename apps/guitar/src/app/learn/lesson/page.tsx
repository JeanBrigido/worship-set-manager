import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CourseLessonView } from './CourseLessonView';

export const metadata: Metadata = { title: 'Lesson' };

export default function CourseLessonPage() {
  return (
    <Suspense fallback={null}>
      <CourseLessonView />
    </Suspense>
  );
}
