import { redirect } from 'next/navigation';

// Target ratings and goals now live on Progress.
export default function LadderPage() {
  redirect('/insights');
}
